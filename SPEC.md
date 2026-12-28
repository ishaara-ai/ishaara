# Ishaara build spec

Dec 25, 2026 · Built from [Ishaara PRD.md](<Ishaara PRD.md>)

The PRD says what we're building and why. This says how, in what order, and how we know each phase is finished. If the two disagree on product behaviour, the PRD wins, with one exception: on Dec 26 the 4 mood replies became 4 to 6 short answers that the user can combine. This file describes the new flow.

## Phases at a glance

| Phase | Outcome | Target | Status |
| --- | --- | --- | --- |
| 0. Foundation | The app runs on a real phone, and a test server is online | Dec 25 | Only the Vercel deployment left |
| 1. First spoken reply | The phone speaks a Sarvam line and transcribes a clip | Dec 25 | Vercel, phone and app key checks left |
| 2. Core turn | Question in, 4 to 6 answers, pick any, spoken sentence | Dec 26 | Voice setup, Vercel and real-voice checks left |
| 3. All Must features | A 2-minute conversation with no typing | Dec 27 | Not started |
| 4. Testing and extras | Musts pass on 2 phones, then place modes and own voice | Dec 28 | Not started |
| 5. Release | Final APK installs from a link, demo filmed | Dec 29 | Not started |
| 6. Submission | Submission confirmed | Dec 30 | Not started |

**Rules for every phase**

