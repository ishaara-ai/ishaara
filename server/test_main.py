import asyncio
import base64
import json
from types import SimpleNamespace
from typing import get_args

import httpx
import pytest
from fastapi.testclient import TestClient
from sarvamai.core.api_error import ApiError

import main
import moods
import replies
import speech
from sarvam import get_sarvam

client = TestClient(main.app)


class FakeSarvam:
    def __init__(self):
        self.calls = []
        self.error = None
        self.transcript = "पापा, खाना खा लिया?"
        self.text_to_speech = SimpleNamespace(convert=self.convert)
        self.speech_to_text = SimpleNamespace(transcribe=self.transcribe)
        self.chat = SimpleNamespace(completions=self.completions)
        self.chat_answers = []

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

    async def completions(self, **kwargs):
        self.calls.append(kwargs)
        if self.error:
            raise self.error
        message = SimpleNamespace(content=self.chat_answers.pop(0))
        return SimpleNamespace(choices=[SimpleNamespace(message=message)], id="r3")


@pytest.fixture
def sarvam():
    fake = FakeSarvam()
    main.app.dependency_overrides[get_sarvam] = lambda: fake
    yield fake
    main.app.dependency_overrides.clear()


def speak(**changes):
    body = {"text": "खा लिया", "mood": "warm", "voice": "male", "model": "pro"}
    return client.post("/speak", json=body | changes)


def send_clip(data=b"clip"):
    return client.post("/transcribe", files={"audio": ("clip.wav", data, "audio/wav")})


def answers(*labels):
    items = [{"label": x, "text": f"{x} full line", "tone": "warm"} for x in labels]
    return json.dumps({"suggestions": items})


def suggest(**changes):
    return client.post("/suggest", json={"heard": "चाय पियोगे?", "voice": "male"} | changes)


def compose(**changes):
    body = {"heard": "चाय पियोगे?", "voice": "male", "picks": ["Haan.", "Thodi der mein."]}
    return client.post("/compose", json=body | changes)


def labels(response):
    return [item["label"] for item in response.json()["suggestions"]]


def test_health():
    response = client.get("/health")
    assert response.status_code == 200
    assert response.json() == {"status": "ok"}


def test_browsers_may_call_it():
    asks = {"Origin": "https://example.com", "Access-Control-Request-Method": "POST"}
    before = client.options("/speak", headers=asks | {"Access-Control-Request-Headers": "content-type"})
    assert before.status_code == 200
    assert before.headers["access-control-allow-origin"] == "*"


def test_errors_are_readable_in_browsers(sarvam):
    response = client.post(
        "/transcribe", files={"audio": ("a.wav", b"", "audio/wav")}, headers={"Origin": "https://example.com"}
    )
    assert response.json() == {"error": "no_speech"}
    assert response.headers["access-control-allow-origin"] == "*"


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
        ("tired", "pro", "<sad>[SIGH] खा लिया"),
        ("annoyed", "pro", "<angry>खा लिया"),
        ("sad", "pro", "<sad>खा लिया"),
        ("urgent", "pro", "<shout>खा लिया"),
        (None, "pro", "खा लिया"),
        ("annoyed", "flash", "खा लिया"),
    ],
)
def test_mood_tags(sarvam, mood, model, expected):
    speak(mood=mood, model=model)
    assert sarvam.calls[0]["text"] == expected


@pytest.mark.parametrize(
    ("mood", "model", "pace"),
    [("tired", "flash", 0.85), ("tired", "pro", None), ("warm", "flash", None)],
)
def test_only_a_tired_flash_line_is_slower(sarvam, mood, model, pace):
    speak(mood=mood, model=model)
    assert sarvam.calls[0].get("pace") == pace


def test_auto_works_out_the_mood_from_what_was_heard(sarvam):
    sarvam.chat_answers = ['{"mood": "joking"}']
    response = speak(mood="auto", heard="मैंने खाना बनाया!")
    assert response.headers["x-mood"] == "joking"
    asked, spoken = sarvam.calls
    assert asked["messages"][-1]["content"] == "Family: मैंने खाना बनाया!\nUser: खा लिया"
    assert spoken["text"] == "<happy>[LAUGH] खा लिया"


