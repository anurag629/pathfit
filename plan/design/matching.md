# Pathfit matching: build spec

Written on 2026-11-19 as the spec of what P07 built. The code is in [packages/pathfit/src/match](../../packages/pathfit/src/match), and the queries are the `.cypher` files next to it.

## What the ranker is

A deterministic ranker with no language model in it. Cypher reads the facts from the graph (how a builder's skills reach each requirement, the claims and their evidence, where they live, which industries they worked in), and a pure TypeScript scorer turns those facts into a score, a label, flags and near-miss sentences (D-037). Every score comes with the graph paths it was computed from, so the explanation is the score itself rather than a story written afterwards.

The same scorer runs both ways: `search()` ranks builders for a brief, and `reverse()` ranks jobs for a builder by turning each job into a brief. A fit reads the same from either side.

## Pipeline

1. **Brief.** `resolveBrief()` checks the input with zod and resolves names against the graph, or `briefFromJob()` reads a stored job.
2. **Reach.** `reach.cypher` finds, for each requirement, every skill that reaches it and how: the skill itself, an alias, a skill that implies it in one or two hops, or a related skill (a near miss).
3. **Recall.** Three legs, merged, each result tagged with the legs that found it:
   - skills: builders with a claim on any must-have's reach, prescored and capped at 300
   - vector: top 50 from `builder_vec` with the brief's vector
   - full text: top 30 from `builder_text` on the requirement names and title (cut X8 drops this leg)
4. **Facts.** Claims, evidence counts, place and domain roles for every candidate, in four parallel reads.
5. **Score.** Pure functions in `score.ts`. Deal-breakers drop results, the rest sort by label group, then score, then id.
6. **Details.** Titles, dates and sources of the evidence, for the page of results returned only.

A brief built from a stored job uses the job's own embedding, so a job search needs no model. A typed brief is embedded by the caller's embedder (the server passes `@pathfit/embed`). Without one, the vector leg is skipped.

## Brief

| Field | Meaning |
|---|---|
| `title`, `summary` | Text for the vector and full-text legs |
| `requirements` | `{ skill, weight 1 to 3, must, minLevel 1 to 4 }`. Names and aliases resolve to canonical skills, and duplicates merge |
| `experience` | Years, `{ min, max }`. Defaults to the seniority's range |
| `seniority` | Junior 0 to 2 years, mid 2 to 5, senior 5 to 9, staff 9 to 13, principal 13 and up (the generator's cut points) |
| `domains` | Industry names from the graph |
| `remote` | `remote`, `hybrid` or `onsite` |
| `location` | A city ("Berlin, DE", "Berlin" or a GeoNames id) and a radius. Default radius 50 km onsite, 100 km hybrid |
| `timezone` | IANA zone (default: the city's), working window (default 9 to 17), minimum overlap hours (default 4) |
| `engagement` | `full-time`, `contract` or `part-time` |
| `rate` | `{ min, max, unit }`, hourly or yearly |
| `dealBreakers` | Dimensions that filter instead of scoring: `must_haves`, `time_zone`, `location`, `budget`, `engagement`, `availability` |

`resolveBrief()` returns problems for names the graph doesn't know: an unknown skill comes back with suggestions from a fuzzy full-text search ("Clickhose" suggests ClickHouse), and an unknown city, time zone or industry is reported, never guessed. P06's `propose_job` and `update_brief` show these to the model.

## Skill tiers

| Tier | Path | Credit |
|---|---|---|
| direct | `(b)-[:HAS_SKILL]->(req)` | 1.0 |
| alias | `(b)-[:HAS_SKILL]->(a)-[:ALIAS_OF]->(req)` | 1.0 |
| implies | `(b)-[:HAS_SKILL]->(v)-[:IMPLIES]->{1,2}(req)` | 0.9 for one hop, 0.8 for two |
| near miss | `(b)-[:HAS_SKILL]->(n)-[:RELATED_TO]-(req)` | 0.4 times the edge weight, and never counts as met |

Per requirement, a met tier always beats a near miss. Among met options the highest credit times strength wins, and a tie goes to the stronger tier.

Strength of a claim, from its dated evidence:

```text
strength = 0.55
         + 0.25 x level fit      (1 at or above minLevel, 0.5 one level below, 0 lower)
         + 0.10 x evidence / 3   (projects and roles that used the skill, capped at 3)
         + 0.10 x recency        (1 if last used within a year of the data's month, 0.5 within 3)
```

Years count only through level, which tops out at 4. Ten generated builders have more ClickHouse and Kafka years than Joris, and without that ceiling the hero sank on years alone.

A listed skill with no project or role of its own is backed by the evidence of a skill that implies it. A generated builder who lists React because of Next.js shows the Next.js projects, and `evidenceFrom` says so.

Each requirement in a result carries:

- the path, from the `Builder` through `HAS_SKILL` (with the claim's level, years and `src`) to the requirement's `Skill`
- the claim
- the skill the evidence comes from, the evidence count, and up to 3 projects or roles, each with its `src`

A claim or project written by chat has `src: exec:<id>`, which leads back to the user's sentence (P05's provenance query).

## Score

```text
score = 100 x (0.60 skills + 0.15 experience + 0.15 place + 0.05 domain + 0.05 logistics)
```

| Part | How |
|---|---|
| skills | Sum of weight times credit over all requirements, divided by the total weight. With no requirements, the vector similarity |
| experience | 1 inside the range. Below it, falls off in proportion to the gap. Above the maximum, 0.9 |
| place | Time zone part times distance part (below) |
| domain | Months in roles at companies in the brief's industries, overlapping roles counted once, 24 months for full credit. 1 when the brief names no industry |
| logistics | Average of whichever apply: budget, engagement, availability, work mode |

The weights are the starting ones from the plan, and they held. The golden tests below passed on the first run, and nothing needed tuning. The one rule that changed is the budget (see below).

## Labels and order

| Label | When |
|---|---|
| strong match | Every must-have met at its level, and score 75 or more |
| match | Every must-have met |
| near miss | Exactly one must-have unmet, and it has a near-miss neighbour |
| partial | Anything else |

A brief with no must-haves is labelled by score alone: 75 for a strong match, 55 for a match.

Results sort by group (matches, then near misses, then partial), then score, then id. A missing must-have caps the rank, whatever else the candidate has. Lena (Postgres-only, strong on everything else) scores 75 for job A and still ranks below Tomasz's near miss at 59.

## Flags

Flags explain without hiding anyone:

| Flag | Example |
|---|---|
| `below_level` | Apache Kafka at level 1; the role asks for 2. |
| `underqualified`, `overqualified` | 2 years of experience; the role asks for 5 or more. Overqualified needs more than 3 years over the maximum |
| `short_overlap` | 0 h of overlap with the role's working hours; it needs 4. |
| `far`, `would_relocate` | 1,240 km from Berlin, not open to relocating. Only for hybrid and onsite roles |
| `over_budget` | Rate $60/h, over the budget's $50/h. Hourly budgets only (below) |
| `engagement` | Looking for freelance work; the role is full-time. Freelance counts as contract |
| `work_mode` | Prefers remote work; the role is onsite. |
| `not_looking` | Not looking for work right now. |

## Time zones (product open question 3)

A job's working window is hours in its own time zone (`tz_window`, 9 to 17 for every seeded job). Builders have no stored hours, so a builder's day is taken as 9 to 17 local. Overlap is computed with Intl offsets in the middle of the data's as-of month (2026-11), not today, so a search gives the same answer on every run (D-038). In UTC a window can cross midnight (San Francisco's day is 17:00 to 01:00), so the overlap also tries the other window a day earlier and later.

Overlap at or above the minimum is full credit. Below it, credit scales with the hours. Distance (`point.distance` between city points, in Cypher) counts only for hybrid and onsite roles: within the radius is full credit, outside it 0.6 for someone open to relocating and 0.1 otherwise.

## Budget

A builder's `rate` is hourly contract pay. A yearly budget is a salary, which is a different price for the same person, and the graph holds no salary expectation. So the ranker compares a rate only with an hourly budget, and a yearly budget isn't scored.

The first version converted salaries at 1,800 hours a year, as the generator does. With that rule every hero persona was flagged over budget: Joris charges $95/h against job A's $58/h equivalent. Generated builders also run about 15% over the hourly budgets of their own seniority, so most contract searches will show some `over_budget` flags. That is a calibration gap in the generated data, not in the ranker.

Builders' rates are in US dollars. A budget in another currency compares at the rough rate in `packages/pathfit/src/match/fx.ts`, and the flag names both: "Rate $60/h, a little over the budget's 45 EUR/h (about $52)." A currency missing from that table isn't compared (I-08). Generated posts pay in their city's currency where the table has it, and in US dollars where the currency moves too fast to price in (Argentina, Turkey, Ukraine, Nigeria, Egypt). Contract and part-time posts pay by the hour: a part-time post at the salary's share of 1,800 hours, a contract at 1.4 times that, since a contractor has no paid leave or benefits. With the premium, a generated builder's rate sits at about four fifths of the top of a contract budget for their own seniority and place, where it used to run about 15% over it.

## Reverse match and openers

`reverse(store, builderId)` recalls jobs two ways:
- jobs with a must-have the builder's skills reach (`reach_out.cypher` runs the other way from `reach.cypher`), ranked by the share of must-haves reached, top 150
- the top 30 from `job_vec` with the builder's own embedding

Each job becomes a brief through `briefsFromJobs()`, and the distance to each job's city comes from `job_distances.cypher`. The builder's facts are read once over every job's requirements, and each job is scored with the same `scoreCandidate()`. The fixture test checks that a builder's score for a job is the same from either side.

Openers are skills that are the only unmet must-have of a job, grouped and counted: "Learning Apache Kafka would make you a match for 1 more job. You have RabbitMQ." The count is over the recalled jobs, not every job in the store.

## Query shapes (D-037)

Speed in Relate depends on where a query starts. Measured on v1 for job A's requirements:

| Shape | Time |
|---|---|
| Per-pair `EXISTS` tiers, 1,165 builders x 5 requirements | 234 ms |
| `UNWIND $ids MATCH (b {id})`, then claims with `COUNT {}` evidence, 1,165 builders | 1,318 ms |
| Role to Company to Industry, starting from 200 builders | 866 ms |
| The same, starting from `Industry` | 2 ms |
| Reach for 117 keys, `UNWIND` per key | 120 ms |
| Reach for 117 keys, `WHERE req.key IN $keys` | 12 ms |
| Evidence rows (titles, dates) for 313 candidates | 120 ms |
| Evidence counts for 313 candidates | 19 ms |

Every query starts from the selective side (skills, industries, an index) and narrows builders with `b.id IN $ids`. Scores read evidence counts, and evidence rows are read only for the page returned.

## Measured on v1

| | |
|---|---|
| Latency over 60 runs: 44 stored jobs, 10 typed briefs with embedding, 6 reverse matches | median 96 ms, p95 157 ms, max 165 ms (this Mac) |
| Recall for job A | 313 candidates: 300 from skills, 50 vector, 30 full text |
| Golden checks | 8, plus over 1,000 requirement paths checked end to end |

## Tests

| File | Covers |
|---|---|
| `time.test.ts` | Offsets in the as-of month, overlap across zones and across midnight UTC |
| `queries.test.ts` | Brief resolution (aliases, merges, suggestions, problems), a job as a brief, each tier's reach path, facts with their sources on a tiny fixture graph |
| `score.test.ts` | Tier credits, strength saturation, best-option choice, labels, flags, deal-breakers, order, determinism |
| `search.test.ts` | Search, explain, deal-breakers and reverse end to end on the fixture, with scores worked out by hand |
| `golden.test.ts` | AC1, AC2 and the hero personas on the committed store |
| `latency.test.ts` | AC3: p95 under 300 ms locally, under 1 s on CI runners |

`pnpm match --job <id>`, `--builder <id>` or `--skills "ClickHouse!,Kafka!,dbt"` prints results with their paths. `--vector` adds the vector-only top 10 for comparison.

## For P06 and P08

- `search_candidates` calls `search()` and stores the results as nodes, addressed by run id and rank (product.md). The result is a plain value, and storing it is P06's job.
- `explain_candidate` calls `explain()`: the same scoring for one builder, with every project and role.
- `propose_job` and `update_brief` use `BriefInputSchema` (zod) for their input and `resolveBrief()` for names, and show its problems to the model.
- `find_jobs` calls `reverse()`. `apply_to_job` copies the job's `JobMatch` at that moment (fit frozen at apply time, X1).
- The path ribbon (P08.T06) draws `requirements[].path`, with near misses dashed (`tier: near_miss`), and `evidence` under each skill.
- The key-free structured search (P06.T10, P08.T08) calls the same `search()`. `vectorOnly()` gives the side-by-side for video beat 1.

## Limits

- Builder working hours aren't stored, so everyone is assumed to work 9 to 17 local.
- No salary expectation, so yearly budgets don't score.
- The skill leg keeps the 300 best prescored candidates. If more builders than that meet every must-have (a brief whose only must-have is Python), the cut falls among near-equals.
- Opener counts are over recalled jobs only.
