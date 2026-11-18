# Loom engine: design notes

Seed notes, 2026-11-18. P05's plan-mode session turns these into the build spec and resolves the open questions at the end.

## What Loom is

Loom is a small TypeScript agent runtime. It runs a model in a loop with tools, and it keeps every piece of agent state in a Relate graph: sessions, turns, model responses, tool calls, tool executions, confirmations and token usage. Pathfit's domain data (builders, skills, jobs) lives in the same store, so the agent's history and the facts it wrote are connected by real relationships.

That's the one idea Loom adds to the usual agent-loop design. Most runtimes store a session as a serialized blob and send the model the last N messages. Loom stores the session as a graph and builds the model's context with a Cypher query, so the context can pull in "everything we know about this builder, and which turn said it" as easily as "the last few messages".

## Principles

1. State and behavior are separate. Durable state lives in the graph. Runtime collaborators (the API key, the provider client, tool handlers, prompt builders, abort controllers) are handed to the runner and never stored. After a restart, the app reattaches them and calls `run()` again, and the run continues from what the graph says.
2. Status is derived, never stored as a flag. Whether a session is idle, busy, blocked on a confirmation or cancelling is computed from its entries.
3. Commit before acting. A tool execution is recorded as `running` before its handler starts. If the process dies mid-tool, the reload sees a `running` execution with no result and marks it `interrupted`. It never runs it again, because the handler may have half-finished a write.
4. Never store a partial model response. Streaming deltas go to the UI as provisional events. Only the completed response is committed, together with its tool calls and usage, in one transaction.
5. What the model asked for and what happened are kept apart. A tool call (name and arguments, exactly as the model produced them) never changes. Its execution (status, attempts, result) is a separate node that moves through a state machine.
6. The model sees exactly what the UI sees. One function turns a tool result into text, and that same text goes to the model and into the `tool_done` event, so a redaction can't apply to one and not the other.
7. Approval belongs to the tool registry, not the model. The registry decides allow, deny or pending for every call. Pending is stored in the graph, and the run stops there. Resuming is just calling `run()` again after the user answers.

## Graph model (draft)

```text
(:Session {id, lane, created_at})-[:HEAD]->(:Entry)
(:Entry {id, seq, kind, at})-[:NEXT]->(:Entry)

Entry kinds: user, turn_start, assistant, tool_execution, turn_finish, cancel_requested

(:Entry {kind:'assistant'})-[:CALLED {order}]->(:ToolCall {id, name, args_json})
(:ToolCall)-[:EXECUTED_AS]->(:ToolExecution {status, attempts, result_text, is_error, started_at, finished_at})
(:ToolExecution)-[:AWAITS]->(:Confirmation {id, payload_hash, preview_json, state, expires_at})
(:ToolExecution)-[:WROTE]->(any domain node)
domain relationships carry exec_id, pointing at the execution that wrote them
(:Entry {kind:'assistant'}) holds usage as properties: input, output, cached, total
```

Entries are ordered twice on purpose: `seq` gives an indexable order, and `NEXT` edges let a query walk a turn. Every append happens in a transaction that writes the new entry, links it with `NEXT`, and moves `HEAD`, so the chain can't fork.

## The run loop

1. Load the session's open state from the graph: queued user entries, pending confirmations, executions left `running` by a crash, a stored `cancel_requested`.
2. Settle anything left over: mark orphaned `running` executions `interrupted`, apply a stored cancel, and close the turn if the step limit was hit.
3. If only confirmations are pending, stop and report `blocked`.
4. Otherwise run one model step: assemble context, project history into provider messages, call the provider, then commit the assistant entry, its tool calls and usage in one transaction.
5. Run the tool calls one at a time in the order the model produced them. Each goes through the registry's decision, then `running` is committed, then the handler runs, then the result is committed.
6. Repeat until the model answers without tool calls, a confirmation is pending, or a limit is reached. Then write `turn_finish`.

Limits: a maximum number of model steps per turn, a timeout per model call, and a timeout per tool. A tool timeout marks the execution `timed_out` (folded into `failed` for the hackathon) and the loop continues; a model timeout ends the turn with an error.

## Tool executions

| State | Meaning |
|---|---|
| pending | Waiting for the registry or for a user confirmation |
| running | The handler has started. This is committed before the handler runs. |
| completed | The handler returned. `is_error` can still be true: the tool ran and reported a problem the model should see. |
| failed | The handler threw, or timed out |
| rejected | The registry or the user said no |
| interrupted | The process died while it was running. Never re-run. |
| cancelled | The turn was cancelled before this call started |

## Approval and confirmation

Most tools are reads and are allowed outright. Tools that change profile or job data are named `propose_*` and work in two steps:

1. The model calls `propose_profile_changes` (for example) with every change it wants from this turn. The handler validates the batch, stores a `Confirmation` node holding the normalized payload and its hash, sends a confirmation card to the UI, and leaves the execution `pending`.
2. The user presses Confirm or Reject. The server records the answer on the confirmation, and the next `run()` either applies exactly the stored payload in one transaction or marks the execution `rejected`.

The model never re-sends the data to confirm it, so what's written is always what the user saw. Confirmations expire after 30 minutes, and a session has at most one open confirmation at a time.

## Providers

Loom owns its provider interface: `complete(request)` and `stream(request)`, returning normalized parts (text, tool calls), a stop reason and usage. No provider SDK type crosses that boundary.

The one real implementation, `loom-openai`, speaks the OpenAI chat-completions protocol, which covers OpenAI, OpenRouter and Gemini's compatibility endpoint by changing the base URL and model. A small per-provider adapter cleans JSON schemas the provider rejects. Reasoning effort uses one vocabulary (`none`, `low`, `medium`, `high`) mapped per provider.

A scripted fake provider replays recorded responses, so the whole engine is testable without a network or a key.

## Context assembly

The `assembleContext` hook returns the system prompt parts and the messages for a model step. The default version:

- the lane's system prompt
- the current turn and the previous few turns, walked through `NEXT`
- a facts block from a lane-specific Cypher query, for example the builder's current profile with the source turn of each fact, or the job's brief and the last search run
- any open confirmation, so the model knows what's waiting

Because the facts come from the graph rather than from old messages, long conversations don't need summarizing: what matters is re-read from the source every step.

## Events

Provisional, sent while a model step streams: `text_delta`.

Committed, sent after the transaction lands: `conversation` (session id and title), `tool_call`, `card` (confirmation, success, results), `tool_done`, `turn_end`, `error`.

The server forwards these over SSE. Every frame has an `event:` line and a `data:` line.

## Recovery and cancel

On load, an execution in `running` with no result becomes `interrupted`, and the turn continues from the next step. A cancel request is written as a `cancel_requested` entry before anything is aborted. Settling it marks calls that haven't started as `cancelled` and closes the turn.

## Out of scope for the hackathon

Subagents, compaction or summarization, tool-spec drift detection, pausing and resuming provider streams, images and audio, loop detection, more than three hooks.

## Open questions for the P05 plan session

1. Do Relate transactions through the Node binding cover the "assistant plus tool calls plus usage" commit atomically? (P01 T03)
2. Should entries for different lanes share one Session label with a `lane` property, or have one label per lane?
3. How much of the previous turns does the context need once the facts block exists? Measure on the hero personas.
4. Is `queryAsync` needed inside the runner, or is the synchronous `query` fast enough for single-writer use? (P01 T03)
