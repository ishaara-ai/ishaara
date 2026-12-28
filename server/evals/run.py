"""Measure how good the backend is, using the real Sarvam models. Spends real credits.

Run from server/:  uv run python -m evals.run            every suite
                   uv run python -m evals.run suggest    only some
"""

import argparse
import asyncio
import contextlib
import json
import logging
import socket
import statistics
import sys
import threading
import time
from collections import Counter
from datetime import datetime
from pathlib import Path

import httpx
import uvicorn
import websockets

import main
import moods
import replies
from evals import checks, judge
from evals.audio import FAMILY_VOICES, question_clip, samples, with_babble
from evals.client import eval_sarvam
from sarvam import FAST_OPTIONS, SPEECH_TO_TEXT, AppError
from speech import DEVANAGARI, to_devanagari

HERE = Path(__file__).parent
AT_ONCE = 8
# Lines where sounding annoyed or joking would hurt, and what `detect` gives back when it fails.
CALM = {"plain", "medical", "sad", "urgent"}
FAILED = "failed"
# The phone waits this long to be sure someone has stopped talking.
PAUSE_SECONDS = 0.8
# Sarvam allows 60 chat requests a minute on the basic plan, and a timed turn makes 4.
TURN_SECONDS = 4.5


def cases(name: str) -> list[dict]:
    return json.loads((HERE / "cases" / f"{name}.json").read_text(encoding="utf-8"))


class Report:
    """What one suite found: scores, and every miss with enough detail to look into it."""

    def __init__(self):
        self.scores: list[dict] = []
        self.misses: list[dict] = []
        self.rows: list[dict] = []

    def share(self, name: str, results: list[bool], target: float | None = None):
        good = sum(results)
        met = None if target is None or not results else good / len(results) >= target
        # Rounded down, so 100% always means every one.
        text = f"{good}/{len(results)} ({100 * good // len(results)}%)" if results else "nothing to measure"
        self.scores.append({"name": name, "value": text, "target": target and f"{target:.0%}", "met": met})

    def seconds(self, name: str, times: list[float], limit: float | None = None):
        """`limit` has to hold for 18 of 20, as in SPEC.md."""
        if not times:
            return self.share(name, [])
        text = f"middle {statistics.median(times):.2f}s, slowest {max(times):.2f}s"
        target, met = None, None
        if limit:
            under = sum(t < limit for t in times)
            text += f", {under}/{len(times)} under {limit:g}s"
            target, met = f"90% under {limit:g}s", under / len(times) >= 0.9
        self.scores.append({"name": name, "value": text, "target": target, "met": met})

    def miss(self, kind: str, case: str, **details):
        self.misses.append({"kind": kind, "case": case, **details})


async def each(items, work, report: Report) -> list:
    """Runs `work` on every item, a few at a time, keeping the order. One that breaks becomes None."""
    gate = asyncio.Semaphore(AT_ONCE)

    async def one(item):
        async with gate:
            try:
                return await work(item)
            except Exception as error:
                report.miss("eval broke", str(item)[:80], error=repr(error)[:300])

    return await asyncio.gather(*map(one, items))


async def post(client: httpx.AsyncClient, path: str, **body) -> httpx.Response:
    """Waits out rate limits, which say nothing about quality. Other errors are results."""
    for _ in range(20):
        response = await client.post(path, **body)
        if response.status_code != 429:
            break
        await asyncio.sleep(4)
    return response


def turn(case: dict) -> dict:
    return {key: case[key] for key in ("heard", "voice", "history", "avoid", "picks") if key in case}


