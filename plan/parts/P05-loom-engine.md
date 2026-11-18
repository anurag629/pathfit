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

Not planned yet. Run a plan-mode session for this part before starting it. Start from [plan/design/engine.md](../design/engine.md).

## Notes

- Hard due Nov 26 (risk R04). The ranker and the key-free UI don't depend on Loom, so a slip here cuts Loom features, not matching.
- From P02: lift `tools/spike/providers/` (transport, normalizer, fixtures) into `packages/loom-openai`, and use the 34 recorded fixtures for the fake provider. Rules found there: keep and return opaque provider data (Gemini's thought signatures are mandatory), decide `tool_use` from the calls, send `reasoning_effort` only where the model takes that value (`gpt-6-luna` needs `none` with tools), validate tool schemas locally, retry 429 and 5xx. See the verdict in [plan/spikes/providers.md](../spikes/providers.md).
