import asyncio
import json
from contextlib import asynccontextmanager
from urllib.parse import parse_qs, urlsplit

import pytest
from fastapi.testclient import TestClient
from starlette.websockets import WebSocketDisconnect

import listen
import main

client = TestClient(main.app)
SITE = {"origin": "http://localhost:3000"}


class FakeSocket:
    """Answers each `speech_start` with the next guesses, and notes everything it's sent."""

    def __init__(self):
        self.sent = []
        self.guesses = []
        self.inbox = asyncio.Queue()

    async def send(self, data):
        self.sent.append(data if isinstance(data, bytes) else json.loads(data)["event"])
        if self.sent[-1] == "speech_start" and self.guesses:
            for part, text in self.guesses.pop(0):
                event = {"event": "transcript.partial", "utterance_idx": part, "text": text}
                self.inbox.put_nowait(json.dumps(event))

    async def __aiter__(self):
        while (message := await self.inbox.get()) is not None:
            yield message


@pytest.fixture
def sarvam(monkeypatch):
    fake = FakeSocket()

    @asynccontextmanager
    async def connect(key):
        assert key == "test-key"
        yield fake

    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    monkeypatch.delenv("LISTEN_ORIGINS", raising=False)
    monkeypatch.setattr(listen, "open_sarvam", connect)
    return fake


def test_words_come_back_while_audio_goes_out(sarvam):
    sarvam.guesses = [[(0, "खाना"), (0, "खाना खा लिया")]]
    with client.websocket_connect("/listen", headers=SITE) as browser:
        browser.send_text("start")
        browser.send_bytes(b"\0" * 3200)
        browser.send_text("stop")
        assert browser.receive_json() == {"phrase": 1, "text": "खाना"}
        assert browser.receive_json() == {"phrase": 1, "text": "खाना खा लिया"}
    assert sarvam.sent[:3] == ["speech_start", b"\0" * 3200, "speech_end"]


def test_late_words_never_land_in_the_next_phrase(sarvam):
    sarvam.guesses = [[(0, "खाना")], [(0, "खाना खा लिया"), (1, "चाय")]]
    with client.websocket_connect("/listen", headers=SITE) as browser:
        browser.send_text("start")
        assert browser.receive_json() == {"phrase": 1, "text": "खाना"}
        browser.send_text("start")
        assert browser.receive_json() == {"phrase": 2, "text": "चाय"}


def test_live_words_can_be_in_any_language():
    asked = parse_qs(urlsplit(listen.SARVAM_URL).query)
    assert asked["language_code"] == ["auto"]


def test_a_long_phrase_in_parts_reads_as_one():
    live = listen.LiveText()
    live.start()
    live.add(0, "आज सुबह")
    assert live.add(1, "बाज़ार गई") == {"phrase": 1, "text": "आज सुबह बाज़ार गई"}


def test_a_bump_without_words_does_not_hide_the_next_phrase():
    live = listen.LiveText()
    live.start()
    live.start()
    assert live.add(0, "चाय") == {"phrase": 2, "text": "चाय"}


@pytest.mark.parametrize("headers", [{}, {"origin": "https://example.com"}])
def test_other_sites_are_turned_away(sarvam, headers):
    with pytest.raises(WebSocketDisconnect) as refused:
        with client.websocket_connect("/listen", headers=headers):
            pass
    assert refused.value.code == 1008


def closing_code(browser):
    with pytest.raises(WebSocketDisconnect) as closed:
        browser.receive_json()
    return closed.value.code


def test_too_much_audio_at_once_ends_it(sarvam):
    with client.websocket_connect("/listen", headers=SITE) as browser:
        browser.send_bytes(b"\0" * (listen.MAX_AUDIO_BYTES + 1))
        assert closing_code(browser) == 1009
    assert sarvam.sent == []


def test_the_browser_is_told_when_sarvam_hangs_up(sarvam):
    sarvam.inbox.put_nowait(None)
    with client.websocket_connect("/listen", headers=SITE) as browser:
        assert closing_code(browser) == 1011


def test_the_browser_is_told_when_sarvam_cannot_be_reached(monkeypatch):
    def refuse(key):
        raise OSError

    monkeypatch.setenv("SARVAM_API_KEY", "test-key")
    monkeypatch.setattr(listen, "open_sarvam", refuse)
    with client.websocket_connect("/listen", headers=SITE) as browser:
        assert closing_code(browser) == 1011


def test_the_browser_is_told_when_the_key_is_missing(monkeypatch):
    monkeypatch.delenv("SARVAM_API_KEY", raising=False)
    with client.websocket_connect("/listen", headers=SITE) as browser:
        assert closing_code(browser) == 1011


def test_words_are_never_logged(sarvam, logged):
    sarvam.guesses = [[(0, "खाना")]]
    with client.websocket_connect("/listen", headers=SITE) as browser:
        browser.send_text("start")
        browser.receive_json()
    # JSON writes Hindi letters as codes, so look for those too.
    assert [json.loads(line)["call"] for line in logged] == ["listen"]
    assert "खाना" not in logged[0] and "\\u0916" not in logged[0]
