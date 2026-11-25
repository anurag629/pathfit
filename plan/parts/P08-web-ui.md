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

- [x] P08.AC1 With no key, a judge reaches structured search, a match path, a fact's provenance and the replay in 3 clicks or fewer from the start page
- [x] P08.AC2 Near misses are visibly different from full matches in the path ribbon
- [x] P08.AC3 Every error the server can send shows a readable message, not a blank screen
- [x] P08.AC4 The built UI matches the approved Claude Design screens and uses the design system's tokens

## Tasks

- [x] P08.T01 Design system in Claude Design: a new visual style for Pathfit (not a stock dashboard look), with color tokens for both themes, type scale and fonts, spacing, radius and the core components
- [x] P08.T02 Screen designs on the Claude Design canvas: start page with key-free search, results with the path ribbon, graph explorer, chat lanes with confirmation cards, replay. The user reviews and approves them before any UI code.
- [x] P08.T03 App shell, routing, layout and theme, built from the design system tokens
- [x] P08.T04 SSE chat view for the lanes
- [x] P08.T05 Confirmation and success cards
- [x] P08.T06 Path ribbon: requirement to skill to evidence, near misses drawn dashed
- [x] P08.T07 Graph explorer (cytoscape.js) with toggles for domain facts, provenance and the agent's session
- [x] P08.T08 Structured search form over the brief schema, no key needed
- [x] P08.T09 Replay viewer for `data/demo-session.rl`
- [x] P08.T10 Provider and key settings
- [x] P08.T11 Empty, loading and error states
- [ ] P08.T12 The Relate logo and mascot in the footer and on the landing page, unmodified, with the no-endorsement line: artboards in both themes on the Claude Design canvas, approved by the author, then built (D-062)

## Detailed plan

Planned in a plan-mode session on 2026-11-19. The user approved the design system and the 14 screens in Claude Design the same day (D-047); they are the reference for AC4.

`apps/web` (`@pathfit/web`) is Vite, React and TypeScript, with versions pinned exactly. The CSS is plain CSS ported from the design system's `tokens.css` and `bundle.css`, with no CSS framework. The three font families are self-hosted from pinned `@fontsource` packages, so the app makes no request outside the machine. The UI talks only to the HTTP API, typed by `packages/contracts`, and the server serves `apps/web/dist` with an SPA fallback.

Build order, one commit per step:

1. **Shell (T03):** the Vite app, tokens and component CSS, fonts, a small history router, the header with "Start chat", the light and dark themes, and the landing page.
2. **Search and results (T08, T06):** the search page, results with label filters, the route map with near misses dashed, the score breakdown, the Cypher fold and the vector comparison.
3. **The chat flow (T10, T04, T05):** Settings with the key form, the chat picker, then the chat over SSE with tool lines, the confirmation card with its station diff, results and explanation cards, and the docked routes that draw in after Confirm.
4. **Explorer and replay (T07, T09):** cytoscape.js with the route layout for matches and a force layout for free neighbourhoods, the three layers, and the context Cypher. The replay steps through `data/demo-session.rl` with the facts each step wrote.
5. **States (T11):** every server error code mapped to a message, plus the empty and loading states.
6. **Docker and tests:** a web stage in `docker/Dockerfile`, `tools/docker/smoke.mjs` fetching `/`, component tests (vitest, jsdom, Testing Library) for the route tiers (AC2) and the error messages (AC3), and a Playwright check of AC1's clicks with screenshots beside the artboards (AC4).

Server additions the screens need, each built with the step that first uses it:

- The named queries a view ran, with row counts and times, in the search, explain and session-context responses, plus `GET /api/queries/:name` for the Cypher text.
- `GET /api/jobs/:id/compare`: vector search's top 10 with each builder's route rank and label.
- A node lookup by name, so a station opens the explorer.
- The replay position of an `exec:` source, so "from chat" opens the replay at that turn.
- `GET /api/context?session=` (or `?lane=&subject=` before a session exists): the lane's context Cypher and what it returns now.

## Notes