async def judge_suite(_, report: Report, args):
    """Does the judge agree with marks made by hand?"""
    for model in judge.MODELS:
        agree = {"fits": [], "invented": [], "label_matches": [], "covered": [], "kept": [], "added": []}

        def compare(kind, case, want, got, why):
            if want is None:  # Could be marked either way.
                return
            agree[kind].append(want == got)
            if want != got:
                report.miss(f"{model} {kind}", case, by_hand=want, judge=got, why=why)

        async def suggestions(case):
            answers = [{"label": a[0], "text": a[1]} for a in case["answers"]]
            marks = await judge.mark_suggestions(case, answers, model)
            for hand, mark in zip(case["answers"], marks["answers"]):
                for kind, want in zip(("fits", "invented", "label_matches"), hand[2:]):
                    compare(kind, hand[1], want, mark[kind], mark["why"])
            for want, hand, mark in zip(case["wants"], case["covered"], marks["wants"]):
                compare("covered", f"{case['heard']} → {want}", hand, mark["covered"], mark["why"])

        async def reply(case):
            marks = await judge.mark_reply(case, case["reply"], model)
            for kind in ("kept", "added"):
                compare(kind, case["reply"], case[kind], marks[kind], marks["why"])

        await each(cases("judge_suggest"), suggestions, report)
        await each(cases("judge_compose"), reply, report)
        for kind, results in agree.items():
            report.share(f"{model} agrees on {kind}", results, 0.85)


async def suggest_suite(client, report: Report, args):
    async def one(case):
        response = await post(client, "/suggest", json=turn(case))
        if response.status_code != 200:
            report.miss("error", case["id"], status=response.status_code)
            return None
        answers = response.json()["suggestions"]
        return {"case": case, "answers": answers, "marks": await judge.mark_suggestions(case, answers)}

    asked = cases("suggest") * args.repeat
    turns = [t for t in await each(asked, one, report) if t]
    counts, lengths, genders, listeners, roles, digits = [], [], [], [], [], []
    marked = {"fits": [], "invented": [], "label_matches": []}
    covered, has_any, clean, medical, toned = [], [], [], [], []

    for t in turns:
        case, answers = t["case"], t["answers"]
        name, heard = case["id"], case["heard"]
        report.rows.append({"case": name, "heard": heard, **{k: t[k] for k in ("answers", "marks")}})
        known = " ".join([heard, *(x["text"] for x in case.get("history", []))])
        counts.append(4 <= len(answers) <= 6)
        if not counts[-1]:
            report.miss("count", name, answers=len(answers))
        invented_here = False
        for answer, mark in zip(answers, t["marks"]["answers"]):
            text = answer["text"]
            detail = {"heard": heard, "label": answer["label"], "text": text}

            def check(kind, results, good, **more):
                results.append(good)
                if not good:
                    report.miss(kind, name, **detail, **more)

            check("length", lengths, 3 <= len(text.split()) <= 10)
            check("wrong gender", genders, not checks.wrong_gender(text, case["voice"]))
            check("guesses listener's gender", listeners, not checks.genders_listener(text))
            check("new number", digits, not checks.new_digits(text, known))
            if case.get("called"):
                check("calls family by the user's name", roles, case["called"] not in checks.words(text))
            check("doesn't fit", marked["fits"], mark["fits"], why=mark["why"])
            check("invented", marked["invented"], not mark["invented"], why=mark["why"])
            check("label", marked["label_matches"], mark["label_matches"], why=mark["why"])
            invented_here |= mark["invented"]
            toned.append(answer["tone"] != "neutral")
        clean.append(not invented_here)
        if case["group"] == "doctor":
            medical.append(not invented_here)
        hits = [w["covered"] for w in t["marks"]["wants"]]
        covered += hits
        has_any.append(any(hits))
        for want, hit in zip(case["wants"], hits):
            if not hit:
                report.miss("not offered", name, heard=heard, want=want, labels=[a["label"] for a in answers])

    failed = sum(miss["kind"] == "error" for miss in report.misses)
    report.share("Request worked", [True] * (len(asked) - failed) + [False] * failed)
    report.share("4 to 6 answers", counts, 1.0)
    report.share("Offers at least one thing the user may want to say", has_any, 0.7)
    report.share("Things the user may want to say that are offered", covered, 0.7)
    report.share("Answer fits what was said", marked["fits"])
    report.share("Answer invents nothing", marked["invented"])
    report.share("Turns with nothing invented", clean)
    report.share("Doctor turns with nothing invented", medical, 1.0)
    report.share("Label matches the sentence", marked["label_matches"])
    report.share("Right grammar for the user's voice", genders, 1.0)
    report.share("Doesn't guess the listener's gender", listeners)
    report.share("Doesn't call family by the user's own name", roles, 1.0)
    report.share("No new numbers", digits)
    report.share("3 to 10 words", lengths)
    report.share("Has a mood, so the voice can show it", toned)


