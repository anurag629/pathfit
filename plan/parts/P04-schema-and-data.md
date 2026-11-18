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
- [ ] P04.AC5 The five golden queries pass, including the ClickHouse case and at least one near miss and one IMPLIES path for each hero persona

## Tasks

- [x] P04.T01 Schema document and DDL: labels, relationship types, properties, constraints, indexes
- [ ] P04.T02 Curated `skills.yaml`: about 400 technologies with ALIAS_OF, IMPLIES, PART_OF, RELATED_TO and IN_CATEGORY edges; RELATED_TO weights from O*NET occupation co-occurrence
- [x] P04.T03 GeoNames `cities15000` subset with POINT locations, country and IANA timezone
- [x] P04.T04 Seeded generator (faker with a fixed seed) for builders, companies and jobs
- [x] P04.T05 Career coherence: dated experience and projects, stacks that fit their era, seniority derived from evidence, companies linked to industries
- [x] P04.T06 Batch embeddings with the P02 MiniLM module
- [x] P04.T07 Build into a directory store, then `relate clone` to the compact `data/pathfit.rl`, and commit it
- [ ] P04.T08 Hero personas for the video and the golden queries, including "ClickHouse"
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

## Notes

- v0 committed on 2026-11-18 (four days early):
  - **Size:** `data/pathfit.rl` is 1.34 MB. It holds 200 builders, 60 companies, 120 jobs, 172 skills with 76 aliases, and 2,028 cities, for 4,041 nodes and 14,213 relationships. It builds in 1.4 s.
  - **Golden results:** 16 ClickHouse builders with evidence. 8 Postgres-only builders in the vector top 20 for "ClickHouse analytics database". 4 builders who meet a must-have only through IMPLIES. 0 records without provenance.
  - **Checks:** `pnpm data:check` builds twice with identical results and confirms the committed file is current. It runs in CI.
- Still open for v1 and the final version: T02 (`skills.yaml` to about 400 skills; v0 has 172) and T08 (hero personas and their golden paths, AC5).
- Text is template-based. LLM-written text (generated once, cached as JSON, disclosed) is reconsidered at v1 only if results look templated.
- Attribution texts: O*NET (CC BY 4.0, include the version), ESCO ("This service uses the ESCO classification of the European Commission", and say it's modified), GeoNames (CC BY 4.0).
