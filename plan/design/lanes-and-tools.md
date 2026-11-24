# Pathfit lanes, tools and HTTP API: build spec

Written on 2026-11-19 as the spec of what P06 built. The server is [apps/server](../../apps/server), the lanes and tools are [packages/pathfit/src/lanes](../../packages/pathfit/src/lanes), and the shared request, card and event shapes are [packages/contracts](../../packages/contracts).

## What P06 is

One Hono server is the only Relate writer (D-008). It serves:
- the key-free API the UI and judges use: search, explanations, the explorer, provenance and replay
- three chat lanes over SSE, each a Loom session with its own prompt, tools and graph context

Every fact a lane writes carries `src: exec:<execution id>`, and one Cypher query walks from any of them back to the user's sentence.

## Who a session acts as (D-039)

There is no login: one user per machine (D-006). A session has a `lane` and a `subject`:

| Lane | Subject | Tools |
|---|---|---|
| `builder` | a builder id | `read_profile`, `propose_profile_changes` |
| `hiring` | a company id | `parse_job_description`, `update_brief`, `search_candidates`, `explain_candidate`, `propose_job` |
| `find_work` | a builder id | `read_profile`, `find_jobs`, `read_job`, `apply_to_job` |

The UI, and `pnpm chat --as`, picks a seeded persona or someone new. A new subject gets a fresh id (`u-…` for a builder, `uc-…` for a company), and its node is created by its first confirmed card. So even a new builder's name and city carry an `exec:` source. Creating a session for a subject that isn't in the graph is a 404, unless its id has one of those prefixes. An unknown lane is a 400 from the registry, never a fallback (P06.AC3).

Each lane's prompt is a Markdown file in `lanes/prompts`, with the current month filled in. Its `facts()` context is re-read every model step:
- builder: the profile with every fact's source
- hiring: the company, its jobs, the draft brief and the last search
- find work: the profile and the builder's applications

## Builder lane

### `propose_profile_changes` (confirm)

Everything the builder said in a turn becomes one card (D-012). The input fields are:

| Field | Contents |
|---|---|
| `profile` | name, headline, summary, city, availability, weekly hours, notice, work modes, engagements, hourly rate, relocation |
| `roles` | title, company, industry for a new company, type, from, to (`null` while ongoing), skills |
| `projects` | title, description, role, from, to, skills |
| `skills` | tools known with no dated work, with an optional level and years |
| `education`, `languages` | |
| `remove` | chat-written roles or projects by id, stated skills by name |

