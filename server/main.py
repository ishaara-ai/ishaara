import base64
import json
import logging
import os
import re
import sys
import time
from functools import lru_cache
from typing import Literal

import httpx
from dotenv import load_dotenv
from fastapi import Depends, FastAPI, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sarvamai import AsyncSarvamAI
from sarvamai.core.api_error import ApiError
from starlette.formparsers import MultiPartParser

import replies

# Local development only. On Vercel the key is a real environment variable.
load_dotenv()

# Clips must never touch the disk, so keep anything we accept in memory.
MAX_CLIP_BYTES = 4 * 1024 * 1024
MultiPartParser.spool_max_size = MAX_CLIP_BYTES + 1024 * 1024

MAX_TTS_CHARS = 500
VOICES = {"male": "shubh_enhi_companion", "female": "roopa_hi_companion"}
MODELS = {"pro": "bulbul:v4-pro", "flash": "bulbul:v4-flash"}
MOOD_TAGS = {
    "warm": "<happy>",
    "joking": "<happy>[LAUGH] ",
    "tired": "[SIGH] ",
    "annoyed": "<angry>",
}
TAG = re.compile(r"<[A-Za-z_ ]+>|\[[A-Za-z_ ]+\]")
DEVANAGARI = re.compile(r"[\u0900-\u097F]")
CHAT_MODEL = "sarvam-105b-conversations"

# Pro can take over a minute. No SDK retries: they would hide rate limits and
# spend credits on a reply the user has already given up on.
PRO_OPTIONS = {"timeout_in_seconds": 90, "max_retries": 0}
FAST_OPTIONS = {"timeout_in_seconds": 20, "max_retries": 0}

log = logging.getLogger("ishaara")
log.setLevel(logging.INFO)
log.propagate = False
if not log.handlers:
    log.addHandler(logging.StreamHandler(sys.stdout))

app = FastAPI(title="Ishaara")
# The Expo web app is on another domain. There are no logins or cookies for another site to misuse.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
    max_age=86400,
)


class AppError(Exception):
    def __init__(self, code: str, status: int):
        self.code = code
        self.status = status


@app.exception_handler(AppError)
async def app_error(_, error: AppError) -> JSONResponse:
    return JSONResponse({"error": error.code}, status_code=error.status)


@lru_cache
def get_sarvam() -> AsyncSarvamAI:
    key = os.environ.get("SARVAM_API_KEY")
    if not key:
        log.error(json.dumps({"event": "missing_sarvam_key"}))
        raise AppError("upstream_failed", 502)
    return AsyncSarvamAI(api_subscription_key=key)


async def call_sarvam(name: str, request):
    """Await a Sarvam call. Logs timing and IDs only, never text or audio."""
    started = time.perf_counter()
    status, request_id, warnings = None, None, 0
    try:
        result = await request
        status = 200
        # Chat replies carry their ID as `id`.
        request_id = getattr(result, "request_id", None) or getattr(result, "id", None)
        warnings = len(getattr(result, "warnings", None) or [])
    except ApiError as error:
        status = error.status_code
        if status == 429:
            raise AppError("rate_limited", 429) from None
        raise AppError("upstream_failed", 502) from None
    except httpx.HTTPError as error:
        status = type(error).__name__
        raise AppError("upstream_failed", 502) from None
    finally:
        ms = round((time.perf_counter() - started) * 1000)
        log.info(
            json.dumps(
                {
                    "call": name,
                    "ms": ms,
                    "status": status,
                    "request_id": request_id,
                    "warnings": warnings,
                }
            )
        )
    return result, {"Server-Timing": f"sarvam;dur={ms}"}


async def chat(name: str, sarvam: AsyncSarvamAI, messages: list[dict[str, str]], **options) -> str:
    result, _ = await call_sarvam(
        name,
        sarvam.chat.completions(
            model=CHAT_MODEL, messages=messages, request_options=FAST_OPTIONS, **options
        ),
    )
    return (result.choices[0].message.content or "").strip() if result.choices else ""


async def to_devanagari(line: str, sarvam: AsyncSarvamAI) -> str:
    """Bulbul reads Hindi best in Devanagari. Lines that already have some are left alone."""
    if DEVANAGARI.search(line):
        return line
    converted = await chat(
        "devanagari", sarvam, replies.devanagari_messages(line), temperature=0.2, max_tokens=600
    )
    # Losing one "nahi" flips the meaning, so if any word went missing, speak the original.
    return converted if len(converted.split()) == len(line.split()) else line


