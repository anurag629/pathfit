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

In: `packages/relate-kit`: the Store interface, the embedded adapter, the write queue, first-boot clone, DDL, the named-query loader, the read-only replay store, health stats, shutdown.

Out: an ORM or query builder. Domain queries (they live in `packages/pathfit`).

## Deliverables

- `packages/relate-kit` with tests
- The boot sequence used by `apps/server` and the Docker entrypoint

## Acceptance

- [x] P03.AC1 First boot clones `data/pathfit.rl` into a directory store, and a test proves the committed file's hash is unchanged afterwards
- [x] P03.AC2 50 concurrent writes through the queue all commit with no lock error
- [x] P03.AC3 After SIGTERM the lock is released within 1 second and the store reopens cleanly

## Tasks

- [x] P03.T01 Store interface (`read`, `write`, `run`) with the embedded adapter. No HTTP adapter: G0 needed no fallback (D-026).
- [x] P03.T02 A single write queue with retry on retryable errors
- [x] P03.T03 Bootstrap: clone the seed if the runtime store is empty; a `:Meta` node holding the schema version and Relate version
- [x] P03.T04 Idempotent DDL: constraints, range, vector, full-text and point indexes
- [x] P03.T05 Loader for named `.cypher` files with parameters
- [x] P03.T06 Read-only store for `data/demo-session.rl` (replay)
- [x] P03.T07 Health stats: counts by label, store size, Relate version
- [x] P03.T08 Shutdown hooks for SIGTERM and SIGINT
- [x] P03.T09 Tests, including the committed-file hash check and the concurrency test

## Detailed plan

Planned on 2026-11-18, two days early.

Layout of `packages/relate-kit/src/`:

- `store.ts`: `openStore()` keeps one Database per real path per process. `read()` uses `queryAsync`, `write()` goes through the queue, `run()` takes a named query.
- `queue.ts`: one writer connection, one job at a time in begin/commit, retryable errors rolled back and retried with jittered backoff (5 attempts), stats.
- `errors.ts`: `StoreError` kinds `conflict`, `constraint`, `read_only`, `locked`, `syntax`, `shutting_down` and `other`, matched by `code` first.
- `boot.ts`: if the runtime store is missing, `relate clone` the seed into a temp directory and rename it into place. Then idempotent DDL and a `:Meta {key: "store"}` node (schema version, seed SHA-256, binding and CLI versions). A changed seed logs a reset hint instead of overwriting.
- `ddl.ts`, `queries.ts` (one `.cypher` file per query, `// mode: write` header, `$params` checked before running), `replay.ts` (read-only open), `health.ts`, `shutdown.ts` (closers in order, drain, `checkpoint()`, exit).
- `cli.ts`: finds the Relate CLI (`RELATE_BIN`, `.bin/relate`, PATH).

Domain DDL and queries stay out of relate-kit (P04, P06, P07). The tests use sample DDL with one of each index kind.

Probes first, each kept as a test:

1. Two different stores open in one process (runtime writable, replay read-only).
2. `queryAsync` inside `begin()`/`commit()`.
3. The cost of `connect()` and concurrent `queryAsync` on one connection.
4. Node 24 running TypeScript from a workspace package, without a build step.

A probe that fails changes the design and gets a DECISIONS row: a child process for replay, sync writes inside transactions, or a `tsc` build to `dist/`.

## Notes

- Results on 2026-11-18 (macOS):
  - Probes: two stores in one process work; `queryAsync` works inside a transaction; `connect()` costs about 1 µs; Node 24 runs the package's TypeScript through a pnpm symlink, so there's no build step. Index and constraint DDL works inside a transaction and is a no-op the second time.
  - AC1: boot clones a seed and writes to the copy in 81 ms; the seed's SHA-256 is unchanged.
  - AC2: 50 concurrent writes through the queue commit in 120 ms. The same 50 on separate connections without the queue: 49 fail with a write conflict.
  - AC3: after SIGTERM the process exits in 53 ms and the store reopens at 57 ms, with every acknowledged write present.
  - A store locked by another process shows up only as `Neo.DatabaseError.General.UnknownError` (`42000`) on open, so relate-kit maps an internal error during open to `locked`.
  - `read()` runs inside a transaction that's always rolled back and refuses a statement that writes, so nothing can bypass the queue.
- P01 answered the open questions (see [plan/spikes/relate.md](../spikes/relate.md)):
  - Open exactly one Database per store per process. A second open fails with a bare `internal error`.
  - Use `queryAsync()` for anything heavier than a lookup, because `query()` blocks the event loop for the whole query.
  - Write-write conflicts surface at commit with `retryable: true`, so retry those.
  - Locked stores and constraint violations both carry gqlStatus `42000`, so map errors by `code`.
  - There's no `close()`: the lock is released when the process exits, reliably within 50 ms, even after SIGKILL.
