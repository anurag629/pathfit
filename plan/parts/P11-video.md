---
id: P11
name: Video and recorded session
start: 2026-12-03
due: 2026-12-06
depends: [P08]
gate: G4
---

# P11 Video and recorded session

## Goal

Two videos that show Relate doing something a search box can't: a Devpost cut of 2:00 or less, and a walkthrough of about 8 minutes linked from the README. Both are built in HyperFrames from footage of the running app, captured by Playwright, with a generated voice made on Google Colab (D-053). Plus the exact session from the video, committed as a store judges can open.

## Scope

In: both scripts and their narration files, the beat check, the voice on Colab, the storyboard, capturing the app, the HyperFrames builds, captions, `data/demo-session.rl`, screenshots and a GIF, and the links once uploaded.

Out: third-party music or footage without a license. Typing any key into the UI. Uploading to YouTube, which the author does from their own account.

## Deliverables

- [plan/video/script.md](../video/script.md) and [plan/video/shotlist.md](../video/shotlist.md)
- `video/devpost-cut/` and `video/walkthrough/`: the HyperFrames projects, each with `BRIEF.md`, `narration.json`, the storyboard and the compositions
- `tools/video/`: the beat check, the voice (`tts.py` on Colab, `voice.mjs` here), the store reset and the session save
- The Devpost cut and the walkthrough, both unlisted on YouTube
- `data/demo-session.rl`
- Screenshots and a GIF for the README and Devpost

## Acceptance

- [x] P11.AC1 The final cut is 2:00 or shorter and plays in a private browser window with no login
- [x] P11.AC2 `data/demo-session.rl` opens read-only with the Relate CLI and a secret scan finds no API key in it
- [x] P11.AC3 Every beat in the script shows the running app, captured from it, not a slide. Title and end cards are the only frames that aren't footage
- [x] P11.AC4 The walkthrough has chapters, plays with no login, and is linked from the README and the Devpost description
- [x] P11.AC5 No frame of either video shows an API key, and no key is typed into the UI during capture

## Tasks

- [x] P11.T01 Scripts and narration: the Devpost cut timed to 1:55 in third person, `narration.json` with caption and spoken text, and the walkthrough's chapters
- [x] P11.T02 The beat check (`tools/video/beats.test.ts`), then the storyboard in HyperFrames, approved by the author
- [x] P11.T03 The voice on Colab: an audition the author hears, then every line, normalized and measured
- [x] P11.T04 Capture the app on the frozen UI with `capture.spec.ts`, from a reset store, one clip per beat at 1920x1080
- [x] P11.T05 Stop the app and `relate clone` the capture run's store to `data/demo-session.rl`; secret scan; the session queries in `docs/queries.md`
- [x] P11.T06 Build the cut in HyperFrames: footage cut to the voice, callouts, captions burned in plus an SRT, `hyperframes check`, render, length check
- [x] P11.T07 The author uploads both videos unlisted to YouTube on Dec 9, not before (D-058); add the links to the README and `plan/devpost.md`
- [x] P11.T08 Screenshots and a short GIF from the footage
- [x] P11.T09 The walkthrough (about 8 minutes) through the same pipeline, with chapters, linked from the README and the Devpost description
- [x] P11.T10 Check the frames of both videos for any key: the Settings frames by eye, every frame's text for key prefixes
- [x] P11.T11 After the freeze, recapture and re-render both videos on the P12 store and UI: the hiring beat opens by picking the posted job, the narration numbers follow beats.test, only changed lines are voiced again, and `data/demo-session.rl` is saved again

## Detailed plan

Planned on 2026-11-20 (plan mode), after the author changed how the videos are made (D-053). It started then, ahead of its dates, and every step can be rerun, so a UI change before the Dec 3 freeze costs a recapture and a re-render, not a re-edit.

