# Journal

One entry per working day, newest first. Keep it short. The "AI used" lines are what the README and the Devpost form draw on for the AI-use statement the rules require, so record every AI tool and what it did.

## 2026-12-10 (Thu)

Done:

- The repo is public, a day behind the Dec 9 plan, at the author's yes. A scan of all 116 commits' diffs and messages first found no key shape, no `.env` key prefix and no clean-room term. The anonymous clone on a fresh runner reached the first match in 43 s, and `relate --load` from the raw GitHub URL answered a README query in 3 s (P09.T08's second half).
- Both videos are on YouTube, unlisted: the cut (1:46) and the walkthrough (5:38, eleven chapters). The author asked the agent to upload them. The browser tool takes 10 MB per call, so each file went in 9 MB pieces joined inside the page, with the SHA-256 checked against the render. Both answer logged out. The README links both. G4 is met, a day late.
- The Devpost form is filled in from `plan/devpost.md`: overview, details, gallery and video, and the hackathon's own questions (repo URL, Relate mode, store path, why this mode). Devpost showed a reCAPTCHA, which the author solved.
- Submitted. The author ticked the Official Rules and Terms box and pressed Submit at about 08:50 PST, 33 hours before the deadline. Devpost lists Pathfit as submitted to the Relate by Neo4j Hackathon. G5 is met (P10.T08).
- CI: the docs' query tests now get 30 s each. The whole-graph IMPLIES count in `docs/queries.md` takes about 1.6 s locally and went past Vitest's 5 s default on a busy runner twice.

Findings:

- The form asks for one Relate mode. Pathfit runs a directory store and commits a single file, so the answer is Directory, and the "why" names both.
- GitHub's topic pages sort by stars and don't show a new repo on their first page. The topic search finds it.

Next:

- Devpost keeps the entry editable until the deadline. Any change goes through the author.
- Keep the repo public and tagged until Dec 17 (P10.T09).

Blocked: nothing.

AI used: Claude Code (Claude Opus 5.5) made the repo public at the author's word, ran the public clone test, uploaded both videos and filled the Devpost form in the author's Chrome, checked the submitted page, and wrote these records. The Terms tick and the Submit press were the author's.

Hours: 

## 2026-12-05 (Sat)

Done:

- The author approved both renders as they are, the b4 line included, which ticks P11.T11 and P11.AC3. R11 is closed: the history stays as it is, as recommended. 179811f is the release candidate.
- Clone test #2 (P09.T08's first half), two days early: 64 s on a fresh ubuntu runner and 284 s on this Mac in a fresh folder with a no-cache build, both reaching Joris 95, Kohler 93 and Oluwakemi 90 with no key. P09.AC1 is met.
- Round 3 (P13.T10), three days early: every one of the 87 rows run on a fresh clone of the release candidate. No app code changed since round 2, and the round found nothing a judge would hit.
  - Scripted: the full browser suite on the scripted server (116 tests), and the sweep and brand specs on the Docker build (62).
  - Live on OpenAI, through the UI: the live spec (4 of 4), then a new builder made in chat, a pasted job description read, searched and posted with its 8+ years kept, find work with an application, Apply in chat, a reload mid-turn, and a 19-turn chat.
  - Docker: restart and `down -v`, port 9000, the inspect profile (HTTP, MCP and Bolt with the README's login), the logs after the live chats (no key), the "Without Docker" steps in a fresh clone, and 31 minutes idle (28 PIDs, 595 to 604.5 MiB).
  - By hand from page text and screenshots: the no-key rows, the near-miss filter (52), the builder panel, the empty state, keyboard focus on three pages, and the server stopped mid-use.
  - Data: 20 posts and 20 builders by a new seed, read one by one.

Findings:

- Q-049 (S2): `plan/video/script.md` still said the capture's reset check expects Lena 102nd. Fixed.
- Q-045 (S3): the first Mac clone test failed in `pnpm install` inside Docker when npm downloads ran at 1 to 50 KiB/s; pnpm gave up after its fetch timeout. A retry minutes later passed. A judge on a slow link would hit the same, and running the build again resumes from the failed step.
- Q-046, Q-047 and Q-048 (S3): nine company names with a tripled letter ("Sorrridge Ledger"), builders in Kenya and Singapore with US-style names (D-064 fixed ten other countries), and a few school names and four degrees that are off. Each needs a store rebuild, which would move the videos' numbers, so they wait for the author.
- P13.AC3 can't be met as written: the sweep failed on its first five CI runs, which is how Q-001 and Q-002 were found. Every run since has passed it.

Next:

- Dec 9: the author uploads both videos unlisted to YouTube and says yes to going public. Then the links and chapters go into the README and `plan/devpost.md`, the repo goes public, and the anonymous clone from the public URL runs (P09.T08's second half).
- Dec 10: the Devpost form from `plan/devpost.md`, and the author presses Submit.

Blocked: nothing.

AI used: Claude Code (Claude Opus 5.5) ran both clone tests and round 3, wrote the scripts that drove the UI on the Docker build, read the sampled data, and wrote the findings. OpenAI's gpt-6-luna answered the live chats.

Hours:

## 2026-12-04 (Fri)

Done:

- P11.T11, the recapture and re-render of both videos. Both were captured again from a reset Docker store on the frozen UI, live on OpenAI, and every assertion passed: Lena 103rd, Inês 40 then 66, 316 ranked, Joris first, her four jobs and AWS opening 25.
- The hiring beat now opens the way P12 built it. Fernquill picks their posted Senior Analytics Engineer job on the hiring start, and the chat opens with its brief and searches. The two hiring lines say they pick their posted job, where they used to say "writes one line", and both say 316.
- The cut's first line still said "102nd". The store moved Lena to 103rd on Nov 28 and the script said so, but `narration.json` didn't, and the script's hiring row still said 313. Both fixed, and `beats.test.ts` now checks that the lines say the numbers the store gives.
- Three lines were voiced again on a Colab T4 in the same voice (Ryan): b1, b4 and w08. Whisper hears every number right.
- The title card shows the Relate logomark and "Built on Relate". The end card shows Archie, the logomark and the trademark and no-endorsement line. `video/build.mjs` copies both files byte for byte at each build, and nothing animates, filters or recolors them. C39 is complete.
- The renders: the cut is 1:45.7 at -14.1 LUFS and the walkthrough 5:38.1 at -14.8 LUFS. The OCR key scan read 887 frames with no hit, and the Settings frames show no key.
- `data/demo-session.rl` is this run's store (Q-040 fixed). Its Source node lists the certification names and its posts carry their own currencies: 8.6 MB, three sessions, a clean scan.
- The README's hero.png and explorer.png were retaken and compared. Nothing in them changed, so they stay; results.png was redone on Dec 2.

Findings:

- `pnpm video:save` refused the first recording. Two School ids are slugs of school names where a place name ending in "sk" runs into the rest of the slug, and the save step's own scan had no word boundary. `pnpm keys:scan` already allowed that case. The save step now uses the shapes and the property reader keys:scan uses, and it still checks the exact `.env` values.
- Colab dropped the first voice VM mid-job, and the lost VM kept the free tier's one T4 assigned for about 15 minutes, so the next start was refused. The agent's permission check blocked releasing it by hand. Waiting for Colab to reclaim it worked.
- In both runs the builder card listed Go (level 4, 6.1 to 6.2 years) beside Kafka and ClickHouse. The lines still describe what's on screen, and the provenance table in `docs/queries.md` now shows Go as well.
- Whisper hears the new b4 take's "Joris leads" as "Yours leads"; the Nov 21 take was heard as "Joris". The voice probably said the Dutch "YOR-is". The author listens and decides.

Next:

- The author looks at the changed frames and listens to the b4 line (P11.T11's gate).
- Dec 7: clone test #2 (P09.T08). Dec 8: round 3 (P13.T10).
- R11: the new replay store adds up to 8.6 MB to a fresh clone. Squashing history before Dec 9 is still the author's call.

Blocked: nothing.

AI used: Claude Code (Claude Opus 5.5) changed the capture, the cards and the save step's scan, ran the capture, the voice and the renders, and checked the frames. Qwen3-TTS 12Hz 1.7B CustomVoice voiced three lines, and faster-whisper small.en aligned them. OpenAI's gpt-6-luna answered the recorded chats.

Hours:

## 2026-12-02 (Wed)

Done:

- A clone-test dry run before the freeze, since the last one (Nov 24) came before the connection pool, the Relate marks and the rebuilt store. On a fresh ubuntu runner at 6b904b3, with no key, the clone reached the README's first result in 63 s: Joris van Dijk 95, Jean-Marie Kohler 93, Isioma Oluwakemi 90, the same three as `docs/media/results.png`. The no-key smoke test passed too.
- The Devpost draft's image gallery is picked: the README's four images, in order, with captions. The architecture diagram stays out, since an image of it would need a renderer download or an outside service while the repo is private; the description links it instead. P11.T11 runs the README capture again after the re-render, so the gallery follows any change.

- The author asked to finish the rest, so the freeze work started a day early. The fix window closed with nothing open (P13.T07). Clone test #1 passed at 95427d2 on the runner (66 s) and on this Mac in a fresh folder with a no-cache build (297 s). That build then ran for over 6.5 hours with the server holding 28 threads and about 644 MiB (DK10); the brief rises to 35 are Docker's health check.
- Round 2's data and docs walk found I-09 only partly done: 168 degrees from places that can't grant them, which D-063's check missed because it used the generator's own rule. Fixed with the rest of the walk's data faults (D-064, Q-032 to Q-039): schools must read as universities or technical schools, builders in ten countries get names from their own country, each full name is used once, and the summary grammar, an anachronism and a mis-encoded school name are fixed. An independent word list finds no misfit school in the rebuilt store. 316 builders now rank for Fernquill's job (314 before); Lena is still 103rd. The README screenshot is recaptured. Eight ideas went to the improvement list (I-10 to I-17).

- Round 2 is complete, and G3 is met a day early. Clone test #1 passed at 9cdfdc0: 71 s on the runner and 269 s on this Mac with a no-cache build. Every checklist row has its round 2 result, on fresh Docker clones with the key file linked in for the live rows on OpenAI.
- The live pass found an S1 (Q-042): "A new builder, from nothing" and "A new company" started their chats as Inês and Fernquill, and the card that followed could rename Inês, titled with the new name. Both are fixed, with a browser test and a server test, and checked live: a new builder is created and Inês is untouched. It also found an S2 (Q-044): a job posted from the hiring chat lost the years its brief asked for. Fixed and checked live.
- R11 fired: the store has been committed six times since Nov 20, and a fresh clone downloads 39 MB. On a slow link that took 14.5 minutes; on a normal one the whole path took 269 s. Squashing the stores' history before the repo goes public is the author's decision.

Next:

- Dec 4 to 6: P11.T11, the recapture and re-render of both videos with the Relate cards, the re-voiced count (316) and a new replay store (Q-040). The author approves the changed storyboard frames first.
- For the author: R11 (squash history before Dec 9 or not), the S3 findings Q-041 and Q-043, and the ideas I-10 to I-19.

Blocked: nothing.

AI used: Claude Code (Claude Opus 5.5) ran the dry run and both clone tests, read their logs, wrote the gallery captions, fixed the generator and rebuilt the store. A Claude Code subagent walked the data and docs read-only and reported the findings, each checked before it was fixed.

Hours:

## 2026-11-28 (Sat)

Done:

- The author approved the canvas's Relate artboards and asked to finish what's left. The app now shows the Relate marks (P08.T12, D-062): the logomark and "Built on Relate" in the footer of every screen with the trademark and no-endorsement line, and the logomark and Archie beside the landing page's Relate section. The landing's run block gained the `.env` step, so it matches the README again (LD03).
- The logomark file picks its color from the system setting, which the app's theme switch can't reach, so the app draws the same two paths in the same two colors and lets the theme pick. A unit test holds the paths and the mascot's bytes to `docs/media/brand/`, and a browser spec checks all four pairings of app theme and system setting, in Firefox and WebKit too.
- I-08 and I-09 are fixed (D-063), and the store is rebuilt. Posts build things their company's industry makes, pay in their city's currency (USD where it moves too fast), and pay contract and part-time work by the hour; the scorer compares an hourly budget in another currency at a rough rate. Summaries name work from the builder's own roles, degrees follow each other at schools that grant them and end before the first job, and about one builder in eight has never worked in their own country, down from 853 of 1,402.
- The rebuild moved two of the video's numbers: Lena is 103rd on Fernquill's job, not 102nd, and 314 builders rank, not 313. The script, storyboard, beat test, capture spec, reset check, README, Devpost draft and `docs/queries.md` say so now; the two narration lines are voiced again at P11.T11. `docs/media/results.png` is recaptured on the new data.
- The profile panel lists degrees newest first, and the Jobs list reads "2.4M INR" and "1.2B VND" instead of thousands of thousands.
- Q-031 (S1): the server leaked a thread for every Relate query. Relate 1.1.0 keeps a thread for each connection and has no close(), and we opened one per read and per write, so Docker's health check alone left the round 1 container at 95,039 threads and 9.7 GB after three days. Reads now share up to 8 pooled connections and the write queue keeps one. Two tests count the process's threads, and QA row DK10 checks it on Docker in round 2. A Docker build of the fix ran 16.7 hours overnight and went from 28 to 33 PIDs.

Next:

- Dec 3: the freeze, clone test #1 and round 2 (DT01 and DT02 get their second read on the new data).

Blocked: nothing.

AI used: Claude Code (Claude Opus 5.5) built the marks from the approved artboards, changed the generator and the scorer for I-08 and I-09, rebuilt the store, found and fixed the thread leak (Q-031), and wrote the tests.

Hours:

## 2026-11-25 (Wed)

Done:

- The organizer answered all five questions on the forum thread (D-061). Judging uses the weighted criteria; the store size, Docker and own-key plans stand. The README now names each provider's model beside where the key goes and points to `.env.example`, and COMPLIANCE.md has four new rows from the answers.
- Planned the follow-up with the author (D-062) and did the parts that need no asset or design approval. The rules now say what the organizer said: section 5 gives the overview's points, section 8 links the brand guidelines. Our copy and the requirements notes follow. The README makes one model key a prerequisite, with OpenAI first and OpenRouter's free model and Gemini's free tier as the no-cost options, and `.env.example` names each default model. `pnpm keys:scan` reads every tracked file and both stores for key shapes, in CI and the pre-commit hook. The Devpost draft has a guide to where to look for each criterion.
- The Neo4j brand guidelines have no Relate files, only Neo4j's own logos and the rules for using them. With the author's yes, three files came from Relate's own site and repo, unchanged: the header banner, the logomark and the Archie mascot (`docs/media/brand/`, sources and SHA-256 in its README). The README header shows the banner, linked to relatedb.ai, with the line that Neo4j doesn't endorse Pathfit (P10.T11).

Next:

- The Relate marks in the app: the Claude Design artboards for the author's approval, then the build (P08.T12). The video cards at P11.T11.
- The author picks I-08 and I-09, or leaves them. Dec 3: the freeze, clone test #1 and round 2.

Blocked: nothing.

AI used: Claude Code (Claude Opus 5.5) read the organizer's reply and recorded it, planned the follow-up with the author, and wrote the README changes, the key scan and the judge guide.

Hours:

## 2026-11-24 (Tue)

Done:

- The author asked to complete everything. I-06 (one voice for the hero roles) and I-07 (a pasted JD searches at once, D-060) are done, and Q-015 is fixed: Gemini and OpenRouter read a pasted JD with the parser now.
- Round 1 is complete. Every row in `plan/QA.md` has its R1 result, from a fresh Docker clone with no cache, Chrome on that build, and the scripted server for the settings rows. CI runs the key-free paths in Firefox and WebKit too.
- A docs and data walk found a clean-room term in one generated builder's name inside both stores (Q-019), two names of well-known real people (Q-020), the certifications missing from the licenses page (Q-021) and README screenshots of the removed Search page (Q-022). All are fixed: the generator redraws a blocked name, a store scan runs in CI and the hook, two names are changed, and the screenshots are recaptured.
- The second live pass, on OpenAI, Gemini and OpenRouter, found five more faults (Q-026 to Q-030), among them the same project counting twice and EUR pay posted as USD. All are fixed with tests and checked live again.
- The organizer thread still has no replies.

Next:

- The author picks I-08 and I-09 (realism of generated posts and profiles), or leaves them.
- Dec 3: the freeze, clone test #1 and round 2.

Blocked: nothing.

AI used: Claude Code (Claude Opus 5.5) made the fixes, ran round 1 in Chrome and on the three providers, and kept the records. A Claude Code subagent walked the docs and the data read-only and reported findings, each checked before it was fixed.

Hours:

## 2026-11-23 (Mon)

Done:

- The author set the release dates: nothing is posted before Dec 9, the repo and the unlisted videos go public on Dec 9, and the entry is submitted on Dec 10 (D-058). G4 and G5 moved, and the release tasks in P09, P10 and P11 carry the new dates.
- P13 planned: test every screen and flow until then, by hand in Chrome on the Docker build and by an automated sweep. `plan/QA.md` holds the checklist (79 rows, three rounds) and the findings.
- The sweep spec checks every route at 375 and 1280 px in both themes for console errors, failed requests, sideways scroll and serious axe findings, and walks them all with reloads and back and forward. Its first run found two accessibility faults, both fixed (Q-001, Q-002).
- The clone-test workflow: a fresh GitHub runner clones the repo as the README says and must reach a match within 10 minutes, with no key.
- Round 1 started a day early in Chrome, on a fresh clone built with no cache as `pathfit-qa` and run with no key. The key-free half of the search, results, jobs, job post, settings, chat start, explorer and replay checks are done. It found nine faults (Q-003 to Q-011) and five ideas (I-01 to I-05), all in `plan/QA.md`. None stops a judge. The two S2 copy and parser faults are the footer's claim that every company is made up, and a pasted JD's single pay figure and "8+ years" being dropped.
- The organizer thread still has no replies.
- After round 1 the author asked for no form at all: candidates and recruiters both go through the AI chat, and nothing is matched without a key (D-059). The search page, its brief form and paste box, the hiring start's paste box, the Jobs filters and `POST /api/parse-job` are gone. Every round 1 finding is fixed, with the four ideas the author picked (I-01, I-03, I-04, I-05).

- Round 1's live pass ran on OpenAI, Gemini and OpenRouter on a fresh Docker build. It found three faults, all fixed in f29fc91: find_jobs couldn't filter (with the Jobs filters gone, that left no way to narrow), a model asked for a confirm that was already given, and a hiring reply read the scores as the ranking. Gemini was overloaded for a while and cut some replies short; a second run passed.

Next:

- The live rows still open (apply_to_job, read_profile), the cross-page checks and the docs walk (P13.T06), and the clone-test workflow on the final commit.

Blocked: nothing.

AI used: Claude Code (Claude Opus 5.5) planned P13 with the author, wrote the checklist, the sweep spec, the clone-test workflow and the fixes, drew the chat-only screens on the Claude Design canvas for the author's approval, built them, and kept the records.

Hours:

## 2026-11-22 (Sun)

Done:

- P12, data that reads as real and job-first search, from plan to acceptance:
  - The author signed in to Kaggle, and Claude Code downloaded both datasets through the author's browser into the gitignored raw folder. The job CSV is pinned by SHA-256.
  - The LinkedIn sample failed its gate: 85 of 1,000 profiles in software, two titles shared by five people, against about 25. It's dropped (D-057), and the raw files went to the Trash at the author's word.
  - `job-roles.json`: 31 software roles, 11 benefit bundles and 884 company names from the CC0 dataset, through a column allowlist.
  - Generator v2: every post has a body adapted from the dataset role that fits its stack, careers take dataset titles and role descriptions, schools are real universities, and some earlier roles are at real companies in the same industry, which never post. New fields come from forked streams, so every embedded text is unchanged and the video's numbers hold (0.877, 313, Inês 40 to 66).
  - The author approved the four screens as drawn. `/jobs`, `/jobs/:id`, the hiring start (a post, a pasted JD or the chat), the brief form's paste box and the career panel are built, with an e2e spec on the scripted model.
- The author approved the built screens against the canvas (P08.AC4) and the README's tools and AI statement (P10.T04), and gave the Devpost username for the team table.
- The organizer thread still has no replies.

Findings:

- Opening the committed `.rl` with the relate CLI without `--read-only` rewrote the bundle, and the golden sha check caught it. The build is deterministic, so a rebuild fixed it; the store is only ever opened read-only now.
- New aliases in `skills.yaml` change the store, so `pnpm data:check` failed in CI until the store was rebuilt with them.
- An e2e test that sent a second message while the first turn still streamed lost it now and then; the chat ignores a send during a run. The test waits for the turn to end.

Next:

- P11.T11 after the freeze: recapture both videos on the new UI. The narration's numbers didn't move.
- Clone test #1 on Dec 3.

Blocked: nothing.

AI used: Claude Code (Claude Opus 5.5) analysed both datasets, downloaded them in the author's signed-in browser, wrote the extractors, generator v2, the JD parser's UI, the Jobs pages and the tests, and kept the records. Claude Design held the four approved screens.

Hours:

## 2026-11-21 (Sat)

Done:

- The author signed the Colab CLI in, and the voice ran on a Colab T4. Whisper scored the audition: Qwen3-TTS's "Ryan" 7.1% of words misheard, Aiden 7.6%, the designed voice 16.5%. Ryan voiced all 19 lines (91.4 s for the cut, 318.7 s for the walkthrough), and the audition went to the author to veto (D-055).
- Both videos rendered. The Devpost cut is 1:43.9, under the 2:00 limit, at -13.9 LUFS. The walkthrough is 5:39 with eleven chapters. Both lint with 0 errors.
- P11.T10: `tools/video/keyscan.mjs` reads every frame's text with macOS's OCR (`tools/video/ocr.swift`) and found no key in 886 frames. The Settings frames were checked by eye. AC5 is met.
- `pnpm video:finish` now voices in batches of four lines, takes `--skip-voice`, and `voice.mjs --lines` re-voices single lines.

Findings:

- `colab status` exits 0 for a session that doesn't exist, and `colab exec` gives up after 30 s unless told otherwise. Long execs lost their websocket ("Connection was lost"), and the CLI then hung. tts.py now runs as its own process, polled through the file API.
- torch says a T4 supports bf16, but it only emulates it. fp32 was faster (2.4 s against 3.2 s of compute per second of audio). Two fp32 models at once ran the T4 out of memory, so tts.py keeps one.
- Colab's runtime is Python 3.13 on CUDA 13. faster-whisper's GPU backend wants CUDA 12, and its file reader passes an argument Colab's PyAV dropped, so it aligns on the CPU from samples (10 s for a 15 s line). Kokoro's install ran past 5 minutes and left the audition.
- Colab took the VM back mid-walkthrough after about two hours, which cost eight voiced lines. Batches of four cap the loss.
- The voice laughed before a line that opened on "ee-NESH", and said "ugh" before the shortest line once. Mid-sentence the respelling reads cleanly. Lines no longer open on a respelled name, and tts.py voices a line again when Whisper's first word isn't in the script. "Postgres-Q-L" came out garbled, so the voice says "Postgres".
- CI's browser check failed once on a real race: on /chat, Start chat chose its target before the settings had loaded, so a held key looked like none and the click went to Settings. The button now waits until the key state is known, and a test slows the settings read to hold it there (it fails on the old page).
- The estimated timing had hidden two edit faults in the walkthrough: a "cut -0.6 s" label and a redraw played twice. The build now warns when a segment steps back in its clip.

Next:

- The author listens to both videos and uploads them unlisted to YouTube (P11.T07). Then the links and chapters go into the README and `plan/devpost.md`.
- P11.AC3 is the author's call on the review pass.

Blocked: nothing.

AI used: Claude Code (Claude Opus 5.5) fixed the Colab voice pipeline, reviewed the renders frame by frame, and wrote the key scan. Qwen3-TTS 12Hz 1.7B CustomVoice generated the narration, and faster-whisper small.en aligned it.

Hours:

## 2026-11-20 (Fri)

Done:

- P08 step 3, the chat flow (T04, T05, T10): Settings with the key form, the chat picker, and the chat over SSE for all three lanes. Tool lines, the confirmation card with its station diff, the results, jobs and explanation cards, stop and pick up, and the builder's routes drawing in after Confirm. Checked in the browser at desktop and phone width, in both themes.
- `pnpm serve:scripted` for UI work with no key (D-048). The whole flow was clicked through on it first.
- A short live run on `gpt-6-luna` on a throwaway store: Inês went from partial (40) to match (66) on one card, and Fernquill's chat explained her match down to her own sentence.
- P08 step 4, the explorer and the replay (T07, T09). The explorer draws a node's neighbourhood as routes or freely, with the turn that wrote its chat facts on its own line, and the panel follows a fact back to the user's sentence. The replay steps through a session with the facts each step wrote. Each links to the other, and both read the recorded store with `?from=replay` (D-049). Checked in the browser at desktop and phone width, in both themes, on the scripted server.
- P08 step 5, the states (T11). A message for each of the 33 error codes, provider failures in chat told apart from server bugs, a boundary so a broken screen is never blank, and `/states` showing them all. Checked in the browser, with the scripted model failing on cue.
- P08 step 6, Docker and tests. The image builds and serves the UI. AC1, AC2 and AC3 are met and checked by tests: the no-key paths walked in Chromium (2, 2, 1 and 3 clicks), component tests for near misses and every error code, and the chat flow on the scripted model. A token test and 28 screenshots stand for AC4, which waits on the user's comparison with the canvas.
- G2 met, nine days early (D-051). The builder, find-work and hiring lanes ran end to end in the Docker image on the real key from `.env`. The key appears nowhere in the container's logs, its store or the new fixtures.
- `pnpm web:live` walks the video's flow in Chromium on a real model, against a server that already holds a key, and saves a screenshot per beat for the storyboard. Two runs from a reset store took 21 and 24 seconds.
- Reran the live provider matrix before G2 (R08): 27 checks, a Loom turn and the AC1 conversation pass on OpenAI, Gemini and OpenRouter. The fixtures are re-recorded.
- Planned P10 and started it ten days early. Step 1: `docs/queries.md`, nine paste-ready queries, each printed with its result and checked in CI through the Relate CLI (D-052). One pattern, `-[:IMPLIES]->{0,2}`, returns a builder's direct and implied routes together.
- P10 step 2: README v1 on the organizer's template (T01, T05, AC3), with the data and tools tables and a draft AI-use statement for the user to approve. The first-result `curl` was unquoted, and zsh, the Mac default, reads its `?` as a glob and fails, so it's quoted now.
- P10 step 3: `docs/ARCHITECTURE.md` (T03), three Mermaid diagrams checked with the renderer: the components, one chat turn from sentence to confirmed facts, and one match from brief to routes.
- P10 step 4: the Devpost draft in `plan/devpost.md` (T06 in progress). It waits on the videos, the gallery, the AI-use wording and the form's custom questions.
- Rehearsed clone test #1 with the new README: a fresh clone from GitHub reached the first result with no key in 271 s from a no-cache build, and the in-container query paths worked as written (R05).
- Planned P11 in plan mode and started it early. The author changed how the videos are made (D-053): footage of the running app captured by Playwright, a generated voice made on Google Colab, and the edit in HyperFrames, in companion flow with a storyboard first. The chat runs on the key from `.env`, so no key is typed on screen.
- P11 steps 1 and 2: the script moved to the third person for one narrator, with its lines in `video/devpost-cut/narration.json` and a table of every number the voice says. `tools/video/beats.test.ts` pins those numbers on the committed store in CI. `tools/video/tts.py` and `voice.mjs` make the voice on Colab; they wait on the author signing the Colab CLI in.
- P11 capture tools: `pnpm video:reset` resets the Docker store and checks the state the video starts from, `pnpm video:capture` drives the cut's beats on the real model and records each as a 1920x1080 clip with marks for the edit, and `pnpm video:save` clones the store, scans it for keys and opens it read-only. Two draft captures on today's UI passed all six beats, including the post-chat numbers (Inês at match 66, her four jobs, AWS opening 25). A dry run of the save gave 8.2 MB with three sessions and a clean scan.
- The author approved the cut's storyboard and asked for everything to be completed. HyperFrames general-video in companion flow: `frame.md` from the app's tokens, `STORYBOARD.md` (8 frames), and `video/build.mjs`, which builds each video from an `edit.json` (D-054). Lint has 0 errors on both, and the snapshots were checked by eye.
- Every capture ran in one order (`tools/video/capture-all.mjs`) and passed: the walkthrough's key-free chapters on the committed store, the cut's six beats on `gpt-6-luna`, the explorer, the session save, a rebuild, the replay, and the terminal. `data/demo-session.rl` is committed (three sessions, clean key scan, 8.2 MB), with two queries on it in `docs/queries.md` that walk from Inês's new skills back to her sentence.
- The walkthrough is narrated in eleven chapters (`video/walkthrough/narration.json`), built at 5:33 on estimated timing. The README has a GIF of Confirm redrawing Inês's routes, and the Devpost gallery list has it plus an explorer still, both from the footage.

Findings:

- **The model names people, not ids.** Asked "Why is Inês Duarte a match?", `gpt-6-luna` called `explain_candidate` with her name, because she wasn't in the five results it had seen. The tool only took ids, so it failed. It now takes a full name, ignoring case and accents.
- **The model misread "below the level asked" as a near miss.** The tool text said "match, score 66", but the model still called Inês a near miss. The text now says what the label means, and the hiring prompt defines all four. In a fresh chat the model got it right.
- A stopped turn loses the text that was streaming: Loom stores whole model responses only, so "Pick it up" asks the model again.
- One pattern comprehension cost 4 seconds. The name lookup first read each job's company with `[(co:Company)-[:POSTED]->(n) | co.name][0]` over 10,581 nodes, and the explorer sat on "Looking for…". As two plain reads joined in JS it takes 5 ms, and a cold lookup is now 245 ms.
- Stop read as "This chat is still answering". The chat reloaded the session the moment the stream dropped, while the server was still winding the run down, and stayed on that answer. It now waits for the run to stop, about a second at most.
- The approved match row puts the label beside the score when the headline is short and under it when it's long, so a list of near misses looks ragged. The port matches the design system exactly, so it's left for the user's AC4 review.
- The error boundary broke new chats, and only a browser check found it. Keyed by the URL, it remounted the chat when `/chat/new` became `/chat/<id>` after the first message, which dropped the stream and left the turn open. It now resets when the URL changes but never remounts a working screen. Step 6's browser check must send a first message in a new chat.
- The find-work lane had the hiring lane's label slip. It called Fernquill's role a near miss because Inês's ClickHouse is a level short, and wrote scores as "94% fit". Its prompt now has the hiring prompt's label rule and says scores aren't percentages. The next run said "match, score 66" and named the level as a flag.
- Model replies use "- " lists, which showed as "-Senior Backend Engineer". The chat now draws them as bullets.
- The latency test failed once (p95 over 300 ms) while the container, two dev servers and the live tests all ran on this Mac. Run alone it passes.
- A skill's neighbourhood filled up with roles. Kafka has hundreds of `USED` edges, so the first 60 neighbours were all role titles. The query now ranks the taxonomy first, then the jobs that require the skill, then the builders who hold it.
- The script said Fernquill's search left "52 more one skill away". The ranker gives 51 near misses, and no screen shows that number, so the line is gone. Lena is 102nd only before Inês's chat; afterwards she's 103rd, so beat 1 is always captured first from a reset store.
- Inês isn't recalled for Fernquill's job before her chat (no skill of hers reaches either must-have), so her "partial, 40" comes from scoring her alone, the way her routes panel does.
- ffmpeg 9 counts the last frame of a concat list twice when it's repeated, so every clip's final hold came out doubled (up to 5 s too long). The recorder now cuts the output to the measured length, and each clip matches its marks to within a frame.

- The landing's "1st / 102nd" stat only shows on phones; on a desktop the 102nd is in the paragraph and at the end of Lena's dotted line, so the cut points there.
- The explorer's first context fold is open by default, and the first capture clicked it shut on camera. The capture now points at it instead.
- The voice is the one step left that needs the author: the Colab CLI has no credentials until they run the `gcloud auth application-default login` consent once.

Next:

- The user compares the 28 screenshots with the canvas for P08.AC4.
- P10 docs ahead of schedule: README v1, `docs/queries.md`, the architecture doc, the tools and AI statement, data licenses.
- P11: once the author signs the Colab CLI in, the voice, then the renders of both videos for review, the frame check (T10) and the upload. P09 clone test #1 on Dec 3.

Blocked: nothing.

AI used: Claude Code (Claude Opus 5.5) wrote the chat flow, the explorer, the replay, the states, the scripted server, the Docker web stage and the tests (unit, component and browser), clicked through the screens in a browser, ran the live check with the key in `.env`, and for G2 reran the live provider matrix and wrote and ran `pnpm web:live`, on the user's keys.

Hours:

## 2026-11-19 (Thu)

Done:

- Planned P05 and finished it, a week before its hard date (Nov 26). Loom is two packages:
  - **`@pathfit/loom`:** the engine. Sessions, turns, model responses, tool calls, executions and confirmations are all nodes in the Relate store, and status is derived from them (D-031 to D-033).
  - **`@pathfit/loom-openai`:** the P02 transport, lifted out of the spike.
- Tests:
  - **Fake-provider suite (AC1):** 19 flows, including confirmations, cancel, a crash mid-tool, limits and provider errors.
  - **Provenance (AC2):** one Cypher query walks from any fact a tool wrote back to the user's words.
  - **Real providers (AC3):** OpenAI, Gemini and OpenRouter each ran one real turn and made the same graph shape as the fake provider. CI replays those recordings with no keys.
- Rewrote `plan/design/engine.md` as the build spec. It answers the four open questions from the seed notes.
- Finished P04, part by part as the user asked, instead of on Nov 28 and Dec 2:
  - **Skills (T02):** 426 skills with 211 aliases and a new Security category. 90.3% of the skills a job can require have a near miss.
  - **Text:** rewritten templates (D-035).
  - **Hero personas (T08):** `data/sources/personas.yaml` with Inês, the chat builder, and four hero jobs (D-034).
  - **v1 store:** 8.15 MB with 2,012 builders, and the five golden checks pass (AC5).
- Planned and finished P07 before P06, because P06's search tools need the ranker. The user chose the order. The ranker is in `packages/pathfit/src/match`, and [matching.md](design/matching.md) is its build spec.
  - Cypher returns the graph facts and paths, and a pure TypeScript scorer ranks them (D-037).
  - Search and reverse match share one scorer, and `pnpm match` prints results with their paths.
  - All three acceptance checks pass on v1. For job A, vector search alone puts 3 Postgres-only builders in the top 10 and the ranker puts none. Every hero persona lands where the video needs it, and p95 latency is 157 ms over 60 runs.
- Planned and finished P06 right after, now that the ranker existed. [lanes-and-tools.md](design/lanes-and-tools.md) is its build spec.
  - `apps/server`: a Hono server with the key-free API and three chat lanes over SSE: builder, hiring (one brief per session, D-041) and find work.
  - Chat-written claims come from dated evidence, like the seed (D-040). Every chat fact traces back to its sentence through one query (AC2).
  - Keys are held in memory and redacted from errors, logs, SSE events and responses (AC4).
  - `pnpm chat` is a terminal client for rehearsing the video before the UI.
  - AC1 passed live on all three providers: a new builder's four messages made him a strong match for job A.
- P09, before P08 as the user asked: T01 to T06 done, with T07 to T09 left for the clone tests.
  - `docker compose up` builds a 224 MB image, clones the committed store into a volume, and serves with no key.
  - It passed the smoke checks natively on arm64 and under emulation on amd64. CI builds and checks it on every push, including a `down -v` reset.
  - A fresh-clone rehearsal with no cache reached a match in 170 s. The README says how to run it, with and without Docker.
  - G1 is met, five days early (D-044).
- P08 build, steps 1 and 2 in the evening: `apps/web` with the shell, the landing page built from live data, the design system ported to React, search with stored jobs or a typed brief, and results with routes, label filters, the score breakdown and the vector comparison. The server gained query traces, the comparison endpoint and serving the built UI.
- P08 design, ahead of its Nov 21 start: the transit-map design system and 14 screens in Claude Design, approved by the user (T01, T02, D-047). After review the user asked for a proper landing page and a chat flow through Settings, with no "no key" labels (D-045), and for two videos (D-046).
  - The system has 15 components. The user took all ten design suggestions, so it adds a Cypher fold under every result view, a slope chart of vector rank against route rank, stations that open the explorer, "from chat" links into the replay, and one draw-in animation when a confirmed card changes a route.
  - Every name, rank, score, near-miss sentence and query time on the screens comes from the v1 store. The reach query returns 82 rows in 3.8 ms, and the builder lane's context query takes 9.8 ms.

Findings:

- **A committed Relate write survives SIGKILL.** The crash test kills the process inside a tool after `running` is committed, and the reopened store still has it. P01 had only checked that the lock is released.
- **Replays are exact.** Replaying a recorded turn makes Loom send the same request bodies it sent live, byte for byte, with Gemini's thought signatures in the second request.
- **Each open Relate Database reserves memory, and none can be closed.** It's about 200 MB of address space and 68 MB of private data per store, but only about 0.5 MB resident. CI failed the crash test with `spawnSync ENOMEM`, because the test worker already held about 15 stores. The crash test now has its own file and forks first. The server opens only one or two stores, so it isn't affected. Recorded in `plan/spikes/relate.md`.
- **The generator had three silent bugs that v0 hid.** Backend stacks almost never got a SQL database (SQL counted as a language to know first), services that are part of a cloud were never picked (the cloud slot came last), and a skill couldn't bring along one it implies from the same slot (Tailwind and CSS). Growing the catalogue made them visible. PostgreSQL went from 189 builders to 454.
- **A short query hides the vector trap at v1.** "ClickHouse analytics database" finds real ClickHouse builders, because their summaries name it. A full job description puts the Postgres-only decoy first, so that's what the trap check and the video use (D-036).
- Speed in Relate depends on where a query starts. The same facts took 234 ms to 1.3 s starting from the builders, and 2 to 19 ms starting from skills or industries. Reach over a hundred keys was ten times faster with `IN $keys` than with `UNWIND`. Reading evidence rows for every candidate cost 120 ms, counts cost 19 ms, so scores read counts and rows are read only for the page shown.
- Comparing an hourly rate with a salary was wrong. Converting yearly budgets at 1,800 hours flagged every hero persona as over budget (Joris charges $95/h against $58/h). Rates now compare only with hourly budgets (D-038). Generated builders still run about 15% over their own seniority's hourly budgets, which is a calibration gap in the data.
- The starting score weights held: the golden tests passed with them, so nothing was tuned by hand.
- **The vector trap makes a good picture.** Of vector search's top 10 for job A, only 3 are in the ranker's top 10. Lena, first by similarity, is 102nd by route, and two more Postgres-only builders drop to 134th and 183rd. That slope chart is now the first beat of the video.
- The server can send three error codes the first design had no words for: `no_chat`, `unknown_session` and `bad_state`. They have their own messages now, so AC3 covers every code the server sends.
- A provider's 401 quotes the API key back, and before P06 that text went straight into the graph (`Entry.error`) and the event stream. The key is now scrubbed in `loom-openai` before it becomes an error, and again in every server log line, SSE event and error response (D-042).
- Only confirmation cards were being stored, so a reloaded session lost its search results and explanations. Loom now stores every card on its execution.
- Even the free models handle the full profile schema. Gemini's free `gemini-3.5-flash-lite` and OpenRouter's free Nemotron each turned four plain messages into four correct cards, though they took 70 s and 52 s against OpenAI's 17 s.
- The lanes feed each other through the graph. A job posted in one test's hiring chat became Inês's best fit in a later find-work chat, ahead of the seeded job D, with no code connecting the two.
- The committed `data/pathfit.rl` is mode 0600 in this working copy, because `relate clone` writes it that way; git stores 0644. The image couldn't read it as the `node` user until the Dockerfile set the mode. `COPY --chmod` set the directory to 0644 too and broke it, so a plain `chmod` does it.
- Two containers can share one Relate directory store: the server writes, and `relate serve --read-only=live` on a read-only mount of the same volume followed its commits within 2 s.
- `onnxruntime-web` (140 MB) comes with the transformers library but isn't needed under Node; the embeddings are identical without it.
- Recorded provider replies are mostly streaming chunks. Dropping the recorded requests (each repeats the whole prompt and history) cut the AC1 fixtures from 1.06 MB to about 330 KB.
- **The live run cost almost nothing.** The OpenAI turn used about 380 input and 35 output tokens on `gpt-6-luna`, under a cent. The Gemini and OpenRouter models are free.

Next:

- G1 is met (D-044). G2 (Nov 29) needs both lanes end to end in Docker with a real key: the lanes run with the key in `.env`, so that's a check, not new work.
- Build `apps/web` to the approved screens, step by step (P08's detailed plan). P09's clone tests stay on Dec 3 and Dec 7.
- Watch the organizer questions thread (still 0 replies).

Blocked: nothing.

AI used: Claude Code (Claude Opus 5.5) planned P05 with the user. It wrote both Loom packages, the test suites and the build spec. It ran the live provider turns with the user's keys. It also planned the rest of P04 with the user. It curated the 250 new skills, wrote the hero personas and their text, fixed the generator and wrote the golden queries. It planned P07 with the user, measured the query shapes on v1, and wrote the ranker, its tests and matching.md. It planned P06 with the user, wrote the server, the three lanes and their prompts, the tests and lanes-and-tools.md, and ran AC1 live with the user's keys. It planned P09 with the user and wrote the Dockerfile, compose file, smoke test, CI job and README section, then built and checked both architectures. It planned P08 with the user, suggested the ten design additions the user accepted, and made the design system and the screens in Claude Design from the store's real data.

Hours:

## 2026-11-18 (Wed)

Done:

- Analysed the hackathon: every Devpost tab, every link, the rules and the Relate docs (159 pages). Wrote `docs/requirements/`. Bumped the Relate version notes to 1.1.0, which shipped on Nov 17.
- Settled the idea: Pathfit, a chat-first hiring app on a Relate graph where every match is an explained path, running on our own agent engine, Loom.
- Researched the store layout, Docker and sharing options in the Relate docs. Checked data licenses (O*NET, ESCO, GeoNames, MiniLM).
- Wrote the master plan in `plan/`: 12 parts, 6 gates, schedule, cut list, risks, compliance map, design notes. Added the status generator.
- Trimmed `docs/requirements/` for publishing. Created the private repo with topics and an MIT license.
- Confirmed Devpost registration for the hackathon.
- Finished P00: pnpm workspace, TypeScript 7 strict base, Biome, Vitest with 9 tests for the status generator, the pre-commit hook (denylist, size guard, status), CI with three jobs, and the organizer questions draft.
- Posted the organizer questions as Devpost forum topic 45915 (the user completed the reCAPTCHA).
- Recorded the UI direction: designs first in Claude Design, new style, approved before code (D-018).
- Finished P01, two days early: pinned and signature-checked Relate installer, 25 spike checks passing on macOS, Linux arm64 and amd64 (Docker and CI). Found that Relate's Linux builds need glibc 2.39, so the base image is trixie (D-019). Relate's half of G0 is a go (D-022).
- Planned P02 and started it a day early. The embedding half is done: MiniLM pinned by revision and hash, fp32 vectors identical across macOS and Linux (drift under 1e-12), 3k texts in 9.5 s in arm64 Docker, loads with no network. The 8-bit model drifts 0.01 across platforms, so it's out. Blocked onnxruntime-node's CUDA download on linux/x64.
- Built the provider transport (one OpenAI SDK client for all three providers), the normalizer that keeps Gemini's thought signatures and OpenRouter's reasoning details for the next turn, and a replay harness that runs in CI without keys. The live matrix is written and waits for keys.
- The pre-commit denylist caught an upstream file name that contains a denylisted word. Resolved by not pinning that file, since its model was rejected anyway.
- Finished P02 with the user's keys. Chose free or cheap models from price pages and one probe each: `gpt-6-luna`, `gemini-3.5-flash-lite` (free) and `nemotron-3-ultra` on OpenRouter (free). `gemini-3.8-flash` answered 503 "high demand", so it's an override. All three pass the full matrix, streaming tool calls included. Found that Gemini refuses a turn without its thought signature, streams `stop` with tool calls and answers a bad key with a 400, and that `gpt-6-luna` takes tools in Chat Completions only with reasoning off. 34 fixtures recorded and replayed in CI.
- G0 met, two days early (D-026).
- Planned and finished P03, two days early: `packages/relate-kit` with the store registry, the write queue, boot from the seed, idempotent DDL, named queries, the read-only replay store, health and shutdown. 28 tests. Without the queue 49 of 50 concurrent writes conflict; with it all 50 commit. The seed's bytes never change, and after SIGTERM the store reopens in 57 ms (D-027).

- Planned P04 and committed the v0 store, four days early:
  - **Sources:** O\*NET 31.0 and GeoNames, pinned by SHA-256.
  - **Ontology:** 172 curated skills. The validator caught three wrong release years.
  - **Generator:** seeded careers that respect release years.
  - **ClickHouse case:** built in on purpose; 8 of the top 20 vector hits for ClickHouse are Postgres-only builders.
  - **Store:** `data/pathfit.rl` at 1.34 MB, with a determinism check in CI.
- Two findings:
  - **O\*NET co-occurrence is too coarse for near misses.** Its raw weights paired Django and Cassandra, so it's limited to substitutes.
  - **Relate stores vectors at about 17 bytes per dimension.** Rounding to 4 decimals cut that by 3.5x (D-030).

Next:

- Watch the organizer questions thread for replies and record the answers.
- P05 (Loom) plan-mode session. P04 v1 (about 400 skills, 2k builders) and the hero personas later in the window.
- P08's design system in Claude Design (D-018) around Nov 21.

Blocked: nothing.

AI used: Claude Code (Claude Opus 5.5) for researching the hackathon pages and Relate docs, brainstorming the concept, drafting the requirements docs and this plan, and writing the status generator, its tests, the git hook, the CI workflow, the Relate installer, the model fetcher, both spike suites, the provider transport and relate-kit. Model choices were made with the user's keys from each provider's model list and price page. A Claude Code subagent read the Relate docs and release assets for exact syntax and Linux requirements. Claude Code subagents for read-only exploration and for a second opinion on the plan.

Hours:
