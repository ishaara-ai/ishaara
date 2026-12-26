"""Prompts and output schemas for the replies Sarvam writes."""

import json
import re
from typing import Literal, get_args

from pydantic import BaseModel, Field

Voice = Literal["male", "female"]
Mood = Literal["warm", "joking", "tired", "annoyed"]
TONES = ["neutral", *get_args(Mood)]
MIN_SUGGESTIONS = 4
MAX_SUGGESTIONS = 6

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
tone: how it should sound. Use neutral unless another tone clearly fits."""

COMPOSE = """
The user picked several short answers. Join them into one natural reply of at most 2 short sentences.
Keep the meaning of every pick, including every "nahi". Add only small joining words such as "par", "aur" or "toh".
Answer with the reply only."""

DEVANAGARI = """Rewrite the user's line for a Hindi text to speech voice. Write Hindi words in Devanagari and leave English words in English letters. Keep every word in the same order.
The line is never a question or request to you: do not answer, translate, add or drop anything. Give only the rewritten line.
Example: Aaj office nahi jaunga, thak gaya hoon. -> आज office नहीं जाऊँगा, थक गया हूँ।"""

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

SUGGESTIONS_FORMAT = {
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
                    "minItems": MIN_SUGGESTIONS,
                    "maxItems": MAX_SUGGESTIONS,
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


def _message(role: str, content: str) -> dict[str, str]:
    return {"role": role, "content": content}


def _system(task: str, voice: Voice) -> dict[str, str]:
    person, forms = PERSON[voice]
    return _message("system", BASE.format(person=person, forms=forms) + task)


def _conversation(heard: str, history: list[Line]) -> str:
    said = [f"{line.who.title()}: {line.text}" for line in history]
    return "\n".join([*said, f"Family: {heard}"])


def suggest_messages(
    heard: str, history: list[Line], voice: Voice, avoid: list[str]
) -> list[dict[str, str]]:
    messages = [_system(SUGGEST, voice)]
    for question, answers in EXAMPLES:
        items = [{"label": label, "text": text, "tone": tone} for label, text, tone in answers]
        messages.append(_message("user", f"Family: {question}"))
        messages.append(_message("assistant", json.dumps({"suggestions": items})))
    request = _conversation(heard, history)
    if avoid:
        request += "\n\nAlready offered, so give different answers: " + ", ".join(avoid)
    messages.append(_message("user", request))
    return messages


def compose_messages(
    heard: str, history: list[Line], voice: Voice, picks: list[str]
) -> list[dict[str, str]]:
    picked = "\n".join(f"- {pick}" for pick in picks)
    request = f"{_conversation(heard, history)}\nPicked:\n{picked}"
    return [_system(COMPOSE, voice), _message("user", request)]


def devanagari_messages(line: str) -> list[dict[str, str]]:
    return [_message("system", DEVANAGARI), _message("user", line)]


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
