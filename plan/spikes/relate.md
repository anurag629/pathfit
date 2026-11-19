# Relate spike results

From [P01](../parts/P01-relate-spike.md), run on 2026-11-18 against Relate 1.1.0 (released 2026-11-17). The tests live in `tools/spike/relate/` and run on every push in CI, so a future Relate upgrade is checked the same way.

Platforms:

- **darwin-arm64:** the Mac, native.
- **linux-arm64 Docker:** `node:24-trixie-slim` on the Mac.
- **linux-amd64 Docker (emulated):** the same image under QEMU on the Mac.
- **linux-x64 CI:** GitHub's `ubuntu-latest` runner, natively and inside the trixie image.

All 25 checks pass on every one of them.

## Results

| Check | Task | How it was tested | Result | Fallback or note |
|---|---|---|---|---|
| CLI install pinned and verified | T01 | `tools/relate/install.mjs`: SHA-256 against `tools/relate/pin.json`, signed `SHA256SUMS` against Relate's release key when `ssh-keygen` exists | Pass. Signature verified on the Mac and in CI. A tampered pin is refused and nothing is written. | Images without `ssh-keygen` check the pinned hash only |
| Node binding opens `:memory:`, directory and `.rl` | T02 | `stores.test.ts` | Pass | A directory store holds only `wal/` and lock files until a checkpoint; `relate clone` produces the checkpointed copy |
| Parameters, integers, BigInt, read-only open | T02 | `stores.test.ts` | Pass. Integers are `number` up to 2^53 - 1 and `bigint` beyond; `float()` forces FLOAT; read-only writes fail with `42N18` | |
| Two Database objects for one store in one process | T02 | `stores.test.ts` | Refused, for both layouts, with a bare `internal error` (gqlStatus `42000`) | relate-kit keeps exactly one Database per store per process (D-021) |
| `query` vs `queryAsync` event-loop blocking | T03 | 2M-row `UNWIND` with a 5 ms interval timer | `query()` blocks for the whole query (342 ms Mac, 533 ms CI); `queryAsync()` lag stays at 1 to 4 ms | The server uses `queryAsync()` for anything heavier than a lookup (D-021) |
| Multi-statement transactions and rollback | T03 | `transactions.test.ts` | Pass. `commit()` returns a bookmark like `relate:1` | |
| Overlapping write transactions | T03 | `scripts/conflict.mjs` in its own process | No blocking. The second commit fails with `write-write conflict`, code `Neo.TransientError.Transaction.Outdated`, `retryable: true` | relate-kit retries retryable errors |
| 384-dim cosine vector index with a filter | T04 | 5k seeded unit vectors, `WITH [d.kind]`, 50 queries checked against brute force | Pass, 0 mismatches on every platform. p50 / p95: Mac 3.2 / 3.7 ms, linux-arm64 Docker 3.8 / 6.0 ms, amd64 emulated 10.4 / 12.0 ms, CI native 11.5 ms p50. Index build 18 to 53 ms. | |
| Full-text index and `SEARCH` | T05 | `search.test.ts` | Pass | |
| Hybrid chain: vector, full-text, traversal | T05 | `search.test.ts` | Pass. Returns only the note that passes all three steps | |
| POINT index and `point.distance` | T06 | 1k seeded points against haversine | Pass, worst relative error 0.11% | |
| Quantified paths `{1,3}` | T06 | Skill chain Next.js → React → JavaScript | Pass | |
| `SHORTEST` and `GROUP BY` | T06 | `cypher.test.ts` | Pass. TypeScript to Next.js in 3 hops | |
| Uniqueness constraint | T06 | duplicate `:Skill {name}` | Refused: `Neo.ClientError.Schema.ConstraintValidationFailed` | Like the lock error, gqlStatus is the generic `42000`, so relate-kit matches on `code` |
| `relate clone` round trip and compaction | T07 | 2,000 nodes with half deleted, `.rl` → directory → `.rl` | Pass, counts kept. 352,256 bytes became 36,864 | The build uses `relate clone` for the committed store |
| `relate --load` of a local `.rl` | T07 | `cli.test.ts` | Pass. Writes fail with exit 6 | |
| `relate --load` from a GitHub blob URL | T07 | Relate's legacy fixture `testdata/stores/v0.16.0/graph.cl` | Pass: the CLI fetched it and answered (2 nodes) | Our own store is tested the same way once the repo is public (P09.T08) |
| Read-only open never changes the file | T07 | SHA-256 of a `.rl` before and after CLI and Node read-only opens | Pass, byte-identical | |
| Lock while a writer holds the store | T07 | `scripts/hold-store.mjs` in a child process | A second writer gets exit 5. A read-only reader works beside the writer on a directory store and is refused on a `.rl`. The Node binding reports `internal error` (`42000`) | Runtime store is a directory (D-007) |
| Lock released after SIGTERM and SIGKILL | T07 | Kill the holder, then reopen in a loop | Pass on every platform, within 5 to 45 ms, including after SIGKILL | No close() exists in the Node client, so process exit is the only release, and it's reliable |
| A committed write survives SIGKILL (found in P05) | P05 T09 | `packages/loom/src/crash.test.ts`: a child commits, then SIGKILLs itself; the parent reopens | Pass on macOS and Linux CI | Loom marks the execution left `running` as `interrupted` |
| Memory per open Database (found in P05) | P05 T10 | 16 directory stores opened in one process in the trixie image (arm64) | Each open adds about 200 MB of address space and 68 MB of private data, but only about 0.5 MB resident. There's no close(). GitHub's runner refused to fork a test worker holding about 15 open stores (`spawnSync ENOMEM`) | Keep one or two stores per process (the server opens the runtime store and the replay store). Tests that spawn children do it before opening stores |
| Docker, `node:24-trixie-slim` | T08 | `tools/spike/docker/Dockerfile` | Pass on linux/arm64 and linux/amd64 (emulated locally, native in CI) | Base image for P09 (D-019) |
| Docker, `node:24-bookworm-slim` | T08 | Node binding and CLI probes | Node binding: fails on amd64 (`GLIBC_2.39 not found`), works on arm64. CLI: fails on both (`GLIBC_2.39`, plus `GLIBC_2.38` on amd64) | Don't use bookworm. Relate's own Debian bookworm example is affected too. |
| Docker, `node:24-alpine` | T08 | Node binding and CLI probes | CLI fails on arm64. Node binding fails on amd64 (`ld-linux-x86-64.so.2` missing) and happened to answer `RETURN 1` on arm64, which isn't supported | Don't use Alpine |
| `relate serve --read-only=live` sidecar | T09 | `tools/spike/sidecar/`: a writer container plus a server container on one volume, checked by `check.mjs` | Pass. The count rose from 1 to 4 in 3 s; a write over HTTP got 400 with `42N18`; Browser's `application/vnd.neo4j.query` content type got 200; MCP lists `get_schema` and `read_cypher` with `write_cypher` hidden | An interactive Neo4j Browser session wasn't tried; it can be checked in P09.T04 |

## Verdict

Relate's half of G0 is a go, with no fallback needed. Every feature Pathfit depends on works through the embedded Node binding on macOS and on Linux arm64 and amd64, as long as the Linux base image has glibc 2.39 or newer. The HTTP adapter fallback (risk R01) isn't needed.

Facts that shape the next parts:

- **P03:**
  - One Database per store per process.
  - `queryAsync()` for heavy queries.
  - Retry on `retryable`.
  - Map the generic `42000` errors by their `code`.
  - Rely on process exit to release the lock.
- **P04:** build into a directory store, then `relate clone` it to the compact `data/pathfit.rl`.
- **P09:**
  - Base image `node:24-trixie-slim`.
  - Install the CLI with `tools/relate/install.mjs`.
  - The sidecar pattern from T09 becomes the `inspect` profile.
