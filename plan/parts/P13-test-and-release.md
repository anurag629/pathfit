---
id: P13
name: Test everything, then release
start: 2026-11-23
due: 2026-12-10
depends: [P08, P09, P12]
gate: [G3, G5]
---

# P13 Test everything, then release

## Goal

Every screen and flow a judge can reach works on the build we submit, checked by hand in Chrome on the Docker build and by an automated sweep in CI. Nothing is posted before Dec 9, and the entry is submitted on Dec 10 (D-058).

## Scope

In:
- A checklist of every screen, flow and doc, run three times: round 1 now, round 2 at the freeze, round 3 on the release candidate.
- An automated sweep of every route in CI.
- A clone test on a fresh GitHub runner, started by hand.
- Fixes for what the rounds find, and improvements the author picks before the freeze.

Out:
- Posting anything before Dec 9: no Devpost save, forum post or video upload, and the repo stays private.
- New features after the Dec 3 freeze.
- Typing a live key into any field. Live chats use the keys the server reads from `.env`.

## Deliverables

- `plan/QA.md`: the checklist and the findings
- `apps/web/e2e/sweep.spec.ts`
- `.github/workflows/clone-test.yml`
- Fixes, each with a test that would have caught it

## Acceptance

- [ ] P13.AC1 Every row in `plan/QA.md` passes on the commit that is submitted
- [ ] P13.AC2 No S1 or S2 finding is open on Dec 8
- [ ] P13.AC3 The sweep spec passes in CI on every commit from its first

## Tasks

- [x] P13.T01 `plan/QA.md`: one row per check with its result, the commit and a finding link, and the findings list with severities
- [x] P13.T02 The sweep spec:
  - every route at 375 and 1280 px, in light and dark
  - no console error or failed request
  - no horizontal scroll at 375 px
  - no serious or critical axe finding
  - each route survives a reload and back and forward
  - runs in CI with the rest of the e2e
- [x] P13.T03 The clone-test workflow:
  - started by hand, with a `public` input
  - clones with the job's token while the repo is private, anonymously once it is public
  - follows the README word for word, then runs the smoke check with no key
  - fails past 10 minutes
- [x] P13.T04 Round 1 in Chrome on the Docker build: every key-free area in the checklist
- [x] P13.T05 Round 1 live: every chat lane and tool on each provider with a key in `.env`
- [x] P13.T06 Round 1 cross-page checks and the docs walk. The findings and an improvement list go to the author
- [x] P13.T07 The fix window to Dec 2: S1 and S2 first, each with a test, then the improvements the author picked, each checked again in Chrome
- [x] P13.T08 Firefox and WebKit smoke of the key-free path
- [x] P13.T09 Round 2 on Dec 3: the whole checklist on the clone test #1 build
- [x] P13.T10 Round 3 on Dec 8: the whole checklist on the release candidate commit

## Detailed plan

Planned on 2026-11-23 in plan mode, after the author asked to post and submit nothing until the end, and to test every part in Chrome until then.

1. **Two layers.** The sweep spec catches what a machine sees on every route (console errors, layout at phone width, accessibility, reloads) on every commit. The Chrome pass is the judge's path, `docker compose up` from a clean clone, with a person's eye on each flow.
2. **Live chats.** The server reads the keys in `.env` at boot, so the Chrome pass never types one. Each provider with a key gets one pass, switched with `PATHFIT_PROVIDER` and a restart, on the cheap default models. The settings page's paste-a-key flow is tested on the scripted server with the made-up e2e key, since that server never calls a provider.
3. **Findings.** Each gets an ID (Q-001 and on), steps to reproduce and a severity:
   - S1: a judge can't run it, or a demo beat fails
   - S2: visibly wrong (a wrong number, a broken link, a console error, a broken layout)
   - S3: polish

   S1 and S2 are fixed. S3 items and ideas go on an improvement list the author chooses from. A fix that changes how a screen looks goes through Claude Design first (D-018).
