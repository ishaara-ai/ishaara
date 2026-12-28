"""The replies Sarvam writes: suggested answers, and several picks joined into one."""

import json
import re
from typing import Literal, get_args

from pydantic import BaseModel, Field
from sarvamai import AsyncSarvamAI

from sarvam import AppError, chat
from speech import Voice

# A first guess at the mood. `moods.py` decides once the sentence is final.
Tone = Literal["neutral", "warm", "joking", "tired", "annoyed"]
TONES = list(get_args(Tone))
# About 2,000 tokens in a usual talk, out of the 32,000 the model takes.
MAX_HISTORY = 60
# What counts as still being talked about.
RECENT_LINES = 6
MIN_SUGGESTIONS = 4
MAX_SUGGESTIONS = 6
# More asks for fewer. Most questions have only so many answers, and padding brings made-up facts.
MIN_MORE = 3
MAX_MORE = 5

PERSON = {
    "male": ("a man", '"karunga" and "raha hoon"'),
    "female": ("a woman", '"karungi" and "rahi hoon"'),
}

BASE = """You help {person} who cannot speak talk with family. Someone near them speaks. The phone says the user's answer out loud.
"Family" lines are what the user heard. "User" lines are what the user answered.
If family says a word like Papa, Mummy or Dada at the start, they are calling the user that. The user is that person, so never call family by that word.
Write only in Hinglish: Hindi words in English letters, as in a chat message. Never use Devanagari.
The user speaks as "main" or "mujhe", with verb forms such as {forms}.
Never add a fact nobody mentioned: no names, times, places, symptoms, medicines or reasons.
If family asks for a detail such as a time, an amount or a medicine, offer answers that don't state one.
Avoid words that show whether the other person is a man or a woman."""

SUGGEST = """
Give 4 to 6 answers the user might want to give to the last thing family said. Cover clearly different choices: yes, no, not sure, a short question back, and each option family offered.
If family only told the user something, offer reactions and short questions about it.
label: 1 or 2 words for a button. It must say what the answer means.
text: the label as one full, natural sentence of 3 to 10 words. It says what the label says and nothing more: no extra reason, excuse or plan.
tone: how the user would say that answer to family. Choose it from what the answer means:
warm for agreeing gladly, thanking, caring, praising or comforting
joking for teasing or a playful answer
tired for pain, poor sleep, low energy or wanting rest
annoyed for firmly refusing something family keeps pushing
neutral for plain facts, questions that only ask for information, and anything about medicines, tests or a doctor."""

COMPOSE = """
The user picked several short answers. Join them into one natural reply of at most 2 short sentences.
Keep every word of every pick, in the same order. Between picks you may add "par" or "aur". Add no other word, not even "toh", "main" or "mujhe".
Answer with the reply only."""

# Comes between the talk so far and the line to answer. Without it, some answers go back to old topics.
EARLIER = """The lines above were said earlier, oldest first. Answer only the line below.
If an earlier line says what it is about, use that: offer each choice family gave, and what the user said they like, want or feel.
Do not bring up any other earlier topic."""

# Repeats what family said, or the model sometimes answers one of the examples instead.
MORE = """Family: {heard}
The user wants to say something else to this. Give 3 to 5 other answers.
Each must mean something different from the answers you just gave, not the same thing in other words.
The rules still hold. Above all, never add a fact nobody mentioned, such as a medicine, a symptom or a place."""