def tts_text(text: str, mood: str | None, model: str) -> str:
    """Only our own mood tags reach Sarvam, and only on Pro."""
    clean = " ".join(TAG.sub(" ", text).split())
    if model == "pro" and mood:
        return MOOD_TAGS[mood] + clean
    return clean


def synthesize(sarvam: AsyncSarvamAI, text: str, voice: replies.Voice, model: str):
    """The saved phrases use this too, so they sound like live replies."""
    return sarvam.text_to_speech.convert(
        text=text,
        language_code="hi-IN",
        speaker=VOICES[voice],
        model=MODELS[model],
        output_audio_codec="mp3",
        request_options=PRO_OPTIONS if model == "pro" else FAST_OPTIONS,
    )


class Turn(BaseModel):
    heard: str = Field(min_length=1, max_length=2000)
    voice: replies.Voice
    history: list[replies.Line] = Field(default=[], max_length=6)


class SuggestRequest(Turn):
    # Labels already shown for this question.
    avoid: list[str] = Field(default=[], max_length=30)


class ComposeRequest(Turn):
    picks: list[str] = Field(min_length=2, max_length=replies.MAX_SUGGESTIONS)


class SpeakRequest(BaseModel):
    text: str
    mood: replies.Mood | None = None
    voice: replies.Voice
    model: Literal["pro", "flash"]


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/speak")
async def speak(body: SpeakRequest, sarvam: AsyncSarvamAI = Depends(get_sarvam)) -> Response:
    clean = tts_text(body.text, None, body.model)
    if not clean:
        raise AppError("no_speech", 422)
    if len(body.text) > MAX_TTS_CHARS:
        raise AppError("too_long", 413)
    line = await to_devanagari(clean, sarvam)
    text = tts_text(line, body.mood, body.model)
    if len(text) > MAX_TTS_CHARS:
        raise AppError("too_long", 413)

    result, headers = await call_sarvam(
        f"speak_{body.model}", synthesize(sarvam, text, body.voice, body.model)
    )
    if not result.audios:
        raise AppError("upstream_failed", 502)
    return Response(base64.b64decode(result.audios[0]), media_type="audio/mpeg", headers=headers)


@app.post("/suggest")
async def suggest(
    body: SuggestRequest, sarvam: AsyncSarvamAI = Depends(get_sarvam)
) -> dict[str, list[dict[str, str]]]:
    messages = replies.suggest_messages(body.heard, body.history, body.voice, body.avoid)
    found: list[dict[str, str]] = []
    seen = {replies.key(label) for label in body.avoid}
    # The second try covers broken JSON and repeated answers.
    for _ in range(2):
        content = await chat(
            "suggest",
            sarvam,
            messages,
            response_format=replies.SUGGESTIONS_FORMAT,
            max_tokens=700,
        )
        for item in replies.parse_suggestions(content):
            keys = {replies.key(item["label"]), replies.key(item["text"])}
            if not keys & seen:
                seen |= keys
                found.append(item)
        if len(found) >= replies.MIN_SUGGESTIONS:
            break
    if not found:
        raise AppError("upstream_failed", 502)
    return {"suggestions": found[: replies.MAX_SUGGESTIONS]}


@app.post("/compose")
async def compose(
    body: ComposeRequest, sarvam: AsyncSarvamAI = Depends(get_sarvam)
) -> dict[str, str]:
    # Questions are added word for word. Joined into a statement they read badly.
    questions = [pick for pick in body.picks if pick.strip().endswith("?")]
    statements = [pick for pick in body.picks if pick not in questions]
    if len(statements) > 1:
        joined = await chat(
            "compose",
            sarvam,
            replies.compose_messages(body.heard, body.history, body.voice, statements),
            temperature=0.2,
            max_tokens=300,
        )
        if not joined:
            raise AppError("upstream_failed", 502)
        statements = [joined]
    return {"text": " ".join(statements + questions)}


@app.post("/transcribe")
async def transcribe(
    audio: UploadFile, response: Response, sarvam: AsyncSarvamAI = Depends(get_sarvam)
) -> dict[str, str]:
    clip = await audio.read()
    if not clip:
        raise AppError("no_speech", 422)
    if len(clip) > MAX_CLIP_BYTES:
        raise AppError("too_long", 413)

    result, headers = await call_sarvam(
        "transcribe",
        sarvam.speech_to_text.transcribe(
            file=("clip.wav", clip, "audio/wav"),
            model="saaras:v4",
            mode="codemix",
            language_code="hi-IN",
            request_options=FAST_OPTIONS,
        ),
    )
    heard = result.transcript.strip()
    if not heard:
        raise AppError("no_speech", 422)
    response.headers.update(headers)
    return {"heard": heard}
