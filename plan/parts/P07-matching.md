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

- [x] P07.AC1 ClickHouse golden test: vector-only top 10 includes Postgres-only builders, and the graph ranker's top 10 doesn't
- [x] P07.AC2 Every matched requirement in a result returns at least one path; every near miss names the missing skill and the neighbouring skill the candidate has
- [x] P07.AC3 p95 latency under 300 ms for a search over the v1 data on a laptop

## Tasks

- [x] P07.T01 Brief schema: summary, requirements (weight, must-have), experience range, seniority, domains, location, time zone, remote only, engagement, rate, deal-breakers
- [x] P07.T02 Recall: skill-anchored MATCH, union vector SEARCH, union full-text
- [x] P07.T03 Skill tiers with paths: direct, then ALIAS_OF, then IMPLIES (quantified path, up to 2 hops), then RELATED_TO as a near miss
- [x] P07.T04 Experience and seniority from dated evidence (projects and roles with dates)
- [x] P07.T05 Domain through Experience to Company to Industry; time zone overlap in hours and distance from city points
- [x] P07.T06 Scoring and labels
- [x] P07.T07 Near-miss suggestions ("has RabbitMQ, learn Kafka")
- [x] P07.T08 Reverse match: one builder to many jobs
- [x] P07.T09 Golden tests and the p95 latency check

## Detailed plan

Planned on 2026-11-19 and finished the same day, ahead of P06: the user chose to build the ranker first, because P06's `search_candidates`, `explain_candidate`, `find_jobs` and P06.AC1 call it. [matching.md](../design/matching.md) is the build spec.

- Cypher returns the facts and paths, and a pure TypeScript scorer ranks them (D-037). The queries are 20 `.cypher` files in `packages/pathfit/src/match/queries`.
- Every query starts from the selective side and narrows builders with `b.id IN $ids`. That was measured before writing any code, on the committed store, read-only.
- Brief: zod schema plus `resolveBrief()` and `briefFromJob()` (T01).
- Recall: skills (the must-haves' reach, prescored, top 300), vector (top 50) and full text (top 30) (T02).
- Tiers with paths, strength from level, evidence and recency (T03, T04). Domain, time zone overlap and distance (T05). Score, labels and flags (T06). Near-miss sentences (T07). Reverse match and openers (T08).
- Tests: unit tests on a tiny fixture graph, golden checks and a latency check on the committed store (T09).

Order of work, one commit each: brief and fact queries; scorer and search; reverse match with the speedups; golden checks, latency and `pnpm match`; this plan update.

## Notes

- Measured on v1 (this Mac): search median 96 ms and p95 157 ms over 60 runs (44 stored jobs, 10 typed briefs with embedding, 6 reverse matches). CI asserts under 1 s, because runner speed varies.
- Job A on v1: Joris #1 (strong match), Maya #20 (flagged for overlap), Agnieszka #32 (Kafka through Kafka Connect), Tomasz #79 (near miss through Apache Druid), Lena #102 (partial). Vector search alone ranks Lena first.
- Rates compare only with hourly budgets (D-038). The hero persona rates are well above the salary-equivalent of their jobs' budgets; that only shows up if a hero applies to a contract role.
- Opener counts ("would make you a match for 25 more jobs") are over the jobs recalled for that builder, not every job in the store.