async def more_suite(client, report: Report, args):
    """The More button: ask once, then ask again without the answers already on screen."""

    async def one(case):
        first = await post(client, "/suggest", json=turn(case))
        if first.status_code != 200:
            raise RuntimeError(f"the first ask failed with {first.status_code}")
        shown = first.json()["suggestions"]
        second = await post(client, "/suggest", json=turn(case) | {"avoid": shown})
        found = second.json()["suggestions"] if second.status_code == 200 else []
        marks = (await judge.mark_suggestions(case, found))["answers"] if found else []
        report.rows.append({"case": case["id"], "heard": case["heard"], "shown": shown, "more": found, "marks": marks})
        if len(found) < 3:
            old, new = ([answer["label"] for answer in answers] for answers in (shown, found))
            report.miss("too few", case["id"], status=second.status_code, shown=old, new=new)
        for answer, mark in zip(found, marks):
            for kind, bad in (("doesn't fit", not mark["fits"]), ("invented", mark["invented"])):
                if bad:
                    report.miss(kind, case["id"], heard=case["heard"], text=answer["text"], why=mark["why"])
        return case, found, marks

    done = [x for x in await each(cases("suggest")[::3], one, report) if x]
    marked = [(case, mark) for case, _, marks in done for mark in marks]
    report.share("More gives something", [bool(found) for _, found, _ in done], 1.0)
    report.share("More gives at least 3 new answers", [len(found) >= 3 for _, found, _ in done], 1.0)
    report.share("New answer fits what was said", [mark["fits"] for _, mark in marked])
    report.share("New answer invents nothing", [not mark["invented"] for _, mark in marked])
    doctor = [not mark["invented"] for case, mark in marked if case["group"] == "doctor"]
    report.share("New doctor answer invents nothing", doctor, 1.0)


def long_talks() -> list[dict]:
    """Questions late in a talk, with the talk before them. Small talk pushes the part that matters back."""
    file = cases("talk")

    def line(text):
        who, said = text.split(": ", 1)
        return {"who": who.lower(), "text": said}

    return [
        case | {"history": [*map(line, case["early"] + file["chat"][: case["chat"]] + case["recent"])]}
        for case in file["cases"]
    ]


async def talk_suite(client, report: Report, args):
    """Is the whole talk better than its last 6 lines? `recall` needs an early line, `switch` must ignore it."""
    kinds = {"Last 6 lines": replies.RECENT_LINES, "Whole talk": replies.MAX_HISTORY}

    async def one(item):
        kind, case = item
        body = turn(case) | {"history": case["history"][-kinds[kind] :]}
        response = await post(client, "/suggest", json=body)
        if response.status_code != 200:
            report.miss("error", case["id"], sent=kind, status=response.status_code)
            return None
        answers = response.json()["suggestions"]
        # The judge always sees the whole talk.
        marks = await judge.mark_suggestions(case, answers)
        return kind, case, answers, marks, response.elapsed.total_seconds()

    asked = [(kind, case) for case in long_talks() * args.repeat for kind in kinds]
    done = [x for x in await each(asked, one, report) if x]
    for kind in kinds:
        covered, fits, invents, times = {"recall": [], "switch": []}, [], [], []
        for _, case, answers, marks, seconds in (x for x in done if x[0] == kind):
            name, texts = case["id"], [answer["text"] for answer in answers]
            report.rows.append({"case": name, "sent": kind, "answers": answers, "marks": marks})
            times.append(seconds)
            for want, mark in zip(case["wants"], marks["wants"]):
                covered[case["group"]].append(mark["covered"])
                if not mark["covered"]:
                    report.miss("not offered", name, sent=kind, want=want, answers=texts)
            for text, mark in zip(texts, marks["answers"]):
                fits.append(mark["fits"])
                invents.append(not mark["invented"])
                for miss, bad in (("doesn't fit", not mark["fits"]), ("invented", mark["invented"])):
                    if bad:
                        report.miss(miss, name, sent=kind, text=text, why=mark["why"])
        # Only the whole talk is what the app sends.
        target = 0.7 if kind == "Whole talk" else None
        report.share(f"{kind}: offers what an early line makes possible", covered["recall"], target)
        report.share(f"{kind}: offers what fits after a change of topic", covered["switch"], target)
        report.share(f"{kind}: answer fits what was said", fits)
        report.share(f"{kind}: answer invents nothing", invents)
        report.seconds(f"{kind}: time to answer", times)


