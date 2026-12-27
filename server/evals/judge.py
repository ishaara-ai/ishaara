"""A model that marks the answers. It's from another family, so Sarvam's model never marks itself.

`run.py judge` checks the judge against answers marked by hand. Look at that before trusting it.
"""

import json

from evals.client import eval_sarvam

MODELS = ["gemma4", "qwen38-27b"]

SUGGEST = """You check a phone app that helps {person} who cannot speak answer family. Someone speaks to the user, the app offers answers, and the user taps one.
Lines are in Hindi or Hinglish.

Mark each answer:
- fits: the user could sensibly say it in reply to the last thing family said. An unlikely, negative or rude answer still fits. It does NOT fit if it is about something else, or if it swaps the two people. Swaps to look for: the user asks family about the user's own body, pain, medicine or past, which only the user can know ("Where does it hurt?" when family asked about the user's pain); the user congratulates or comforts themselves for family's news; the user calls family by the user's own title.
- invented: it states a new checkable detail that nobody mentioned: a person's name, a clock time or date, a number, a medicine, a symptom, an illness, an event, a specific food or object, or a reason or excuse. These are NOT invented: yes, no, not yet, later, some other day, not sure, a feeling or preference, how strong something is, choosing or confirming something family offered or asked about, agreeing to do it, or any answer that ends in a question mark.
- label_matches: the button label gives a fair idea of what the full sentence says. False if they disagree, or if the sentence adds something important that the label hides.

Then, for each thing the user may want to say, set covered to true only if one of the answers really says it."""

COMPOSE = """You check a phone app that joins several short Hinglish lines into one reply for a person who cannot speak.
- kept: every picked line's meaning is still in the reply, and nothing is reversed. Losing or adding a "nahi" or "mat" reverses it. Merging repeated words is fine.
- added: the reply states something that is in none of the picked lines. Joining words such as par, aur, toh, isliye or bas are fine."""


def _object(**properties) -> dict:
    return {
        "type": "object",
        "additionalProperties": False,
        "required": list(properties),
        "properties": properties,
    }


TEXT, YES_NO = {"type": "string"}, {"type": "boolean"}


async def _ask(model: str, system: str, user: str, schema: dict) -> dict:
    result = await eval_sarvam().chat.completions_v2(
        model=model,
        messages=[{"role": "system", "content": system}, {"role": "user", "content": user}],
        temperature=0,
        max_tokens=3000,
        response_format={
            "type": "json_schema",
            "json_schema": {"name": "marks", "strict": True, "schema": schema},
        },
        request_options={"timeout_in_seconds": 90, "max_retries": 8},
    )
    return json.loads(result.choices[0].message.content)


def _many(count: int, item: dict) -> dict:
    return {"type": "array", "minItems": count, "maxItems": count, "items": item}


async def mark_suggestions(case: dict, answers: list[dict], model: str = MODELS[0]) -> dict:
    """Returns `answers` and `wants`, in the order they were given."""
    said = [f"{x['who'].title()}: {x['text']}" for x in case.get("history", [])]
    lines = [
        *said,
        f"Family: {case['heard']}",
        "\nAnswers offered:",
        *(f'{i}. [{a["label"]}] {a["text"]}' for i, a in enumerate(answers, 1)),
        "\nThings the user may want to say:",
        *(f"{i}. {want}" for i, want in enumerate(case["wants"], 1)),
    ]
    answer = _object(why=TEXT, fits=YES_NO, invented=YES_NO, label_matches=YES_NO)
    want = _object(why=TEXT, covered=YES_NO)
    # `why` comes first, so the judge thinks before it marks.
    schema = _object(answers=_many(len(answers), answer), wants=_many(len(case["wants"]), want))
    person = "a man" if case.get("voice", "male") == "male" else "a woman"
    marks = await _ask(model, SUGGEST.format(person=person), "\n".join(lines), schema)
    # A short list would quietly mark the wrong answers.
    if len(marks["answers"]) != len(answers) or len(marks["wants"]) != len(case["wants"]):
        raise ValueError("the judge skipped something")
    for offered, mark in zip(answers, marks["answers"]):
        # A question states nothing, but the judge sometimes marks it as a claim.
        mark["invented"] &= not offered["text"].endswith("?")
    return marks


async def mark_reply(case: dict, reply: str, model: str = MODELS[0]) -> dict:
    picks = "\n".join(f"- {pick}" for pick in case["picks"])
    user = f"Family: {case['heard']}\nPicked:\n{picks}\nReply: {reply}"
    return await _ask(model, COMPOSE, user, _object(why=TEXT, kept=YES_NO, added=YES_NO))