`prepare` checks every name against the graph and returns all the problems together, so the model can fix them in one go:
- skills through aliases, with fuzzy suggestions for unknown names
- release years: ClickHouse can't be used before 2016
- dates: none in the future, none ending before it starts
- the city, and companies by name (a new company may name an industry from the graph's list)
- languages by English name or code
- a new builder's first card must have a name and a city

`prepare` also computes the claims the change would produce, so the card shows "Apache Kafka: level 2, 1.7 years (new)".

`apply` writes the stored payload in one transaction:
- the builder (created if new) and its fields, and `LIVES_IN`
- roles at existing or new companies, with `USED`
- projects with `BUILT` and `USES`
- schools and languages
- take-backs of chat-written items

Then it recomputes `HAS_SKILL` for the touched skills from all of the builder's dated roles and projects, with the same `claimsFrom` as the generator (moved into `@pathfit/core`).

Rules (D-040):
- Levels come from dated evidence. A stated level only fills in a skill with no dated work, and is stored with `basis: stated`.
- Only the claims a change touches are rewritten, and a claim takes the change's `src` only when its numbers change. Inês's seeded Go claim keeps `seed:personas` after she adds a project.
- A seeded builder keeps its own `src`. The execution that last changed its fields is in `last_src`.
- Years and seniority are recomputed when roles change. A builder with no headline gets one from their latest role and top skills, and the embedding is refreshed when the text changes.
- A pasted resume goes through the same card (P06.T05). The prompt tells the model to turn the whole text into one call.

### `read_profile` (read)

The full profile with every fact's source. `GET /api/builders/:id` serves the same shape to the UI.

## Hiring lane (D-041)

One draft `:Brief` per hiring session is the only place requirements are collected. This answers product.md's question about asking things twice.

| Tool | Kind | What it does |
|---|---|---|
| `parse_job_description` | read | Reads a pasted job description without a model (P12, `packages/pathfit/src/match/parse-job.ts`): the skills it names and whether each sits under requirements or nice to have, the title, level, years, remote or office, city, engagement and pay, and a draft brief. Writes nothing; the model puts what it keeps into the brief with `update_brief` |
| `update_brief` | write, no card | Adds or changes requirements by skill, sets the other brief fields, clears fields, or starts over from one of the company's posted jobs (`fromJob`). Stores the brief as typed, resolves it, and returns any problems (unknown skill, city) for the model to fix. Card: `brief` |
| `search_candidates` | write | Runs `search()` on the resolved brief and stores a `:SearchRun` with the brief, the top 20 results, and `RANKED {rank, score, label}` edges to those builders. Card: `results` (top results, compact). The model reads one line per result |
| `explain_candidate` | read | `explain()` for one builder, named by id, full name (case and accents ignored; several matches come back as a question with ids) or by run and rank, against the run's brief or the draft. The model reads each requirement's path and evidence, marked when it came from the builder's own chat. Card: `explanation` (the full result) |
| `propose_job` | confirm | Posts a `:Job` built from the brief plus a title, a summary, a budget and, when there is one, the post's text (`description`, `responsibilities`, `benefits`; P12), dated `posted_at`, creating the company when the subject is new (name, industry, city, size). The job is `LOCATED_IN` the brief's city or the company's, and the brief links to it with `FOR_JOB`. Card: `job_posted` |

## Find-work lane

| Tool | Kind | What it does |
|---|---|---|
| `find_jobs` | read | `reverse()` for the builder. Card: `jobs` (compact results and openers) |
| `read_job` | read | One post in full (P12): company, place, pay, posting date, the role, responsibilities, must-haves and benefits |
| `apply_to_job` | confirm | The card shows the fit as it stands now. On confirm, an `:Application {score, label, fit_json}` is saved with `SUBMITTED` and `FOR`, so later profile changes don't rewrite what the company saw (X1). Applying twice is refused |

## Runtime graph

These labels are written only by the running app, never into the committed store. Their constraints are in `RUNTIME_DDL`.

```text
(:Brief {id = session id, session, company, input_json, src, updated_at})-[:FOR_JOB]->(:Job)
(:SearchRun {id = execution id, session, brief_json, results_json, top_json, total, took_ms,
             as_of, at, src})-[:RANKED {rank, score, label}]->(:Builder)
(:SearchRun)-[:FROM_BRIEF]->(:Brief)
(:Builder)-[:SUBMITTED]->(:Application {id, at, score, label, fit_json, note, src})-[:FOR]->(:Job)
```

Chat-written domain facts use the seed's labels and relationships with `src: exec:<id>`. New companies get `c-x-<slug>` ids, chat-written roles and projects `<execution>-r1` and `-p1`, and posted jobs `j-x-<id>`.

## Cards

Loom now stores a tool's cards as `cards_json` on its execution (D-042), so a session reloads and replays with them.

| Kind | Sent by | Fields |
|---|---|---|
| `confirmation` | any confirm tool | `confirmationId`, `payloadHash`, `tool`, `preview` (title, changes, claims), `expiresAt` |
| `profile` | `propose_profile_changes` | `builder`, `src`, `claims` changed |
| `brief` | `update_brief` | `brief`, `problems` |
| `results` | `search_candidates` | `run`, `total`, `recall`, `results`, `brief` (`title` and the `input` it searched, so the UI can open the full ranking) |
| `explanation` | `explain_candidate` | `builder`, `run`, `result` |
| `job_posted` | `propose_job` | `job`, `title`, `company` |
| `jobs` | `find_jobs` | `builder`, `total`, `results`, `openers` |
| `application` | `apply_to_job` | `application`, `job`, `label` |

## HTTP API

All JSON, with errors as `{error, message, details?}`. Every `error` code is listed in `packages/contracts/src/errors.ts` (the server's own, Loom's kinds, and `store_<kind>`), and the server's errors are typed with that list. A chat stream's `error` event carries the provider's kind (`auth`, `rate_limit`, `timeout`…), which the UI shows as `provider_<kind>`. The explorer's reads (`graph`, `nodes`, `provenance`, `context`, `builders/:id`) take `?from=replay` to read the recorded store instead, so the replay's facts open in the explorer.

| Endpoint | Key needed | What |
|---|---|---|
| `GET /api/health` | no | Store health, embedder, chat, provider (never the key) |
| `GET /api/settings`, `PUT /api/settings/provider`, `DELETE /api/settings/provider` | no | Provider, model and whether a key is held; set or clear the key (memory only) |
| `GET /api/personas` | no | Hero builders and companies with their jobs |
| `GET /api/jobs?company=&q=&skill=&city=&remote=&seniority=&limit=&offset=` | no | Posts newest first with their must-haves, pay and posting date, and the total that match (P12) |
| `GET /api/jobs/:id` | no | One post in full (description, responsibilities, benefits, requirements) and its brief |
| `POST /api/search` | no | A typed brief: resolved brief, problems, results, and with `compare: true` the vector-only top 10. The results page reads it for a hiring chat's brief. `POST /api/parse-job` was removed with the search form (D-059); the hiring lane's `parse_job_description` runs the same parser. |
| `GET /api/jobs/:id/matches`, `GET /api/jobs/:id/vector` | no | A stored job's ranked builders; what vector search alone returns |
| `GET /api/builders/:id`, `GET /api/builders/:id/jobs` | no | A profile; its reverse match and openers |
| `GET /api/explain?job=&builder=` | no | One builder's full evidence for one job |
| `GET /api/graph?node=Label:key&layers=domain,session,provenance` | no | A node's neighbourhood, taxonomy and jobs first when it has more than `limit`. `provenance` adds a `SOURCE` edge from the centre to its seed source, and from every fact in view to the chat execution that wrote it; `session` adds that execution's turn (user entry, assistant entry, call, confirmation) |
| `GET /api/nodes?q=` | no | Nodes found by name or title, accents ignored, exact first; an alias finds its skill |
| `GET /api/provenance?src=` | no | The user's sentence behind an `exec:` source, or the seed `Source` node for any other; every node and relationship it wrote, with both ends named |
| `GET /api/context?session=`, `GET /api/context?lane=&subject=` | no | What a lane reads before every model step, as it reads now: the facts block and the named queries behind it (503 without chat) |
| `GET /api/replay`, `GET /api/replay/:id` | no | The recording's name and its sessions, read-only (404 `no_recording` until P11 records `data/demo-session.rl`; `PATHFIT_REPLAY` points elsewhere) |
| `POST /api/sessions`, `GET /api/sessions?subject=`, `GET /api/sessions/:id` | no | Create, list, and reload a session: turns, tool calls, results, cards, confirmation states |
| `GET /api/sessions/:id/brief` | no | The brief a hiring session holds, resolved, or `null` before there is one; a chat started from a posted job (`POST /api/sessions` with `job`) holds its brief before the first turn |
| `POST /api/sessions/:id/messages` | yes | Send a message (SSE) |
| `POST /api/sessions/:id/confirmations/:cid` | yes | Confirm (with `payloadHash`) or reject a card, then continue (SSE) |
| `POST /api/sessions/:id/run`, `POST /api/sessions/:id/cancel` | run: yes | Resume a turn a dropped connection left open (SSE); cancel the current turn |

### SSE

The stream carries Loom's events by name:
- `conversation` and `text_delta`
- `tool_call`, `card` and `tool_done`
- `turn_end` and `error`

It ends with `done {status, reason}`. A `done` with status `blocked` means a confirmation card is waiting.

Errors Loom raises before running are plain HTTP errors: an unknown session (404), a session already running (409 `busy`), an answered card (409 `not_pending`), a hash that doesn't match (400 `payload_mismatch`), and no key (409 `no_key`, so the UI can ask for one). A dropped connection aborts the run and leaves the turn open (Loom's rule), and `POST /run` picks it up.