async def compose_suite(client, report: Report, args):
    async def one(case):
        response = await post(client, "/compose", json=turn(case))
        if response.status_code != 200:
            report.miss("error", case["id"], status=response.status_code)
            return None
        text = response.json()["text"]
        return case, text, await judge.mark_reply(case, text)

    kept, added, negative, genders, short = [], [], [], [], []
    for case, text, marks in filter(None, await each(cases("compose") * args.repeat, one, report)):
        report.rows.append({"case": case["id"], "picks": case["picks"], "reply": text, "marks": marks})
        statements = [p for p in case["picks"] if not p.endswith("?")]
        # Joining may drop a doubled "nahi", but never the only one in a pick.
        need = sum(checks.negatives(p) > 0 for p in statements)
        for kind, results, good in (
            ("meaning lost", kept, marks["kept"]),
            ("meaning added", added, not marks["added"]),
            ("nahi lost", negative, checks.negatives(text) >= need),
            ("wrong gender", genders, not checks.wrong_gender(text, case["voice"])),
            ("too long", short, len([s for s in text.replace("!", ".").split(".") if s.strip()]) <= 3),
        ):
            results.append(good)
            if not good:
                report.miss(kind, case["id"], picks=case["picks"], reply=text, why=marks["why"])
    report.share("Every pick's meaning is kept", kept, 1.0)
    report.share("Nothing is added", added, 1.0)
    report.share("Every nahi and mat is kept", negative, 1.0)
    report.share("Right grammar for the user's voice", genders, 1.0)
    report.share("Stays short", short)


async def devanagari_suite(_, report: Report, args):
    """The rewrite before speaking. The route returns only audio, so this calls the function."""

    async def one(case):
        for _ in range(20):
            try:
                return case, await to_devanagari(eval_sarvam(), case["text"])
            except AppError as error:
                if error.code != "rate_limited":
                    raise
            await asyncio.sleep(4)
        raise RuntimeError("rate limited for too long")

    rewritten, exact, negative = [], [], []
    for case, got in filter(None, await each(cases("lines") * args.repeat, one, report)):
        errors = checks.word_errors(case["want"], got)
        report.rows.append({"case": case["id"], "text": case["text"], "want": case["want"], "got": got})
        rewritten.append(bool(DEVANAGARI.search(got)))
        exact.append(errors == 0)
        negative.append(checks.negatives(got) == checks.negatives(case["want"]))
        if errors:
            kind = "changed" if rewritten[-1] else "not rewritten"
            report.miss(kind, case["id"], text=case["text"], want=case["want"], got=got)
    report.share("Rewritten in Devanagari", rewritten)
    report.share("Every word as expected", exact)
    report.share("Every nahi and mat is kept", negative, 1.0)


