"""Checks on text that need no model, so they always give the same answer."""

import re
import unicodedata

NEGATIVE = re.compile(r"\b(nahi|nahin|nai|mat|na)\b|(?<!\S)(नहीं|नही|मत|ना|न)(?!\S)", re.I)

# First-person verbs. "main ja raha hoon" is a man, "main ja rahi hoon" a woman.
HOON = r"(?: hua| hui)? (?:hoon|hun|hu)\b"
SAYS_MAN = re.compile(rf"\b\w+(?:unga|oonga)\b|\b(?:\w+ta|raha|gaya|chuka|thaka){HOON}", re.I)
SAYS_WOMAN = re.compile(rf"\b\w+(?:ungi|oongi)\b|\b(?:\w+ti|rahi|gayi|gai|chuki|thaki){HOON}", re.I)
# Words that only fit if we know whether the listener is a man or a woman.
LISTENER = re.compile(r"\b\w+(?:ogi|oge)\b|\b(?:\w+t[ie]|rah[ie]|gay[ie]) ho\b", re.I)


def wrong_gender(text: str, voice: str) -> bool:
    return bool((SAYS_WOMAN if voice == "male" else SAYS_MAN).search(text))


def genders_listener(text: str) -> bool:
    return bool(LISTENER.search(text))


def negatives(text: str) -> int:
    return len(NEGATIVE.findall(" ".join(words(text))))


def new_digits(text: str, known: str) -> bool:
    return bool(set(re.findall(r"\d+", text)) - set(re.findall(r"\d+", known)))


# The same sound written two ways: English words in either script, and numbers.
SAME = {
    "डॉक्टर": "doctor",
    "लाइट": "light",
    "गुड": "good",
    "नाइट": "night",
    "रिमोट": "remote",
    "बैटरी": "battery",
    "टेंशन": "tension",
    "कॉफी": "coffee",
    "एलर्जी": "allergy",
    "ऑफिस": "office",
    "डेट": "date",
    "लेट": "late",
    "ब्लड": "blood",
    "टेस्ट": "test",
    "चेकअप": "checkup",
    "प्रमोशन": "promotion",
    "पासवर्ड": "password",
    "बोर": "bore",
    "जूस": "juice",
    "दादाजी": "दादा जी",
    "टी वी": "tv",
    "ना": "न",
    "1": "एक",
    "10": "दस",
}


def _plain(text: str) -> str:
    text = unicodedata.normalize("NFD", text.lower())
    text = text.replace("\u093c", "").replace("\u0901", "\u0902")  # nukta, chandrabindu
    text = text.replace("ये", "ए").replace("यी", "ई")
    # A letter, mark or number stays. Hyphens and everything else become spaces.
    kept = "".join(c if unicodedata.category(c)[0] in "LMN" else " " for c in text)
    return " ".join(kept.split())


def words(text: str) -> list[str]:
    """Words without the differences nobody can hear: case, punctuation and spelling variants."""
    line = f" {_plain(text)} "
    for one, other in SAME.items():
        line = line.replace(f" {_plain(one)} ", f" {_plain(other)} ")
    return line.split()


def word_errors(want: str, got: str) -> int:
    """How many words must change to turn one line into the other."""
    a, b = words(want), words(got)
    row = list(range(len(b) + 1))
    for i, x in enumerate(a, 1):
        last, row[0] = row[0], i
        for j, y in enumerate(b, 1):
            last, row[j] = row[j], min(row[j] + 1, row[j - 1] + 1, last + (x != y))
    return row[-1]