## Keys (D-009, D-042)

- Keys are held in the server's memory: from `PUT /api/settings/provider`, or seeded from the environment (`OPENAI_API_KEY`, `GEMINI_API_KEY`, `OPENROUTER_API_KEY`, and `.env` in development; `PATHFIT_PROVIDER` picks one).
- The settings view says only whether a key is held.
- `loom-openai` removes the key, and anything shaped like one (`sk-…`, including masked forms, and `AIza…`), from provider error text before it becomes a `LoomError`. So it reaches neither `Entry.error` in the graph nor an `error` event.
- The server applies the same redaction, with every key it has seen, to every log line, every SSE event and every error response.
- Logs are one JSON line per request (method, path, status, ms). Bodies and chat text are never logged.

## Running it

- `pnpm serve` boots the store, cloning `data/pathfit.rl` into `.data/store` on first run (D-007), loads the embedding model and listens on 127.0.0.1:8787.
  - `PATHFIT_STORE`, `PATHFIT_PORT` and `PATHFIT_HOST` change the store, port and interface. Docker will set the host to 0.0.0.0.
- `pnpm chat --lane builder --as h-ines` (or `--as new`, `--lane hiring --as h-c-fernquill`, `--lane find_work`) is a terminal client over the same API:
  - It streams replies, prints cards and asks y/n for each confirmation.
  - `/run` resumes, `/cancel` cancels, and `/key <provider> <key>` sets the key on the server.

