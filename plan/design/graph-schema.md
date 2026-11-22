# Pathfit graph schema

The schema behind `data/pathfit.rl` and the runtime store. The DDL is in [packages/pathfit/src/schema.ts](../../packages/pathfit/src/schema.ts) and runs on every boot (it's idempotent). P04 owns this file. P05 adds the agent's session graph ([engine.md](engine.md)) to the same store.

## Nodes

| Label | Key | Main properties |
|---|---|---|
| `Builder` | `id` | `name`, `headline`, `summary`, `track`, `seniority` (derived), `years` (derived), `availability`, `weekly_hours`, `notice_weeks`, `work_modes`, `engagements`, `rate`, `currency`, `relocate`, `embedding` |
| `Skill` | `key` (lowercase name) | `name`, `description`, `since` (first release year), `popularity`, `alias` (true for alias nodes), `embedding` |
| `Category` | `name` | |
| `Project` | `id` | `title`, `description`, `from`, `to` |
| `Role` | `id` | `title`, `type` (employment), `from`, `to`, `description` (what the person did, P12) |
| `Company` | `id` | `name`, `size`, `summary`. A real company named only as someone's earlier employer also has `real: true` and `sector`, has no `BASED_IN`, and never posts a job (D-056) |
| `Industry` | `name` | |
| `City` | `id` (GeoNames id) | `name`, `location` (WGS-84 point), `tz` (IANA), `population` |
| `Country` | `code` (ISO 3166 alpha-2) | `name` |
| `Job` | `id` | `title`, `summary`, `description`, `responsibilities` (list), `benefits` (list), `posted_at` (YYYY-MM-DD), `seniority`, `engagement`, `remote` (`remote`, `hybrid`, `onsite`), `tz_window` (start and end hour in `tz`), `tz`, `budget_min`, `budget_max`, `currency`, `embedding`. The post's text and date were added in P12 (D-056) |
| `School` | `id` (`s-<country>-<name>`) | `name` (a real university from Hipo's list, P12), `country` |
| `Credential` | `id` | `title`, `kind`, `year` |
| `Issuer` | `name` | |
| `Language` | `code` (ISO 639-1) | `name` |
| `Source` | `id` | `generator`, `version`, `seed`, `as_of`, `datasets` |
| `Meta` | `key` | written by relate-kit at boot |

## Relationships

| Pattern | Properties |
|---|---|
| `(Builder)-[:HAS_SKILL]->(Skill)` | `level` (1 beginner to 4 expert), `years`, `last_used` (year) |
| `(Builder)-[:BUILT]->(Project)-[:USES]->(Skill)` | `BUILT`: `role`, `from`, `to` |
| `(Builder)-[:WORKED_AS]->(Role)-[:AT]->(Company)`, `(Role)-[:USED]->(Skill)` | |
| `(Builder)-[:STUDIED]->(School)` | `degree`, `field`, `from`, `to` |
| `(Builder)-[:HOLDS]->(Credential)-[:ISSUED_BY]->(Issuer)` | |
| `(Builder)-[:SPEAKS]->(Language)` | `fluency` (`basic`, `professional`, `native`) |
| `(Builder)-[:LIVES_IN]->(City)-[:IN]->(Country)` | |
| `(Company)-[:IN_INDUSTRY]->(Industry)`, `(Company)-[:BASED_IN]->(City)` | |
| `(Company)-[:POSTED]->(Job)-[:REQUIRES]->(Skill)` | `REQUIRES`: `weight` (1 to 3), `must_have`, `min_level` |
| `(Job)-[:LOCATED_IN]->(City)` | |
| `(Skill)-[:ALIAS_OF]->(Skill)` | an alias node points to its canonical skill |
| `(Skill)-[:IMPLIES]->(Skill)` | knowing the first means knowing the second (Next.js implies React) |
| `(Skill)-[:PART_OF]->(Skill)` | a component of a larger technology (Kafka Streams is part of Kafka) |
| `(Skill)-[:RELATED_TO]->(Skill)` | `weight` (0 to 1), `basis` (`curated` or `onet`); a near miss, never a match |
| `(Skill)-[:IN_CATEGORY]->(Category)` | |

Dates are `YYYY-MM` strings (or a year for `since` and `last_used`), all relative to the seed's `as_of` date (2026-11-01), so a rebuild never depends on the clock. An open-ended role or project has no `to`.

## Provenance

Every node and relationship has a `src` property:

- `seed:<version>` for generated data. The matching `(:Source {id})` node names the generator, its seed, the as-of date and the datasets with their versions.
- `seed:personas` for the hand-written hero personas in `data/sources/personas.yaml` (D-034). Their ids start with `h-` (`h-ines`, `h-j-analytics`), and everything hanging off them (roles, projects, claims) carries the same source.
- `exec:<id>` for anything written by a chat tool (P05). The id is the tool execution, which links back to the model response and the user message.
- `start:<session>` for a hiring chat's draft brief when the chat starts from one of the company's posted jobs (P12). No tool ran; the session id says which chat it belongs to.

One property on everything, rather than a provenance edge per fact, keeps the store small and makes "where did this come from" a property lookup.

Two groups of labels have no `src`:

- `:Meta`.
- The agent session labels: `Session`, `Entry`, `ToolCall`, `ToolExecution` and `Confirmation` (D-031). They are the provenance, and `provenance.cypher` in `packages/loom` walks them from an `exec:` value back to the user's message. The session graph is described in [engine.md](engine.md).

## Search indexes

| Index | On | Used for |
|---|---|---|
| `builder_vec` (filter `seniority`) | `Builder.embedding` | recall by meaning (P07) |
| `job_vec` (filter `seniority`) | `Job.embedding` | reverse match recall |
| `skill_vec` | `Skill.embedding` | mapping free text ("analytics database") to skills |
| `builder_text`, `job_text`, `skill_text` | full text | keyword recall |
| `city_location` | `City.location` | distance filters |

Embeddings come from the pinned MiniLM model (384 dimensions, D-024). Each embedded text is a short field, because the model reads only 256 tokens.

Embeddings are stored as plain float lists rounded to 4 decimals. Relate stores a vector property at about 17 bytes per dimension, with or without the index (6.6 MB per 1,000 vectors in the `.rl`). Rounding cuts that to 1.85 MB per 1,000, and moves each value by at most 0.00005. Relate 1.1.0 has no `INT8` vector type, and `FLOAT32` vectors take the same space as float lists. Projects aren't embedded, to keep the committed store under 25 MB.