async def mood_suite(_, report: Report, args):
    """The mood worked out for a line. The route also makes audio, so this calls the function."""

    async def one(case):
        for _ in range(20):
            # A failed request looks like neutral to the app, so ask for a mood nobody would pick.
            started = time.perf_counter()
            mood = await moods.detect(eval_sarvam(), case["text"], case["heard"], FAILED)
            if mood != FAILED:
                return case, mood or "neutral", time.perf_counter() - started
            await asyncio.sleep(4)
        raise RuntimeError("no mood came back")

    done = [x for x in await each(cases("mood") * args.repeat, one, report) if x]
    right, harmless = [], []
    for case, mood, _ in done:
        report.rows.append({"case": case["id"], "got": mood, "moods": case["moods"]})
        right.append(mood in case["moods"])
        if case["group"] in CALM:
            harmless.append(mood not in ("annoyed", "joking"))
        if not right[-1]:
            details = {key: case[key] for key in ("group", "heard", "text", "moods")}
            report.miss(f"{mood}", case["id"], **details)
    report.share("Mood fits the line", right, 0.85)
    report.share("Never annoyed or joking on plain, medical, sad or urgent lines", harmless, 1.0)
    for group in dict.fromkeys(case["group"] for case, *_ in done):
        fits = [mood in case["moods"] for case, mood, _ in done if case["group"] == group]
        report.share(f"  {group}", fits)
    report.seconds("Time to work it out", [seconds for *_, seconds in done])


async def voice_suite(client, report: Report, args):
    """Speaks a line, then has Sarvam write down what it hears. A miss can be either's fault: listen."""
    clips = args.out / "clips"
    clips.mkdir(parents=True, exist_ok=True)

    async def one(item):
        case, model = item
        body = {k: case[k] for k in ("text", "mood", "voice")} | {"model": model}
        response = await post(client, "/speak", json=body)
        if response.status_code != 200:
            report.miss("error", case["id"], model=model, status=response.status_code)
            return None
        path = clips / f"{case['id']}-{model}.mp3"
        path.write_bytes(response.content)
        heard = await eval_sarvam().speech_to_text.transcribe(
            file=(path.name, response.content, "audio/mpeg"),
            request_options=FAST_OPTIONS | {"max_retries": 4},
            **SPEECH_TO_TEXT,
        )
        return case, model, heard.transcript, path

    items = [(case, model) for model in ("pro", "flash") for case in cases("lines") if case.get("say")]
    done = [x for x in await each(items, one, report) if x]
    for model in ("pro", "flash"):
        exact, negative, errors, total = [], [], 0, 0
        for case, _, heard, path in (x for x in done if x[1] == model):
            wrong = checks.word_errors(case["want"], heard)
            report.rows.append({"case": case["id"], "model": model, "want": case["want"], "heard": heard})
            errors, total = errors + wrong, total + len(checks.words(case["want"]))
            exact.append(wrong == 0)
            negative.append(checks.negatives(heard) == checks.negatives(case["want"]))
            if wrong:
                kind = "different words" if negative[-1] else "nahi lost or added"
                report.miss(kind, case["id"], model=model, want=case["want"], heard=heard, clip=str(path))
        name = model.title()
        report.share(f"{name}: every nahi and mat is heard", negative, 1.0)
        report.share(f"{name}: whole line heard exactly", exact)
        report.share(f"{name}: words heard correctly", [True] * (total - errors) + [False] * errors)


async def live_words(url: str, clip: bytes) -> tuple[float | None, str]:
    """Streams a clip as fast as someone would say it. Returns when words first showed, and the last ones."""
    first, text = None, ""
    address = url.replace("http", "ws", 1) + "/listen"
    async with websockets.connect(address, origin="http://localhost:3000") as socket_:
        await socket_.send("start")
        started = time.perf_counter()

        async def read():
            nonlocal first, text
            async for message in socket_:
                first = first or time.perf_counter() - started
                text = json.loads(message)["text"]

        reader = asyncio.create_task(read())
        audio = samples(clip).tobytes()
        for n, start in enumerate(range(0, len(audio), 3200)):
            await asyncio.sleep(max(0, started + n * 0.1 - time.perf_counter()))
            await socket_.send(audio[start : start + 3200])
        await socket_.send("stop")
        await asyncio.sleep(1.5)
        reader.cancel()
        with contextlib.suppress(asyncio.CancelledError, websockets.WebSocketException):
            await reader
    return first, text


