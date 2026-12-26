"""Time Pro and Flash, then check whether 4 Pro requests at once succeed.

Needs SARVAM_API_KEY. Run from server/:  uv run python scripts/time_tts.py
Uses real credits: 10 Flash and 15 Pro requests. Clips go to --out to listen to.
"""

import argparse
import asyncio
import base64
import os
import statistics
import time
from pathlib import Path

from dotenv import load_dotenv
from sarvamai import AsyncSarvamAI
from sarvamai.core.api_error import ApiError

load_dotenv()

LINES = [
    "हाँ बेटा, खा लिया!",
    "बाद में खा लूँगा।",
    "अभी आराम कर रहा हूँ।",
    "तुम कब आ रहे हो?",
    "मैं ठीक हूँ, चिंता मत करो।",
    "दवाई ले ली है।",
    "थोड़ी देर में बात करते हैं।",
    "आज मन नहीं है।",
    "चाय पी ली, अब सोऊँगा।",
    "अरे वाह, बहुत बढ़िया!",
]


async def speak(client, model: str, text: str, out: Path, name: str) -> float | None:
    started = time.perf_counter()
    try:
        result = await client.text_to_speech.convert(
            text=text,
            language_code="hi-IN",
            speaker="shubh_enhi_companion",
            model=f"bulbul:v4-{model}",
            output_audio_codec="mp3",
            request_options={"timeout_in_seconds": 90, "max_retries": 0},
        )
    except ApiError as error:
        print(f"{name}: FAILED {error.status_code} after {time.perf_counter() - started:.2f}s {error.body}")
        return None
    except Exception as error:
        print(f"{name}: FAILED {type(error).__name__} after {time.perf_counter() - started:.2f}s")
        return None
    seconds = time.perf_counter() - started
    audio = base64.b64decode(result.audios[0])
    (out / f"{name}.mp3").write_bytes(audio)
    print(f"{name}: {seconds:.2f}s {len(audio)} bytes, starts {audio[:4].hex()}, warnings={result.warnings}")
    return seconds


async def one_by_one(client, model: str, out: Path) -> list[float | None]:
    tag = "<happy>" if model == "pro" else ""
    return [await speak(client, model, tag + line, out, f"{model}-{i}") for i, line in enumerate(LINES)]


def report(name: str, times: list[float | None]) -> None:
    good = [t for t in times if t is not None]
    if good:
        print(f"{name}: {len(good)}/{len(times)} ok, middle {statistics.median(good):.2f}s, slowest {max(good):.2f}s")
    else:
        print(f"{name}: 0/{len(times)} ok")


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    out = parser.parse_args().out
    out.mkdir(parents=True, exist_ok=True)
    client = AsyncSarvamAI(api_subscription_key=os.environ["SARVAM_API_KEY"])

    # One Pro and one Flash at a time: quick to run, without queueing behind ourselves.
    pro, flash = await asyncio.gather(one_by_one(client, "pro", out), one_by_one(client, "flash", out))
    burst = await asyncio.gather(
        *(speak(client, "pro", "<happy>" + line, out, f"burst-{i}") for i, line in enumerate(LINES[:4]))
    )
    print("\nMisspelled tag, to see what warnings contain:")
    await speak(client, "pro", "<hapy>" + LINES[0], out, "bad-tag")

    print()
    report("Pro", pro)
    report("Flash", flash)
    report("4 Pro at once", burst)


asyncio.run(main())
