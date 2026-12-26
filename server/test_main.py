import base64
import json
from types import SimpleNamespace

import httpx
import pytest
from fastapi.testclient import TestClient
from sarvamai.core.api_error import ApiError

import main

client = TestClient(main.app)


class FakeSarvam:
    def __init__(self):
        self.calls = []
        self.error = None
        self.transcript = "पापा, खाना खा लिया?"
        self.text_to_speech = SimpleNamespace(convert=self.convert)
        self.speech_to_text = SimpleNamespace(transcribe=self.transcribe)

    async def convert(self, **kwargs):
        self.calls.append(kwargs)
        if self.error:
            raise self.error
        audio = base64.b64encode(b"mp3-bytes").decode()
        return SimpleNamespace(audios=[audio], request_id="r1", warnings=["secret warning"])

    async def transcribe(self, **kwargs):
        self.calls.append(kwargs)
        if self.error:
            raise self.error
        return SimpleNamespace(transcript=self.transcript, request_id="r2")


@pytest.fixture
def sarvam():
    fake = FakeSarvam()
    main.app.dependency_overrides[main.get_sarvam] = lambda: fake
    yield fake
    main.app.dependency_overrides.clear()


def speak(**changes):
    body = {"text": "खा लिया", "mood": "warm", "voice": "male", "model": "pro"}
    return client.post("/speak", json=body | changes)


def send_clip(data=b"clip"):
    return client.post("/transcribe", files={"audio": ("clip.m4a", data, "audio/x-m4a")})


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_speak_returns_audio(sarvam):
    response = speak()
    assert response.status_code == 200
    assert response.content == b"mp3-bytes"
    assert response.headers["content-type"] == "audio/mpeg"
    assert response.headers["server-timing"].startswith("sarvam;dur=")


@pytest.mark.parametrize(
    ("mood", "model", "expected"),
    [
        ("warm", "pro", "<happy>खा लिया"),
        ("joking", "pro", "<happy>[LAUGH] खा लिया"),
        ("tired", "pro", "[SIGH] खा लिया"),
        ("annoyed", "pro", "<angry>खा लिया"),
        (None, "pro", "खा लिया"),
        ("annoyed", "flash", "खा लिया"),
    ],
)
def test_mood_tags(sarvam, mood, model, expected):
    speak(mood=mood, model=model)
    assert sarvam.calls[0]["text"] == expected


@pytest.mark.parametrize("model", ["pro", "flash"])
def test_tags_in_the_text_are_removed(sarvam, model):
    speak(text="<lust>खा [CRY] लिया", mood=None, model=model)
    assert sarvam.calls[0]["text"] == "खा लिया"


@pytest.mark.parametrize(
    ("voice", "speaker"),
    [("male", "shubh_enhi_companion"), ("female", "roopa_hi_companion")],
)
def test_voices(sarvam, voice, speaker):
    speak(voice=voice)
    assert sarvam.calls[0]["speaker"] == speaker


def test_sdk_retries_are_off(sarvam):
    speak()
    send_clip()
    assert [c["request_options"]["max_retries"] for c in sarvam.calls] == [0, 0]


@pytest.mark.parametrize(
    ("text", "status", "code"),
    [("अ" * 501, 413, "too_long"), ("अ" * 500, 413, "too_long"), ("[LAUGH] ", 422, "no_speech")],
)
def test_bad_text_never_reaches_sarvam(sarvam, text, status, code):
    response = speak(text=text)
    assert (response.status_code, response.json()) == (status, {"error": code})
    assert sarvam.calls == []


def test_transcribe(sarvam):
    response = send_clip()
    assert response.json() == {"heard": "पापा, खाना खा लिया?"}
    assert sarvam.calls[0]["mode"] == "codemix"


def test_no_speech(sarvam):
    sarvam.transcript = "  "
    response = send_clip()
    assert (response.status_code, response.json()) == (422, {"error": "no_speech"})
    assert send_clip(b"").json() == {"error": "no_speech"}


def test_clip_too_big(sarvam):
    response = send_clip(b"x" * (main.MAX_CLIP_BYTES + 1))
    assert (response.status_code, response.json()) == (413, {"error": "too_long"})


@pytest.mark.parametrize(
    ("error", "status", "code"),
    [
        (ApiError(status_code=429, body="slow down"), 429, "rate_limited"),
        (ApiError(status_code=500, body="boom"), 502, "upstream_failed"),
        (httpx.ReadTimeout("slow"), 502, "upstream_failed"),
    ],
)
def test_sarvam_errors(sarvam, error, status, code):
    sarvam.error = error
    for response in (speak(), send_clip()):
        assert (response.status_code, response.json()) == (status, {"error": code})


def test_missing_key(monkeypatch):
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)
    main.get_sarvam.cache_clear()
    response = speak()
    assert (response.status_code, response.json()) == (502, {"error": "upstream_failed"})


def test_logs_have_no_user_text(sarvam, monkeypatch):
    lines = []
    monkeypatch.setattr(main.log, "info", lines.append)
    speak()
    send_clip()
    assert [json.loads(line)["request_id"] for line in lines] == ["r1", "r2"]
    logged = "".join(lines)
    assert "warning\"" not in logged and "secret" not in logged and "\\u0916" not in logged
