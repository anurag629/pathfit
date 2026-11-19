---
id: P04
name: Graph schema and data generator
start: 2026-11-21
due: 2026-12-02
depends: [P03]
gate: [G1, G3]
---

# P04 Graph schema and data generator

## Goal

A realistic, licensed and reproducible graph that produces interesting matches: real technologies and cities, invented people and companies, coherent careers, and the hero personas the video needs.

## Scope

In: the schema document and DDL, a curated skill ontology, a GeoNames city subset, a seeded generator for builders, companies, jobs and their evidence, embeddings, the build into `data/pathfit.rl`, licenses, golden queries.

Out: real people, scraped profiles or job boards, Stack Overflow data (share-alike license), real company names on job posts.

Versions: v0 on Nov 22 (about 200 builders, enough for G1), v1 on Nov 28 (about 400 skills, 2k builders, 300 companies, 600 jobs), final with hero personas on Dec 2.

## Deliverables

- `plan/design/graph-schema.md` and the DDL in `packages/pathfit`
- `data/sources/skills.yaml`, the city subset, `data/sources/LICENSES.md`
- `tools/datagen` and the committed `data/pathfit.rl`
- Golden queries with expected results

## Acceptance

- [x] P04.AC1 Running the generator twice with the same seed produces identical node and relationship counts and identical golden-query results
- [x] P04.AC2 `data/pathfit.rl` is under 25 MB
- [x] P04.AC3 Every fact node and relationship has provenance (a `:Source` for generated data, a tool execution for chat-written data)
- [x] P04.AC4 `data/sources/LICENSES.md` covers every dataset and model with its attribution text
- [x] P04.AC5 The five golden queries pass, including the ClickHouse case and at least one near miss and one IMPLIES path for each hero persona

## Tasks

- [x] P04.T01 Schema document and DDL: labels, relationship types, properties, constraints, indexes
- [x] P04.T02 Curated `skills.yaml`: about 400 technologies with ALIAS_OF, IMPLIES, PART_OF, RELATED_TO and IN_CATEGORY edges; RELATED_TO weights from O*NET occupation co-occurrence
- [x] P04.T03 GeoNames `cities15000` subset with POINT locations, country and IANA timezone
- [x] P04.T04 Seeded generator (faker with a fixed seed) for builders, companies and jobs
- [x] P04.T05 Career coherence: dated experience and projects, stacks that fit their era, seniority derived from evidence, companies linked to industries
- [x] P04.T06 Batch embeddings with the P02 MiniLM module
- [x] P04.T07 Build into a directory store, then `relate clone` to the compact `data/pathfit.rl`, and commit it
- [x] P04.T08 Hero personas for the video and the golden queries, including "ClickHouse"
- [x] P04.T09 `data/sources/LICENSES.md` and the data policy (no real people, no production data)
- [x] P04.T10 CI check for store size and generator determinism

## Detailed plan

Planned on 2026-11-18, three days early. The generator is built once and sized by config: v0 (about 200 builders) is committed first for G1, then v1.

What the research changed:

- **O\*NET 31.0's `software_skills.csv`** has 8,753 technologies across 923 occupations. It has PostgreSQL, Kafka, React and Kubernetes, but not ClickHouse, Next.js, Svelte, FastAPI or dbt. So the ontology is curated by hand in `skills.yaml`, and O\*NET adds RELATED_TO weights (occupation co-occurrence) and a popularity signal where names map.
- **ESCO is dropped.** It adds no matching signal over O\*NET plus the curated ontology, and its downloads go through a portal form.
- **Embedding storage.** Relate stores a 384-dim embedding at about 17 bytes per dimension (6.6 MB per 1k vectors in the `.rl`), with or without the vector index, and with no `INT8` vector type. Rounding to 4 decimals cuts that to 1.85 MB per 1k. Embeddings are stored rounded, on Builder, Job and Skill only.

Layout:

- `packages/embed`: the P02 embedder as a package.
- `packages/pathfit`: schema constants and DDL.
- `tools/datagen`:
  - `sources/`: fetchers pinned by SHA-256, and the derived `cities.json` and `onet-related.json`.
  - `ontology.ts`: loads and validates `skills.yaml`.
  - `generate/`: one seeded PRNG plus faker for names; places, companies, careers, builders, jobs, text.
  - `build.ts`: a directory store, then `relate clone` to `data/pathfit.rl`.
  - `golden/`: the golden queries.
- `data/sources/`: `skills.yaml`, `personas.yaml`, `LICENSES.md`, `sources.json`.

Rules:

- **Provenance:** every node and relationship has a `src` property (`seed:<version>` or, from P05, `exec:<id>`), and a `:Source` node describes each seed.
- **Fixed dates:** dates are fixed to `asOf` 2026-11-01.
- **Built-in cases:** a ClickHouse cohort and Postgres-only decoys are built in on purpose, for P07.AC1.
- **Text:** template-based, with LLM text reconsidered at v1.

Order: embed package and schema, sources and licenses, `skills.yaml` v0, generator, then build and commit v0 (G1). After that, v1 sizes and about 400 skills, then hero personas by Dec 2.