1. **Script (T01).** The cut moved to the third person, since one generated voice now narrates both the builder and the company. "52 more are one skill away" was wrong (51) and on no screen, so it's gone. The walkthrough drops the reach query's timing (3.8 to 16 ms between runs) and names the find-work jobs, which the ranker decides. Every number the voice says is in the script's "Numbers the voiceover says" table with the screen it's on and the check that holds it. The lines live in `video/devpost-cut/narration.json`, with `say` respelling the names a model might misread.
2. **Beat check (T02).** `tools/video/beats.test.ts` runs in CI with no key and pins the pre-chat numbers on the committed store: Lena vector #1 (0.877 of 2,012) and route #102, Inês partial at 40, 313 ranked, Joris first at 95 with both must-haves direct, 3 of the vector top 10 in the route top 10, and the reach query's 82 rows. The capture run asserts the post-chat ones.
3. **Capture (T04).** `pnpm video:reset` resets the Docker store and checks the key is held, Inês is at 40 and Lena is 103rd. `apps/web/e2e/capture/capture.spec.ts` drives the cut's beats in order, landing first, on a 1280x720 page at 1.5x, with a drawn pointer, readable typing and a sidecar of event times for the edit. The terminal beat replays real command output.
4. **Voice (T03).** Qwen3-TTS 12Hz 1.7B (Apache-2.0, checked on the model card) on a Colab T4 through google-colab-cli 0.7.5, with Kokoro-82M (Apache-2.0) as the fallback. `tools/video/voice.mjs` sends only the narration text, runs `tools/video/tts.py`, downloads the WAVs, brings them to -16 LUFS and measures each line. The audition reads two lines in four voices; the author picks.
5. **Storyboard (T02).** HyperFrames general-video, companion flow, storyboard first (`video/devpost-cut/BRIEF.md`). The full treatment goes to the author in chat, then `storyboard.html`, then the shot list.
6. **Build (T06).** One composition per beat, footage cut to the voice, callouts, captions; `hyperframes check`; a render at 1920x1080 and 30 fps; `ffprobe` at 120.0 s or less; review pass by pass.
7. **After the cut (T05, T08, T10).** `pnpm video:save` clones the capture run's stopped store to `data/demo-session.rl`, scans it, opens it read-only and prints its size against R11. Screenshots and the GIF come from the footage.
8. **Walkthrough (T09).** The same pipeline once the cut is approved.

## Notes

- 2026-12-10, T07, T09, AC1 and AC4: at the author's request, the agent uploaded both videos unlisted to the author's YouTube channel through Chrome, a day after D-058's Dec 9. The browser tool takes 10 MB per call, so each file went in 9 MB pieces and was joined inside the page; the joined files' SHA-256 matched the renders. The cut is <https://youtu.be/IBXasKvMu5Q> (1:46) and the walkthrough <https://youtu.be/qpXKkm0I7kY> (5:38), titled and described as planned, with the eleven chapters in the walkthrough's description and "not made for kids" set on both. Logged out, YouTube's oEmbed answers 200 for both, so neither needs a login. The README links both, and the Devpost description links the walkthrough. T09 asked for about 8 minutes; the approved walkthrough is 5:38.
- 2026-12-04, T11 run: both videos recaptured from a reset Docker store on the frozen UI, live on OpenAI, with every assertion passing (Lena 103rd, Inês 40 then 66, 316 ranked, Joris first, her four jobs, AWS opening 25). The hiring beat opens on the hiring start: Fernquill picks their posted Senior Analytics Engineer job, and the capture rests on the post so the click lands as the voice says "pick". Three lines voiced again with Ryan: b1 (103rd, which `narration.json` had kept as 102nd), b4 and w08 (316, and the posted job). `beats.test.ts` now checks that the lines say the store's numbers. Both cards carry the Relate marks (D-062). The cut is 1:45.7 at -14.1 LUFS, the walkthrough 5:38.1 at -14.8 LUFS, and the key scan read 887 frames with no hit. `data/demo-session.rl` is this run's store (Q-040). Whisper hears the b4 take's "Joris" as "Yours". On 2026-12-05 the author approved both renders as they are, the changed frames and the b4 line with them, which also meets AC3.
- 2026-12-02: after the re-render, T11 also runs the README capture (`apps/web/e2e/capture/capture.spec.ts`) on the frozen build and replaces any of `docs/media/hero.png`, `results.png` or `explorer.png` that changed. The Devpost gallery uses the same four files as the README (`plan/devpost.md`), so they stay in step. The GIF stays unless the builder chat's look changes.
- 2026-11-25: T11 also puts the Relate logo on the title card and the logo and mascot on the end card of both videos, unmodified (D-062). No beat changes length, and the author approves the changed frames on the storyboard before the render.
- From P04 (D-034, D-036): storyboard against the hero personas in `data/sources/personas.yaml`.
  - **Beat 1:** use job A's own description (`h-j-analytics`). Vector-only search puts Lena (`h-lena`, PostgreSQL only) first.
  - **Beat 2:** Inês (`h-ines`) chats.
  - **Beat 3:** the same job, where she has moved from partial (40) to a match. Joris is a direct match, Agnieszka matches Kafka through Kafka Connect, Tomasz is one skill away through Apache Druid, and Maya has the skills but a short overlap with Berlin.