4. **After the freeze.** Only S1 and S2 fixes, before the Dec 4 recapture when they change a screen. After the repo goes public on Dec 9, only S1 fixes.

## Notes

- 2026-11-23:
  - `plan/QA.md` has 79 rows in 11 sections, a column per round, and the findings and improvement tables.
  - The sweep spec runs 65 checks against the scripted server in about 1.7 minutes. Axe runs at 1280 px only, since contrast and names don't change with width. Its first run failed five checks on two faults:
    - Q-001: the Cypher blocks scroll sideways but couldn't take focus. They take focus now. Biome's noNoninteractiveTabindex disagrees with axe here, so the line carries a biome-ignore with the reason.
    - Q-002: the replay's next-step preview, at 75% opacity, put its small text at about 3.5:1 in light mode. At 90% it is 4.9:1.
  - `@axe-core/playwright` 4.14.0 is a dev dependency of the web app.
  - The clone-test workflow passes actionlint, and its first run passed on a fresh ubuntu-latest runner at da60712: 65 s from `git clone` to the first match, with no key.
  - The same on this Mac, in a fresh folder with its own compose project (`pathfit-qa`) and a no-cache build: 280 s. The project name matters on a machine that ran Pathfit before: `compose.yaml` names the project `pathfit` and the image `pathfit:local`, so a plain `docker compose up` in a new folder would reuse the old volume, and the old image if one exists.
  - In CI the sweep's reload and history walk took over a minute (about 47 navigations), past the 60 s default, so that one test has 240 s. Locally it takes about 40 s.
  - The author's review of round 1 (D-059): no form anywhere, matching only through the hiring chat, the Jobs list without filters, and I-01, I-03, I-04 and I-05 picked. Three commits fixed the faults that don't change a screen (a120f75, c03ea07, 0b2ce89). The changed screens were drawn on the Claude Design canvas (version 21) and approved, then built: `/search` and the forms are gone, the hiring start shows each post as a card, the chat start shows adding a key as step 1, the results page links back to its chat and shows the about text and certifications, and the landing sample card's buttons are drawn, not live. Every finding from round 1 is fixed.
  - The live pass on the Docker build at f29fc91, with `.env` linked into the test clone and the provider picked by a compose override that stays out of the repo. Four chats on each provider, driven through the API: a recruiter from a post (search, then explain the second), a pasted staff JD with one pay figure and "8+ years" (then post it), Inês asking for Go jobs in Berlin or remote in Europe (then about the first), and a builder from nothing.
    - OpenAI (gpt-6-luna) found Q-012, Q-013 and Q-014, fixed in f29fc91, and then passed all four. The pasted JD read as "Staff Platform Engineer", 8+ years, up to 130000 EUR a year.
    - Gemini (gemini-3.5-flash-lite) was overloaded on the first run: one 60 s timeout, one "high demand" error from Gemini, and three replies that stopped after one or two tokens, which Gemini's own usage counts confirm. A second run passed all four, at up to 51 s a turn.
    - OpenRouter (the free Nemotron) passed all four.
    - Gemini and OpenRouter skipped parse_job_description on the paste (Q-015).
    - In Chrome on OpenAI: the landing page's hiring chat link searched, "Open all 313 with their routes" opened the ranking, "Back to the chat" returned to it, and a find-work question drew "Jobs that fit · Go, Europe, remote".
    - Not yet run live: apply_to_job and read_profile.
