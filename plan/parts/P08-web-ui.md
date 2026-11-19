---
id: P08
name: Web UI
start: 2026-11-21
due: 2026-12-02
depends: [P06, P07]
gate: G3
---

# P08 Web UI

## Goal

What the judge sees. It works with no API key by default: structured search, explained paths, the graph explorer and the replay of the recorded session. With a key, the chat lanes come alive.

## Scope

In: the visual design, created first in Claude Design (a Pathfit design system, then the key screens on the Design canvas) with a new style of its own, then `apps/web` (Vite + React SPA served by the server) built to match it: the chat view with cards, the path ribbon, the graph explorer, structured search, the replay viewer, provider and key settings, empty and error states.

Out: authentication, mobile layouts beyond basic responsiveness, the could-tier WASM explorer.

## Deliverables

- A Pathfit design system artifact in Claude Design: tokens for color in light and dark themes, type, spacing and radius, plus the core components
- Screen designs on the Claude Design canvas, approved by the user before the build starts
- `apps/web`, built to the approved designs
- Screenshots for the README and Devpost

## Acceptance

- [ ] P08.AC1 With no key, a judge reaches structured search, a match path, a fact's provenance and the replay in 3 clicks or fewer from the start page
- [ ] P08.AC2 Near misses are visibly different from full matches in the path ribbon
- [ ] P08.AC3 Every error the server can send shows a readable message, not a blank screen
- [ ] P08.AC4 The built UI matches the approved Claude Design screens and uses the design system's tokens

## Tasks

- [~] P08.T01 Design system in Claude Design: a new visual style for Pathfit (not a stock dashboard look), with color tokens for both themes, type scale and fonts, spacing, radius and the core components
- [~] P08.T02 Screen designs on the Claude Design canvas: start page with key-free search, results with the path ribbon, graph explorer, chat lanes with confirmation cards, replay. The user reviews and approves them before any UI code.
- [ ] P08.T03 App shell, routing, layout and theme, built from the design system tokens
- [ ] P08.T04 SSE chat view for the lanes
- [ ] P08.T05 Confirmation and success cards
- [ ] P08.T06 Path ribbon: requirement to skill to evidence, near misses drawn dashed
- [ ] P08.T07 Graph explorer (cytoscape.js) with toggles for domain facts, provenance and the agent's session
- [ ] P08.T08 Structured search form over the brief schema, no key needed
- [ ] P08.T09 Replay viewer for `data/demo-session.rl`
- [ ] P08.T10 Provider and key settings
- [ ] P08.T11 Empty, loading and error states

## Detailed plan

Not planned yet. Run a plan-mode session for this part before starting it. Design comes first (D-018): T01 and T02 happen in Claude Design and get the user's approval before T03 starts.

## Notes

- The landing page and the chat flow (D-045): `/` is a landing page with Start chat and Search the graph. Start chat goes to Settings, then a chat picker, then the lane. The UI never labels what works without a key.
- From the design (2026-11-19, waiting for the user's approval): the screens need four things the server doesn't give yet.
  - A view's query name, row count and time, for the Cypher fold under every result view.
  - Vector rank and route rank for the same job in one response, for the slope chart.
  - An explorer entry point by node name, for station links.
  - A replay position by `exec:` source, for "from chat" links.
- From P06 ([lanes-and-tools.md](../design/lanes-and-tools.md)): the UI talks only to the HTTP API, typed by `packages/contracts`. Chat is SSE from `POST /api/sessions/:id/messages` and `.../confirmations/:cid`; a `done` with status `blocked` means a confirmation card is waiting. `GET /api/sessions/:id` reloads a session with its cards. A 409 `no_key` means the settings form should ask for a key.
- Every card kind is listed in lanes-and-tools.md. `results` and `jobs` are compact; the full paths for the ribbon come from `explanation` cards, `GET /api/explain` or `GET /api/jobs/:id/matches`.
- The explorer reads `GET /api/graph?node=Label:key&layers=…`, and a fact's provenance comes from `GET /api/provenance?src=`.
- `pnpm chat` already exercises every lane, so the UI can be built against a working server.
- From P09: the image has no web stage yet. Add one to `docker/Dockerfile` (build `apps/web`, copy its output into the runtime stage) and serve the files from the server, then extend `tools/docker/smoke.mjs` to fetch `/`.
