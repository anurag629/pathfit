---
id: P07
name: Matching and explanations
start: 2026-11-24
due: 2026-12-01
depends: [P04]
gate: G2
---

# P07 Matching and explanations

## Goal

A deterministic ranker with no LLM in the loop, where every score traces to a graph path: which skill, through which project or job, how close in time zone and distance, and what's missing.

## Scope

In: the brief schema, recall, skill tiers with paths, experience and seniority from dated evidence, domain experience, time zone overlap and distance, scoring, labels, near-miss suggestions, reverse match, golden and performance tests.

Out: learning to rank, LLM re-ranking, personalisation from interaction history (could tier).

## Deliverables

- Matching queries (`.cypher`) and the scorer in `packages/pathfit`
- `plan/design/matching.md` written during this part's plan session
- Golden tests and a latency check

## Acceptance

- [ ] P07.AC1 ClickHouse golden test: vector-only top 10 includes Postgres-only builders, and the graph ranker's top 10 doesn't
- [ ] P07.AC2 Every matched requirement in a result returns at least one path; every near miss names the missing skill and the neighbouring skill the candidate has
- [ ] P07.AC3 p95 latency under 300 ms for a search over the v1 data on a laptop

## Tasks

- [x] P07.T01 Brief schema: summary, requirements (weight, must-have), experience range, seniority, domains, location, time zone, remote only, engagement, rate, deal-breakers
- [x] P07.T02 Recall: skill-anchored MATCH, union vector SEARCH, union full-text
- [x] P07.T03 Skill tiers with paths: direct, then ALIAS_OF, then IMPLIES (quantified path, up to 2 hops), then RELATED_TO as a near miss
- [x] P07.T04 Experience and seniority from dated evidence (projects and roles with dates)
- [x] P07.T05 Domain through Experience to Company to Industry; time zone overlap in hours and distance from city points
- [x] P07.T06 Scoring and labels
- [x] P07.T07 Near-miss suggestions ("has RabbitMQ, learn Kafka")
- [x] P07.T08 Reverse match: one builder to many jobs
- [ ] P07.T09 Golden tests and the p95 latency check

## Detailed plan

Not planned yet. Run a plan-mode session for this part before starting it. Start from [plan/design/product.md](../design/product.md), the matching section.