@pytest.mark.parametrize("answer", ["{broken", "[]", "{}", ""])
def test_a_mood_that_fails_falls_back_to_the_guess(sarvam, answer):
    sarvam.chat_answers = [answer] * 2
    assert speak(mood="auto", guess="tired").headers["x-mood"] == "tired"
    assert speak(mood="auto").headers["x-mood"] == "neutral"


def test_a_slow_mood_does_not_hold_up_the_voice(sarvam, monkeypatch):
    async def slow(**_):
        await asyncio.sleep(5)

    monkeypatch.setattr(moods, "WAIT_SECONDS", 0.01)
    sarvam.chat.completions = slow
    assert speak(mood="auto", guess="warm").headers["x-mood"] == "warm"


def test_flash_uses_the_guess_without_asking(sarvam):
    response = speak(mood="auto", guess="tired", model="flash")
    assert response.headers["x-mood"] == "tired"
    assert [call.get("pace") for call in sarvam.calls] == [0.85]


def test_every_mood_has_a_tag():
    assert set(speech.MOOD_TAGS) == set(get_args(speech.Mood))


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
    get_sarvam.cache_clear()
    response = speak()
    assert (response.status_code, response.json()) == (502, {"error": "upstream_failed"})


def test_logs_have_no_user_text(sarvam, logged):
    speak()
    send_clip()
    assert [json.loads(line)["request_id"] for line in logged] == ["r1", "r2"]
    text = "".join(logged)
    assert "warning\"" not in text and "secret" not in text and "\\u0916" not in text


def test_suggest(sarvam):
    sarvam.chat_answers = [answers("Haan", "Nahi", "Baad mein", "Coffee?")]
    history = [{"who": "user", "text": "Main theek hoon."}]
    response = suggest(history=history, voice="female")
    assert response.json()["suggestions"][0] == {
        "label": "Haan",
        "text": "Haan full line",
        "tone": "warm",
    }
    assert len(sarvam.calls) == 1
    messages = sarvam.calls[0]["messages"]
    assert "karungi" in messages[0]["content"]
    question = f"User: Main theek hoon.\n\n{replies.EARLIER}\nFamily: चाय पियोगे?"
    assert messages[-1]["content"] == question


@pytest.mark.parametrize("first", ["{broken", "{}", "[]", '{"suggestions": [{"label": "Haan"}]}'])
def test_suggest_tries_again_after_bad_json(sarvam, first):
    sarvam.chat_answers = [first, answers("Haan", "Nahi", "Baad mein", "Coffee?")]
    assert len(labels(suggest())) == 4


def test_suggest_drops_repeats_and_old_labels(sarvam):
    sarvam.chat_answers = [answers("Haan", "haan!", "Nahi", "Pata nahi"), answers("Kab?", "Nahi", "Chai")]
    assert labels(suggest(avoid=["Pata nahi"])) == ["Haan", "Nahi", "Kab?", "Chai"]


def shown(*names):
    return json.loads(answers(*names))["suggestions"]


def test_more_shows_the_model_its_own_answers(sarvam):
    sarvam.chat_answers = [answers("Kab?", "Chai", "Thak gaya")]
    old = shown("Haan", "Nahi")
    # 3 new ones are enough, so it isn't asked twice.
    assert labels(suggest(avoid=old)) == ["Kab?", "Chai", "Thak gaya"]
    [call] = sarvam.calls
    question, reply, request = call["messages"][-3:]
    assert question == {"role": "user", "content": "Family: चाय पियोगे?"}
    assert (reply["role"], json.loads(reply["content"])) == ("assistant", {"suggestions": old})
    assert request == {"role": "user", "content": replies.MORE.format(heard="चाय पियोगे?")}
    schema = call["response_format"]["json_schema"]["schema"]["properties"]["suggestions"]
    assert (schema["minItems"], schema["maxItems"]) == (3, 5)


