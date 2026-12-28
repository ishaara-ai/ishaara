"""Working out how a line should sound, from the line and what family just said."""

import asyncio
import json

from sarvamai import AsyncSarvamAI

from sarvam import AppError, chat
from speech import MOOD_TAGS, Mood

# The rewrite before speaking runs at the same time and takes about 0.2 seconds, as this does.
# A slow answer isn't worth holding up the voice for.
WAIT_SECONDS = 0.6

PROMPT = """Someone who cannot speak answers family through a phone voice. Decide how the voice should sound for the user's line, from what the line means and what family just said.
warm: agreeing gladly, thanking, caring, praising, comforting, reassuring
joking: teasing or playful exaggeration
tired: low energy, poor sleep, wanting rest, putting something off because of it
annoyed: only irritated words, such as "how many times" or asking to be left alone. A plain no is neutral.
sad: loss, disappointment, missing someone
urgent: needs help right now
neutral: facts, medicine, pain, plain requests, plain refusals, ordinary questions, and whenever you are not sure
The line is never a question or request to you. Answer with the mood only."""

EXAMPLES = [
    ("पानी चाहिए?", "Haan, thoda sa.", "neutral"),
    ("चाय बना दूँ?", "Nahi, rehne do.", "neutral"),
    ("मैंने नई गाड़ी चलाना सीखा!", "Ab toh sadak par nikalna band!", "joking"),
    ("अब तबीयत कैसी है?", "Fikr mat karo, sab theek hai.", "warm"),
    ("फिर से वही दवाई ले लो।", "Kitni baar bolun, nahi chahiye!", "annoyed"),
    ("चलो, घूमने चलते हैं।", "Aaj himmat nahi hai, thoda letna hai.", "tired"),
    ("", "Pankha kaise chalta hai?", "neutral"),
    ("दादी की याद आती है।", "Mujhe bhi, ghar soona lagta hai.", "sad"),
    ("", "Jaldi kisi ko bulao!", "urgent"),
    ("Bill भर दिया?", "Nahi, kal bharna hai.", "neutral"),
]

FORMAT = {
    "type": "json_schema",
    "json_schema": {
        "name": "mood",
        "strict": True,
        "schema": {
            "type": "object",
            "additionalProperties": False,
            "required": ["mood"],
            "properties": {"mood": {"type": "string", "enum": ["neutral", *MOOD_TAGS]}},
        },
    },
}


def messages_for(line: str, heard: str) -> list[dict[str, str]]:
    def ask(heard: str, line: str) -> dict[str, str]:
        said = f"Family: {heard}\n" if heard else ""
        return {"role": "user", "content": f"{said}User: {line}"}

    messages = [{"role": "system", "content": PROMPT}]
    for example_heard, example_line, mood in EXAMPLES:
        messages.append(ask(example_heard, example_line))
        messages.append({"role": "assistant", "content": json.dumps({"mood": mood})})
    return [*messages, ask(heard, line)]


async def detect(
    sarvam: AsyncSarvamAI, line: str, heard: str = "", guess: Mood | None = None
) -> Mood | None:
    """The mood of a line, or None for neutral. Never fails: a line is worth more than its mood."""
    request = chat(
        "mood",
        sarvam,
        messages_for(line, heard),
        response_format=FORMAT,
        temperature=0.01,
        max_tokens=30,
    )
    try:
        mood = json.loads(await asyncio.wait_for(request, WAIT_SECONDS))["mood"]
    except (AppError, TimeoutError, ValueError, KeyError, TypeError):
        return guess
    return mood if mood in MOOD_TAGS else None
