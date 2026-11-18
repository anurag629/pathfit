---
id: P08
name: Web UI
start: 2026-11-23
due: 2026-12-02
depends: [P06, P07]
gate: G3
---

# P08 Web UI

## Goal

What the judge sees. It works with no API key by default: structured search, explained paths, the graph explorer and the replay of the recorded session. With a key, the chat lanes come alive.

## Scope

In: `apps/web` (Vite + React SPA served by the server), the chat view with cards, the path ribbon, the graph explorer, structured search, the replay viewer, provider and key settings, empty and error states.

Out: authentication, mobile layouts beyond basic responsiveness, the could-tier WASM explorer.

## Deliverables

- `apps/web`
- Screenshots for the README and Devpost

## Acceptance

- [ ] P08.AC1 With no key, a judge reaches structured search, a match path, a fact's provenance and the replay in 3 clicks or fewer from the start page
- [ ] P08.AC2 Near misses are visibly different from full matches in the path ribbon
- [ ] P08.AC3 Every error the server can send shows a readable message, not a blank screen

## Tasks

- [ ] P08.T01 App shell, routing, layout, theme
- [ ] P08.T02 SSE chat view for the lanes
- [ ] P08.T03 Confirmation and success cards
- [ ] P08.T04 Path ribbon: requirement to skill to evidence, near misses drawn dashed
- [ ] P08.T05 Graph explorer (cytoscape.js) with toggles for domain facts, provenance and the agent's session
- [ ] P08.T06 Structured search form over the brief schema, no key needed
- [ ] P08.T07 Replay viewer for `data/demo-session.rl`
- [ ] P08.T08 Provider and key settings
- [ ] P08.T09 Empty, loading and error states

## Detailed plan

Not planned yet. Run a plan-mode session for this part before starting it.
