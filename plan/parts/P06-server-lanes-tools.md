---
id: P06
name: Server, lanes and tools
start: 2026-11-23
due: 2026-11-29
depends: [P05, P07]
gate: G2
---

# P06 Server, lanes and tools

## Goal

The chat product working end to end over SSE: a builder builds a profile by talking, a company describes a role and gets explained matches, and every fact traces back to the sentence that produced it.

## Scope

In: `apps/server` (Hono, the only Relate writer), the SSE event stream, the lane registry, provenance writers, the builder and hiring lanes with their tools and prompts, key settings, REST endpoints for the key-free UI. Should tier: the find-work lane and applying by chat.

Out: authentication (one local user per machine), email, payments, the could-tier message thread.

## Deliverables

- `apps/server` and the domain tools in `packages/pathfit`
- `packages/contracts` with the SSE event and API types
- `plan/design/lanes-and-tools.md` written during this part's plan session

## Acceptance

- [ ] P06.AC1 With a real key, a builder profile built in 4 turns or fewer appears in the matches for a seeded job
- [ ] P06.AC2 One Cypher query takes any fact written by chat back to the user sentence that produced it
- [ ] P06.AC3 A tool called from the wrong lane is refused, and an unknown lane is an error, not a fallback
- [ ] P06.AC4 The API key never appears in the graph, the logs or an SSE event

## Tasks

- [x] P06.T01 Hono server with SSE events: conversation, text_delta, tool_call, card, tool_done, turn_end, error
- [ ] P06.T02 Lane registry: builder, hiring, find-work (should tier); each lane names its toolset and prompt
- [ ] P06.T03 Provenance writers: every write links the tool execution to the nodes and relationships it created or changed
- [x] P06.T04 Builder tools: `propose_profile_changes` (one confirmation per turn) and `read_profile`
- [x] P06.T05 `import_text`: a pasted resume becomes one `propose_profile_changes` card
- [ ] P06.T06 Hiring tools: `propose_job` and `update_brief`
- [ ] P06.T07 `search_candidates` and `explain_candidate`
- [ ] P06.T08 Lane prompts and the context queries each lane uses
- [ ] P06.T09 Provider and key settings, held in memory only
- [ ] P06.T10 REST endpoints for the explorer, structured search and replay
- [ ] P06.T11 Find-work lane: `find_jobs` and `apply_to_job` with fit frozen at apply time (should tier, cut X1 and X3)

## Detailed plan

Not planned yet. Run a plan-mode session for this part before starting it. Start from [plan/design/product.md](../design/product.md).

## Notes

- From P04 (D-034): the hero personas are in `data/sources/personas.yaml`. The builder lane needs a way to act as Inês (`h-ines`), the builder who chats in the video. The hiring lane needs to act as Fernquill Analytics (`h-c-fernquill`), whose job `h-j-analytics` asks for ClickHouse and Kafka. After her chat, the facts she confirms should make her a match for that job, with a path back to her sentence.
- From P07 ([matching.md](../design/matching.md), "For P06 and P08"): `search_candidates` calls `search()` and stores the returned results as nodes; `explain_candidate` calls `explain()`; `propose_job` and `update_brief` take `BriefInputSchema` and show `resolveBrief()`'s problems to the model; `find_jobs` calls `reverse()`. To flip Inês into a match for job A, her confirmed facts need `HAS_SKILL` claims on Apache Kafka and ClickHouse with level, years and `last_used`, ideally with a project that `USES` them, all with `src: exec:<id>`. A claim at level 2 meets ClickHouse but flags `below_level` (job A asks for 3).
- The ranker's `pnpm match --builder h-ines` and `--job h-j-analytics` show the before state for the video.
