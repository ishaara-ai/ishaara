"""Compare today's upload with Sarvam's realtime connection, on the same Hindi clips.

Needs SARVAM_API_KEY. Run from server/:  uv run python scripts/time_stt.py
Add your own recordings with --clip (WAV, 16 kHz, mono, 16-bit, 25 seconds at most).
Takes about a minute. Uses real credits: 5 Flash clips, then each clip is transcribed --rounds
times both ways.

The target is a first partial within 200 ms. Part of any delay is the time it takes to say the
first word, so try --chunk-ms and --stream-type to see what can be changed.
"""

import argparse
import array
import asyncio
import base64
import io
import os
import statistics
import time
import wave
from pathlib import Path

from dotenv import load_dotenv
from sarvamai import AsyncSarvamAI
from sarvamai.types.realtime_audio_input import RealtimeAudioInput
from sarvamai.types.realtime_end import RealtimeEnd
from sarvamai.types.realtime_ping import RealtimePing
from sarvamai.types.realtime_speech_end import RealtimeSpeechEnd
from sarvamai.types.realtime_speech_start import RealtimeSpeechStart
from websockets.exceptions import ConnectionClosed

load_dotenv()

RATE = 16000
TARGET = 0.2
# About -40 dB. Anything quieter at the start of a clip is silence.
LOUD = 330
FINAL_TIMEOUT = 20

LINES = {
    "short": "खाना खा लिया?",
    "question": "आज शाम को बुआ के घर चलना है, तुम चलोगे क्या?",
    "mixed": "कल office से जल्दी आ जाना, doctor की appointment शाम पाँच बजे है।",
    "nahi": "मैंने दवाई नहीं ली, पानी भी नहीं पिया।",
    "long": (
        "पता है आज market में क्या हुआ, वो शर्मा जी मिले थे, कह रहे थे कि उनकी बेटी की शादी "
        "December में है, और हम सबको आना है, तो tickets अभी से book करनी पड़ेंगी।"
    ),
}


def read_pcm(clip: bytes) -> bytes:
    with wave.open(io.BytesIO(clip)) as wav:
        found = (wav.getframerate(), wav.getnchannels(), wav.getsampwidth())
        if found != (RATE, 1, 2):
            raise SystemExit(f"Clips must be 16 kHz, mono and 16-bit. Got {found}.")
        return wav.readframes(wav.getnframes())


def first_sound(pcm: bytes) -> float:
    """How many seconds of silence the clip starts with."""
    samples = array.array("h", pcm)
    frame = RATE // 100
    for at in range(0, len(samples), frame):
        part = samples[at : at + frame]
        if (sum(sample * sample for sample in part) / len(part)) ** 0.5 > LOUD:
            return at / RATE
    return 0


def kind(message) -> str | None:
    return message.get("event") if isinstance(message, dict) else message.event


async def make_clip(client: AsyncSarvamAI, line: str) -> bytes:
    result = await client.text_to_speech.convert(
        text=line,
        language_code="hi-IN",
        speaker="shubh_enhi_companion",
        model="bulbul:v4-flash",
        output_audio_codec="wav",
        speech_sample_rate=RATE,
    )
    return base64.b64decode(result.audios[0])


async def make_clips(client: AsyncSarvamAI) -> dict[str, bytes]:
    made = await asyncio.gather(*(make_clip(client, line) for line in LINES.values()))
    return dict(zip(LINES, made))


async def upload(client: AsyncSarvamAI, clip: bytes) -> tuple[float, str]:
    """What the app does now: send the whole phrase once it's over."""
    started = time.perf_counter()
    result = await client.speech_to_text.transcribe(
        file=("clip.wav", clip, "audio/wav"),
        model="saaras:v4",
        mode="codemix",
        language_code="hi-IN",
        request_options={"timeout_in_seconds": 20, "max_retries": 0},
    )
    return time.perf_counter() - started, result.transcript.strip()


async def round_trip(socket) -> float:
    """The network's share of the delay: there and back, with no speech to work on."""
    started = time.perf_counter()
    await socket.send_realtime_ping(RealtimePing())
    while (event := kind(message := await socket.recv())) != "pong":
        if event in ("error", "session.end"):
            raise SystemExit(f"Sarvam ended the test: {message}")
    return time.perf_counter() - started


