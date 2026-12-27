"""Test clips: questions in voices the app doesn't use, and the same clips with people talking behind."""

import array
import base64
import hashlib
import io
import math
import wave
from pathlib import Path

from evals.client import eval_sarvam

CACHE = Path(__file__).parent / ".cache"
RATE = 16_000
FAMILY_VOICES = ["priya", "rahul", "kavya", "amit"]


async def question_clip(text: str, speaker: str) -> bytes:
    """A WAV of someone asking. Kept on disk, so every run hears the same audio."""
    path = CACHE / f"{hashlib.sha256(f'{speaker}|{text}'.encode()).hexdigest()[:16]}.wav"
    if not path.exists():
        result = await eval_sarvam().text_to_speech.convert(
            text=text,
            language_code="hi-IN",
            speaker=speaker,
            model="bulbul:v3",
            speech_sample_rate=RATE,
            output_audio_codec="wav",
            request_options={"timeout_in_seconds": 60, "max_retries": 4},
        )
        CACHE.mkdir(exist_ok=True)
        path.write_bytes(base64.b64decode(result.audios[0]))
    return path.read_bytes()


def samples(clip: bytes) -> array.array:
    with wave.open(io.BytesIO(clip)) as wav:
        assert (wav.getframerate(), wav.getnchannels(), wav.getsampwidth()) == (RATE, 1, 2)
        return array.array("h", wav.readframes(wav.getnframes()))


def to_wav(data: array.array) -> bytes:
    out = io.BytesIO()
    with wave.open(out, "wb") as wav:
        wav.setnchannels(1)
        wav.setsampwidth(2)
        wav.setframerate(RATE)
        wav.writeframes(data.tobytes())
    return out.getvalue()


def loudness(data) -> float:
    return math.sqrt(sum(x * x for x in data) / max(len(data), 1)) or 1.0


def with_babble(clip: bytes, others: list[bytes], db: float) -> bytes:
    """Mixes other people talking behind the clip. `db` is how much louder the clip is."""
    voice = samples(clip)
    crowd = [0.0] * len(voice)
    for other in map(samples, others):
        for i in range(len(crowd)):
            crowd[i] += other[i % len(other)]
    scale = loudness(voice) / loudness(crowd) / 10 ** (db / 20)
    mixed = (round(v + c * scale) for v, c in zip(voice, crowd))
    return to_wav(array.array("h", (max(-32768, min(32767, x)) for x in mixed)))