- 2026-11-24:
  - The author asked to complete everything. I-06 and I-07 were the author's to pick and were done as recommended: the twelve current hero roles read "Runs...", and a pasted JD searches in the same turn (D-060). The hiring tool tells the model to read a pasted JD with parse_job_description first, and Gemini and OpenRouter now do (Q-015).
  - Round 1's R1 column is filled for every row. The Docker rows ran on a fresh clone with no cache (298 s to the first match), the inspect profile, port 9000, a restart and `down -v`. The no-key screens ran in Chrome on that build, and the settings rows on the scripted server with the made-up key.
  - The docs and data walk was done by a subagent that read the docs and the stores read-only and changed nothing. It found one generated builder's first name on the clean-room denylist, in both stores, where neither the CI file scan nor the hook could see it (Q-019). It also found two names of well-known real people (Q-020), the certifications missing from LICENSES.md (Q-021) and the README's screenshots of the removed Search page (Q-022). It found realism faults in generated posts and profiles, which go to the author as I-08 and I-09, since fixing them moves the embedded texts and the video's numbers. Each finding was checked before it was fixed.
  - The second live pass, on all three providers, found Q-026 to Q-030. The same project told twice counted twice (Gemini lifted Inês from 66 to 68). A markdown heading showed as "###". A model guessed why a card was rejected. In a 20-turn chat, "Which ones pay the most?" ended at the step limit with no answer, because find_jobs carried no pay. And a pasted JD's EUR pay was posted as USD. All are fixed with tests, and Q-027, Q-029 and Q-030 were checked again live on the rebuilt image.
  - `pnpm data:cleanroom` reads every property of both stores against the local denylist, read-only, in CI (from the secret) and in the hook. A byte scan of a `.rl` file is no use: the store is compressed, and a fragment of a longer word matched in a compressed page after the name itself was gone.
  - `pnpm data:build` with no `--size` now rebuilds the committed size. It used to build v0 over the committed v1 store (Q-025).
  - CI runs ac1.spec in Firefox and WebKit after Chromium (T08), and every run since 5b1464e has passed it.
  - Live Stop and reload can't be timed by hand on these models: a turn ends in 2 to 5 seconds. Both rows pass on the scripted model's slow turn.
  - Open for the author: I-08 and I-09. Everything else from round 1 is fixed.

- 2026-12-05, round 3 (T10), three days early with the author's go-ahead, on a fresh clone of the release candidate 179811f:
  - Every row has its R3 result in `plan/QA.md`. No app code changed since round 2's last commit, so the round confirms the release build: the scripted suite (116 tests) on this machine, the sweep and brand specs on the Docker build (62), the live spec on OpenAI (4 of 4), the live rows driven through the UI on OpenAI by a script, and the no-key rows read page by page from the Docker build.
  - Found: Q-049 (S2, the video script's reset note still said Lena is 102nd), fixed. Q-045 (a no-cache build can time out in `pnpm install` on a slow link), Q-046 (tripled letters in nine company names), Q-047 (Kenya and Singapore builders keep US-style names) and Q-048 (a few school names and four degrees) are S3, open for the author; three of them need a store rebuild, which would move the videos' numbers. I-20 joins the ideas.
  - AC2 holds as of round 3: no S1 or S2 is open. AC1 is checked again on the commit that is submitted.
  - AC3 can't be met as written: the sweep failed on its first five CI runs (Nov 23 to 24), catching Q-001 and Q-002 and one timeout. Every CI run after a7ed365 has passed it, 15 in a row. The author decides whether "from its first green run" is what AC3 meant.
- 2026-12-02, round 2 (T09), a day early with the author's go-ahead, on fresh clones of a9f1883, then 371dd50 and 9cdfdc0 for the fixes:
  - Every row has its result in `plan/QA.md`. The sweep and brand specs ran against the Docker build (62 checks), the live spec ran the video's beats on OpenAI (4 of 4), and the rest was done by hand in Chrome.
  - The sweep's setup saves the made-up e2e key and seeds one chat, which suits the scripted server but not a build that calls a real provider; the volume was reset before the hand checks. Run it against Docker only with that in mind.
  - Found and fixed: Q-042 (S1, "A new builder" and "A new company" chats started as Inês and Fernquill, and a card could rename Inês), Q-044 (S2, a posted job lost its brief's years), and the data walk's faults (D-064, Q-032 to Q-039). Open: Q-040 (the replay store, at P11.T11), Q-041 and Q-043 (S3, for the author), and the ideas I-10 to I-19.
