# Schedule

Deadline: Fri Dec 11, 2026, 6:00 PM PST (Sat Dec 12, 02:00 UTC). We submit on Wed Dec 9 and keep Dec 10 and 11 as buffer with no code changes.

Solo build, 8+ hours a day, with AI coding agents doing most of the typing. The plan front-loads everything that could make Relate unusable for us (G0), gets a thin version of the whole path running early (G1), and freezes features two days before recording the video (G3).

## Gates

The generator reads this table. Set the state by hand on the gate's date (see the gate ritual in [README.md](README.md)).

| Gate | Date | State | Meaning |
|---|---|---|---|
| G0 | 2026-11-20 | met | Spike verdict: every Relate and provider feature we depend on passes, or has a fallback recorded in DECISIONS.md |
| G1 | 2026-11-24 | met | Walking skeleton: compose boots and clones the store, a structured search returns a path, and one fake-provider chat turn writes a fact with provenance |
| G2 | 2026-11-29 | pending | Core complete: builder lane and hiring lane work end to end in Docker with a real key |
| G3 | 2026-12-03 | pending | Feature freeze and clone test #1 on a clean machine |
| G4 | 2026-12-07 | pending | Repo public with topics, Devpost draft submitted, clone test #2 from the public URL |
| G5 | 2026-12-09 | pending | Final submission on Devpost |

Gates G3, G4 and G5 never move. If G0 fails, Relate is reached through `relate serve --http` as the single writer (the P03 HTTP adapter) instead of the embedded Node binding.

## Day by day

| Date | Planned | Actual | Gate |
|---|---|---|---|
| Wed Nov 18 | Requirements, idea, master plan, repo bootstrap (P00 T01, T03, T04, T08). Plan sessions for P00 and P01. | Requirements docs, brainstorm, plan, private repo. P00 finished a day early, P01 two days early. | |
| Thu Nov 19 | P00 T02, T05, T06, T07. P01 T01 to T07. P02 T01 to T04. | P05 planned and finished, a week before its hard date. All three providers run a real Loom turn. P04 finished: v1 data with 426 skills, the hero personas and all five golden checks, instead of Nov 28 and Dec 2. P07 planned and finished ahead of P06, which needs its ranker: search p95 157 ms on v1. P06 planned and finished: the server, three chat lanes over SSE, and AC1 passing live on all three providers. P09 T01 to T06: the Docker image, compose, the inspect profile, the smoke test in CI; a fresh-clone rehearsal reaches a match in 170 s. G1 met (D-044). | |
| Fri Nov 20 | P01 T08 to T10. P02 T05 to T07. G0 review. | | G0 |
| Sat Nov 21 | P03 T01 to T05. P04 T01, T02. P05 planning session. P08 T01 design system in Claude Design. | | |
| Sun Nov 22 | P03 done. P04 v0 committed (about 200 builders). P05 T01. P09 T01. P08 T02 screen designs, user review. | | |
| Mon Nov 23 | P05 T02 to T04, T06. P06 T01. P09 T02, T03. | | |
| Tue Nov 24 | P07 T01 to T03. P08 T03, T04, T06 stub. Compose boots. G1 review. | | G1 |
| Wed Nov 25 | P05 T05, T07. P06 T02 to T04. | | |
| Thu Nov 26 | P05 T08 to T10 (P05 hard due). P06 T05, T08. | | |
| Fri Nov 27 | P07 T04 to T07. Golden tests. | | |
| Sat Nov 28 | P06 T06, T07. P04 v1 (about 400 skills, 2k builders). | | |
| Sun Nov 29 | P08 T05, T06. Both lanes end to end in Docker with a real key. G2 review. | | G2 |
| Mon Nov 30 | P08 T07, T08. P10 T01 (README v1). P06 T11 if G2 met. | | |
| Tue Dec 1 | P08 T09. P07 T08. P09 T04. | | |
| Wed Dec 2 | P04 final data and hero personas. Performance pass. P10 T02. | | |
| Thu Dec 3 | Feature freeze. Clone test #1 (Linux x64 and a second Mac). Bug bash. G3 review. | | G3 |
| Fri Dec 4 | P11 T01 to T03. P10 T03 to T05. | | |
| Sat Dec 5 | P11 T04, T05. Check the replay against the recording. | | |
| Sun Dec 6 | P11 T06 to T08. P10 T06. | | |
| Mon Dec 7 | Repo public, topics checked, clone test #2, `--load` blob test, Devpost draft. G4 review. | | G4 |
| Tue Dec 8 | Fixes from clone test #2 only. Version pins. Full compliance pass. | | |
| Wed Dec 9 | Final Devpost submission. G5 review. | | G5 |
| Thu Dec 10 | Buffer. No code. Check everything again in a private browser window. | | |
| Fri Dec 11 | Buffer until 6:00 PM PST. Confirm the entry is visible in the gallery. | | |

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

Never cut: the committed store and its generator, path-explained matches with near misses, provenance from fact to chat turn, Loom entries in the graph, the one-command Docker run, key-free search, the README template sections, the video, anything in COMPLIANCE.md marked Required.

If G1 is more than a day late, cut X1 to X4. If G2 is late, cut X5 to X8.
