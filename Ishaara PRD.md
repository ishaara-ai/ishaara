# Ishaara PRD

Dec 25, 2026 · @Ameya

Ishaara is a mobile app that lets people who can’t speak answer their family in one tap. It listens, suggests four replies that fit, and says the chosen one out loud. The hackathon version is due Dec 30, 2026, in the track Resolution 06: Call Family More.

## Problem and users

People who lose their voice still know exactly what they want to say, but typing is too slow for a live conversation. By the time they finish, the family has moved on.

- **First user:** an adult who has lost their voice after throat or tongue surgery. They can read, tap and think clearly.
- **Second user:** the family member talking to them. They should be able to speak normally, with nothing to install or learn.
- **Later:** people born unable to speak, and hospital patients who can’t speak for a short time after surgery.

The first version supports Hindi and Hinglish.

## Success targets

The app works if someone can hold a 2-minute family conversation without typing. These are our own starting targets, and nothing has been measured yet.

| What we measure | Target | How we test it |
| --- | --- | --- |
| Time from the end of a question to 4 replies on screen | Under 3 seconds | Timer in the app, 20 questions |
| Time from tap to voice | Under 1 second | Timer in the app, 20 taps |
| Turns where one of the 4 replies is good enough | 7 out of 10 | Testers mark each turn |
| Conversation without typing | 2 minutes | 5 people stay silent and use only the app |
| Someone who can’t speak tries it | At least 1 person | Partner arranges it |

## How it works

Ishaara starts from what was just said, so the user never faces a blank screen. The phone never speaks unless they tap.

*Diagram: One tap turns a question into a spoken reply (one conversation turn, with two side paths)*

+ Family asks · Papa, khana kha liya?
+ App listens · Saaras turns it into text
+ 4 replies · Sarvam 105B writes them
+ One tap (highlighted) · User picks the one that fits
+ Phone speaks · Bulbul says it out loud
+ Ek minute button · A saved clip plays at once and holds their place in the conversation
+ Type instead · For anything the 4 replies miss
+ Family asks → App listens
+ App listens → 4 replies
+ 4 replies → One tap
+ One tap → Phone speaks
+ Phone speaks → Family asks: next turn
+ 4 replies → Ek minute button: while they load
+ One tap → Type instead: none fits
+ Type instead → Phone speaks

The replies come in different moods. For “Papa, khana kha liya?” they could be:

- **Warm:** Haan beta, kha liya
- **Joking:** Tumne banaya? Phir toh nahi!
- **Tired:** Baad mein kha lunga
- **Annoyed:** Kitni baar poochogi!

## Features

The seven Must features make a complete app. Nothing else starts until all seven work on a real phone.

| Feature | Priority | Done when |
| --- | --- | --- |
| First-time setup: pick a male or female voice | Must | The voice and the Hindi match: “kha lunga” for male, “kha lungi” for female. The user can change it later |
| Listen: tap the mic and see what was said | Must | Hindi and Hinglish questions show up correctly in a quiet room |
| 4 replies, each in a different mood | Must | They fit the question and are short enough to read at a glance |
| Speak the tapped reply | Must | Loud enough to hear across a room |
| “Ek minute, bol raha hoon” button | Must | Plays at once, even with no internet, in the chosen voice (“bol rahi hoon” for female) |
| Type instead | Must | Any typed Hindi or Hinglish line is spoken |
| Emotion in the voice | Must | Testers can tell joking from annoyed without seeing the screen |
| Place modes: Ghar, Doctor, Auto, Dukaan | Stretch | Each has 10 saved lines, and replies suit the place |
| The user’s own voice | Stretch | An old voice note is enough to make replies sound like them |

**Not in this version:** accounts, sign language, an iPhone release, hospital mode, a Help button, and joining phone calls directly. On calls, the user puts the phone on speaker and runs Ishaara on a second device.

## Technical design

The phone app records, shows and plays. A FastAPI backend does everything else and is the only place that holds the Sarvam key.

