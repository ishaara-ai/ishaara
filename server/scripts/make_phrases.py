"""Make the clips for the one-tap phrases that are saved in the app, in both voices.

Needs SARVAM_API_KEY. Run from server/:  uv run python -m scripts.make_phrases
Uses real credits: 6 Pro requests. Overwrites app/assets/phrases.
"""

import asyncio
import base64
from pathlib import Path

from sarvam import get_sarvam
from speech import synthesize

OUT = Path(__file__).parents[2] / "app" / "assets" / "phrases"
PHRASES = {
    "haan": {"male": "हाँ।", "female": "हाँ।"},
    "nahi": {"male": "नहीं।", "female": "नहीं।"},
    "ek-minute": {"male": "एक minute, बोल रहा हूँ।", "female": "एक minute, बोल रही हूँ।"},
}


async def run() -> None:
    OUT.mkdir(parents=True, exist_ok=True)
    sarvam = get_sarvam()
    for name, lines in PHRASES.items():
        for voice, line in lines.items():
            result = await synthesize(sarvam, line, voice, "pro")
            audio = base64.b64decode(result.audios[0])
            (OUT / f"{name}-{voice}.mp3").write_bytes(audio)
            print(f"{name}-{voice}: {len(audio)} bytes")


asyncio.run(run())
