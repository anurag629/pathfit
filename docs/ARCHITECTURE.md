# Architecture

One Node.js process owns the graph. Every read and write goes through it, through one package (`relate-kit`) and the embedded Relate binding. The only other reader is the optional read-only follower in the `inspect` profile. The web UI, the ranker and the chat agent are all clients of that one store, and the agent keeps its own state there too, next to the facts it writes.

## Components

```mermaid
flowchart LR
  subgraph browser [Browser]
    web["Web UI<br/>apps/web: React, cytoscape.js"]
  end
  subgraph server [Server process: apps/server, Hono]
    api["HTTP API and SSE"]
    match["Ranker<br/>packages/pathfit/src/match"]
    lanes["Chat lanes and tools<br/>packages/pathfit/src/lanes"]
    loom["Loom run loop<br/>packages/loom"]
    provider["Provider transport<br/>packages/loom-openai"]
    embed["Embedder<br/>packages/embed: MiniLM, local"]
    kit["relate-kit<br/>write queue, read pool, boot"]
  end
  llm["OpenAI, Gemini or OpenRouter<br/>on your key"]
  seed[("data/pathfit.rl<br/>committed, never written")]
  store[("Directory store<br/>Docker volume or .data/store")]
  replay[("data/demo-session.rl<br/>recorded session")]
  follower["relate serve --read-only=live<br/>Bolt, HTTP, MCP<br/>inspect profile"]

  web -- "fetch, SSE" --> api
  api --> match
  api --> loom
  loom --> lanes
  lanes --> match
  loom --> provider
  provider --> llm
  match --> embed
  match --> kit
  lanes --> kit
  loom --> kit
  seed -- "relate clone, first boot only" --> store
  kit -- "Node.js binding, one writer" --> store
  kit -- "read-only" --> replay
  follower -. "follows commits" .-> store
```

| Package | What it does | Start reading at |
|---|---|---|
| `apps/server` | The HTTP API, chat over SSE, the explorer's graph views, and the built web UI. The only process that writes. | [main.ts](../apps/server/src/main.ts), [app.ts](../apps/server/src/app.ts), [sessions.ts](../apps/server/src/sessions.ts) |
| `apps/web` | The three chat lanes, the Jobs list and posts, results with routes, the explorer and the replay. There is no search form: matching starts in a chat (D-059). | [app.tsx](../apps/web/src/app.tsx), [chat/stream.ts](../apps/web/src/chat/stream.ts) |
| `packages/relate-kit` | The one way to the store: boot by `relate clone`, idempotent DDL, a write queue that runs one transaction at a time and retries conflicts, reads in a transaction that's always rolled back, named Cypher files, health. One Relate database, with up to 8 pooled read connections and one write connection, reused because Relate keeps a thread for every connection it opens (Q-031) | [store.ts](../packages/relate-kit/src/store.ts), [queue.ts](../packages/relate-kit/src/queue.ts), [pool.ts](../packages/relate-kit/src/pool.ts), [boot.ts](../packages/relate-kit/src/boot.ts) |
| `packages/pathfit` | The schema, the ranker (Cypher for facts and paths, TypeScript for scores), and the chat lanes with their tools and prompts | [schema.ts](../packages/pathfit/src/schema.ts), [match/search.ts](../packages/pathfit/src/match/search.ts), [lanes/index.ts](../packages/pathfit/src/lanes/index.ts) |
| `packages/loom` | The agent engine. Its whole state is in the graph: sessions, entries, tool calls, executions and confirmations | [runner.ts](../packages/loom/src/runner.ts), [queries/](../packages/loom/src/queries) |
| `packages/loom-openai` | One Chat Completions transport for OpenAI, Gemini and OpenRouter, with key redaction | [transport.ts](../packages/loom-openai/src/transport.ts), [providers.ts](../packages/loom-openai/src/providers.ts) |
| `packages/embed` | 384-dimension embeddings from the pinned MiniLM files, with no network | [embedder.ts](../packages/embed/src/embedder.ts) |
| `packages/contracts` | The request, response, card and SSE shapes the server and the UI share | [index.ts](../packages/contracts/src/index.ts) |
| `tools/datagen` | Builds `data/pathfit.rl` from the pinned sources, deterministically | [build.ts](../tools/datagen/src/build.ts) |

## One chat turn

The builder lane, from Inês's sentence to facts in the graph. Nothing reaches the domain graph before the user confirms, and the facts and the execution's `completed` status commit in one transaction, so a crash leaves both or neither.

