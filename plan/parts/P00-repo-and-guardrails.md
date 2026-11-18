---
id: P00
name: Repo, plan, guardrails
start: 2026-11-18
due: 2026-11-19
depends: []
gate: none
---

# P00 Repo, plan, guardrails

## Goal

The repo is compliant from the first commit, the plan is tracked automatically, and the clean-room rule is enforced by tooling, not memory.

## Scope

In: GitHub repo and topics, license, plan files, status generator, pnpm workspace skeleton, git hooks, CI, the questions for the organizer, Devpost registration check.

Out: any application code.

## Deliverables

- Private repo `anurag629/pathfit` with topics and MIT license
- `plan/` with every file described in [plan/README.md](../README.md)
- `tools/plan/status.mjs` and a generated `plan/STATUS.md`
- pnpm workspace, Node 24 pin, strict TypeScript base config
- Pre-commit hook: regenerate status, clean-room denylist, 25 MB file guard
- CI: typecheck, tests, `plan:check`

## Acceptance

- [x] P00.AC1 `gh repo view anurag629/pathfit --json repositoryTopics,licenseInfo` lists `relate`, `relate-neo4j-hackathon`, `relatedb` and MIT
- [x] P00.AC2 CI fails when STATUS.md is stale and passes after regenerating
- [x] P00.AC3 The pre-commit hook blocks a staged file containing a denylisted test string, and blocks a file over 25 MB
- [x] P00.AC4 The first commit in `git log --reverse` is dated 2026-11-18

## Tasks

- [x] P00.T01 Private repo, MIT license, topics `relate`, `relate-neo4j-hackathon`, `relatedb`, description
- [x] P00.T02 pnpm workspace (`pnpm-workspace.yaml`, `packageManager`), `.nvmrc` with Node 24, strict `tsconfig.base.json`, Vitest and lint setup
- [x] P00.T03 `plan/` skeleton: README, SCHEDULE, JOURNAL, DECISIONS, RISKS, COMPLIANCE, part files, design notes
- [x] P00.T04 `tools/plan/status.mjs` with `--check` and `--today`
- [x] P00.T05 Git hooks under `tools/plan/hooks/` installed through `core.hooksPath`: regenerate and stage STATUS.md, clean-room denylist from `~/.config/pathfit/cleanroom.txt`, 25 MB file guard
- [x] P00.T06 GitHub Actions: typecheck, tests, `node tools/plan/status.mjs --check`
- [x] P00.T07 Draft the organizer questions for the user to post on the Devpost forum: which judging scheme applies, any size limit for the committed store, and whether Docker is fine as the main way to run an entry
- [x] P00.T08 Seed JOURNAL, DECISIONS and RISKS
- [x] P00.T09 User confirms they're registered for the hackathon on Devpost

## Detailed plan

T01, T03, T04 and T08 were done in the bootstrap session on 2026-11-18, T09 when the user confirmed registration. The rest was planned and built the same day:

- Toolchain: Node 24 (`.nvmrc`), pnpm 11.20.0 (`packageManager`), TypeScript 7.0.2, Vitest 5.1.1, Biome 2.6.8 (D-016). `tsconfig.base.json` holds the strict settings; the root `tsconfig.json` checks `tools/**/*.ts` until packages exist and switch it to project references.
- `pnpm check` runs lint, typecheck, tests and the plan check. `tools/plan/status.test.ts` covers the generator with synthetic plans in a temp dir.
- `tools/plan/hooks/pre-commit`, installed by `pnpm install` through `tools/plan/install-hooks.mjs`: clean-room denylist on staged file paths and content (prints file and line, never the term), a 25 MB size guard, and STATUS.md regeneration (D-017).
- `.github/workflows/ci.yml`: three jobs (`plan`, `cleanroom`, `build`), actions pinned by commit SHA. The `cleanroom` job reads the `CLEANROOM_DENYLIST` repository secret and prints file names only.
- The organizer questions are in [plan/organizer-questions.md](../organizer-questions.md), ready for the user to post.

## Notes

- The denylist file lives outside the repo on purpose; its contents must never be committed. In CI the same check can read a repository secret.
- Topics can be set while the repo is private; making it public is P10.T07 on Dec 7.
