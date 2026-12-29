# Ishaara

**One tap, no sign language needed.** Ishaara helps people who can't speak take part in a family conversation. It listens to what was said, suggests answers that fit, and says the chosen one out loud in Hindi.

**Try it:** [ishaara-sarvam.vercel.app](https://ishaara-sarvam.vercel.app), in Chrome or Edge with the sound on. There's nothing to install and no login. Allow the mic, then ask "Khana kha liya? Chai piyoge?"

Built for the Sarvam hackathon, track **Resolution 06: Call Family More**.

## The problem

Someone who loses their voice, for example after throat surgery, still knows exactly what they want to say. Typing it takes too long, and by the time they finish, the family has moved on.

With Ishaara, the family just talks normally. The person answering never faces a blank screen: they start from what was just said and tap.

## One turn of a conversation

```mermaid
flowchart LR
    A["Family asks:<br/>Khana kha liya?<br/>Chai piyoge?"] --> B["Saaras v4<br/>turns it into text"]
    B --> C["Sarvam 105B<br/>suggests 4 to 6<br/>short answers"]
    C --> D["User taps<br/>one or more"]
    D --> E["Sarvam 105B joins them<br/>into one sentence"]
    E --> F["User taps Speak"]
    F --> G["Bulbul v4<br/>says it aloud"]
    G -->|mic comes back on| A
```

- **Mix answers:** pick "Haan khaaya" and "Chai nahi", and it says one natural sentence covering both.
- **Reply to any line:** a question opens a reply by itself. Tapping any other line replies to that one, while the talk keeps running above.
- **Join in:** the "Ek minute" button says just that, from a saved clip, then offers lines that are spoken at one tap.
- **Quick replies:** Haan, Nahi and Ek minute are saved clips that need no internet. Haan and Nahi show up when answers can't be fetched.
- **Say more:** after speaking, one tap adds a second sentence to your own.
- **Your voice:** choose a female or male voice at the start, and the replies use the right grammar.
- **New talk:** End goes back to the home screen, so the next talk starts fresh. It can be undone for a few seconds.
- **Type instead:** any Hindi or Hinglish line can be typed and spoken.
- **Mood:** the voice sounds warm, joking, sad, tired, annoyed, urgent or neutral, worked out from the sentence and what family just said. The user never has to choose, but can change it before speaking.

## Sarvam products we used

| Product | What it does here |
| --- | --- |
| Saaras v4 | Turns the family's Hindi and Hinglish into text, with live words while they're still talking |
| Sarvam 105B | Suggests the answers, joins the picked ones, works out the mood, and rewrites Hinglish in Devanagari for the voice |
| Bulbul v4 Pro | Speaks the reply with emotion |
| Bulbul v4 Flash | The backup voice when Pro isn't ready in time |

## What works today

| Part | Status |
| --- | --- |
| Web app ([`web/`](web)) | The full conversation works in Edge at phone and desktop sizes. Not yet checked in Safari |
| API ([`server/`](server)) | All routes work and are tested |

## How fast it is

Time spent waiting for Sarvam, measured on Dec 26, 2026 from a server running on a home PC:

| Step | Requests | Middle | Slowest |
| --- | --- | --- | --- |
| Speech to text | 29 | 0.45 s | 1.10 s |
| Suggest answers | 14 | 0.50 s | 0.69 s |
| Join picked answers | 6 | 0.35 s | 0.51 s |
| Voice, Bulbul v4 Pro | 23 | 0.67 s | 0.95 s |
| Voice, Bulbul v4 Flash | 8 | 0.56 s | 0.65 s |

Most of these were repeats of one test question, so treat them as a first look. On top of this, the app waits for 0.8 seconds of silence before it treats a phrase as finished. The web app sends the phrase after 0.3 seconds of that, so the text is often ready when the wait ends. It can also show live words while someone is still talking. Our targets are answers within 3 seconds of a question and a voice within 1 second of the tap. We haven't measured those on a phone yet.

## Engineering worth a look

- **The voice is ready before the tap.** Bulbul v4 Pro has more emotion but can be slow. As soon as there's a sentence, its Pro clip is fetched silently. If it isn't ready when the user taps Speak, Flash is requested too and whichever arrives first plays. Flash can't show a mood, so Pro gets up to a second to arrive first. See [`use-speaker.ts`](web/src/hooks/use-speaker.ts).
- **It must never change what someone meant.** Losing one "nahi" flips a sentence. When Hinglish is rewritten in Devanagari for the voice, the server compares word counts and speaks the original if they differ. Picked questions are added word for word. See [`speech.py`](server/speech.py) and [`replies.py`](server/replies.py).
- **Buttons don't move under a finger.** New speech refreshes the suggestions, but they hold still once the user starts choosing. Anything said while a reply plays belongs to the next turn. One tested reducer holds these rules: [`turn.ts`](web/src/lib/talk/turn.ts).
- **It finds pauses on the device.** Live audio is cut into phrases by comparing speech with the noise level of the room, so the mic can stay on through a conversation. See [`pause-detector.ts`](web/src/lib/audio/pause-detector.ts).
- **Words show while people talk.** The web app streams speech to Sarvam and shows its quick guesses, then swaps in the accurate text. Only the accurate text can open a reply. If the stream drops, that text still arrives. See [`listen.py`](server/listen.py) and [`live.ts`](web/src/lib/server/live.ts).
- **Model output is checked.** Suggestions must match a strict JSON schema. Bad JSON, repeats or too few answers trigger one more try.
- **Browser audio has traps.** Safari only lets a page play sound later if a tap has started that same player, so one player is kept and started during the tap. See [`player.ts`](web/src/lib/audio/player.ts).

## Stack

| Layer | Choice |
| --- | --- |
| Web | Next.js 16, React 19, TypeScript, Tailwind CSS 4 |
| API | Python 3.13, FastAPI, no database |
| Speech to text | Sarvam `saaras:v4`, code-mixed Hindi and English |
| Answers | Sarvam `sarvam-105b-conversations` |
| Voice | Sarvam `bulbul:v4-pro`, with `bulbul:v4-flash` as backup |
| Hosting | Vercel, with the API in Mumbai |

```text
web/       Next.js web app
server/    FastAPI backend and its tests
SPEC.md    Build plan, API details and results log
```

## Run it

You need Node 22, [uv](https://docs.astral.sh/uv/) and a Sarvam API key with access to Bulbul v4.

**1. Start the API.** Create `server/.env` containing `SARVAM_API_KEY=your-key`, then:

```sh
cd server
uv sync
uv run uvicorn main:app --port 8000
```

**2. Start the web app** in a second terminal (macOS, Linux or Git Bash):

```sh
cd web
npm install
API_URL=http://localhost:8000 npm run dev
```

Open http://localhost:3000 in Chrome or Edge and allow the mic. Browsers only allow the mic on `localhost` and `https` pages.

**Tests**

```sh
cd server && uv run pytest     # 98 tests
cd web && npm test             # 66 tests
```

The tests use a fake Sarvam. To measure the real answers, voices and speed, run the [evals](server/evals/README.md).

## API

| Route | Takes | Returns |
| --- | --- | --- |
| `POST /transcribe` | One WAV phrase | What was said |
| `WS /listen` | Audio while someone talks | The words so far |
| `POST /suggest` | What was said, the talk before it, the voice | 4 to 6 answers, each with a label, sentence and tone |
| `POST /compose` | 2 to 6 picked sentences | One joined reply |
| `POST /speak` | A line, a mood or `auto`, what it answers, the voice and the model | MP3 audio, with the mood in a header |
| `GET /health` | Nothing | `ok`, without calling Sarvam |

[SPEC.md](SPEC.md) has the fields, limits and error codes.

## Privacy and safety

- **Nothing is spoken without a tap.**
- **The mic starts only after a tap,** and the screen always shows when it's on. It turns off while a reply plays, and when the user leaves the page.
- **Our server stores no audio or conversations.** Its logs hold only timings, statuses and request IDs. Audio and text do go to Sarvam to be processed, and we haven't confirmed how long Sarvam keeps them.
- **Answers shouldn't invent facts.** The prompt forbids adding names, times, symptoms or medicines nobody mentioned. A model can still get this wrong, so the full sentence is shown before it's spoken.
- **The voice is AI-generated.**
- **Ishaara isn't a medical or emergency device.**

## Known limits

- Conversations are in Hindi and Hinglish only. The app's own text can be in English or Hindi.
- Needs internet for everything except the three quick replies.
- No rate limit yet, so heavy use could run out the project's Sarvam credits.
- It can't tell who is speaking, and noisy rooms are untested.

## What's next

1. Add a rate limit.
2. Add saved lines for places such as home, the doctor and shops.
3. With clear consent, let people use their own voice from an old recording.

## More

- [Product requirements](<Ishaara PRD.md>): the users, targets and risks. It was written for a phone app, before Ishaara became a web app. The four-mood replies it describes later became 4 to 6 short answers that can be combined.
- [Build spec](SPEC.md): the phases, decisions and results.

Built by [Ameya Shrivastava](https://github.com/ameya051) and Tanmay Sadhu.