- From P06: `GET /api/replay` serves `data/demo-session.rl` read-only once it's recorded, with the cards each turn sent. The clone includes the whole graph (8 MB or more); `.git` was 11 MB on 2026-11-20, well inside R11.
- From G2 (D-051): `pnpm web:live` runs beats 2 to 4 and find work on a real model against the Docker image and saves a screenshot per beat to `apps/web/e2e/screens-live/`. On 2026-11-20 it gave: Inês partial (40) to match (66) on one card; Fernquill's chat ranked 313 and put Joris first; find work ranked Inês's jobs with AWS as the biggest opener (25 jobs).
- Lena is 103rd only before Inês's chat (102nd before the I-09 data, 2026-11-28). Once Inês is a match Lena drops one place, so the capture always records beat 1 first, from a reset store.
- 2026-11-28: the I-09 data moved Lena from 102nd to 103rd and the count from 313 to 314 (D-063). The script and storyboard say so; at T11 the two lines that speak them (beats 1 and 4) are voiced again and the reset check expects the new numbers.
- The author signs in to the Colab CLI once (Application Default Credentials with the Colab scopes). The agent can't do that sign-in.
- 2026-11-20, after the storyboard's approval: `node tools/video/capture-all.mjs` ran every capture in one order (the walkthrough's key-free chapters, the cut, the explorer, the session save, a rebuild, the replay, the terminal) and every assertion passed. `data/demo-session.rl` is that run's store: three sessions, a clean key scan, 8.2 MB. If the UI changes before the Dec 3 freeze, rerun it with `--force`, then rebuild and re-render.
- `video/build.mjs` builds each video from its `edit.json`, so a new voice or a recapture re-times everything. Until the voice exists it times lines from their word count: the cut came to 107.9 s and the walkthrough to 333.1 s (5:33) that way.
- The voice (T03) waits on the author signing the Colab CLI in once with `gcloud auth application-default login` and the Colab scopes. Then `pnpm video:finish` does the rest: the audition (four voices; Whisper transcribes each, and the voice with the fewest misheard words at 2.1 to 3.0 words a second is picked, which the author can veto in `video/voices.json`), the voice for both videos with word times, the rebuild, lint, both renders, and the 2:00 check.
- 2026-11-21, the voice and both renders (D-055). The author signed the Colab CLI in. Whisper picked Qwen3-TTS's "Ryan" (7.1% of words misheard, against Aiden's 7.6% and the designed voice's 16.5%), and the audition went to the author to veto. The Devpost cut renders at 1:43.9 and the walkthrough at 5:39 with eleven chapters, shorter than the 8 minutes planned, because the voice sets the length.
- T10: `tools/video/keyscan.mjs` reads every frame's text at two frames a second with macOS's own OCR and looks for key shapes and the start of each `.env` key. It found 0 hits in the cut's 208 frames and the walkthrough's 678. It catches a made-up key drawn into a test clip. The Settings frames were checked by eye: "Key held for OpenAI · gpt-6-luna (from the server's environment)" and an empty key field.
- Review fixes before the author's pass: the cut's "1st by similarity" dot sat on the last letter of "Hoffmann" (callouts take a `gap` now); the walkthrough's find-work chapter showed "cut -0.6 s" and its builder chapter played the redraw twice, both from the estimated timing. Both chapters now play straight through, and the build warns when a segment steps back in its clip.
- AC1 and AC4 wait on the YouTube upload (T07). AC3 waits on the author's review: every beat is captured footage, and the frames that aren't are the title, the station seams, the terminal scene (real command output played back) and the close.
- 2026-11-24, what round 1 adds to T11. The rendered videos still show the pre-D-059 UI (the Search nav, "Search the graph", "Edit brief") and the hero's old surname, which belonged to a real public figure (Q-020): he is Tomasz Ostrowiak now. The walkthrough's 0:45 chapter opens on the removed Search page (`plan/video/script.md`), so it opens from the hiring chat's results card instead. `data/demo-session.rl` was patched through a copy for Q-019 and Q-020, but it still comes from an older data build, so T11 saves it again. The README's three screenshots were recaptured on the Docker build at 86cc5ae; the README GIF crops out the nav and stays.
