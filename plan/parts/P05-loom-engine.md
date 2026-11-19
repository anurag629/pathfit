---
id: P05
name: Loom engine
start: 2026-11-21
due: 2026-11-26
depends: [P02, P03]
gate: G2
---

# P05 Loom engine

## Goal

An agent engine whose whole state is graph data: sessions, turns, tool executions, confirmations and usage are nodes in the same Relate store as the domain, and the model's context is assembled by Cypher.

## Scope

In: the entry model in the graph, the runner loop, the tool-execution state machine, a zod tool registry with lane-scoped toolsets, the approval and confirmation gate, the provider interface and fake provider, history projection, three hooks, reload recovery, cancel, provenance links.

Out: subagents, compaction, tool-spec drift hashing, pause and replay of provider streams, images and audio, loop detection.

## Deliverables

- `packages/loom` and `packages/loom-openai`
- `plan/design/engine.md` turned into the build spec during this part's plan session
- A fake-provider test suite

## Acceptance

- [ ] P05.AC1 The fake-provider suite covers a turn with two tool calls, a rejected confirmation, a confirmation whose payload doesn't match the preview (refused), a crash mid-tool that reloads as `interrupted`, and a cancel
- [ ] P05.AC2 A Cypher query walks from any domain fact written by a tool back to the user entry that triggered it
- [ ] P05.AC3 A real-provider turn through `loom-openai` writes the same graph shape as the fake-provider turn

## Tasks

- [ ] P05.T01 Entries as graph nodes: `(:Session)-[:HEAD]->(:Entry)-[:NEXT]->(:Entry)` with `seq`, turn brackets, appended inside transactions
- [ ] P05.T02 Runner loop, one model step at a time, status derived from stored entries
- [ ] P05.T03 Tool execution state machine: pending, running, completed, failed, rejected, interrupted, cancelled
- [ ] P05.T04 Tool registry with zod schemas and lane-scoped toolsets that refuse unknown lanes and out-of-lane calls
- [ ] P05.T05 Approval and confirmation gate: allow, deny, or pending stored in the graph; resume by calling `run()` again; confirmation id plus payload hash
- [ ] P05.T06 Provider interface (`complete`, `stream`, normalized parts, usage) and a scripted fake provider using the P02 fixtures
- [ ] P05.T07 Pure history projection from entries to provider messages
- [ ] P05.T08 Three hooks: `assembleContext` (Cypher), `transformToolResult`, `onEvent`
- [ ] P05.T09 Reload recovery (`running` becomes `interrupted`, never re-run) and a durable `cancel_requested` entry
- [ ] P05.T10 Fake-provider test suite and the provenance query

## Detailed plan

Planned on 2026-11-19, two days early. [engine.md](../design/engine.md) becomes the build spec at the end of this part.

Already answered before the session:

- **Atomic commits.** relate-kit's `store.write(tx => ...)` runs several statements in one transaction and retries conflicts (P01 T03, D-027), so an assistant response, its tool calls and its usage commit together.
- **`queryAsync`.** relate-kit uses it for every read and write (D-021), so the runner never blocks the event loop.

Layout:

- `packages/loom` (`@pathfit/loom`):
  - provider-neutral types and the `Provider` interface
  - the session DDL and the entry chain
  - status derivation, the execution transition table and the registry (zod)
  - confirmations, the pure history projection, the hooks, the runner and the provenance query
  - `testing/` with the fake provider and `shapeOf()`
- `packages/loom-openai` (`@pathfit/loom-openai`): the P02 transport, normalizer, sanitizer and fixture tools, lifted from `tools/spike/providers` (the spike tests now import it), plus `openaiProvider()`.

Session graph:

- `(:Session {lane})-[:HEAD]->(:Entry)`, then `(:Entry)-[:NEXT]->(:Entry)` with `seq` and `turn`. The entry kinds are `user`, `assistant`, `cancel_requested` and `turn_finish`.
- `(:Entry)-[:CALLED]->(:ToolCall)-[:EXECUTED_AS]->(:ToolExecution)-[:AWAITS]->(:Confirmation)`.
- Entries are append-only. Only executions and confirmations change.
- Domain writes carry `src = exec:<execution id>`. The session labels have no `src`, because they are the provenance.

Runner rules:

- **One model step at a time.** Tool calls run in order. A pending confirmation stops the run (`blocked`), and `run()` after `answer()` resumes it.
- **Status is derived** from entries: `idle`, `open`, `blocked`, `cancelling`, plus `running` while a run is in progress.
- **Settling.** A crash leaves `running` executions, and settling turns them into `interrupted`. They're never re-run.
- **Cancel.** It's stored as an entry before anything is aborted.
- **A new message closes an open turn.** If a confirmation is waiting or a crash left a turn open, `send()` closes that turn as `superseded`.
- **Provider errors end the turn**, after the SDK's own retries.
- **Confirmations.** A confirm tool stores its normalized payload and a SHA-256 of it. `answer()` must send the same hash back, and the stored payload is what gets applied.
- **One text for the model and the UI.** `transformToolResult` makes a single text, and that text goes both to the model and into the `tool_done` event.

Checks: the fake-provider suite covers everything in AC1. It also covers lane refusals, limits, provider errors, supersede and expiry. The crash case kills a child process with SIGKILL mid-tool. AC2 has a provenance query test. For AC3, live recordings of one Loom turn per provider are replayed in CI and compared with the fake-provider run by graph shape.

Order:

1. Packages and the provider lift (T06).
2. Entries, status and the transition table (T01, T03).
3. Registry and projection (T04, T07).
4. The runner and hooks with the two-call test (T02, T08). This is what G1 needs.
5. Confirmations, cancel and recovery (T05, T09).
6. Provenance, the full suite, live recordings and replay, then the build spec (T10, AC1 to AC3).

## Notes

- Hard due Nov 26 (risk R04). The ranker and the key-free UI don't depend on Loom, so a slip here cuts Loom features, not matching.
- From P02: lift `tools/spike/providers/` (transport, normalizer, fixtures) into `packages/loom-openai`, and use the 34 recorded fixtures for the fake provider. Rules found there: keep and return opaque provider data (Gemini's thought signatures are mandatory), decide `tool_use` from the calls, send `reasoning_effort` only where the model takes that value (`gpt-6-luna` needs `none` with tools), validate tool schemas locally, retry 429 and 5xx. See the verdict in [plan/spikes/providers.md](../spikes/providers.md).