# None of these use a verb form that would differ between a man and a woman.
EXAMPLES = [
    (
        "मम्मी, bazaar चलोगी क्या?",
        [
            ("Haan chalo", "Haan, chalo chalte hain.", "warm"),
            ("Aaj nahi", "Aaj nahi, phir kabhi.", "neutral"),
            ("Thodi der", "Thodi der mein chalte hain.", "neutral"),
            ("Kya lena?", "Bazaar se kya lena hai?", "neutral"),
            ("Pata nahi", "Abhi pakka nahi pata.", "neutral"),
        ],
    ),
    (
        "नींद ठीक से आई?",
        [
            ("Achhi aayi", "Haan, neend achhi aayi.", "warm"),
            ("Nahi aayi", "Nahi, neend theek se nahi aayi.", "tired"),
            ("Thodi thodi", "Thodi thodi neend aayi.", "neutral"),
            ("Aur tumhe?", "Aur tumhe neend kaisi aayi?", "warm"),
        ],
    ),
    (
        "मेरा exam अच्छा गया।",
        [
            ("Bahut badhiya", "Arre wah, bahut badhiya!", "warm"),
            ("Khushi hui", "Sunkar bahut khushi hui.", "warm"),
            ("Mushkil tha?", "Paper mushkil tha kya?", "neutral"),
            ("Agla kab?", "Agla exam kab hai?", "neutral"),
        ],
    ),
]

# All a joined reply may add between picks. "Kyunki" or "toh" would say one thing causes another.
# Without one there must be a pause: "Nahi. Jaana hai." and "Nahi jaana hai." mean the opposite.
BETWEEN_PICKS = r"(?:[.,!।]+\s+(?:(?:par|lekin|aur)\s+)?|\s+(?:par|lekin|aur)\s+)"
MEDICINE = re.compile(
    r"\b(?:dawa|dava|goli|tablet|medicine|injection|syrup)|दवा|गोली|टैबलेट|इंजेक्शन", re.I
)


def suggestions_format(fewest: int, most: int) -> dict:
    return {
        "type": "json_schema",
        "json_schema": {
            "name": "suggestions",
            "strict": True,
            "schema": {
                "type": "object",
                "additionalProperties": False,
                "required": ["suggestions"],
                "properties": {
                    "suggestions": {
                        "type": "array",
                        "minItems": fewest,
                        "maxItems": most,
                        "items": {
                            "type": "object",
                            "additionalProperties": False,
                            "required": ["label", "text", "tone"],
                            # The patterns keep labels to 2 words and Devanagari off the buttons.
                            "properties": {
                                "label": {
                                    "type": "string",
                                    "pattern": "^[A-Za-z0-9'-]+( [A-Za-z0-9'-]+)?[?]?$",
                                },
                                "text": {"type": "string", "pattern": "^[A-Za-z0-9 ,.?!'-]+$"},
                                "tone": {"type": "string", "enum": TONES},
                            },
                        },
                    }
                },
            },
        },
    }


class Line(BaseModel):
    who: Literal["family", "user"]
    text: str = Field(max_length=2000)


class Suggestion(BaseModel):
    label: str = Field(max_length=500)
    text: str = Field(max_length=500)
    tone: Tone


def _message(role: str, content: str) -> dict[str, str]:
    return {"role": role, "content": content}


def _system(task: str, voice: Voice) -> dict[str, str]:
    person, forms = PERSON[voice]
    return _message("system", BASE.format(person=person, forms=forms) + task)


def _conversation(lines: list[Line]) -> str:
    return "\n".join(f"{line.who.title()}: {line.text}" for line in lines)


def _recent(heard: str, history: list[Line]) -> str:
    return _conversation([*history[-RECENT_LINES:], Line(who="family", text=heard)])


def suggest_messages(
    heard: str, history: list[Line], voice: Voice, shown: list[Suggestion]
) -> list[dict[str, str]]:
    messages = [_system(SUGGEST, voice)]
    for question, answers in EXAMPLES:
        items = [{"label": label, "text": text, "tone": tone} for label, text, tone in answers]
        messages.append(_message("user", f"Family: {question}"))
        messages.append(_message("assistant", json.dumps({"suggestions": items})))
    said = [_conversation(history), "", EARLIER] if history else []
    messages.append(_message("user", "\n".join([*said, f"Family: {heard}"])))
    if shown:
        # Given as the model's own last reply. When they were only listed, it repeated them all.
        items = [answer.model_dump() for answer in shown]
        messages.append(_message("assistant", json.dumps({"suggestions": items})))
        messages.append(_message("user", MORE.format(heard=heard)))
    return messages


