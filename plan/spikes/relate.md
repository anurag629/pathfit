# Relate spike results

Filled in by [P01](../parts/P01-relate-spike.md). Relate version under test: 1.1.0 (released 2026-11-17).

Result is pass, fail or partial. A fail needs a fallback, and the fallback needs a row in [DECISIONS.md](../DECISIONS.md).

| Check | Task | How it was tested | Result | Fallback |
|---|---|---|---|---|
| CLI install pinned by SHA256, telemetry off | P01.T01 | | | |
| Node binding opens `:memory:`, directory and `.rl` stores | P01.T02 | | | |
| Parameters, integers, BigInt, read-only open | P01.T02 | | | |
| Two Database objects in one process | P01.T02 | | | |
| `query` vs `queryAsync` event-loop blocking | P01.T03 | | | |
| Multi-statement transactions, rollback | P01.T03 | | | |
| Overlapping write transactions: conflict, retryable? | P01.T03 | | | |
| Vector index, 384 dimensions, cosine | P01.T04 | | | |
| `SEARCH` with filter properties | P01.T04 | | | |
| Vector latency at 5k vectors | P01.T04 | | | |
| Full-text index and `SEARCH` | P01.T05 | | | |
| Hybrid chain: vector, full-text, traversal | P01.T05 | | | |
| POINT index and `point.distance` | P01.T06 | | | |
| Quantified path patterns `{1,3}` | P01.T06 | | | |
| `SHORTEST` and `GROUP BY` | P01.T06 | | | |
| `relate clone` round trip and compacted size | P01.T07 | | | |
| `relate --load` from a GitHub blob URL | P01.T07 | | | |
| Read-only open never migrates | P01.T07 | | | |
| Lock released after SIGTERM and SIGKILL | P01.T07 | | | |
| Node binding in Docker, arm64 and amd64 | P01.T08 | | | |
| Alpine (musl) | P01.T08 | | | |
| `serve --read-only=live` sidecar, Browser, MCP | P01.T09 | | | |

## Verdict

Written at G0 (Nov 20).
