"""The connection to Sarvam: the key, the client, and the errors and logs around each call."""

import json
import logging
import os
import sys
import time
from contextlib import suppress
from functools import lru_cache

import httpx
from dotenv import load_dotenv
from sarvamai import AsyncSarvamAI
from sarvamai.core.api_error import ApiError

# Local development only. On Vercel the key is a real environment variable.
load_dotenv()

CHAT_MODEL = "sarvam-105b-conversations"
# Live words and the final text must come from the same model.
SPEECH_TO_TEXT = {"model": "saaras:v4", "mode": "codemix"}
# Families switch languages, and Bengali heard as Hindi comes out garbled, so Sarvam works out the
# language of each phrase. Its two services have different words for that.
ANY_LANGUAGE = "unknown"
ANY_LANGUAGE_LIVE = "auto"

# Pro can take over a minute. No SDK retries: they would hide rate limits and
# spend credits on a reply the user has already given up on.
PRO_OPTIONS = {"timeout_in_seconds": 90, "max_retries": 0}
FAST_OPTIONS = {"timeout_in_seconds": 20, "max_retries": 0}

# Timings and IDs only, never text or audio.
log = logging.getLogger("ishaara")
log.setLevel(logging.INFO)
log.propagate = False
if not log.handlers:
    log.addHandler(logging.StreamHandler(sys.stdout))


class AppError(Exception):
    """An error the app knows how to show. `main` turns it into a response."""

    STATUSES = {
        "no_speech": 422,
        "nothing_new": 422,
        "too_long": 413,
        "rate_limited": 429,
        "upstream_failed": 502,
    }

    def __init__(self, code: str):
        self.code = code
        self.status = self.STATUSES[code]


def sarvam_key() -> str:
    key = os.environ.get("SARVAM_API_KEY")
    if not key:
        log.error(json.dumps({"event": "missing_sarvam_key"}))
        raise AppError("upstream_failed")
    return key


@lru_cache
def get_sarvam() -> AsyncSarvamAI:
    return AsyncSarvamAI(api_subscription_key=sarvam_key())


def warm_up() -> None:
    """Building the client and loading its parts takes most of a second, the first time only."""
    with suppress(AppError):
        sarvam = get_sarvam()
        # The SDK loads each of these when it is first looked at.
        _ = sarvam.speech_to_text, sarvam.chat, sarvam.text_to_speech


def log_call(name: str, started: float, **details) -> int:
    """Logs one call to Sarvam. Returns how many milliseconds it took."""
    ms = round((time.perf_counter() - started) * 1000)
    log.info(json.dumps({"call": name, "ms": ms, **details}))
    return ms


async def call_sarvam(name: str, request):
    """Awaits a Sarvam call. Returns its result, and a header that says how long it took."""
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
        raise AppError("rate_limited" if status == 429 else "upstream_failed") from None
    except httpx.HTTPError as error:
        status = type(error).__name__
        raise AppError("upstream_failed") from None
    finally:
        ms = log_call(name, started, status=status, request_id=request_id, warnings=warnings)
    return result, {"Server-Timing": f"sarvam;dur={ms}"}


async def chat(name: str, sarvam: AsyncSarvamAI, messages: list[dict[str, str]], **options) -> str:
    result, _ = await call_sarvam(
        name,
        sarvam.chat.completions(
            model=CHAT_MODEL, messages=messages, request_options=FAST_OPTIONS, **options
        ),
    )
    return (result.choices[0].message.content or "").strip() if result.choices else ""
