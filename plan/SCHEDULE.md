# Schedule

Deadline: Fri Dec 11, 2026, 6:00 PM PST (Sat Dec 12, 02:00 UTC). Nothing is posted before Wed Dec 9, when the repo goes public and the videos go up unlisted. We submit on Thu Dec 10 and keep Dec 11 as buffer with no code changes (D-058).

Solo build, 8+ hours a day, with AI coding agents doing most of the typing. The plan front-loads everything that could make Relate unusable for us (G0), gets a thin version of the whole path running early (G1), and freezes features two days before recording the video (G3).

## Gates

The generator reads this table. Set the state by hand on the gate's date (see the gate ritual in [README.md](README.md)).

| Gate | Date | State | Meaning |
|---|---|---|---|
| G0 | 2026-11-20 | met | Spike verdict: every Relate and provider feature we depend on passes, or has a fallback recorded in DECISIONS.md |
| G1 | 2026-11-24 | met | Walking skeleton: compose boots and clones the store, a structured search returns a path, and one fake-provider chat turn writes a fact with provenance |
| G2 | 2026-11-29 | met | Core complete: builder lane and hiring lane work end to end in Docker with a real key |
| G3 | 2026-12-03 | met | Feature freeze and clone test #1 on a clean machine |
| G4 | 2026-12-09 | met | Repo public with topics, both videos up unlisted, clone and `relate --load` from the public URL pass |
| G5 | 2026-12-10 | met | Final submission on Devpost |

Gates G3, G4 and G5 don't move. They moved once, on 2026-11-23, at the author's word (D-058). If G0 fails, Relate is reached through `relate serve --http` as the single writer (the P03 HTTP adapter) instead of the embedded Node binding.

## Day by day

| Date | Planned | Actual | Gate |
|---|---|---|---|
| Wed Nov 18 | Requirements, idea, master plan, repo bootstrap (P00 T01, T03, T04, T08). Plan sessions for P00 and P01. | Requirements docs, brainstorm, plan, private repo. P00 finished a day early, P01 two days early. | |
| Thu Nov 19 | P00 T02, T05, T06, T07. P01 T01 to T07. P02 T01 to T04. | P05 planned and finished, a week before its hard date. All three providers run a real Loom turn. P04 finished: v1 data with 426 skills, the hero personas and all five golden checks, instead of Nov 28 and Dec 2. P07 planned and finished ahead of P06, which needs its ranker: search p95 157 ms on v1. P06 planned and finished: the server, three chat lanes over SSE, and AC1 passing live on all three providers. P09 T01 to T06: the Docker image, compose, the inspect profile, the smoke test in CI; a fresh-clone rehearsal reaches a match in 170 s. G1 met (D-044). | |
| Fri Nov 20 | P01 T08 to T10. P02 T05 to T07. G0 review. | | G0 |
| Sat Nov 21 | P03 T01 to T05. P04 T01, T02. P05 planning session. P08 T01 design system in Claude Design. | | |
| Sun Nov 22 | P03 done. P04 v0 committed (about 200 builders). P05 T01. P09 T01. P08 T02 screen designs, user review. | | |
| Mon Nov 23 | P13 records, the `plan/QA.md` checklist, the sweep spec and the clone-test workflow (P13 T01 to T03). | | |
| Tue Nov 24 | Round 1 in Chrome on the Docker build, key-free areas (P13.T04). | | |
| Wed Nov 25 | Round 1, live chat on each provider with a key, the cross-page checks and the docs walk (P13 T05, T06). Findings and the improvement list go to the author. | | |
| Thu Nov 26 | S1 and S2 fixes (P13.T07), each checked again in Chrome. | | |
| Fri Nov 27 | Fixes, then the improvements the author picked. Changed screens go through Claude Design first. | | |
| Sat Nov 28 | Improvements. | | |
| Sun Nov 29 | Improvements. Firefox and WebKit smoke (P13.T08). | | |
| Mon Nov 30 | Improvements. Read the Devpost form's custom questions without saving, and draft the answers in `plan/devpost.md`. | | |
| Tue Dec 1 | Improvements, the last ones that change a screen. | | |
| Wed Dec 2 | Performance pass and docs numbers. Everything for the freeze is in. | | |
| Thu Dec 3 | Feature freeze. Clone test #1 on the runner and a fresh Mac folder (P09.T07). Round 2: the whole checklist on that build (P13.T09). G3 review. | | G3 |
| Fri Dec 4 | Round 2 S1 and S2 fixes, then P11.T11: recapture both videos. | | |
| Sat Dec 5 | P11.T11: voice the changed lines, rebuild and render, `data/demo-session.rl` again. P11.T09 walkthrough. | | |
| Sun Dec 6 | The author approves both cuts. Gallery images from the new footage. | | |
| Mon Dec 7 | Clone test #2 on the runner and a fresh Mac folder at the release candidate commit (P09.T08). Devpost text and gallery final in the repo. | | |
| Tue Dec 8 | Fixes from clone test #2 only (P09.T09). Version pins. Full compliance pass. Round 3 in Chrome (P13.T10). | | |
| Wed Dec 9 | The author uploads both videos unlisted (P11.T07); the links go into the README and `plan/devpost.md`. With the author's yes, the repo goes public and the topics are checked (P10.T07). Clone from the public URL on the runner, `relate --load` from the blob URL, the README and both videos in a logged-out browser (P09.T08). S1 fixes only after this. G4 review. | Done a day late, on Dec 10 at the author's yes. | G4 |
| Thu Dec 10 | The Devpost form filled from `plan/devpost.md` with the author's go-ahead; the author checks it and presses Submit (P10.T08). G5 review. | Repo public, both videos up, the public clone test, the form filled. The author pressed Submit at about 08:50 PST. G4 and G5 met. | G5 |
| Fri Dec 11 | Buffer until 6:00 PM PST. Confirm the entry is visible in the gallery. No changes. | | |

Critical path: P01 T08 (the Node binding works in Linux Docker), then P03, P04 v0, P07, P08 path view and structured search, clone test #1, P11, P10 submit. Loom (P05, P06) runs in parallel and is critical only for video beats 2 and 4 and for the replay.

## Cut list

Take cuts in this order when a gate slips. Mark the row `cut` with the date and mark the affected tasks `[-]` with the cut ID.

| Cut | State | Date | Item |
|---|---|---|---|
| X1 | kept | | Interaction edges (saved, dismissed) and fit frozen at apply time |
| X2 | kept | | The `inspect` sidecar (Neo4j Browser, Bolt, MCP). CLI inspection of the committed store stays. |
| X3 | kept | | Reverse match and the find-work lane |
| X4 | kept | | Gemini and OpenRouter beyond the spike. README says which provider was tested. |
| X5 | kept | | `import_text` (pasted resume) |
| X6 | kept | | Cancel |
| X7 | kept | | Token streaming. Send whole blocks instead. |
| X8 | kept | | The full-text leg of recall |
| X9 | kept | | Explorer toggles |
| X10 | kept | | The replay viewer |

Never cut: the committed store and its generator, path-explained matches with near misses, provenance from fact to chat turn, Loom entries in the graph, the one-command Docker run, the key-free API, Jobs list, explorer and replay (D-059), the README template sections, the video, anything in COMPLIANCE.md marked Required.

If G1 is more than a day late, cut X1 to X4. If G2 is late, cut X5 to X8.
