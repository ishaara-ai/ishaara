import pytest

from evals import checks


@pytest.mark.parametrize(
    ("text", "voice", "wrong"),
    [
        ("Main kha lunga.", "male", False),
        ("Main kha lungi.", "male", True),
        ("Main kha lunga.", "female", True),
        ("Main theek hoon.", "female", False),
        ("Main thak gaya hoon.", "female", True),
        ("Main jaa rahi hoon.", "male", True),
        ("Khana ban gaya hai.", "female", False),
    ],
)
def test_wrong_gender(text, voice, wrong):
    assert checks.wrong_gender(text, voice) is wrong


def test_genders_listener():
    assert checks.genders_listener("Tum kab aaoge?")
    assert checks.genders_listener("Kahan jaa rahi ho?")
    assert not checks.genders_listener("Tum theek ho?")


def test_negatives():
    assert checks.negatives("Nahi, abhi nahi. Mat karo!") == 3
    assert checks.negatives("नहीं, मत जाओ।") == 2
    assert checks.negatives("नाम बताओ, namak do") == 0


def test_word_errors():
    assert checks.word_errors("हाँ, खा लिया।", "हां खा लिया") == 0
    assert checks.word_errors("दर्द कम नहीं हुआ है", "दर्द कम हुआ है") == 1
    assert checks.word_errors("अच्छा खाना", "") == 2
    assert checks.word_errors("गये", "गए") == 0
    assert checks.word_errors("दादा जी, TV बंद करूँ? doctor आए", "दादाजी टी वी बंद करूं डॉक्टर आए") == 0
    assert checks.word_errors("मैंने दवाई नहीं ली", "मैंने medicine नहीं ली") == 1