- 2026-11-22: the author compared the built screens with the Claude Design canvas, the P12 Jobs, Job and States artboards among them, and approved them all. AC4 is met.
- 2026-11-23: D-059 removed the search page and its form, so "structured search with no key" in AC1 no longer exists. `apps/web/e2e/ac1.spec.ts` now walks what a judge reaches with no key in three clicks or fewer: the Jobs list, a post's must-haves with the routes that reach them, a fact's provenance and the replay. It also checks that the chat start asks for a key first. With the scripted key, the hiring chat searches from the landing page, its card opens the full ranking, and the ranking links back to the chat.
- Step 6, Docker and tests (2026-11-20):
  - The image builds the UI in its own stage (only the web app's dependencies, about 50 s) and the runtime copies in `apps/web/dist`. `smoke.mjs` now fetches `/`, its script and a deep link. The image is 786 MB.
  - AC1, by a browser: `pnpm web:e2e` builds the UI, boots `pnpm serve:scripted` and walks each path from the start page in Chromium with no key. Structured search and a match path take 2 clicks, a fact's provenance 1, the replay 3 (to the step that wrote the facts). It runs in CI as "Browser check".
  - AC2, by component tests (jsdom, Testing Library): a near miss draws a dashed segment to an open terminus, is labelled "near miss", and carries its sentence; the stylesheet draws it dashed and the held line solid, so it reads without colour.
  - AC3, by component tests and the browser: every code renders as an alert with its title, next step and code; a crash shows a way out; missing things say so.
  - The browser check also runs the chat on the scripted model: the first message of a new chat to a confirmed card (it fails when the step 5 remount is put back), a provider failing on cue, and Stop then Pick it up.
  - AC4 stays open for the user (approved 2026-11-22, below). A test checks the tokens half: no colour or font outside `tokens.css`, which matches the approved design system's tokens line for line, every `var()` defined, both themes complete. The browser check saves the 14 screens at the artboards' widths in both themes (`apps/web/e2e/screens/`, a CI artifact) to set beside the canvas.

- Step 5, the states (2026-11-20):
  - Every code the API can send is listed once in `@pathfit/contracts/errors`, and the server's errors are typed with it, so a Loom or store kind with no entry fails to compile. The UI has a title and a next step for each, 33 in all, and a test checks that none falls back to "Something broke on the server".
  - A model provider failing mid-chat shows as `provider_<kind>` (refused key, rate limit, timeout and so on) with the provider's own words under the hint and a link to Settings. Before this, a refused key read as a server bug. A reloaded chat keeps the code, read back from the stored turn.
  - A screen that throws while drawing, or a part that fails to load (the explorer's canvas after a rebuild), shows a message with Reload instead of a blank page.
  - Settings says why when it can't read the settings. Results says "No builder reaches this brief" when nobody does. The explorer asks for a node when one doesn't exist.
  - `/states`, outside the nav, shows every state as the approved States screen does, for step 6's browser check and screenshots.
  - The scripted model fails on cue: a message with "fail with auth" (or `rate_limit`, `server`, `network`, `bad_request`).

- Step 4, the explorer and the replay (2026-11-20):
  - The explorer draws a node's neighbourhood with cytoscape.js 3.34.4, loaded only on that page (140 kB gzipped). The route layout puts evidence left, the skills held right as stations, jobs further right, places below and the agent's turn on its own line above; long columns split in two. The free layout is cytoscape's force layout started from those positions. Colours come from the tokens and follow the theme.
  - Clicking a line or a node fills the panel: its properties, the projects and roles behind a skill, its `src`, and where that came from (the user's sentence for a chat fact, the datasets for seed data). Under it is the Cypher behind the lane's context, with what the model reads now. Every node and line is also a list of buttons for keyboards.
  - `?find=` looks a node up by name (station links use it). One exact match opens; several are listed.
  - The replay steps through a recorded session: user, reply, tool and card steps, the chat drawn with the chat's own components at that step, the next step shown faintly, and the facts the step wrote read back by its `src`. Arrow keys step. `?exec=` opens the step that wrote a fact, or the chat on this server when the fact isn't in the recording.
  - `?from=replay` makes the explorer read the recorded store (D-049), so the replay's facts open there with no key. The scripted server replays its own store, so both screens work before P11 records `data/demo-session.rl`.
  - The chat and the replay share one thread component.

- Step 3, the chat flow (2026-11-20):
  - Settings saves the key with `PUT /api/settings/provider` and clears the field; "Start chat" then leads to the picker, or back to the chat that sent you (`?next=`, chat paths only).
  - A new chat lives at `/chat/new?lane=&as=` and creates its session with the first message, so browsing lanes leaves no empty sessions. When the stream ends the chat reloads `GET /api/sessions/:id`, so the screen always matches the graph.
  - The SSE reader moved to `@pathfit/contracts/sse`, shared by `pnpm chat` and the UI.
  - Tool lines are made from the card each tool sent ("313 builders ranked."), because the tool results are written for the model, with ids.
  - The builder lane's panel fetches the routes again after every saved card and draws the changed ones in; the hiring lane's panel shows the brief the session holds.
  - `pnpm serve:scripted` runs the server with a scripted model on a throwaway copy of the store (D-048). Step 6's browser check uses it.
  - A live check with `gpt-6-luna` found that the model asks `explain_candidate` about "Inês Duarte" by name when she isn't in the top results it saw. The tool now takes a name too. It also called her a near miss when the ranker said match, so the tool text now says what each label means.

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