- A phase is done only when every "Done when" box is ticked. "Works on my machine" doesn't count: app checks happen on a real phone.
- Phase 4 extras don't start until every Phase 3 box is ticked.
- Each phase ends with a commit pushed to the public repo, with no keys in it. Push at least once a day.
- If a phase slips by half a day, cut scope using the [cut list](#cut-list) rather than moving Dec 30.

## System spec

### Stack

| Layer | Choice |
| --- | --- |
| App | Expo SDK 58, TypeScript, Expo Router, Android only |
| Audio | `expo-audio` live mic stream, 16 kHz WAV phrases |
| Saved on the phone | `expo-sqlite` key-value store |
| App state | One `useReducer` for the turn |
| Backend | Python, FastAPI, `uv`, stateless |
| Sarvam SDK | `sarvamai==0.1.54a1`, pinned exactly |
| Speech to text | `saaras:v4`, `codemix` mode, `hi-IN` |
| Replies | `sarvam-105b-conversations`, strict JSON schema |
| Voice | `bulbul:v4-pro`, with `bulbul:v4-flash` as backup |
| Hosting | Vercel, Python 3.13, functions in Mumbai (`bom1`) |

### Repo layout

```text
app/       Expo app
server/    FastAPI backend and its tests
  main.py      The app and its routes
  listen.py    Live words
  moods.py     Working out how a line should sound
  replies.py   Suggesting answers and joining picks
  speech.py    Turning a line into the user's voice
  sarvam.py    The Sarvam client, errors and logs
  scripts/     Makes the saved phrases, times the voices
SPEC.md    This file
```

### API

The server keeps nothing between requests. The Sarvam key exists only in the server's environment.

**`POST /transcribe`** (multipart form) takes `audio`, one WAV phrase of up to 25 seconds, and returns `{ "heard": "..." }`.

**`WS /listen`** sends back live words while someone talks. Only the web app uses it. The final text always comes from `/transcribe`.

- The browser sends `start`, then 16 kHz 16-bit mono audio in pieces of up to 16,000 bytes, then `stop`.
- The server sends `{ "phrase": 1, "text": "..." }`. `phrase` counts the starts on this connection, and `text` replaces the text before it.
- Only sites in `LISTEN_ORIGINS` may connect. It's a comma-separated list, and defaults to the live site and `http://localhost:3000`.
- Sarvam bills this audio as well as the `/transcribe` audio, so nothing is sent during silence.

**`POST /suggest`** (JSON) returns 4 to 6 answers to what was said.

| Field | Type | Notes |
| --- | --- | --- |
| `heard` | string | Everything family has said since the user's last reply |
| `voice` | `male` or `female` | Sets the grammar of the answers |
| `history` | list | The talk before `heard`, 60 lines at most: `{ "who": "family" or "user", "text": "..." }`. The web app sends all it has on screen, the Android app the last 6 |
| `avoid` | list of answers | Already shown, for More. Labels alone also work. More returns 3 to 5 new answers |

```json
{
  "suggestions": [
    { "label": "Haan zaroor", "text": "Haan, main zaroor aaunga.", "tone": "warm" }
  ]
}
```

`label` is 1 or 2 words. `tone` is a first guess: `warm`, `joking`, `tired`, `annoyed` or `neutral`. The server asks Sarvam a second time if the JSON is broken or there are too few different answers.

**`POST /compose`** (JSON) takes `heard`, `voice`, `history` and `picks` (2 to 6 sentences), and returns `{ "text": "..." }`. Only the last 6 lines of `history` are used. Statements are joined by Sarvam. Questions are added word for word.

**`POST /speak`** (JSON)

| Field | Type | Notes |
| --- | --- | --- |
| `text` | string | 500 characters at most. If it has no Devanagari, the server converts it first |
| `mood` | one of the 6 moods, `auto` or `null` | `null` for a neutral line. `auto` works it out, at the same time as the Devanagari rewrite |
| `heard` | string, optional | What the line answers. Only `auto` uses it |
| `guess` | one of the 6 moods, or `null` | The answer's own tone. Used on Flash, and when `auto` fails or takes over 0.6 seconds |
| `voice` | `male` or `female` | The server maps this to a Sarvam voice ID |
| `model` | `pro` or `flash` | The server adds mood tags for Pro and removes all tags for Flash. A tired line is slower on Flash |

It returns MP3 bytes, and the mood that was used in `X-Mood`. Pro and Flash both support MP3.

**`GET /health`** returns 200 and doesn't call Sarvam. It sets up the Sarvam client, so the first phrase doesn't wait for that.

**Errors** use `{ "error": "<code>" }`:

| Code | Status | What the app does |
| --- | --- | --- |
| `no_speech` | 422 | "Didn't catch that", with a record again button |
| `too_long` | 413 | Asks for a shorter line or clip |
| `nothing_new` | 422 | More found no other answers. Offers retry or typing |
| `rate_limited` | 429 | Asks the user to wait a moment |
| `upstream_failed` | 502 | Offers retry. Ek minute and saved lines still work |

### Hosting on Vercel

- The Vercel project's root directory is `server/`, and it deploys from the public repo.
- `vercel.json` sets `"regions": ["bom1"]`. Without it, functions run in Washington, D.C., which adds delay to every call.
- `SARVAM_API_KEY` is a Vercel environment variable, never a file in the repo.
- Functions can go cold when idle, so the app calls `/health` when it opens, to wake the server before the first question.
- Nothing is stored in server memory or on its disk, and no work continues after a response. Requests can land on different instances.
- The app uses the production URL. Preview URLs may ask for a Vercel login.

### Turn states in the app

```text
listening → (pause) → captions and answers → pick → Speak → speaking → listening
```

- One tap starts listening and one stops it. It also stops when the app leaves the screen.
- The phone finds the pauses itself: 0.8 seconds of quiet ends a phrase. The phrase is sent to `/transcribe`, and the mic stays on. The web app sends it after 0.3 seconds, and drops the result if they go on talking.
- Each phrase is added to the captions, and the answers refresh. They hold still once the user has picked one.
- One pick is ready at once. Several are joined by `/compose`. **Change it** or **Type** replaces them with the user's own words.
- As soon as there is a sentence, the app fetches its Pro clip without playing it. If it isn't ready at the tap, it also asks for Flash and plays whichever arrives first. On the web, Pro gets 1 second before Flash may play, since Flash can't show moods.
- On the web, the mood of every sentence is worked out by itself, also for typed and joined ones. A small button under the answers shows it, and a tap on it lets the user choose another. Their choice lasts for one sentence.
- The mic is off while the phone speaks, then comes back on by itself if it was on before.
- **Haan**, **Nahi** and **Ek minute** are saved in the app and speak as soon as they're tapped.
- In the web app, stopping only pauses the talk. **New talk** clears the lines, the history and any unfinished reply, then listens. It can be undone for 6 seconds, or until someone speaks.
- In the Android app, stopping with nothing left to answer still ends the conversation and clears its history. It has no **New talk** yet.

### Rules that always apply

- Audio plays only as a direct result of a tap.
- The mic runs only after a tap starts the conversation, and the screen always shows whether it's on.
- The server never writes audio, transcripts or replies to disk or logs. It logs only timings, status, `request_id` and `warnings`. Check first that `warnings` doesn't repeat the user's text.
- The line being spoken is shown in large text.

## Phase 0: Foundation

**Goal:** a working development setup, with the app and the server both proven end to end.

**Ameya**

- Create `server/` with FastAPI and only `GET /health`. No Sarvam calls or key yet
- Set the region in `server/vercel.json` and deploy it to Vercel
- Make the first commit

**Done when**

- [x] The debug app builds on the PC
- [x] It installs and opens on the Moto G85 with no errors in its log
- [x] Expo's project checks and the TypeScript check pass
- [x] `/health` returns 200 on the PC, and its test passes
- [x] `/health` returns 200 on the Vercel production URL, opened from the phone on mobile data
- [x] Vercel shows the function running in `bom1`
- [x] A root `.gitignore` covers `.env`, and the first commit is on the public repo

## Phase 1: First spoken reply

**Goal:** prove every risky Sarvam call before building on it.

**Ameya**

- Add `/speak` to the server, and the Sarvam key to Vercel's environment variables
- Replace the starter screen with one button that speaks a fixed line, and one that records a clip
- Send the clip to Saaras and show the text. This can be a temporary route
- Time 10 Pro and 10 Flash requests for similar short lines

**Partner**

- Ask Sarvam about voice cloning access, Pro's rate limits, Pro HTTP streaming and how long they keep audio

**Done when**

- [x] Tapping the button plays a v4 Pro line on the phone
- [x] A Hindi clip recorded on the phone comes back as correct text
- [x] Pro and Flash times (middle and slowest) are written in the [results log](#results-log)
- [x] 4 Pro requests sent at once all succeed, or the limit we hit is written down
- [x] A search of the repo and the built app finds no Sarvam key

**Decide at the end:** if Pro usually takes longer than the user takes to choose, play Flash for live replies and keep Pro for saved lines.

**Decision, Dec 26:** use Pro for live replies, with Flash as backup. Check again on Vercel and mobile data.

## Phase 2: Core turn

**Goal:** a full question-to-reply turn.

**Ameya**

- `/suggest` and `/compose`, with the JSON schema, mood tags and male or female grammar
- First-time setup: choose a voice, and change it later in settings
- Talk screen: mic, captions, answers, the sentence, the speaking view
- Clip fetching with the Flash fallback
- The Ek minute button, with clips for both voices saved in the app
- Deploy the new routes to Vercel, and have the app call `/health` when it opens

**Partner**

- Collect 50 real family questions, each with an example of a good answer

**Done when**

- [ ] On a real phone, a spoken question leads to 4 to 6 answers, and the picked ones are spoken as one sentence
- [ ] In 20 test questions, `/suggest` always returns 4 to 6 different answers
- [ ] "Kha lunga" and "kha lungi" follow the chosen voice, and the choice survives an app restart
- [ ] Ek minute plays in airplane mode, in both voices
- [ ] With Pro switched off, a tap still speaks through Flash
- [ ] Nothing plays without a tap, including clips that arrive late from an earlier turn
- [ ] The app works on mobile data, unplugged from the PC, using the Vercel production URL
- [ ] The first turn after an hour idle is timed and written in the results log

## Phase 3: All Must features

**Goal:** someone can hold a real conversation. **This is the gate for all extras.**

**Ameya**

- Type instead, including Hinglish conversion
- Send the last few turns as context, saved only on the phone
- Tune the prompt using the 50 questions
- Handle errors: no speech, no internet, slow server, mic permission refused
- Say in the app that the voice is AI-generated and that this isn't a medical or emergency device
- Build a first release APK

**Partner**

- Run the silent test with 2 people, marking each turn good or not
- Run the mood test: 3 people hear 10 joking or annoyed lines without seeing the screen

**Done when**

- [ ] All 7 Must features from the PRD work on the Moto G85:
  - [ ] First-time setup
  - [ ] Listen
  - [ ] 4 to 6 answers
  - [ ] Speak the tapped reply
  - [ ] Ek minute
  - [ ] Type instead
  - [ ] Emotion in the voice
- [ ] End of question to answers on screen takes under 3 seconds in at least 18 of 20 questions
- [ ] Tap to voice takes under 1 second in at least 18 of 20 taps
- [ ] At least 7 of 10 turns have a good enough reply
- [ ] Testers tell joking from annoyed at least 8 times out of 10
- [ ] 2 people each hold a 2-minute conversation without typing
- [ ] A spoken reply is heard clearly across a room
- [ ] Every error above shows a clear message and a way forward, with no crash
- [ ] The release APK installs and completes a turn against the online backend

Measure speed on the release APK, using mobile data.

## Phase 4: Testing and extras

**Goal:** confirm it with more people, then add extras in order.

**First**

- Test with 3 more people, including someone who can't speak if possible
- Test on a second phone, ideally a different brand
- Fix whatever blocks a conversation

**Then, in this order**

1. **Place modes:** Ghar, Doctor, Auto and Dukaan, each with 10 saved lines in both voices
2. **Own voice:** only if Sarvam has given access and place modes are done

**Done when**

- [ ] All 7 Must features pass on 2 different phones
- [ ] 5 people in total have held a 2-minute conversation without typing
- [ ] Someone who can't speak has tried it, or the submission plainly says nobody has
- [ ] No known bug stops a turn from finishing
- [ ] New features stopped on the evening of Dec 28

**If place modes ship**

- [ ] Each place has 10 lines that play in airplane mode, in both voices
- [ ] In 20 Doctor questions, no reply invents a symptom, medicine or dose

**If own voice ships**

- [ ] The person has clearly given consent, recorded in the app
- [ ] A 10 to 15 second clip makes replies that a family member recognises
- [ ] The user can delete the voice and return to a standard one

## Phase 5: Release

**Goal:** something anyone can install, and a demo that shows it.

**Ameya**

- Fix only the worst bugs from Phase 4
- Add a rate limit by IP address in Vercel's firewall, and a spending cap if Sarvam offers one. Keep the limit generous: each turn makes 5 or 6 requests, and people on the same Wi-Fi or mobile network can share an address
- Replace Expo's default icon and splash screen
- Build the final APK and publish it, then stop building

**Partner**

- Film the 2-minute demo on the final APK
- Write the README and the posts

**Done when**

- [ ] The final APK installs from its public link on a phone that has never had Ishaara
- [ ] A full turn works on that phone over mobile data
- [ ] The demo is filmed on that exact APK and says the voice is AI-generated
- [ ] The README covers what Ishaara is, how to install it, how to run the code, its limits, and says "one tap, no sign language needed" in the first line
- [ ] The commit used for the APK is tagged, and no key appears anywhere in the Git history

## Phase 6: Submission

**Goal:** submitted early, with nothing left to chance. No code changes.

**Done when**

- [ ] The repo, APK and demo links all open in a private browser window
- [ ] Everything Sarvam asks for on Discord is included
- [ ] The submission is confirmed, with a screenshot saved
- [ ] The backend is online and will stay up through judging
- [ ] The posts are published

## Cut list

If time runs short, cut from the top:

1. Own voice
2. Place modes, starting with Dukaan and Auto
3. Pro for live replies: use Flash, and keep Pro for saved lines. This weakens the emotion feature, so repeat the mood test

Never cut a Must feature, the rules that always apply, or the Phase 5 install test.

## Results log

| Date | Phase | What we measured | Result |
| --- | --- | --- | --- |
| Dec 25 | 0 | First successful debug build | 5 min 15 s |
| Dec 26 | 1 | Pro, 10 short lines, from the PC | Middle 0.58 s, slowest 1.17 s |
| Dec 26 | 1 | Flash, 10 short lines, from the PC | Middle 0.35 s, slowest 0.56 s |
| Dec 26 | 1 | 4 Pro requests at once, from the PC | All succeeded, slowest 0.84 s |
| Dec 26 | 1 | One Pro tap in the emulator | 2.99 s, of which Sarvam took 2.73 s |
| Dec 27 | 2 | [Evals](server/evals/README.md): end of question to answers, 20 turns from the PC | Middle 1.41 s, slowest 1.63 s, with the 0.8 s pause |
| Dec 27 | 2 | Evals: `/suggest` on 50 questions, run twice | Always 4 to 6 answers. They covered 80% of what the user may want to say |
| Dec 27 | 2 | Evals: More, 17 questions | Never gave 4 new answers. 14 failed with a 502 |
| Dec 27 | 2 | Evals: More after the fix, 17 questions, run twice | Always 3 to 5 new answers. 8 of 131 stated something nobody had mentioned |

## Open questions

| Question | Needed by | Who |
| --- | --- | --- |
| What are Pro's rate limits and costs? | Phase 1 | Partner |
| Do we have voice cloning access? | Phase 4 | Partner |
| How long does Sarvam keep our audio? | Phase 3, for the in-app privacy text | Partner |
| Who is our first tester who can't speak? | Phase 4 | Partner |
| What must the final submission include? | Phase 5 | Partner |
