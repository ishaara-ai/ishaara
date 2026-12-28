# Evals

These measure how good the backend is with the real Sarvam models. The tests in `test_*.py` use a fake Sarvam, so they can't.

Run them from `server/`, with the key set up as for the server. They spend real credits.

```sh
uv run python -m evals.run                      # everything, about 6 minutes
uv run python -m evals.run suggest more         # only some suites
uv run python -m evals.run suggest --repeat 3   # a steadier score
uv run python -m evals.run turn --url https://your-server   # a deployed server
```

Each run saves `misses.txt`, `results.json` and any clips in `evals/results/`. Read the misses, not only the scores.

| Suite | What it asks |
| --- | --- |
| `judge` | Does the judge agree with marks made by hand? If not, ignore its scores |
| `suggest` | Do the answers fit, cover what the user may want to say, and invent nothing? |
| `more` | Does More give new answers that fit and invent nothing? |
| `talk` | Late in a long talk, is sending all of it better than the last 6 lines? |
| `compose` | Does joining picks keep every meaning? |
| `devanagari` | Does the rewrite for the voice keep every word? |
| `mood` | Is the mood worked out for a line the right one? |
| `voice` | Does Sarvam hear the spoken line as it was written? |
| `hear` | Are questions heard correctly, in quiet and with people talking? |
| `turn` | How long does each step take? |

`ok` and `MISS` compare a score with a target from SPEC.md, the PRD or a rule the prompt sets. Other scores have no agreed target yet.

## Adding cases

Add a line to a file in `cases/`. In `suggest.json`, `wants` lists what the user may want to say, and `called` is the name family uses for them.

## What to keep in mind

- **Rate limits.** Sarvam's basic plan allows 60 chat requests a minute for the whole account. The runner waits them out. Run `turn` by itself, and not while people are using the app.
- **The judge is Gemma,** called through Sarvam. It can be wrong, so read its reasons.
- **The questions are written, not collected,** and a computer voice asks them. Real families in real rooms will be harder.
- **The moods in `mood.json` were marked by AI.** A Hindi speaker still has to check them, in `moods`.
- **`voice` can't tell who was wrong,** the voice or the listener. Play the clip. It also can't judge whether a mood sounds right.
- `devanagari` always tests the code here, even with `--url`.
