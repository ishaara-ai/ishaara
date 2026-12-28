# Ishaara server

The backend for the [web](../web) and [Android](../app) apps. It turns family's speech into text, suggests answers, joins the picked ones, and says the result aloud. Sarvam's models do the work.

It's a FastAPI app with no database, and it keeps nothing between requests.

## Run it

You need [uv](https://docs.astral.sh/uv/) and a Sarvam API key with access to Bulbul v4. Create `server/.env`:

```sh
SARVAM_API_KEY=your-key
```

Then, from `server/`:

```sh
uv sync
uv run uvicorn main:app --reload --port 8000
```

Check it with `curl http://localhost:8000/health`, which returns `{"status":"ok"}`. This passes even without a key, so if every other route returns `upstream_failed`, check the key first. The log says `missing_sarvam_key` when there isn't one.

FastAPI's own docs page, at http://localhost:8000/docs, lets you try every route except `/listen`.

| Variable | Needed | What it does |
| --- | --- | --- |
| `SARVAM_API_KEY` | Yes | The key for every Sarvam call |
| `LISTEN_ORIGINS` | No | Sites that may open `/listen`, separated by commas. Defaults to the live site and `http://localhost:3000` |

## Routes

| Route | What it does |
| --- | --- |
| `GET /health` | Gets the Sarvam client ready, without calling Sarvam |
| `POST /transcribe` | Turns one WAV phrase into text |
| `WS /listen` | Sends back live words while someone talks |
| `POST /suggest` | Gives 4 to 6 answers to what was said |
| `POST /compose` | Joins 2 to 6 picked answers into one reply |
| `POST /speak` | Turns a line into an MP3, with a mood |

Errors look like `{ "error": "no_speech" }`. The [build spec](../SPEC.md#api) has every field, limit and error code.

For example, to get answers to a question:

```sh
curl http://localhost:8000/suggest \
  -H "Content-Type: application/json" \
  -d '{"heard": "Khana kha liya?", "voice": "female"}'
```

## Files

| File | What's in it |
| --- | --- |
| `main.py` | The app, its routes and what they accept |
| `sarvam.py` | The Sarvam client, chat model, timeouts, errors and logs |
| `replies.py` | Suggesting answers and joining picks, with their prompts |
| `speech.py` | The voices, mood tags and the Devanagari rewrite |
| `moods.py` | Working out how a line should sound |
| `listen.py` | Live words, passed between the browser and Sarvam |
| `evals/` | Measures quality and speed with the real models |
| `scripts/` | One-off jobs, listed below |

## Tests

```sh
uv run pytest
```

These use a fake Sarvam, so they need no key and cost nothing. They can't tell you whether the answers or voices are any good. After changing a prompt or a model, run the [evals](evals/README.md) too.

## Scripts

Both use real Sarvam credits.

```sh
uv run python -m scripts.make_phrases               # remakes the saved clips in app/assets/phrases
uv run python -m scripts.time_tts --out <folder>    # times the Pro and Flash voices
```

## Rules to keep

- **Never log or save what people say.** Logs hold only timings, statuses and IDs, and clips stay in memory.
- **Never change what someone meant.** If the Devanagari rewrite has a different number of words, the original line is spoken instead.
- **A mood must never hold up a line.** If working it out fails or takes over 0.6 seconds, the line is spoken with the mood the app guessed.
- **Don't turn on the SDK's retries.** They hide rate limits, and spend credits on replies the user has given up on.

## Deploy

It runs on Vercel, with `server/` as the project's root directory. `vercel.json` keeps it in Mumbai, close to its users. Set `SARVAM_API_KEY` in Vercel's environment variables.

There's no rate limit yet, so anyone with the URL can spend the project's credits.
