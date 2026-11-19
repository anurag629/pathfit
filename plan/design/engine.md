# Loom engine: build spec

Written on 2026-11-18 as seed notes, rewritten on 2026-11-19 as the spec of what P05 built. The code is in [packages/loom](../../packages/loom) and [packages/loom-openai](../../packages/loom-openai).

## What Loom is

Loom is a small TypeScript agent runtime. It runs a model in a loop with tools and keeps every piece of agent state in a Relate graph: sessions, turns, model responses, tool calls, tool executions, confirmations and token usage. Pathfit's domain data (builders, skills, jobs) lives in the same store, so the agent's history and the facts it wrote are connected by real relationships.

Most runtimes store a session as a serialized blob and send the model the last N messages. Loom stores the session as a graph and builds the model's context with Cypher. A step can pull in "everything we know about this builder, and which turn said it" as easily as "the last few messages".

## Principles

1. **State and behavior are separate.** Durable state lives in the graph. The provider, the event listener and the abort controller are handed to each run and never stored. After a restart the app calls `run()` again and the run continues from what the graph says.
2. **Status is derived, never stored.** `idle`, `open`, `blocked` and `cancelling` are computed from the newest turn's entries. `running` means this process is running the session now.
3. **Commit before acting.** An execution is committed as `running` before its handler starts. If the process dies, the reload finds `running` with no result, marks it `interrupted`, and never runs it again.
4. **No partial model responses are stored.** Text deltas stream to the UI as provisional events. A response is committed only when it's complete, together with its tool calls and usage, in one transaction.
5. **What the model asked for is kept apart from what happened.** A `ToolCall` (name and arguments, exactly as produced) never changes. Its `ToolExecution` moves through a state machine.
6. **The model sees exactly what the UI sees.** `transformToolResult` makes one text, and that text is stored, sent to the model and put in the `tool_done` event.
7. **Approval belongs to the registry, not the model.** The registry decides every call. A confirm tool's payload is stored and hashed, and the run stops until the user answers.

## Graph model

```text
(:Session {id, lane, subject, title, created_at})-[:HEAD]->(:Entry)
(:Entry {id, session, seq, turn, kind, at, ...})-[:NEXT]->(:Entry)
(:Entry {kind:'assistant'})-[:CALLED {order}]->(:ToolCall {id, provider_id, name, args_json, extra_json})
(:ToolCall)-[:EXECUTED_AS]->(:ToolExecution {id, session, turn, status, result_text, is_error,
                                             error, started_at, finished_at})
(:ToolExecution)-[:AWAITS]->(:Confirmation {id, session, state, tool, payload_json, payload_hash,
                                            preview_json, created_at, expires_at, answered_at})
```

| Entry kind | Properties | Meaning |
|---|---|---|
| `user` | `text` | Opens a turn |
| `assistant` | `text`, `provider`, `model`, `stop`, `input`, `output`, `cached`, `reasoning`, `ms`, `extra_json` | One committed model response, with its usage |
| `cancel_requested` | | Stored before anything is aborted |
| `turn_finish` | `reason` (`end`, `cancelled`, `error`, `max_steps`, `superseded`), `error` | Closes the turn |

Rules (D-031):
- **Entries are append-only.** Only `ToolExecution` and `Confirmation` nodes change after they're written.
- **One transaction per append.** It reads `HEAD`, creates the entry with the next `seq`, links it with `NEXT` and moves `HEAD`. relate-kit's queue serializes writes and retries conflicts, so the chain can't fork (tested with 20 concurrent appends).
- **Ordered twice.** `seq` gives an indexable order, and `NEXT` lets a query walk a turn.
- **Ids are UUIDs.** A tool call also stores the provider's own id as `provider_id`, which is what the provider sees.
- **Opaque provider data is kept.** Gemini's thought signatures and OpenRouter's reasoning details are stored in `extra_json`, and they're sent back only to the provider that produced them (D-033).
- **Provenance.** Facts a tool writes carry `src = "exec:<execution id>"` (D-029). The session labels themselves have no `src`, because they are the provenance.

The DDL is `LOOM_DDL`: uniqueness constraints on the five ids, and range indexes on `Entry.session` and `ToolExecution.session`. The app applies it at boot next to the domain DDL.

## The run loop

Each pass reloads the newest turn and acts on what's stored:

1. **Closed or empty.** If there's no open turn, return `idle`.
2. **Cancel.** A stored `cancel_requested` closes the turn as `cancelled`.
3. **Settle.**
   - A `running` execution becomes `interrupted`.
   - An expired confirmation becomes `expired`, and its execution `rejected`.
   - A rejected confirmation's execution becomes `rejected`.
   - A confirmed one is applied. `running` is committed first. The domain writes and `completed` then go in one transaction, so a crash leaves all of them or none.
4. **Answered.** If the last entry is an assistant response with no tool calls, write `turn_finish end`.
5. **Outside abort.** If the run was aborted from outside (a closed connection) and no cancel is stored, return `open` and leave the turn for a later run.
6. **Unfinished calls.** Run the next unfinished call of the turn. If it's waiting on a confirmation, return `blocked`.
7. **Model step.**
   - At `maxSteps` responses, write `turn_finish max_steps`.
   - Otherwise assemble the context, stream the provider with the lane's tool specs, and commit the response.
   - A provider error (after the SDK's two retries) or a timeout writes `turn_finish error` and emits an `error` event.

Calls run one at a time, in the order the model produced them.

`send()` starts a turn. If the newest turn is still open, `send()` closes it first as `superseded` (D-032):
- a waiting confirmation becomes `superseded` and its execution `rejected`
- a running execution becomes `interrupted`
- calls that hadn't started become `cancelled`

| Limit | Default |
|---|---|
| Model responses per turn | 8 |
| Model call timeout | 60 s |
| Tool timeout | 20 s (the execution becomes `failed`) |
| Confirmation lifetime | 30 min |
| Turns before the current one in the context | 3 |
| Tool result text | 8,000 characters |

A second `run()` or `send()` on a session this process is already running fails with `busy`.

## Tool executions

| From | To |
|---|---|
| pending | running, rejected, cancelled |
| running | completed, failed, interrupted |

| State | Meaning |
|---|---|
| pending | Created with the response; waiting for the registry, or for the user when a confirmation hangs off it |
| running | Committed before the handler starts |
| completed | The handler returned. `is_error` can still be true: the tool reports a problem the model should fix |
| failed | The handler threw, timed out, or was cancelled while running |
| rejected | The registry refused the call, or the user rejected, let expire or superseded its confirmation |
| interrupted | The process died while it was running. Never run again |
| cancelled | The turn closed before it started |

Every move is a guarded `SET ... WHERE x.status IN $from`. An illegal move matches nothing and throws `bad_state`.

## Registry and lanes

- **Tools.** A tool has a name, a description, a zod input schema and a kind:
  - A `read` or `write` tool has `execute(args, ctx)`. Its context has the store, the session, `execId`, `src`, an abort signal and `card()`.
  - A `confirm` tool has `prepare(args, ctx)`, which validates and normalizes and returns a payload and a preview or an error. It also has `apply(payload, ctx)`, which writes inside the transaction that marks the call `completed`.
- **Lanes.** A lane names its system prompt, its tools and an optional `facts()` reader.
- **Refusals.** An unknown lane throws `unknown_lane`. Each of the following is a rejected call with a reason the model can read:
  - an unknown tool
  - a tool outside the lane
  - arguments that aren't JSON
  - arguments that fail the schema
- **Specs.** Tool specs come from `z.toJSONSchema` (input side, `$schema` removed).

## Confirmation

1. **The proposal.** The model calls a confirm tool. `prepare` normalizes the payload, and a `Confirmation` stores it as canonical JSON (sorted keys) with its SHA-256. The UI gets a `confirmation` card with the id, the hash, the preview and the expiry.
2. **The answer.** The user confirms or rejects. A confirm must carry the hash from the card, and a mismatch is refused (`payload_mismatch`) with nothing changed. Answering twice or late is refused (`not_pending`).
3. **Applying.** The next `run()` applies exactly the stored payload, after checking its hash again. The model never sends the data a second time.

Calls run in order and stop at a waiting confirmation, so a session never has more than one open confirmation.

## Providers

- **The interface.** Loom owns it: `complete()` and `stream()` over provider-neutral messages, tool calls, usage and a stop reason. No SDK type crosses it.
- **The real provider.** `@pathfit/loom-openai` is the only one. It speaks Chat Completions to OpenAI, Gemini's compatibility endpoint and OpenRouter (D-023):
  - The normalizer decides `tool_use` from the calls, not the finish reason.
  - It keeps opaque fields in `extra`.
  - It sends `reasoning_effort` only where a model needs it (`gpt-6-luna` with tools).
  - It maps errors to `auth`, `rate_limit`, `bad_request`, `server`, `network` or `aborted`.
- **The fake provider** (`@pathfit/loom/testing`). It replays scripted results as stream events and keeps every request. It can also hang, fail or be slow on cue. `scriptFromResponse` builds a step from a P02 recording, run through the real normalizer.

## Context assembly

The default `assembleContext` gives the model three things:
- the lane's system prompt
- a "What the graph says now" block from the lane's `facts()` Cypher, re-read every step
- the projection of the current turn and the 3 turns before it

The projection is a pure function from stored entries to messages:
- a user entry becomes a user message
- an assistant entry becomes an assistant message with its calls and same-provider extras, followed by one tool message per call
- cancel and finish markers add nothing

It refuses to send a call that has no result.

Because facts are re-read from the graph, old turns don't need to stay in the context, and nothing is summarized.

## Events

| Event | When |
|---|---|
| `conversation` | The first message sets the session title |
| `text_delta` | Provisional, while a response streams |
| `tool_call` | After the response with the call is committed |
| `card` | After the confirmation or the tool's result is committed |
| `tool_done` | After the execution's final state is committed, with the same text the model gets |
| `turn_end` | After `turn_finish`, with the turn's token usage |
| `error` | A provider error or timeout, just before the turn ends |

Listeners are passed per run (`onEvent`, for the server's SSE stream) and globally (the `onEvent` hook).

Added in P06 (D-042):
- The cards a tool sends with `ctx.card()` are stored as `cards_json` on its execution, in the transaction that completes it. `cardsOf(execution)` reads them back, so a reloaded or replayed session shows them. A confirmation card is still its `Confirmation` node.
- `loom-openai` removes the API key, and anything shaped like a key, from provider error text before it becomes a `LoomError`. So the key reaches neither `Entry.error` nor the `error` event.

## Provenance

`provenance.cypher` starts from the execution named in a fact's `src`. It goes through `EXECUTED_AS` and `CALLED` to the assistant entry, then walks `NEXT` back to the turn's `user` entry, and returns the user's words, the tool and its arguments. `provenanceOf(store, src)` wraps it.

## Tests

| Suite | Covers |
|---|---|
| `entries.test.ts`, `status.test.ts` | The chain (including 20 concurrent appends), the transition table, derived status |
| `registry.test.ts`, `project.test.ts` | Lane refusals, zod specs, the projection per shape |
| `runner.test.ts` | A turn with two tool calls, end to end, with the request and event order checked |
| `runner-flows.test.ts` | Each confirmation path, cancel, refusals, limits and provider errors (AC1) |
| `crash.test.ts` | A crash mid-tool reloads as `interrupted`, and the tool never runs again (AC1) |
| `provenance.test.ts` | From node and relationship facts back to the user's words (AC2) |
| `loom-openai/replay.test.ts` | Recorded real turns for all three providers replay to the fake provider's graph shape, sending the same requests (AC3) |

The crash case runs a turn in a child process whose tool sends SIGKILL to its own process after `running` is committed. The reopened store still holds the `running` execution, so a committed write survives SIGKILL. The crash test has its own file so its worker forks before opening any store. Each open Relate Database reserves address space and can't be closed, and GitHub's runner refused to fork a worker that already held about 15 open stores.

## Answers to the seed notes' open questions

1. **Atomic commits.** relate-kit's `store.write` runs several statements in one transaction (P01 T03), so the response, its calls and its usage commit together.
2. **Lanes.** There's one `Session` label with a `lane` property (D-031).
3. **How much history.** The default is the current turn plus 3 before it, with facts re-read from the graph. P06 tunes the number per lane on the hero personas.
4. **`queryAsync`.** Every read and write goes through relate-kit, which always uses `queryAsync` (D-021, D-027).

## Out of scope for the hackathon

- subagents, and compaction or summarization
- tool-spec drift detection
- pausing and resuming provider streams
- images and audio
- loop detection
- retrying tools
- more than three hooks