### Finishing P04 (planned on 2026-11-19)

The user chose to finish parts one at a time, so v1 and the hero personas are done now instead of on Nov 28 and Dec 2. Two choices were made in the plan session:
- **Text.** Template text stays, with rewritten templates. Hero personas get hand-written text (D-035).
- **Connected hero story.** The builder who chats in the video is seeded as a near miss for the hero job. Her chat turns her into a match, with a path back to her sentence (D-034).

Work, one commit each:

1. **Skill catalogue (T02).** `skills.yaml` grows from 172 to about 420 skills, with a new `Security` category and new optional slots (`auth`, `security`, `realtime`, `vector-db`, `ingestion`, `query-engine` and others). Changes that go with it:
   - The cloud slot moves first in each track, so services that are part of a cloud can be picked.
   - A skill now brings along an implied skill from the slot being filled (Debezium brings Kafka Connect).
   - O*NET pairs skip a skill and one it implies.
   - Tests check the size, that every slotted skill is reachable, and that at least 90% of requirable skills have a near miss.
2. **Templates.** Natural company sizes, no generic skills in project text, one skill per signature slot in headlines, more summary and job shapes. A text test checks the result.
3. **Hero personas (T08).** `data/sources/personas.yaml` holds hand-written companies, builders and jobs, with ids prefixed `h-` and `src: seed:personas`. `personas.ts` validates them, and claims come from a shared `claimsFrom()`. The cast:
   - H, the chat builder. Seeded with Go, PostgreSQL, RabbitMQ in two projects and Helm, but no Kafka and no ClickHouse.
   - Job A, the ClickHouse role.
   - Job B, a platform role.
   - Job C, a frontend role.
   - Job D, a role H fits.
   - 11 supporting builders who give each job a direct match, an IMPLIES match, a near miss and, for jobs A and C, a time zone outlier.
4. **Golden queries (AC5) and the v1 build.** As built, one query covers all four hero jobs instead of one query per job:
   - `hero_jobs`: each hero job's must-haves per hero builder, by tier
   - `hero_reverse`: the chat builder against every job
   - `hero_places`: time zones for the overlap check
   - `clickhouse_vector_trap`: on job A's own text, top 10

   Five tests (AC5.1 to AC5.5) check them against the `expect`, `absent`, `outliers` and `reverse` lists in `personas.yaml`. Then v1 is built and committed. The store is committed once at the end of P04, because every committed rebuild adds its size to git history.
5. **Plan files.**

## Notes

- v0 committed on 2026-11-18 (four days early):
  - **Size:** `data/pathfit.rl` is 1.34 MB. It holds 200 builders, 60 companies, 120 jobs, 172 skills with 76 aliases, and 2,028 cities, for 4,041 nodes and 14,213 relationships. It builds in 1.4 s.
  - **Golden results:** 16 ClickHouse builders with evidence. 8 Postgres-only builders in the vector top 20 for "ClickHouse analytics database". 4 builders who meet a must-have only through IMPLIES. 0 records without provenance.
  - **Checks:** `pnpm data:check` builds twice with identical results and confirms the committed file is current. It runs in CI.
- v1 and the hero personas committed on 2026-11-19, nine days before v1 was due:
  - **Size:** `data/pathfit.rl` is 8.15 MB. It holds 2,012 builders (12 heroes), 315 companies (15 heroes), 604 jobs (4 heroes), 426 skills with 211 aliases, and 2,028 cities: 17,460 nodes, 128,136 relationships and 3,042 embeddings. It builds in 12 s, and `pnpm data:check` takes 27 s.
  - **Golden results:**
    - 103 ClickHouse builders with evidence.
    - On job A's own text, the vector top 10 has Lena (the hand-written decoy) first and 3 Postgres-only builders.
    - 365 builders meet a must-have of 204 jobs only through IMPLIES.
    - Every hero expectation holds. Inês fits job D, is one near miss (Kafka, through RabbitMQ in 2 projects) from job B, and is two must-haves short of job A.
  - **Coverage:** 400 of the 426 skills are held by at least one builder, and 90.3% of the skills a job can require have a near miss. That answers the product doc's open question 1.
- Fixed while finishing, all in the generator:
  - Backend and full-stack stacks almost never got a SQL database, because SQL counted as a language the builder had to know already. PostgreSQL went from 189 builders (mostly forced decoys) to 454.
  - Services that are part of a cloud (BigQuery, Redshift, Aurora, SQS) were never picked, because the cloud slot came last.
  - A skill that implies another in the same slot (Tailwind and CSS, Helm and Kubernetes) could never be picked.
- **Finding: a short query hides the vector trap at v1.** With about 100 real ClickHouse builders whose summaries name it, a vector search for "ClickHouse analytics database" gets its top 10 right. A real job description doesn't: Lena wins it. The trap check now uses job A's text (D-036).
- Text stays template-based (D-035). Hero text is hand-written.
- Attribution texts: O*NET (CC BY 4.0, include the version), ESCO ("This service uses the ESCO classification of the European Commission", and say it's modified), GeoNames (CC BY 4.0).