def compose_messages(
    heard: str, history: list[Line], voice: Voice, picks: list[str]
) -> list[dict[str, str]]:
    picked = "\n".join(f"- {pick}" for pick in picks)
    # Joining changes no words, so the whole talk would only slow it down.
    request = f"{_recent(heard, history)}\nPicked:\n{picked}"
    return [_system(COMPOSE, voice), _message("user", request)]


def parse_suggestions(content: str) -> list[dict[str, str]]:
    """Returns the usable suggestions. The model occasionally sends broken JSON."""
    try:
        items = json.loads(content)["suggestions"]
        return [
            {"label": item["label"].strip(), "text": item["text"].strip(), "tone": item["tone"]}
            for item in items
            if item["label"].strip() and item["text"].strip() and item["tone"] in TONES
        ]
    except (ValueError, KeyError, TypeError, AttributeError):
        return []


def key(text: str) -> str:
    """For spotting the same label or sentence written slightly differently."""
    return re.sub(r"[^a-z0-9]+", " ", text.lower()).strip()


def only_joins(joined: str, picks: list[str]) -> bool:
    """Whether a reply says every pick as written, with only a pause or a joining word in between."""
    said = [re.escape(pick.strip().rstrip(".,!।")) for pick in picks]
    return bool(re.fullmatch(BETWEEN_PICKS.join(said) + r"[.!।]*", joined.strip(), re.I))


def as_picked(picks: list[str]) -> str:
    return " ".join(pick if pick[-1] in ".!?।" else f"{pick}." for pick in map(str.strip, picks) if pick)


def claims_medicine(text: str, said: str) -> bool:
    """Whether an answer states something about medicine that isn't in what was `said`."""
    return bool(MEDICINE.search(text)) and not text.endswith("?") and not MEDICINE.search(said)


async def suggest(
    sarvam: AsyncSarvamAI,
    heard: str,
    history: list[Line],
    voice: Voice,
    avoid: list[Suggestion | str],
) -> list[dict[str, str]]:
    # The Android app sends only labels.
    shown = [
        Suggestion(label=item, text=item, tone="neutral") if isinstance(item, str) else item
        for item in avoid
    ]
    fewest, most = (MIN_MORE, MAX_MORE) if shown else (MIN_SUGGESTIONS, MAX_SUGGESTIONS)
    messages = suggest_messages(heard, history, voice, shown)
    answer_format = suggestions_format(fewest, most)
    found: list[dict[str, str]] = []
    seen = {key(text) for answer in shown for text in (answer.label, answer.text)}
    # A medicine from much earlier in the talk doesn't make a new claim about one safe.
    recent = _recent(heard, history)
    # The second try covers broken JSON and repeated answers.
    for _ in range(2):
        content = await chat(
            "suggest", sarvam, messages, response_format=answer_format, max_tokens=700
        )
        for item in parse_suggestions(content):
            # Running out of ideas, it sometimes says the user took a medicine.
            if shown and claims_medicine(item["text"], recent):
                continue
            keys = {key(item["label"]), key(item["text"])}
            if not keys & seen:
                seen |= keys
                found.append(item)
        if len(found) >= fewest:
            break
    if not found:
        raise AppError("nothing_new" if shown else "upstream_failed")
    return found[:most]


async def compose(
    sarvam: AsyncSarvamAI, heard: str, history: list[Line], voice: Voice, picks: list[str]
) -> str:
    # Questions are added word for word. Joined into a statement they read badly.
    questions = [pick for pick in picks if pick.strip().endswith("?")]
    statements = [pick for pick in picks if pick not in questions]
    if len(statements) > 1:
        messages = compose_messages(heard, history, voice, statements)
        joined = await chat("compose", sarvam, messages, temperature=0.2, max_tokens=300)
        if not joined:
            raise AppError("upstream_failed")
        # The model once turned "very tasty" into "I can't say how it is". Said one after another,
        # the picks are less smooth but always true.
        statements = [joined if only_joins(joined, statements) else as_picked(statements)]
    return " ".join(statements + questions)