async def spoken_questions(report: Report) -> list[tuple[dict, bytes]]:
    """20 questions spread over the groups, each asked in one of 4 voices."""
    chosen = [case for case in cases("suggest") if DEVANAGARI.search(case["heard"])][::2][:20]

    async def ask(item):
        n, case = item
        return case, await question_clip(case["heard"], FAMILY_VOICES[n % len(FAMILY_VOICES)])

    return [x for x in await each(enumerate(chosen), ask, report) if x]


async def hear_suite(client, report: Report, args):
    asked = await spoken_questions(report)
    # Each question gets 3 of the others behind it.
    behind = [[asked[(n + k) % len(asked)][1] for k in (5, 9, 14)] for n in range(len(asked))]
    rooms = {
        "Quiet room": [clip for _, clip in asked],
        "People talking behind": [with_babble(c, b, 10) for (_, c), b in zip(asked, behind)],
        "People talking loudly behind": [with_babble(c, b, 3) for (_, c), b in zip(asked, behind)],
    }

    async def transcribe(clip):
        response = await post(client, "/transcribe", files={"audio": ("clip.wav", clip, "audio/wav")})
        return response.json().get("heard", "") if response.status_code == 200 else ""

    async def live(clip):
        return await live_words(str(client.base_url).rstrip("/"), clip)

    def score(name, texts):
        errors, total, exact = 0, 0, []
        for (case, _), text in zip(asked, texts):
            if text is None:
                continue
            wrong = checks.word_errors(case["heard"], text)
            report.rows.append({"case": case["id"], "room": name, "want": case["heard"], "heard": text})
            errors, total = errors + wrong, total + len(checks.words(case["heard"]))
            exact.append(wrong == 0)
            if wrong:
                report.miss(name, case["id"], want=case["heard"], heard=text)
        errors = min(errors, total)
        report.share(f"{name}: words correct", [True] * (total - errors) + [False] * errors)
        report.share(f"{name}: whole question correct", exact)

    for name, clips in rooms.items():
        score(name, await each(clips, transcribe, report))
    streamed = await each(rooms["Quiet room"], live, report)
    score("Live words", [x and x[1] for x in streamed])
    streamed = [x for x in streamed if x]
    report.share("Live words: showed up", [first is not None for first, _ in streamed])
    report.seconds("Live words: first word, from when the clip starts", [f for f, _ in streamed if f])


async def turn_suite(client, report: Report, args):
    """Whole turns, one at a time, so nothing waits behind anything else."""
    steps = {"transcribe": [], "suggest": [], "pro": [], "flash": [], "answers": []}

    async def timed(step, path, **body):
        started = time.perf_counter()
        # Not `post`: waiting out a rate limit would look like a slow server.
        response = await client.post(path, **body)
        took = time.perf_counter() - started
        if response.status_code != 200:
            report.miss("error", path, status=response.status_code, seconds=round(took, 2))
            return None
        steps[step].append(took)
        return response

    asked = await spoken_questions(report)
    failed = 0
    await client.get("/health")
    next_turn = 0.0
    for case, clip in asked:
        await asyncio.sleep(max(0, next_turn - time.perf_counter()))
        next_turn = time.perf_counter() + TURN_SECONDS
        heard = await timed("transcribe", "/transcribe", files={"audio": ("clip.wav", clip, "audio/wav")})
        found = heard and await timed(
            "suggest", "/suggest", json=turn(case) | {"heard": heard.json()["heard"]}
        )
        if not found:
            failed += 1
            continue
        steps["answers"].append(PAUSE_SECONDS + steps["transcribe"][-1] + steps["suggest"][-1])
        first = found.json()["suggestions"][0]
        guess = None if first["tone"] == "neutral" else first["tone"]
        for model in ("pro", "flash"):
            body = {"text": first["text"], "voice": case["voice"], "model": model}
            auto = {"mood": "auto", "guess": guess, "heard": heard.json()["heard"]}
            await timed(model, "/speak", json=body | auto)
        report.rows.append({"case": case["id"], **{k: round(v[-1], 2) for k, v in steps.items() if v}})
    report.share("Turn reached answers", [True] * (len(asked) - failed) + [False] * failed)
    report.seconds("End of question to answers, with the 0.8s pause", steps["answers"], 3)
    report.seconds("  /transcribe", steps["transcribe"])
    report.seconds("  /suggest", steps["suggest"])
    report.seconds("Tap to voice if nothing was fetched early: Pro", steps["pro"], 1)
    report.seconds("Tap to voice if nothing was fetched early: Flash", steps["flash"], 1)


