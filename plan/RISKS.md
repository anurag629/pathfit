# Risks

Reviewed at every gate. A risk "fires" when its trigger happens: mark it `fired`, act on the mitigation, and add a DECISIONS.md row if the response changes scope.

| ID | State | Risk | Trigger | Mitigation | Last checked |
|---|---|---|---|---|---|
| R01 | closed | The `@relate/relate` Node binding fails inside Linux Docker (arm64 or amd64) | P01 T08 still failing at noon on Nov 20 | Fired in part on 2026-11-18: bookworm and Alpine fail (glibc 2.39 needed). Resolved by D-019: `node:24-trixie-slim` passes on arm64 and amd64, including natively in CI. The HTTP adapter fallback isn't needed. | 2026-11-18 |
| R02 | watch | Lock fights or a stale lock on the store | "storage locked" seen more than once in a day | One writer process, one Database per store (D-021). P01 showed the lock is released within 50 ms after SIGTERM and SIGKILL, so a crash can't leave a stale lock. | 2026-11-18 |
| R03 | watch | A Relate feature we rely on misbehaves (SEARCH filters, quantified paths, hybrid chaining) | A spike row fails, or golden tests flake | Compute that step in TypeScript from candidate rows. Report it upstream with `relate feedback`. | 2026-11-18 |
| R04 | watch | The Loom engine eats the schedule | P05 under 80% done on Nov 27 | P05 is hard due Nov 26. The ranker and the key-free UI don't depend on Loom. Cut Loom features before cutting matching. | 2026-11-18 |
| R05 | watch | A judge can't run the project | A clone test takes more than 10 minutes or needs any step the README doesn't state | Key-free default path, model baked into the image, configurable ports, a native path without Docker, two clone tests on clean machines. | 2026-11-18 |
| R06 | watch | The committed store grows too large, or a newer Relate release migrates it | `data/pathfit.rl` over 25 MB, or a new Relate release before Dec 3 | Compact with `relate clone`. 25 MB check in CI. Pin the version. Document `--read-only` for inspection, since a read-only open never migrates. Read release notes before upgrading. | 2026-11-18 |
| R07 | watch | Matches look fake, so the demo isn't convincing | A hero query shows no near miss or no IMPLIES path | Career generator with dated, coherent evidence. Hand-written hero personas. Golden tests that assert the interesting paths exist. | 2026-11-18 |
| R08 | watch | Providers behave differently on tool calls (schemas, streaming tool calls) | Any row of the provider matrix fails | One SDK transport, a JSON-schema sanitizer per provider, a non-streaming fallback, recorded fixtures. Mark a failing provider experimental in the README. | 2026-11-18 |
| R09 | watch | Clean-room breach: something from an earlier codebase lands in the repo | The denylist check matches anything | The denylist check before every commit. Coding agents get only this repository as design input. | 2026-11-18 |
| R10 | watch | Submission-day failure: missing topic, video over 2:00, missing statement | Rough cut longer than 2:05 on Dec 5, or any Required item in COMPLIANCE.md open on Dec 8 | COMPLIANCE.md state comes from tasks. Submit on Dec 9, not Dec 11. Script the video to 1:50. | 2026-11-18 |
