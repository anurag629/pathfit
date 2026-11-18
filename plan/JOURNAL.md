# Journal

One entry per working day, newest first. Keep it short. The "AI used" lines are what the README and the Devpost form draw on for the AI-use statement the rules require, so record every AI tool and what it did.

## 2026-11-18 (Wed)

Done:

- Analysed the hackathon: every Devpost tab, every link, the rules and the Relate docs (159 pages). Wrote `docs/requirements/`. Bumped the Relate version notes to 1.1.0, which shipped on Nov 17.
- Settled the idea: Pathfit, a chat-first hiring app on a Relate graph where every match is an explained path, running on our own agent engine, Loom.
- Researched the store layout, Docker and sharing options in the Relate docs. Checked data licenses (O*NET, ESCO, GeoNames, MiniLM).
- Wrote the master plan in `plan/`: 12 parts, 6 gates, schedule, cut list, risks, compliance map, design notes. Added the status generator.
- Trimmed `docs/requirements/` for publishing. Created the private repo with topics and an MIT license.
- Confirmed Devpost registration for the hackathon.
- Finished P00: pnpm workspace, TypeScript 7 strict base, Biome, Vitest with 9 tests for the status generator, the pre-commit hook (denylist, size guard, status), CI with three jobs, and the organizer questions draft.
- Posted the organizer questions as Devpost forum topic 45915 (the user completed the reCAPTCHA).

Next:

- Watch the organizer questions thread for replies and record the answers.
- Plan-mode session for P01 (Relate spike).

Blocked: nothing.

AI used: Claude Code (Claude Opus 5.5) for researching the hackathon pages and Relate docs, brainstorming the concept, drafting the requirements docs and this plan, and writing the status generator, its tests, the git hook and the CI workflow. Claude Code subagents for read-only exploration and for a second opinion on the plan.

Hours:
