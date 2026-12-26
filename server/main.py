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
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from sarvamai import AsyncSarvamAI
from sarvamai.core.api_error import ApiError
from starlette.formparsers import MultiPartParser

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
        request_id = result.request_id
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


def tts_text(text: str, mood: str | None, model: str) -> str:
    """Only our own mood tags reach Sarvam, and only on Pro."""
    clean = " ".join(TAG.sub(" ", text).split())
    if model == "pro" and mood:
        return MOOD_TAGS[mood] + clean
    return clean


class SpeakRequest(BaseModel):
    text: str
    mood: Literal["warm", "joking", "tired", "annoyed"] | None = None
    voice: Literal["male", "female"]
    model: Literal["pro", "flash"]


@app.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok"}


@app.post("/speak")
async def speak(body: SpeakRequest, sarvam: AsyncSarvamAI = Depends(get_sarvam)) -> Response:
    if not tts_text(body.text, None, body.model):
        raise AppError("no_speech", 422)
    text = tts_text(body.text, body.mood, body.model)
    if len(body.text) > MAX_TTS_CHARS or len(text) > MAX_TTS_CHARS:
        raise AppError("too_long", 413)

    result, headers = await call_sarvam(
        f"speak_{body.model}",
        sarvam.text_to_speech.convert(
            text=text,
            language_code="hi-IN",
            speaker=VOICES[body.voice],
            model=MODELS[body.model],
            output_audio_codec="mp3",
            request_options=PRO_OPTIONS if body.model == "pro" else FAST_OPTIONS,
        ),
    )
    if not result.audios:
        raise AppError("upstream_failed", 502)
    return Response(base64.b64decode(result.audios[0]), media_type="audio/mpeg", headers=headers)


# Temporary: /turn replaces this in Phase 2.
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
            file=("clip.m4a", clip, "audio/x-m4a"),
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