```mermaid
sequenceDiagram
  participant U as Browser
  participant S as Server
  participant L as Loom
  participant P as Model provider
  participant G as Graph store
  U->>S: POST /api/sessions/:id/messages
  S->>L: send(text)
  L->>G: append the user Entry, move HEAD
  L->>G: read the lane's facts() Cypher
  L->>P: system prompt, facts, recent turns, tool specs
  P-->>L: text and a propose_profile_changes call
  L->>G: append the assistant Entry with its ToolCall
  L->>G: ToolExecution, and a Confirmation with the payload's SHA-256
  L-->>U: SSE: the tool line and the confirmation card
  U->>S: POST /api/sessions/:id/confirmations/:cid with the payload hash
  S->>L: answer, then run
  L->>G: one transaction: the facts with src exec:id, and the execution completed
  L->>P: the next step, with the tool's result
  P-->>L: a short reply
  L->>G: append the assistant Entry, then turn_finish
  L-->>U: SSE: the text, then done
```

Each pass of the run loop reloads the newest turn from the graph and acts on what's stored: it settles executions and confirmations, runs the next unfinished call, or asks the model for the next step. A server restarted mid-turn settles the turn from what the graph says: a call that was running is marked interrupted and never runs twice, and a confirmed card is applied exactly once. The context is rebuilt every step from the lane's `facts()` Cypher plus the current turn and the three before it, so old turns never need summarizing. The full rules are in [plan/design/engine.md](../plan/design/engine.md).

Provenance falls out of the same graph. A fact's `src` is `exec:<ToolExecution id>`. That execution hangs off the tool call, the tool call off the model's response, and `NEXT` leads back to the user's message in the same turn ([provenance.cypher](../packages/loom/src/queries/provenance.cypher)). The explorer and the hiring lane's explanation card both follow that chain to quote the user's own sentence.

## One match

The same pipeline serves the key-free API that the results page reads (`GET /api/jobs/:id/matches` and `POST /api/search`), the hiring lane's `search_candidates` and `explain_candidate`, and the find-work lane's reverse match.

```mermaid
flowchart TD
  brief["A brief: a stored job, the hiring chat's draft,<br/>or a job description pasted into the chat"]
  resolve["resolve_skills: names and aliases to canonical skills"]
  reach["reach: for each requirement, every skill that reaches it<br/>itself, ALIAS_OF, IMPLIES 1 or 2 hops, RELATED_TO as a near miss"]
  subgraph recall [Recall, three legs]
    skills["recall_skills: holders of a reaching skill, 300 best"]
    vector["recall_vector: builder_vec, 50"]
    text["recall_text: builder_text, 30"]
  end
  facts["claims, evidence counts, places, domain roles<br/>for the recalled builders only"]
  score["TypeScript scorer: 60 skills, 15 experience, 15 place, 5 domain, 5 logistics<br/>label: strong match, match, near miss or partial, plus flags"]
  routes["Evidence rows for the page shown, drawn as routes"]
  brief --> resolve --> reach --> recall --> facts --> score --> routes
```

A job description pasted into the hiring chat becomes a brief before any of this: the `parse_job_description` tool runs [parse-job.ts](../packages/pathfit/src/match/parse-job.ts), which finds skills with the same name and alias matcher the data import uses, plus the level, years, place and pay, with no model. Every query starts from the selective side (skills, an index, an industry) and narrows builders with `b.id IN $ids`. Where a query starts changed its time by 10 to 100 times on this data (D-037). A stored job ranks 316 candidates in about 100 ms on a laptop. The scoring rules are in [plan/design/matching.md](../plan/design/matching.md).

## Decisions that shaped this

All in [plan/DECISIONS.md](../plan/DECISIONS.md):

- D-019: the Linux image is Debian trixie, because Relate 1.1.0's Linux builds need glibc 2.39.
- D-021 and D-027: one Database per store per process, every write through relate-kit's queue, reads in rolled-back transactions.
- D-029 and D-031: provenance as a `src` property on everything, and Loom's append-only session graph.
- D-037: Cypher returns facts and paths, and TypeScript scores them.
- D-042: provider keys live in server memory only and are redacted from errors and logs.
- D-048: a scripted model server for UI work and tests, so CI never needs a key.
- D-056 and D-057: posts and careers that read as real without describing anyone real. Post texts come from a CC0 synthetic dataset under fictional companies, schools are real universities, and some earlier roles are at real large companies named only as places. A LinkedIn profile sample was measured and dropped.