## Tests

| File | Covers |
|---|---|
| `app.test.ts` | Settings (a key is never returned) and every key-free endpoint, on the committed store read-only |
| `chat.test.ts` | Each lane end to end with a fake provider on a clone of the committed store. Covers the flows below, then AC2 |
| `keys.test.ts` | AC4. A provider answers 401 quoting the key; it isn't in any store property, log line, SSE event or response |
| `ac1.test.ts` | AC1, live and replayed (below) |
| `loom-openai/src/redact.test.ts`, `loom/src/runner-flows.test.ts` | Redaction, and cards stored on executions |

The `chat.test.ts` flows:
- Inês confirms her Kafka and ClickHouse project and becomes a match for job A.
- A new builder needs a name and a city.
- A pasted resume becomes one card.
- A rejected card writes nothing; a wrong hash is refused.
- Errors happen before any run.
- Fernquill starts from job A, searches, and gets Inês explained down to her chat.
- A new company posts a job.
- A tool from another lane is refused (AC3).
- Inês finds jobs and applies with the fit frozen.
- AC2: every `exec:` source those flows wrote goes back to a user sentence through one query.

AC1 live: Rui Almada in Porto tells his story in four messages, and every card is confirmed. On all three providers he became a strong match, ranked 4th, for the hero ClickHouse job:

| Provider | Model | Cards | Time |
|---|---|---|---|
| OpenAI | `gpt-6-luna` | 4 | 17 s |
| Gemini | `gemini-3.5-flash-lite` (free) | 4 | 70 s |
| OpenRouter | `nvidia/nemotron-3-ultra-550b-a55b:free` | 4 | 52 s |

The recordings keep only the providers' replies, about 330 KB in total. CI serves them back in order and checks the same outcome with no key; it doesn't compare request bodies, so editing a prompt doesn't break CI. Record again after a prompt change: `PATHFIT_LIVE=1 pnpm exec vitest run apps/server/src/ac1.test.ts`.

## Limits

- No login. Anyone at the machine can act as any persona, by design for a local demo.
- Chat can't edit or remove seed facts. It adds evidence, and only its own items can be taken back.
- The context holds the current turn plus the 3 before it (Loom's default). The lanes didn't need more, because the profile, brief and last search are re-read from the graph every step.
- A search run stores its top 20 results. Explaining anyone else re-runs `explain()`.