async def stream(socket, pcm: bytes, chunk: float) -> tuple[float | None, int, float, str]:
    """Sends a phrase at the speed it was spoken.

    Returns when the first partial came (from the first sound), how many partials came, how
    long the final text took (from the end of speech), and the final text.
    """
    partials: list[float] = []

    async def final() -> tuple[float, str]:
        while True:
            message = await socket.recv()
            now = time.perf_counter()
            event = kind(message)
            if event == "transcript.partial" and message.text.strip():
                partials.append(now)
            elif event == "transcript.final":
                return now, message.text.strip()
            elif event in ("error", "session.end"):
                raise RuntimeError(f"Sarvam ended the test: {message}")

    waiting = asyncio.create_task(final())
    try:
        size = int(RATE * chunk) * 2
        started = time.perf_counter()
        await socket.send_realtime_speech_start(RealtimeSpeechStart())
        for index, at in enumerate(range(0, len(pcm), size), start=1):
            # A real mic only has a chunk once it has been spoken.
            await asyncio.sleep(max(0, started + index * chunk - time.perf_counter()))
            audio = base64.b64encode(pcm[at : at + size]).decode()
            await socket.send_realtime_audio_input(RealtimeAudioInput(audio=audio))
        ended = time.perf_counter()
        await socket.send_realtime_speech_end(RealtimeSpeechEnd())
        done, text = await asyncio.wait_for(waiting, FINAL_TIMEOUT)
    except ConnectionClosed as closed:
        # Sarvam says why just before it hangs up, so show that if it came.
        await asyncio.wait([waiting], timeout=1)
        if waiting.done() and isinstance(waiting.exception(), RuntimeError):
            raise SystemExit(str(waiting.exception())) from None
        raise SystemExit(f"The connection closed: {closed}") from None
    finally:
        waiting.cancel()
    first = partials[0] - started - first_sound(pcm) if partials else None
    return first, len(partials), done - ended, text


def report(name: str, times: list[float]) -> None:
    if times:
        print(f"{name}: middle {statistics.median(times):.2f}s, slowest {max(times):.2f}s")
    else:
        print(f"{name}: none")


async def main() -> None:
    parser = argparse.ArgumentParser()
    parser.add_argument("--clip", type=Path, action="append", default=[])
    parser.add_argument("--rounds", type=int, default=2)
    parser.add_argument("--stream-type", choices=["fast", "balanced"], default="fast")
    parser.add_argument("--chunk-ms", type=int, choices=[20, 40, 60, 100], default=40)
    options = parser.parse_args()
    client = AsyncSarvamAI(api_subscription_key=os.environ["SARVAM_API_KEY"])

    clips = await make_clips(client)
    clips |= {path.name: path.read_bytes() for path in options.clip}
    sound = {name: read_pcm(clip) for name, clip in clips.items()}

    uploads, firsts, finals, different = [], [], [], 0
    started = time.perf_counter()
    async with client.speech_to_text_realtime_streaming.connect(
        language_code="hi-IN",
        model="saaras:v4",
        stream_type=options.stream_type,
        mode="codemix",
        endpointing="manual",
        encoding="linear16",
        sample_rate=str(RATE),
    ) as socket:
        print(f"Connected in {time.perf_counter() - started:.2f}s")
        try:
            trips = [await asyncio.wait_for(round_trip(socket), 5) for _ in range(5)]
        except TimeoutError:
            trips = []
        print(f"Sending {options.chunk_ms} ms at a time, {options.stream_type}\n")
        for name, clip in clips.items():
            print(f"{name}, {len(sound[name]) / 2 / RATE:.1f}s long")
            for _ in range(options.rounds):
                took, old = await upload(client, clip)
                first, count, final, new = await stream(socket, sound[name], options.chunk_ms / 1000)
                uploads.append(took)
                finals.append(final)
                if first is not None:
                    firsts.append(first)
                shown = f"{first:.2f}s" if first is not None else "never"
                print(f"  upload {took:.2f}s | first partial {shown}, {count} in all, final {final:.2f}s")
                if old != new:
                    different += 1
                    print(f"    upload:   {old}\n    realtime: {new}")
        await socket.send_realtime_end(RealtimeEnd())

    print()
    report("Upload, after the phrase ends", uploads)
    report("Realtime final, after the phrase ends", finals)
    report("Realtime first partial, after the first sound", firsts)
    report("Network there and back", trips)
    print(f"First partial within {TARGET:.1f}s: {sum(t <= TARGET for t in firsts)} of {len(finals)}")
    print(f"Different final text: {different} of {len(finals)}")


asyncio.run(main())
