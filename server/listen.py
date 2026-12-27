"""Live words: passes mic audio on to Sarvam while someone talks, and sends back its quick guesses.

The final text still comes from /transcribe, so losing this connection never loses words.
"""

import asyncio
import json
import os
import time
from contextlib import suppress
from urllib.parse import urlencode

import websockets
from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from sarvam import ANY_LANGUAGE_LIVE, SPEECH_TO_TEXT, AppError, log, log_call, sarvam_key

router = APIRouter()

SARVAM_URL = "wss://api.sarvam.ai/speech-to-text-realtime/ws?" + urlencode(
    {
        **SPEECH_TO_TEXT,
        "language_code": ANY_LANGUAGE_LIVE,
        "stream_type": "fast",
        # The browser already finds the pauses. Sarvam bills for silence, so it never gets any.
        "endpointing": "manual",
        "encoding": "linear16",
        "sample_rate": 16000,
    }
)
ORIGINS = "https://ishaara-sarvam.vercel.app,http://localhost:3000"

# Sarvam refuses more than half a second of audio at once.
MAX_AUDIO_BYTES = 16_000
# Sarvam hangs up after 60 seconds without hearing from us.
PING_SECONDS = 25


class LiveText:
    """The words of the phrase being said now. Sarvam cuts a long one into several parts."""

    def __init__(self):
        self.phrase = 0
        self.parts: dict[int, str] = {}
        self.over = -1

    def start(self):
        self.phrase += 1
        # Guesses for the last phrase can still be on their way.
        self.over = max(self.parts, default=self.over)
        self.parts = {}

    def add(self, part: int, text: str) -> dict | None:
        if part <= self.over or not text.strip():
            return None
        # Each guess holds the whole part so far, so it replaces the one before.
        self.parts[part] = text.strip()
        return {"phrase": self.phrase, "text": " ".join(self.parts.values())}


def allowed_origins() -> list[str]:
    return [origin.strip() for origin in os.environ.get("LISTEN_ORIGINS", ORIGINS).split(",")]


def open_sarvam(key: str):
    """The SDK can stream too, but it has no public way to send plain audio bytes."""
    return websockets.connect(
        SARVAM_URL,
        additional_headers={"Api-Subscription-Key": key},
        compression=None,
        open_timeout=10,
        close_timeout=2,
    )


async def pass_audio(browser: WebSocket, sarvam, live: LiveText) -> int:
    """Takes audio, and "start" and "stop" around each phrase. Returns the code to close with."""
    while True:
        message = await browser.receive()
        if message["type"] == "websocket.disconnect":
            return 1000
        audio, text = message.get("bytes"), message.get("text")
        if audio:
            if len(audio) > MAX_AUDIO_BYTES:
                return 1009
            await sarvam.send(audio)
        elif text == "start":
            live.start()
            await sarvam.send(json.dumps({"event": "speech_start"}))
        elif text == "stop":
            await sarvam.send(json.dumps({"event": "speech_end"}))


async def pass_words(browser: WebSocket, sarvam, live: LiveText) -> int:
    async for raw in sarvam:
        message = json.loads(raw)
        if message["event"] == "transcript.partial":
            words = live.add(message["utterance_idx"], message["text"])
            if words:
                await browser.send_json(words)
        elif message["event"] == "error":
            log.error(json.dumps({"event": "listen_error", "code": message.get("code")}))
    return 1011


async def keep_open(sarvam) -> int:
    while True:
        await asyncio.sleep(PING_SECONDS)
        await sarvam.send(json.dumps({"event": "ping"}))


async def first_to_finish(*jobs) -> int:
    """Runs the jobs until one ends, stops the rest, and returns that one's closing code."""
    tasks = [asyncio.create_task(job) for job in jobs]
    try:
        done, _ = await asyncio.wait(tasks, return_when=asyncio.FIRST_COMPLETED)
        return done.pop().result()
    finally:
        for task in tasks:
            task.cancel()
        # Not `gather`: when the server cancels us, that error has to get through unchanged.
        await asyncio.wait(tasks)
        # Another job may have failed at the same moment. Looking keeps Python quiet about it.
        for task in tasks:
            task.cancelled() or task.exception()


@router.websocket("/listen")
async def listen(browser: WebSocket) -> None:
    # The CORS settings don't cover WebSockets.
    if browser.headers.get("origin") not in allowed_origins():
        await browser.close(1008)
        return
    await browser.accept()
    started, code, status = time.perf_counter(), 1011, "ok"
    try:
        async with open_sarvam(sarvam_key()) as sarvam:
            live = LiveText()
            code = await first_to_finish(
                pass_audio(browser, sarvam, live),
                pass_words(browser, sarvam, live),
                keep_open(sarvam),
            )
    # A KeyError is a message from Sarvam without the fields we expect.
    except (
        AppError,
        KeyError,
        OSError,
        WebSocketDisconnect,
        websockets.WebSocketException,
    ) as error:
        status = type(error).__name__
    finally:
        log_call("listen", started, status=status, code=code)
    # The browser has often left already.
    with suppress(RuntimeError, WebSocketDisconnect):
        await browser.close(code)
