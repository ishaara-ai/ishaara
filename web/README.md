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

One screen, `src/components/talk/talk-screen.tsx`, shows the talk. One panel at a time opens over its lower part.

The panels are in `src/components/reply`.

| Panel | Opens when | File |
| --- | --- | --- |
| Reply | Family asks a question, or the user taps a line | `reply-sheet.tsx` |
| Guesses | The user taps the hand while people are talking | `guess-sheet.tsx` |
| Typing | The user taps the hand in a quiet room, or Type | `type-sheet.tsx` |

**New talk** clears everything and keeps listening. **Stop** only turns the mic off, and the talk stays.

The colours are in `src/app/globals.css`. Navy is the family's talk, paper is the user's reply, and
orange is only for what makes the phone speak. `src/lib/talk/turn.ts` decides which panel is open.

## Where things are

Everything in `src` is grouped by what it's for.

| Folder | What's in it |
| --- | --- |
| `components/ui` | Buttons, icons and other pieces with no talk in them |
| `components/talk` | The screen itself: welcome, mic status and the lines said |
| `components/reply` | The panels and bars for the user's side |
| `hooks` | What runs the screen: the conversation, listening, turning speech into text, speaking |
| `lib/audio` | Mic, pauses, sound formats and playing clips |
| `lib/server` | Requests to the server, and live words |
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