| Part | Choice | Notes |
| --- | --- | --- |
| App | Expo (React Native), Android first | [`expo-audio`](https://docs.expo.dev/versions/latest/sdk/audio/) records M4A and works in Expo Go |
| Backend | FastAPI | Stateless: it keeps no conversations or clips between requests, and there’s no database in this version |
| Hosting | Vercel Hobby, Mumbai region (`bom1`) | Free, no card needed, [non-commercial use only](https://vercel.com/docs/plans/hobby). [Runs FastAPI](https://vercel.com/docs/frameworks/backend/fastapi) from the `server` folder. Set the region in `server/vercel.json`, because the default is Washington, D.C. Keep the Sarvam key in Vercel’s environment variables, never in the repo |
| Speech to text | Saaras v4, short clips | [Takes M4A, up to 30 seconds a clip](https://docs.sarvam.ai/api/api-guides-tutorials/speech-to-text/overview). Move to live streaming only if clips feel slow |
| Replies | `sarvam-105b-conversations` | [Sarvam’s pick for real-time dialogue](https://docs.sarvam.ai/api/getting-started/welcome). Compare it with `sarvam-105b` on real questions |
| Voice | `bulbul:v4-pro`, early access confirmed | Speaks with emotion, but it’s slower and has no WebSocket support. Sarvam recommends it for recorded content and Flash for live use, so prepare all 4 replies while the user is choosing |
| Backup voice | `bulbul:v4-flash` | Only if a Pro clip isn’t ready at the tap. [Sarvam says first audio comes in under 250 ms](https://www.sarvam.ai/text-to-speech). The same voice IDs work on both. Remove the tags before sending a line to Flash |
| Own voice | Instant Voice Cloning, beta | [A 10 to 15 second clip, with consent](https://docs.sarvam.ai/api/api-guides-tutorials/voice-cloning/overview) |

Two endpoints cover the main loop:

- `POST /turn` takes the audio, the place mode, the male or female choice and the last few turns. It returns the text and 4 replies, each with a mood.
- `POST /speak` takes a line, a mood, the chosen voice and the model (Pro or Flash). It returns the audio.

The phone prepares and holds the clips, so the server doesn’t have to remember anything:

1. When the 4 replies arrive, the app shows them and calls `/speak` with Pro for all 4 at once. It saves each clip on the phone as it arrives, but plays nothing.
2. On the tap, it plays the saved Pro clip. If that clip isn’t ready, it calls `/speak` with Flash and plays that instead.
3. It then cancels any unfinished requests and deletes the clips from that turn. Clips that arrive late from an earlier turn are ignored.

Type instead calls `/speak` directly.

105B returns each reply twice: in Hinglish for the screen, and in Devanagari for Bulbul, with English words left in English. Lines typed in Hinglish need the same conversion, which `/speak` does before making the audio.

The app can’t be sure who is talking to the user. Replies should avoid gendered words for the other person, like “poochogi” or “poochoge”, unless the conversation makes it clear.

v4 Pro has no tag for most moods, so each mood maps to the closest tags:

| Mood | Tags | Example |
| --- | --- | --- |
| Warm | `<happy>` | `<happy>हाँ बेटा, खा लिया!` |
| Joking | `<happy>` and `[LAUGH]` | `<happy>तुमने बनाया? [LAUGH] फिर तो नहीं!` |
| Tired | `<sad>` and `[SIGH]` | `<sad>[SIGH] बाद में खा लूँगा...` |
| Annoyed | `<angry>` | `<angry>कितनी बार पूछोगी!` |
| Sad | `<sad>` | `<sad>उसकी बहुत याद आती है।` |
| Urgent | `<shout>` | `<shout>जल्दी आओ!` |

Rules for v4 Pro:

- **Tags:** use one emotion and at most two sounds in a sentence. Never use `<lust>`, `[CRY]` or `[COUGH]`. Stick to the 12 supported tags, because other sound tags get read aloud.
- **Length:** one or two sentences per request, 500 characters at most. Emotion fades after the first sentence.
- **Voices:** start with `shubh_enhi_companion` for male and `roopa_hi_companion` for female, then listen and choose. Always send a voice, because the default is an English one.
- **Waiting:** set the SDK timeout to 90 seconds, but never make the user wait for it. If the clip isn’t ready at the tap, play Flash.
- **Fixed lines:** save the Ek minute and place mode lines in the app as Pro clips, in both voices. Make 2 or 3 takes and keep the best.
- **SDK:** install exactly `sarvamai==0.1.54a1`. The normal install doesn’t support Pro.
- **Logs:** save `warnings` and `request_id` from every response, so Sarvam can trace problems.

## Privacy and safety rules

The app speaks for someone, so it must never say something they didn’t choose.

- **No speech without a tap.** This includes saved lines.
- **The mic is on only after a tap,** and the screen clearly shows when it’s listening.
- **Audio is deleted once it becomes text.** Conversation history and the voice choice are saved only on the phone.
- **In Doctor mode, never invent a symptom, medicine or dose.** Offer neutral lines and let the user type the details.
- **Clone a voice only with clear consent** from the person it belongs to.
- **Show each line in large text while it plays.** v4 Pro can occasionally miss a word, and losing one “nahi” flips the meaning.
- **Say that the voice is AI-generated,** in the app and in the demo.
- **Ishaara isn’t a medical or emergency device,** and the app should say so.

## Plan: build until Dec 29, submit on Dec 30

The main loop works by the end of the second day, new features stop on the evening of Dec 28, and Dec 29 is the last day of building. Commit to the public repo every day, because Sarvam’s team checks it.

| Day | Ameya builds | Partner does | Day is done when |
| --- | --- | --- | --- |
| Dec 25, 2026 | Record a clip, send it to Saaras, play one v4 Pro line and time it | Ask Sarvam for voice cloning, v4 Pro HTTP streaming, and Pro’s rate limits | One spoken reply plays on a real phone |
| Dec 26, 2026 | Voice setup, 4 replies, tap to speak, Ek minute button | Collect 50 real family questions with good answers | A full question-to-reply turn works |
| Dec 27, 2026 | Type instead, place modes, memory of the last few turns | Run the silent test with 2 people | 7 of 10 turns have a good reply |
| Dec 28, 2026 | Tune the emotions, then own voice if every Must is done | Test with 3 more people, including someone who can’t speak if possible | All Must features pass on 2 phones |
| Dec 29, 2026 | Fix the worst bugs, build the final APK, then stop building | Film the demo on the final APK, write the README and posts | The final APK installs from a link and the demo is filmed |
| Dec 30, 2026 | No building. Check the repo, APK link and submission | Submit early, then post | Submission is confirmed |

**Demo:** a 2-minute chat where a daughter talks normally and her father answers without typing or making a sound.

## Risks and open questions

Speed is the biggest risk, because a late reply is as bad as typing.

| Risk | What we do |
| --- | --- |
| Replies take more than 3 seconds | Use the Ek minute button, shorten the prompt, lean on saved lines |
| v4 Pro is slow or goes down | Play the same line in v4 Flash. Fixed lines still work, because they’re saved in the app |
| Vercel is slow to start or can’t run in Mumbai | Open the app a few minutes before a demo. If it’s still slow, move the backend to FastAPI Cloud or Render, since it’s stateless |
| The cloned voice is weak or blocked | Use a standard voice and leave cloning out of the demo |
| Replies don’t fit | Use the last few turns as context, keep Type instead one tap away |
| Noisy rooms | Show the text so the user can spot mistakes, and let them record again |
| People expect a sign language app from the name | Say “one tap, no sign language needed” in the first line everywhere |

Still to settle:

- [ ] Who is our first tester who can’t speak? If we don’t find one, the submission says so plainly.
- [ ] Can we still change the idea or track after Checkpoint 1? Ask on Discord.
- [ ] What exactly goes into the final submission? Sarvam will post it on Discord before Dec 30.
- [ ] How long does Sarvam keep the audio we send?
- [ ] Does a Help button belong in a later version?
- [ ] Who would pay for this after the hackathon: families or hospitals?
- [ ] What are v4 Pro’s rate limits and costs? Each turn makes 4 clips and plays only 1.
- [ ] Does Vercel’s free plan let us use the Mumbai region? Check the region after the first deployment.