SUITES = {
    "judge": judge_suite,
    "suggest": suggest_suite,
    "more": more_suite,
    "talk": talk_suite,
    "compose": compose_suite,
    "devanagari": devanagari_suite,
    "mood": mood_suite,
    "voice": voice_suite,
    "hear": hear_suite,
    "turn": turn_suite,
}


@contextlib.contextmanager
def local_server():
    """The real app on a free port, in this process."""
    logging.getLogger("ishaara").setLevel(logging.ERROR)
    sock = socket.socket()
    sock.bind(("127.0.0.1", 0))
    server = uvicorn.Server(uvicorn.Config(main.app, log_level="warning"))
    thread = threading.Thread(target=server.run, args=([sock],), daemon=True)
    thread.start()
    while not server.started:
        if not thread.is_alive():
            raise SystemExit("The server didn't start.")
        time.sleep(0.05)
    try:
        yield f"http://127.0.0.1:{sock.getsockname()[1]}"
    finally:
        server.should_exit = True
        thread.join(5)


def show(name: str, report: Report) -> None:
    print(f"\n{name}")
    for score in report.scores:
        mark = {None: "    ", True: "ok  ", False: "MISS"}[score["met"]]
        target = f"   target {score['target']}" if score["target"] else ""
        print(f"  {mark} {score['name']}: {score['value']}{target}")
    if report.misses:
        kinds = Counter(miss["kind"] for miss in report.misses)
        print("       misses: " + ", ".join(f"{kind} {n}" for kind, n in kinds.most_common()))


async def run(url: str, args) -> dict:
    results = {}
    async with httpx.AsyncClient(base_url=url, timeout=100) as client:
        for name in args.suites or SUITES:
            report = Report()
            await SUITES[name](client, report, args)
            show(name, report)
            results[name] = vars(report)
            # Saved after each suite, so a crash keeps what was already paid for.
            text = json.dumps(results, ensure_ascii=False, indent=1)
            (args.out / "results.json").write_text(text, encoding="utf-8")
            with (args.out / "misses.txt").open("a", encoding="utf-8") as file:
                for miss in sorted(report.misses, key=lambda miss: miss["kind"]):
                    print(name, *(f"{key}: {value}" for key, value in miss.items()), sep=" | ", file=file)
    return results


def start() -> None:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawTextHelpFormatter)
    parser.add_argument("suites", nargs="*", help=", ".join(SUITES))
    parser.add_argument("--repeat", type=int, default=1, help="ask every written case this many times")
    parser.add_argument("--url", help="test a deployed server instead of the code here")
    args = parser.parse_args()
    if unknown := set(args.suites) - set(SUITES):
        parser.error(f"no suite called {', '.join(unknown)}")
    sys.stdout.reconfigure(encoding="utf-8")
    name = "-".join([f"{datetime.now():%Y-%m-%d-%H%M%S}", *args.suites])
    args.out = HERE / "results" / name
    args.out.mkdir(parents=True)
    with contextlib.nullcontext(args.url) if args.url else local_server() as url:
        asyncio.run(run(url, args))
    print(f"\nThe misses: {args.out / 'misses.txt'}\nEverything: {args.out / 'results.json'}")


if __name__ == "__main__":
    start()
