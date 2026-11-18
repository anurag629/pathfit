---
id: P01
name: Relate spike
start: 2026-11-18
due: 2026-11-20
depends: [P00]
gate: G0
---

# P01 Relate spike

## Goal

Prove every Relate feature Pathfit depends on, on the platforms judges will use, before anything is built on top of it. Each check either passes or gets a fallback recorded in DECISIONS.md.

## Scope

In: the Relate 1.1.0 CLI, the `@relate/relate` Node binding, store layouts, search features, Cypher features, Docker on arm64 and amd64, the read-only follower.

Out: product code. Performance tuning beyond the rough latency numbers below.

## Deliverables

- `tools/spike/relate/*.ts`, kept afterwards as a CI smoke suite
- [plan/spikes/relate.md](../spikes/relate.md): a pass, fail or fallback table with the commands used

## Acceptance

- [ ] P01.AC1 Every row in `plan/spikes/relate.md` passes or has a fallback recorded in DECISIONS.md
- [ ] P01.AC2 The smoke suite passes on darwin-arm64 locally and in Linux Docker on arm64 and amd64
- [ ] P01.AC3 The G0 review is written up in DECISIONS.md

## Tasks

- [ ] P01.T01 Install the Relate 1.1.0 CLI pinned by SHA256, telemetry off (`DO_NOT_TRACK=1`), record the version check
- [ ] P01.T02 Node binding: open `:memory:`, a directory store and a `.rl` file; parameters; integers and BigInt; read-only open; what happens with two Database objects in one process
- [ ] P01.T03 `query` vs `queryAsync`: how long a heavy query blocks the event loop. Multi-statement transactions with `begin`/`commit`/`rollback`. Two overlapping write transactions: is the conflict retryable?
- [ ] P01.T04 Vector index with 384 dimensions and cosine similarity; `SEARCH` with filter properties declared in the index; latency at 5k vectors
- [ ] P01.T05 Full-text index and `SEARCH`; the hybrid chain vector search, then full-text, then traversal, through `WITH`
- [ ] P01.T06 POINT index and `point.distance` over 1k cities; quantified path patterns `{1,3}`; `SHORTEST`; `GROUP BY`
- [ ] P01.T07 `relate clone` from `.rl` to directory and back, and compacted size; `relate --load` from a GitHub blob URL of a throwaway public repo; confirm a read-only open never migrates; lock released after SIGTERM and after SIGKILL
- [ ] P01.T08 Docker: the Node binding and the release binary on `node:24-bookworm-slim` for arm64 and amd64 (buildx); confirm whether Alpine (musl) works
- [ ] P01.T09 `relate serve --read-only=live` as a sidecar on a shared volume: bind address, auth token, Neo4j Browser connects over HTTP, MCP tool list, sees the writer's commits
- [ ] P01.T10 Verdict, fallback table and G0 write-up

## Detailed plan

Not planned yet. Run a plan-mode session for this part before starting it.

## Notes

- If T08 fails, risk R01 fires: the fallback is talking to `relate serve --http` as the only writer (P03 HTTP adapter).
- Relate docs pages to read first: get-started/node, guides/storage/choose-a-store-layout, guides/storage/read-only-and-follow, guides/operate/two-processes-one-store, guides/serve/docker, guides/cypher/vector-search, guides/cypher/full-text-and-hybrid-search. Full list in [docs/requirements/11-relate-docs-map.md](../../docs/requirements/11-relate-docs-map.md).
