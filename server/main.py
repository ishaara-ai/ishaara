"""The app and its routes. The work behind them is in the other modules."""

import asyncio
import base64
from typing import Annotated, Literal

from fastapi import Depends, FastAPI, Response, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from pydantic import BaseModel, Field
from sarvamai import AsyncSarvamAI
from starlette.formparsers import MultiPartParser

import moods
import replies
import speech
from listen import router as listen_router
from sarvam import FAST_OPTIONS, SPEECH_TO_TEXT, AppError, call_sarvam, get_sarvam, warm_up

# Clips must never touch the disk, so keep anything we accept in memory.
MAX_CLIP_BYTES = 4 * 1024 * 1024
MultiPartParser.spool_max_size = MAX_CLIP_BYTES + 1024 * 1024

app = FastAPI(title="Ishaara")
# The Expo web app is on another domain. There are no logins or cookies for another site to misuse.
app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_methods=["GET", "POST"],
    allow_headers=["Content-Type"],
    max_age=86400,
)
app.include_router(listen_router)


@app.exception_handler(AppError)
async def app_error(_, error: AppError) -> JSONResponse:
    return JSONResponse({"error": error.code}, status_code=error.status)


class Turn(BaseModel):
    heard: str = Field(min_length=1, max_length=2000)
    voice: speech.Voice
    # The talk before `heard`. The web app sends all it has on screen, the Android app the last 6.
    history: list[replies.Line] = Field(default=[], max_length=replies.MAX_HISTORY)


class SuggestRequest(Turn):
    # Answers already shown for this question. The Android app sends only their labels.
    avoid: list[replies.Suggestion | Annotated[str, Field(max_length=500)]] = Field(
        default=[], max_length=30
    )


class ComposeRequest(Turn):
    picks: list[str] = Field(min_length=2, max_length=replies.MAX_SUGGESTIONS)


class SpeakRequest(BaseModel):
    text: str
    # "auto" works it out from the line and what it answers. None is neutral, as the Android app sends.
    mood: speech.Mood | Literal["auto"] | None = None
    heard: str = Field(default="", max_length=2000)
    # Used if working it out fails.
    guess: speech.Mood | None = None
    voice: speech.Voice
    model: speech.Model


@app.get("/health")
def health() -> dict[str, str]:
    # The app calls this when it opens, so get ready now rather than when the first phrase arrives.
    warm_up()
    return {"status": "ok"}


@app.post("/transcribe")
async def transcribe(
    audio: UploadFile, response: Response, sarvam: AsyncSarvamAI = Depends(get_sarvam)
) -> dict[str, str]:
    clip = await audio.read()
    if not clip:
        raise AppError("no_speech")
    if len(clip) > MAX_CLIP_BYTES:
        raise AppError("too_long")

    result, headers = await call_sarvam(
        "transcribe",
        sarvam.speech_to_text.transcribe(
            file=("clip.wav", clip, "audio/wav"), request_options=FAST_OPTIONS, **SPEECH_TO_TEXT
        ),
    )
    heard = result.transcript.strip()
    if not heard:
        raise AppError("no_speech")
    response.headers.update(headers)
    return {"heard": heard}


@app.post("/suggest")
async def suggest(
    body: SuggestRequest, sarvam: AsyncSarvamAI = Depends(get_sarvam)
) -> dict[str, list[dict[str, str]]]:
    found = await replies.suggest(sarvam, body.heard, body.history, body.voice, body.avoid)
    return {"suggestions": found}


@app.post("/compose")
async def compose(
    body: ComposeRequest, sarvam: AsyncSarvamAI = Depends(get_sarvam)
) -> dict[str, str]:
    text = await replies.compose(sarvam, body.heard, body.history, body.voice, body.picks)
    return {"text": text}


@app.post("/speak")
async def speak(body: SpeakRequest, sarvam: AsyncSarvamAI = Depends(get_sarvam)) -> Response:
    words = speech.words_to_speak(body.text)
    rewrite = speech.to_devanagari(sarvam, words)
    if body.mood != "auto":
        line, mood = await rewrite, body.mood
    elif body.model == "flash":
        # Flash can't show a mood, and only plays when time is short.
        line, mood = await rewrite, body.guess
    else:
        detect = moods.detect(sarvam, words, body.heard, body.guess)
        line, mood = await asyncio.gather(rewrite, detect)
    line = speech.with_mood(line, mood, body.model)
    result, headers = await call_sarvam(
        f"speak_{body.model}",
        speech.synthesize(sarvam, line, body.voice, body.model, mood),
    )
    if not result.audios:
        raise AppError("upstream_failed")
    # Lets the app show the mood that was worked out.
    headers["X-Mood"] = mood or "neutral"
    return Response(base64.b64decode(result.audios[0]), media_type="audio/mpeg", headers=headers)
