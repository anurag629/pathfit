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

- [ ] P04.AC1 Running the generator twice with the same seed produces identical node and relationship counts and identical golden-query results
- [ ] P04.AC2 `data/pathfit.rl` is under 25 MB
- [ ] P04.AC3 Every fact node and relationship has provenance (a `:Source` for generated data, a tool execution for chat-written data)
- [ ] P04.AC4 `data/sources/LICENSES.md` covers every dataset and model with its attribution text
- [ ] P04.AC5 The five golden queries pass, including the ClickHouse case and at least one near miss and one IMPLIES path for each hero persona

## Tasks

- [ ] P04.T01 Schema document and DDL: labels, relationship types, properties, constraints, indexes
- [ ] P04.T02 Curated `skills.yaml`: about 400 technologies with ALIAS_OF, IMPLIES, PART_OF, RELATED_TO and IN_CATEGORY edges; RELATED_TO weights from O*NET occupation co-occurrence
- [ ] P04.T03 GeoNames `cities15000` subset with POINT locations, country and IANA timezone
- [ ] P04.T04 Seeded generator (faker with a fixed seed) for builders, companies and jobs
- [ ] P04.T05 Career coherence: dated experience and projects, stacks that fit their era, seniority derived from evidence, companies linked to industries
- [ ] P04.T06 Batch embeddings with the P02 MiniLM module
- [ ] P04.T07 Build into a directory store, then `relate clone` to the compact `data/pathfit.rl`, and commit it
- [ ] P04.T08 Hero personas for the video and the golden queries, including "ClickHouse"
- [ ] P04.T09 `data/sources/LICENSES.md` and the data policy (no real people, no production data)
- [ ] P04.T10 CI check for store size and generator determinism

## Detailed plan

Not planned yet. Run a plan-mode session for this part before starting it. Start from [plan/design/product.md](../design/product.md), sections on profile depth and matching.

## Notes

- Any LLM-written text (bios, project descriptions) is generated once and cached as JSON in the repo, so the build is deterministic and the AI use is disclosed.
- Attribution texts: O*NET (CC BY 4.0, include the version), ESCO ("This service uses the ESCO classification of the European Commission", and say it's modified), GeoNames (CC BY 4.0).