def test_more_works_with_only_labels(sarvam):
    sarvam.chat_answers = [answers("Haan", "Kab?", "Chai", "Thak gaya")]
    assert labels(suggest(avoid=["Haan", "Nahi"])) == ["Kab?", "Chai", "Thak gaya"]
    assert "Nahi" in sarvam.calls[0]["messages"][-2]["content"]


def test_more_never_repeats_a_sentence_under_a_new_label(sarvam):
    again = json.dumps({"suggestions": [{"label": "Ji", "text": "haan full line.", "tone": "warm"}]})
    sarvam.chat_answers = [again, again]
    response = suggest(avoid=shown("Haan"))
    assert (response.status_code, response.json()) == (422, {"error": "nothing_new"})


@pytest.mark.parametrize(
    ("heard", "text", "kept"),
    [
        ("आज दर्द कैसा है?", "Maine dawai le li hai.", False),
        ("आज दर्द कैसा है?", "Dawa leni hai kya?", True),
        ("दवाई ली?", "Maine dawai le li hai.", True),
    ],
)
def test_more_never_claims_a_medicine_nobody_mentioned(sarvam, heard, text, kept):
    item = {"label": "Le li", "text": text, "tone": "neutral"}
    others = json.loads(answers("Kam hai", "Zyada hai", "Pata nahi"))["suggestions"]
    sarvam.chat_answers = [json.dumps({"suggestions": [item, *others]})]
    found = labels(suggest(heard=heard, avoid=shown("Theek hai")))
    assert ("Le li" in found) is kept


def test_an_old_mention_does_not_let_a_medicine_claim_through(sarvam):
    chat = [{"who": "family", "text": "ठीक है।"}] * replies.RECENT_LINES
    history = [{"who": "family", "text": "दवाई ली?"}, *chat]
    item = {"label": "Le li", "text": "Maine dawai le li hai.", "tone": "neutral"}
    others = shown("Kam hai", "Zyada hai", "Pata nahi")
    sarvam.chat_answers = [json.dumps({"suggestions": [item, *others]})] * 2
    assert "Le li" not in labels(suggest(history=history, avoid=shown("Theek hai")))
    assert "Le li" in labels(suggest(history=history[:-1], avoid=shown("Theek hai")))


def test_suggest_sees_the_whole_talk_and_compose_only_the_end(sarvam):
    history = [{"who": "family", "text": f"line {n}."} for n in range(replies.MAX_HISTORY)]
    sarvam.chat_answers = [answers("Haan", "Nahi", "Baad mein", "Coffee?"), "Haan. Thodi der mein."]
    suggest(history=history)
    compose(history=history)
    asked, joined = (call["messages"][-1]["content"] for call in sarvam.calls)
    assert "line 0." in asked and "line 59." in asked
    assert "line 53." not in joined and "line 54." in joined
    assert suggest(history=[*history, history[0]]).status_code == 422


def test_the_first_answers_are_asked_for_as_before(sarvam):
    sarvam.chat_answers = [answers("Haan", "Nahi", "Baad mein", "Coffee?")]
    suggest()
    [call] = sarvam.calls
    assert call["messages"][-1]["content"] == "Family: चाय पियोगे?"
    schema = call["response_format"]["json_schema"]["schema"]["properties"]["suggestions"]
    assert (schema["minItems"], schema["maxItems"]) == (4, 6)


def test_suggest_gives_at_most_six(sarvam):
    sarvam.chat_answers = [answers("a", "b", "c"), answers("d", "e", "f", "g")]
    assert labels(suggest()) == ["a", "b", "c", "d", "e", "f"]


def test_suggest_fails_when_nothing_is_usable(sarvam):
    sarvam.chat_answers = ["", "nope"]
    response = suggest()
    assert (response.status_code, response.json()) == (502, {"error": "upstream_failed"})


