---
id: P03
name: relate-kit and store lifecycle
start: 2026-11-20
due: 2026-11-22
depends: [P01]
gate: G1
---

# P03 relate-kit and store lifecycle

## Goal

One safe way for every package to touch the store: a single writer, transactions with retry, idempotent schema setup, and a boot sequence that never writes the committed file.

## Scope

In: `packages/relate-kit`: the Store interface, the embedded adapter, an HTTP adapter stub as the G0 fallback, the write queue, first-boot clone, DDL, the named-query loader, the read-only replay store, health stats, shutdown.

Out: an ORM or query builder. Domain queries (they live in `packages/pathfit`).

## Deliverables

- `packages/relate-kit` with tests
- The boot sequence used by `apps/server` and the Docker entrypoint

## Acceptance

- [ ] P03.AC1 First boot clones `data/pathfit.rl` into a directory store, and a test proves the committed file's hash is unchanged afterwards
- [ ] P03.AC2 50 concurrent writes through the queue all commit with no lock error
- [ ] P03.AC3 After SIGTERM the lock is released within 1 second and the store reopens cleanly

## Tasks

- [ ] P03.T01 Store interface (`query`, `queryAsync`, `tx`) with the embedded adapter and an HTTP adapter stub
- [ ] P03.T02 A single write queue with retry on retryable errors
- [ ] P03.T03 Bootstrap: clone the seed if the runtime store is empty; a `:Meta` node holding the schema version and Relate version
- [ ] P03.T04 Idempotent DDL: constraints, range, vector, full-text and point indexes
- [ ] P03.T05 Loader for named `.cypher` files with parameters
- [ ] P03.T06 Read-only store for `data/demo-session.rl` (replay)
- [ ] P03.T07 Health stats: counts by label, store size, Relate version
- [ ] P03.T08 Shutdown hooks for SIGTERM and SIGINT
- [ ] P03.T09 Tests, including the committed-file hash check and the concurrency test

## Detailed plan

Not planned yet. Run a plan-mode session for this part before starting it.

## Notes

- P01 answered the open questions (see [plan/spikes/relate.md](../spikes/relate.md)):
  - Open exactly one Database per store per process. A second open fails with a bare `internal error`.
  - Use `queryAsync()` for anything heavier than a lookup, because `query()` blocks the event loop for the whole query.
  - Write-write conflicts surface at commit with `retryable: true`, so retry those.
  - Locked stores and constraint violations both carry gqlStatus `42000`, so map errors by `code`.
  - There's no `close()`: the lock is released when the process exits, reliably within 50 ms, even after SIGKILL.
