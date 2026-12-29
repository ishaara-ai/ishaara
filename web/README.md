# Ishaara for the web

The Next.js version of Ishaara. It opens from a link in Chrome or Safari, with nothing to install.

## Run it

```sh
npm install
npm run dev
```

It uses the live server unless `API_URL` says otherwise. To use one on your computer:

```sh
API_URL=http://localhost:8000 npm run dev
```

Browsers only allow the mic on `https` pages and on `localhost`.

## The screens

`src/components/app.tsx` picks the screen.

| Screen | What it's for | Folder |
| --- | --- | --- |
| Start | Three questions, the first time: language, name, gender. Gender picks the voice | `components/start` |
| Home | A greeting, today's minutes of conversation, "Tap to listen" and "Say something" | `components/home` |
| Talk | The conversation. One panel at a time opens over its lower part | `components/talk` |

The panels are in `src/components/reply`.

| Panel | Opens when | File |
| --- | --- | --- |
| Reply | Family asks a question, or the user taps any line. Their own line opens it to add to that | `reply-sheet.tsx` |
| Guesses | The user taps "Ek minute" while people are talking | `guess-sheet.tsx` |

There is one text box. Tapped answers land in it, and it can be typed in. Once the user types,
nothing rewrites their sentence.

**End** goes home and turns the mic off. It can be undone for a few seconds.

The colours are in `src/app/globals.css`. Violet is listening, pink is what the user picked, and
yellow is the user's voice. `src/lib/talk/turn.ts` decides which panel is open.

## What's kept, and where

There are no accounts. The answers to the three questions and today's minutes are in this browser's
storage (`src/hooks/use-stored.ts`). What people say is never stored.

## Languages

Conversations are in Hindi only: speech, suggested answers and the voice. The app's own text can be in
English or Hindi.

`src/lib/profile/words.ts` also has that text in 9 more languages. AI wrote them, so a native speaker
has to check each one. They stay out of the list (`OFFERED`) until `server` can hold a conversation in
them too.

## Where things are

Everything in `src` is grouped by what it's for.

| Folder | What's in it |
| --- | --- |
| `components/ui` | Buttons, icons and other pieces with no talk in them |
| `components/start` | The three questions |
| `components/home` | The home screen |
| `components/talk` | The talk screen: mic status, problems and the lines said |
| `components/reply` | The panels and bars for the user's side |
| `hooks` | What runs the screen: the conversation, listening, turning speech into text, speaking |
| `lib/audio` | Mic, pauses, sound formats and playing clips |
| `lib/server` | Requests to the server, and live words |
| `lib/profile` | The user's answers, minutes and the app's texts |
| `lib/talk` | The rules of a conversation, and the saved phrases. No browser or network code |

## Check it

```sh
npm test
npm run lint
npm run build
```

## Deploy it

Make a Vercel project from this repo with `web` as its root directory. The defaults for everything
else are right. `next.config.ts` sends `/api/*` to the server, which is its own Vercel project with
`server` as the root. Deploy the server first when its routes change.

Live words connect straight to the server's `/listen`, at the same address as `API_URL`. It's fixed
when the site is built, so deploy again after changing it. The server only accepts sites it knows: if
this site's address changes, add it to `LISTEN_ORIGINS` there.