def test_compose(sarvam):
    sarvam.chat_answers = [" Haan, par thodi der mein. "]
    assert compose().json() == {"text": "Haan, par thodi der mein."}
    assert "- Haan.\n- Thodi der mein." in sarvam.calls[0]["messages"][-1]["content"]


@pytest.mark.parametrize(
    ("picks", "joined"),
    [
        # A real one: "very tasty" became "I can't say how it is".
        (["Bahut achha bana hai.", "Thoda aur do"], "Bata nahi sakta kaisa bana hai, par thoda aur do."),
        (["Chai chahiye.", "Roti nahi chahiye"], "Chai nahi chahiye par roti chahiye."),
        (["Aaj nahi jaana.", "Dar lagta hai"], "Aaj jaana, dar lagta hai."),
        (["Aaj nahi jaana.", "Dar lagta hai"], "Aaj nahi jaana kyunki dar lagta hai."),
        (["Kuch nahi chahiye.", "Mere paas baitho"], "Kuch nahi chahiye, mere paas baitho aur."),
        (["Kha lo.", "Shor mat karo"], "Kha lo toh shor mat karo."),
        (["चाय दो।", "Cheeni mat daalna"], "Chai do par cheeni mat daalna."),
        # The same words, but a lost pause or a new question mark changes what they say.
        (["Nahi.", "Jaana hai"], "Nahi jaana hai."),
        (["Nahi, dard hai.", "Paani do"], "Nahi dard hai, paani do."),
        (["Kha liya.", "Chai do"], "Kha liya? Chai do."),
        (["Kha liya.", "Chai do"], "Kha liya, chai do?"),
    ],
)
def test_a_join_that_changes_the_words_is_not_used(sarvam, picks, joined):
    sarvam.chat_answers = [joined]
    assert compose(picks=picks).json() == {"text": f"{picks[0]} {picks[1]}."}


@pytest.mark.parametrize(
    "joined",
    [
        "Dard kam hai, neend nahi aayi.",
        "Dard kam hai par neend nahi aayi.",
        "Dard kam hai. Lekin neend nahi aayi!",
    ],
)
def test_a_join_that_keeps_the_words_is_used(sarvam, joined):
    sarvam.chat_answers = [joined]
    assert compose(picks=["Dard kam hai.", "Neend nahi aayi."]).json() == {"text": joined}


def test_compose_keeps_questions_word_for_word(sarvam):
    assert compose(picks=["Kab?", "Haan."]).json() == {"text": "Haan. Kab?"}
    assert sarvam.calls == []
    sarvam.chat_answers = ["Haan, par baad mein."]
    response = compose(picks=["Haan.", "Kab?", "Baad mein."])
    assert response.json() == {"text": "Haan, par baad mein. Kab?"}
    assert "Kab?" not in sarvam.calls[0]["messages"][-1]["content"]


def test_compose_needs_two_picks(sarvam):
    assert compose(picks=["Haan."]).status_code == 422
    assert sarvam.calls == []


def test_hinglish_is_spoken_in_devanagari(sarvam):
    sarvam.chat_answers = ["नहीं आऊँगा।"]
    assert speak(text="Nahi aaunga.").status_code == 200
    assert sarvam.calls[-1]["text"] == "<happy>नहीं आऊँगा।"


@pytest.mark.parametrize("bad", ["आऊँगा।", ""])
def test_lost_word_means_the_original_is_spoken(sarvam, bad):
    sarvam.chat_answers = [bad]
    speak(text="Nahi aaunga.")
    assert sarvam.calls[-1]["text"] == "<happy>Nahi aaunga."


def test_chat_errors_and_logs(sarvam, logged):
    sarvam.chat_answers = ["Haan, par baad mein."]
    compose()
    assert json.loads(logged[0])["request_id"] == "r3"
    assert "baad" not in "".join(logged)
    sarvam.error = ApiError(status_code=429, body="slow down")
    for response in (suggest(), compose()):
        assert (response.status_code, response.json()) == (429, {"error": "rate_limited"})
