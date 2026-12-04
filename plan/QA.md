# QA checklist

The checklist for P13 (D-058). Each round runs the whole list in Chrome against the Docker build at http://localhost:8787, started from a fresh clone with `docker compose up`, unless a row says otherwise. A row is `pass`, `fail Q-nnn` (with its finding below) or `n/a` with a reason. Live rows use the keys the server reads from `.env`; no key is ever typed into a field. The settings rows that paste a key run on the scripted server (`pnpm serve:scripted`) with the made-up e2e key.

## Rounds

| Round | Date | Commit | Build | Result |
|---|---|---|---|---|
| R1 | 2026-11-23 to 24 | da60712 to 86cc5ae | Docker, fresh clone as `pathfit-qa`, no key; then `.env` linked in for the live passes | every row run. 30 findings, all fixed but the two realism ideas left to the author (I-08, I-09); live passes on OpenAI, Gemini and OpenRouter through the API, and on OpenAI in Chrome |
| R2 | 2026-12-02 | a9f1883 to 9cdfdc0 | Docker, fresh clones at a9f1883 (runner and Mac, no cache, no key), pulled to 371dd50 and 9cdfdc0 for the fixes; `.env` linked in for the live rows; clone test #1 passed again at 9cdfdc0 | every row run. 13 findings (Q-032 to Q-044): the S1 (Q-042) and the S2 (Q-044) fixed and checked live, the data walk's faults fixed with a store rebuild (D-064), two S3s left to the author (Q-041, Q-043) and the replay store to P11.T11 (Q-040). Live rows on OpenAI only |
| R3 | 2026-12-08 | | Docker, release candidate | |

## Checklist

### Docker and first run

| ID | Check | R1 | R2 | R3 |
|---|---|---|---|---|
| DK01 | The README's "Setup and run" steps, word for word, from a fresh clone, with no key in the copied `.env`. Time from `git clone` to the first match, under 10 minutes | pass: 298 s from a fresh clone, no cache, no `.env` (5b1464e) | pass at 9cdfdc0: 71 s on the runner, and 269 s on this Mac in a fresh folder with a no-cache build. An earlier Mac run at a9f1883 took 1,032 s, 869 s of it the 39 MB `git clone` on a slow link (about 45 KB/s); R11 fired | |
| DK02 | The README's curl prints Fernquill's job with three ranked builders and their routes | pass | pass: Joris van Dijk 95, Jean-Marie Kohler 93, Isioma Oluwakemi 90, five routes each | |
| DK03 | `PATHFIT_PORT=9000 docker compose up` serves on 9000, and nothing listens beyond 127.0.0.1 | pass | pass: 9000 serves, 8787 doesn't, the only bind is 127.0.0.1 | |
| DK04 | `docker compose restart` keeps a fact written in chat | pass | pass: Inês at Match 66 before and after `docker compose restart` | |
| DK05 | `docker compose down -v` then `up` brings back the committed store: the chat's fact is gone and Inês is at 40 again | pass | pass: `down -v` then `up` brought back the committed store each time, Inês at Partial 40 | |
| DK06 | `docker compose --profile inspect up`: Relate's HTTP API on 7474 and MCP on 7475 answer with the README login, and Neo4j Browser connects at bolt://localhost:7687 and runs a README query | pass: HTTP refuses no login and answers with the README's, refuses a write; MCP lists read_cypher and get_schema; Bolt answers the handshake (5.4). Neo4j Browser itself not opened: it needs the login typed into an outside site | pass: HTTP answers 401 with no login, 2,012 builders with the README's, and refuses a write; MCP lists read_cypher and get_schema; Bolt answers the handshake (5.4) | |
| DK07 | `docker compose logs` after a live chat holds no key and no key prefix | pass, after live chats on all three providers | pass: none of the three keys, no prefix and no key shape in the logs after the live chats | |
| DK08 | The "Without Docker" steps on this Mac reach the same first match | pass: the README's steps in a fresh clone on this Mac reach the same first match (the pinned CLI and model copied in, then verified) | pass: in the fresh clone, with the pinned CLI and model copied in and verified (nothing downloaded), `pnpm serve` reaches the same first match | |
| DK09 | The judge's path (D-062): a fresh clone, `.env` from the README's step holding one key, `docker compose up`, then "Run this search in the hiring chat" ranks Fernquill's job. The key file is linked in, never typed, so the row tests what the server reads | n/a: added after round 1 | pass: `.env` linked into the fresh clone, `docker compose up`, and the landing's link ranks Fernquill's job (316, Joris first) | |
| DK10 | The server holds steady over time (Q-031): after `docker compose up` sits for 30 minutes, `docker stats` shows the same PIDs and memory within 10% of where they were after 5 minutes | n/a: added after round 1 | pass: the server held 28 threads and about 644 MiB from 5 minutes to over 6.5 hours (95427d2 build, no traffic but the health check); the brief rises to 35 PIDs are the health check's own process | |

### Landing

| ID | Check | R1 | R2 | R3 |
|---|---|---|---|---|
| LD01 | Every link and button on `/` goes where its label says | fail Q-017 | pass: with no key every chat entry goes to Settings with its lane in `next=` | |
| LD02 | The README's no-key paths (Jobs and a post, a fact's source, the replay) are each three clicks or fewer from `/`, and with a key "Run this search in the hiring chat" reaches the full ranking | pass | pass | |
| LD03 | The run commands on the page match the README, and the sample cards match what the app shows | pass, after the clone URL matched the README's (b764d15) | pass | |
| LD04 | The Relate marks (D-062): the footer on every screen and the landing page show the logomark navy on the light theme and white on the dark one, whatever the system's setting, beside "Built on Relate" linking to relatedb.ai; the mascot is whole and square; the trademark and no-endorsement line is in the footer; at phone and desktop width nothing overlaps | n/a: added after round 1 | pass: the brand spec's four pairings on the Docker build, and phone-width screenshots in both themes | |

### Results, opened from a chat

| ID | Check | R1 | R2 | R3 |
|---|---|---|---|---|
| SR01 | Removed with the search form (D-059) | n/a | n/a | n/a |
| SR02 | Removed with the search form (D-059) | n/a | n/a | n/a |
| SR03 | Removed with the search form (D-059). A pasted JD is CH04 now | n/a | n/a | n/a |
| SR04 | Removed with the search form (D-059) | n/a | n/a | n/a |
| SR05 | `/search` and `/search?tab=brief` land in the hiring chat, and Back doesn't return to `/search` | pass | pass | |
| SR06 | A hiring chat's results card: "Open all N with their routes" opens the full ranking, and "Back to the chat" returns to the same chat with its history | pass | pass, live: a pasted JD's 327 opened in full, and back to the same chat | |
| SR07 | The results page with no chat behind it (a find-work card, the replay, a typed URL) offers "Search in the hiring chat" | pass | pass | |
| RS01 | Ranked by route against "Vector search alone": both lists load, and Lena is first by vector (0.877) and 103rd by route (102nd before I-09's data) | pass | pass: Lena first by vector (0.8771) and 103rd of 316 by route | |
| RS02 | The near-miss filter shows only near misses, and each names the one missing skill | pass | pass: 52 near misses, each naming the one missing skill | |
| RS03 | Each route is drawn per requirement: direct, through an interchange, near miss, missing | pass | pass | |
| RS04 | The builder panel: about, roles with descriptions, school, certifications, and the evidence under each must-have | pass | pass: about, career, degrees newest first, certifications | |
| RS05 | "Run this search in the hiring chat" on `/` (Settings first with no key) and "Read the live graph instead" land where they say | pass | pass: with no key, Settings first with `next=` to the hiring chat on Fernquill's job; with a key it ranks (DK09) | |
| RS06 | `/results` with an unknown job id, and with no job, shows a clear notice and a way to the hiring chat | pass | pass | |

### Jobs and a job post

| ID | Check | R1 | R2 | R3 |
|---|---|---|---|---|
| JB01 | `/jobs` opens ranked for Inês, with the count line and the openers line | pass | pass: 107 posts reach Inês, of 604 | |
| JB02 | "You are": each builder, a builder made in chat, and "Someone else (no ranking)" | pass (a builder made in chat: chat.test) | pass, and Mira Talvik, made in chat, shows at once | |
| JB03 | "Ranked for" against "Newest first": order, count line, and the tab state | pass | pass | |
| JB04 | Removed with the filters (D-059) | n/a | n/a | n/a |
| JB05 | "Show more posts" adds 20 at a time and ends at the last post | pass: 20 at a time to 604 | pass: 20 at a time to 604 | |
| JB06 | The empty state when no post reaches the picked builder's skills | pass, with the reach response emptied in Playwright | pass, with the reach response emptied in Playwright | |
| JB07 | `/jobs?order=newest` and `/jobs?as=...` pasted into a new tab show the same list | pass | pass | |
| JB08 | "ask the find-work chat" opens the find-work chat as the picked builder, or Settings first when no key is held | pass | pass | |
| JP01 | A post: company line, title, meta line, pay, about, the role, what you'll do, benefits, requirement chips | pass | pass: pay in EUR on Fernquill's post | |
| JP02 | The fit panel: label, score, rank line, and a note per requirement with the right ink | pass | pass: Partial 40, 45th of the 107 posts that reach Inês | |
| JP03 | "Ask about this job" opens the find-work chat with the question, or Settings first when no key is held | pass | pass: Settings first with no key, the question kept for the chat | |
| JP04 | "Find builders in chat" starts the company's hiring chat on that post, which searches (Settings first when no key is held) | pass | pass | |
| JP05 | "Apply in chat" opens the find-work chat with the application line | pass | pass, live: the application line sent, and apply_to_job after the card | |
| JP06 | "All jobs" goes back with the same "You are" | pass | pass | |
| JP07 | `/jobs/no-such-id` shows a clear notice and a way back | pass | pass | |

### Settings

| ID | Check | R1 | R2 | R3 |
|---|---|---|---|---|
| ST01 | With a key in `.env`: the provider and model show, and the header shows a key is held. The key itself is never shown | pass | pass: "Key held for OpenAI · gpt-6-luna (from the server's environment)", and no key text anywhere | |
| ST02 | Scripted server: paste the made-up e2e key, save, and the header changes; remove it, and it changes back | pass | pass | |
| ST03 | `next=` sends you on to the chat after a key is saved | pass | pass | |
| ST04 | Scripted server: an empty or malformed key gives a clear error | fail Q-016 | pass: empty gives "Paste a key first.", a short key "Paste the whole key. It's longer than that." | |

### Chat start

| ID | Check | R1 | R2 | R3 |
|---|---|---|---|---|
| CS01 | All three lanes (Builder, Hiring, Find work) start a chat as the chosen subject | pass | pass | |
| CS02 | The pickers list the heroes, then "A new builder, from nothing" or "A new company", and people and companies made in chat | fail Q-018 | pass, after Q-042: a new builder or company starts as one | |
| CS03 | Hiring: the chosen company's posts, "Search with this job" starts a chat with the brief seeded | pass | pass | |
| CS04 | Removed with the paste box (D-059). A JD goes into the chat composer: CH04 | n/a | n/a | n/a |
| CS05 | Hiring: "Describe it in chat" starts an empty chat, and each of the company's posts is its own card | pass | pass | |
| CS06 | With no key, `/chat` shows "First, add a model key" as step 1, not an error, and "Add a key" goes to Settings and back to the same lane and person | pass | pass | |

### Chat, live (each provider with a key in `.env`)

| ID | Check | R1 | R2 | R3 |
|---|---|---|---|---|
| CH01 | Builder lane as Inês: read_profile, then propose_profile_changes; confirm one card and decline another. The routes redraw, Partial 40 to Match 66 | fail Q-027, Q-028 | pass, live (the live spec): one confirmed card takes Inês from Partial 40 to Match 66; rejecting a card is covered on the scripted model | |
| CH02 | Builder lane, a new builder from nothing: the profile is built in chat and appears in the pickers and on `/jobs` at once | pass | fail Q-042 (S1), fixed in 371dd50; then pass live: Mira Talvik is a new builder in the pickers, 153 posts reach her, Inês unchanged. Q-043 (S3) | |
| CH03 | Hiring lane from a posted job: update_brief, search_candidates, explain_candidate | pass | pass, live (the live spec) | |
| CH04 | Hiring lane from a job description pasted into the chat (one with a single pay figure and "8+ years"): parse_job_description, the brief card before the results in the same turn (D-060), the years and pay in the brief, a reply that starts with what it read, then propose_job; the new post shows on `/jobs` at once | fail Q-015, Q-030 | fail Q-044 (S2), fixed in 9cdfdc0 and checked live: the post keeps 6 to 9 years. Otherwise pass: parse, brief, search (327), a reply that starts with what it read, propose_job, and the post first in Newest | |
| CH05 | Find work as Inês: find_jobs, read_job about a post, apply_to_job after a confirm card | pass | pass, live: find_jobs, read_job, apply_to_job after a confirm | |
| CH06 | Streaming text, tool steps shown as they run, and the provenance links from a fact to its chat turn | fail Q-026 | pass | |
| CH07 | Cancel mid-turn stops the turn and the chat can go on | pass on the scripted model; live turns end in 2 to 5 s, before Stop can be pressed | pass on the scripted model (chat.spec at 371dd50); live, Pick it up finishes a stopped turn | |
| CH08 | Reload mid-turn, then reopen the chat: the history is there and nothing ran twice | pass on the scripted model | pass, live: the message shows once and the turn offers Pick it up | |
| CH09 | A provider error (stop the network, or a scripted failure) shows a clear notice, not a stuck spinner | pass: a model name OpenAI doesn't have | pass on the scripted model's failures (chat.spec); not forced live | |
| CH10 | A long chat (20 turns) stays readable and the input keeps working | fail Q-029 | pass, live: 19 typed turns and one picked up, every one answered, no error, the input working at the end | |

### Explorer and replay

| ID | Check | R1 | R2 | R3 |
|---|---|---|---|---|
| EX01 | The explorer opens on Inês, and the panel follows a selected fact back to where it came from | pass | pass | |
| EX02 | Every toggle changes the graph as its label says | pass | pass: Domain and Provenance change the graph (22 to 2 and 21 nodes), and both layouts | |
| EX03 | After CH01, Inês's new facts show with the session line and dotted source edges | pass | pass, live (the live spec's beat 4) | |
| RP01 | The replay steps through `data/demo-session.rl` from start to end, forward and back | pass | pass: forward to step 4 of 4 and back | |
| RP02 | The replay's numbers match the video's | pass (beats.test) | pass (beats.test); the replay store is the old data until P11.T11 (Q-040) | |

### Across every page

| ID | Check | R1 | R2 | R3 |
|---|---|---|---|---|
| AX01 | Keyboard only: every control reachable, focus always visible, no trap | pass | pass, spot check: focus moves with a 2 px outline | |
| AX02 | Screen reader names on every control and landmark (Chrome's accessibility tree) | pass | pass (axe, in the sweep on the Docker build) | |
| AX03 | 375 px wide: no horizontal scroll, nothing cut off, every control usable | pass (sweep) | pass (sweep on the Docker build) | |
| AX04 | Dark mode on every page | pass (sweep) | pass (sweep on the Docker build) | |
| AX05 | No console error and no failed request on any page | pass (sweep) | pass (sweep on the Docker build) | |
| AX06 | Reload, back and forward on every route | pass (sweep) | pass (sweep on the Docker build) | |
| AX07 | UI copy: no em dashes, no pronouns for people, straight quotes, sentence case | fail Q-023 | pass: no em dash, curly quote or personal pronoun in the built UI strings | |
| AX08 | Every number in the README, the video script and docs/queries.md matches the app | pass | pass: 316, 103rd, 0.877 and the label counts agree in the README, the docs, the script and the app | |
| AX09 | Stop the server mid-use: each page shows a clear error, and recovers once it is back | pass | pass, with Q-041 (S3) | |
| AX10 | Search p95 under 300 ms over 50 searches, and each page loads in under 2 s | pass, run alone; over 300 ms when the whole suite runs at once on this Mac | pass: p95 117 ms over 50 searches; every page under 0.75 s | |
| AX11 | Firefox and WebKit: the key-free paths (Playwright smoke) | pass (CI, from 5b1464e) | pass (CI at a9f1883, 371dd50 and 9cdfdc0) | |

### Data

| ID | Check | R1 | R2 | R3 |
|---|---|---|---|---|
| DT01 | 20 random posts read as real posts from a fictional company, with round pay and a recent date | fail I-08 | pass: 20 posts by seed 20261203, and D-063's rules over all 600 | |
| DT02 | 20 random profiles read as real people: careers, schools, roles that fit | fail I-09 | fail Q-032 to Q-036, all fixed (D-064, a9f1883); an independent word list over the rebuilt store finds no misfit school | |
| DT03 | No real person anywhere, and no company that posts a job is real | fail Q-020 | fail Q-037, fixed (D-064); all 241 hiring companies are invented | |
| DT04 | The clean-room scan passes over the UI strings, the store and the docs | fail Q-019 | pass, on the rebuilt store too | |
| DT05 | `pnpm keys:scan`: no key shape and no `.env` key prefix in any tracked file or in either store (C38, D-062) | n/a: added after round 1 | pass, on the rebuilt store too | |

### Docs

| ID | Check | R1 | R2 | R3 |
|---|---|---|---|---|
| DC01 | README read in full: every step works as written, every link opens | fail Q-022, Q-025 | pass, after Q-039; every external link answers 200 | |
| DC02 | docs/ARCHITECTURE.md: every diagram renders and matches the code | fail Q-024 | fail Q-038, fixed | |
| DC03 | docs/queries.md: each query runs in the Relate CLI as written | pass | pass: all twelve queries and the README's, on the rebuilt store | |
| DC04 | data/sources/LICENSES.md names every source in the store | fail Q-021 | fail Q-039 (fixed) and Q-040 (at P11.T11) | |

## Findings

Severity: S1 means a judge can't run it or a demo beat fails. S2 is visibly wrong: a wrong number, a broken link, a console error, a broken layout. S3 is polish.

| ID | Sev | Row | What happens | Steps | State | Fix |
|---|---|---|---|---|---|---|
| Q-001 | S2 | AX01 | The Cypher blocks on the landing page and in the explorer scroll sideways but can't take focus, so a keyboard can't scroll them (axe scrollable-region-focusable) | The sweep spec: `/` and `/explorer` at 1280 px | fixed | the sweep commit, 2026-11-23 |
| Q-002 | S2 | AX04 | The replay's "not played yet" preview is drawn at 75% opacity, which puts its small text at about 3.5:1 on the light ground (axe color-contrast). At 90% it is 4.9:1 | The sweep spec: `/replay` at 1280 px, light | fixed | the sweep commit, 2026-11-23 |
| Q-003 | S3 | AX07 | The landing copy calls Inês and Lena "she" and "her" in five places, against the rule that the UI names people instead | `/`: "The problem" and "How it works" | fixed | c03ea07 |
| Q-004 | S3 | LD01 | The landing's sample card has live Confirm and Reject buttons that do nothing when clicked | `/`, "How it works", step 2, click Confirm | fixed | the D-059 commit: the sample card's buttons are drawn, not live |
| Q-005 | S2 | AX07 | The footer on every page says "Every builder, company and job in it is made up", but schools are real universities and some earlier employers are real companies (D-056) | Any page's footer | fixed | c03ea07 |
| Q-006 | S2 | SR03 | The job description parser reads pay only as a range. "Up to 130,000 EUR a year", "130000 EUR/year" and "Compensation: 120,000 EUR" leave the brief's pay empty, though the field is "Pay up to" | `/search?tab=brief`, paste a JD with one figure, "Fill the brief from it" | fixed | a120f75 |
| Q-007 | S2 | SR03 | The parser doesn't read years ("8+ years"), and the brief has no years field, so the results say "the role asks for 9 or more" (the staff default) for a JD that says 8+ | Paste a staff JD with "8+ years", search, read a result's notes | fixed | a120f75 (the hiring chat keeps the years; the form is gone, D-059) |
| Q-008 | S3 | RS04 | The route panel shows the career and school but no about text and no certifications, which the P12 plan listed. The 713 credentials in the store show nowhere on the results page | `/results?job=h-j-analytics`, select any builder | fixed | 0b2ce89 (the profile), then the D-059 commit (the panel) |
| Q-009 | S3 | CS01 | The lane cards list their tools out of date: Hiring leaves out parse_job_description and Find work leaves out read_job | `/chat` | fixed | c03ea07 |
| Q-010 | S3 | CS06 | With no key, `/chat` opens on a red error ("Chat needs a model key", with the raw code no_key) that says "start the chat again" before anything was started | `/chat` with no key held | fixed | the D-059 commit: adding a key is step 1 on the chat start, and the notice no longer prints no_key |
| Q-011 | S3 | SR03 | A pasted JD's title keeps its whole first line ("Staff Platform Engineer at a fintech in Amsterdam") | Paste a JD whose first line names the company or city | fixed | a120f75 |
| Q-012 | S2 | CH05 | find_jobs took only a limit, so "Go jobs in Berlin or remote in Europe" got the builder's top 20 unfiltered, and the reply said there was no Berlin job. With the Jobs filters gone (D-059), the chat is the only way to narrow | Live, OpenAI: find-work as Inês, ask for Go jobs in Berlin or remote in Europe | fixed | the live-pass commit: find_jobs takes skill, city, region and remote over every job the builder reaches, and the card says what it kept |
| Q-013 | S2 | CH02 | After a new builder confirmed the first card and it was saved, the reply said "Please confirm the profile card to save these changes." | Live, OpenAI: builder lane from nothing, confirm the card | fixed | the live-pass commit: Loom's history tells the model "The user confirmed the card." before a confirmed call's result, and the builder prompt says what to do then |
| Q-014 | S3 | CH04 | The hiring reply said Ciarán Byrne "ranks highest" when he was 2nd: it read the scores, and the far rule (I-01) puts him behind Brenda Blick, who scores lower but will relocate | Live, OpenAI: paste a hybrid Amsterdam JD | fixed | the live-pass commit: the hiring prompt summarizes in rank order, not by score |
| Q-015 | S3 | CH04 | Given a pasted JD, Gemini 3.5 Flash Lite and OpenRouter's Nemotron wrote the brief themselves instead of calling parse_job_description, which the hiring prompt asks for. Their briefs were right in this run (8+ years, the pay, hybrid in Amsterdam), so nothing was wrong on screen, but the parser's reading wasn't used | Live, Gemini and OpenRouter: paste the staff JD into the hiring chat | fixed | 5b1464e: the tool says to call it first for any pasted JD. Checked live on b764d15: Gemini and OpenRouter both read the paste with it, then saved the brief and searched in the same turn |
| Q-016 | S3 | ST04 | An empty key field said "Paste the whole key. It's longer than that." | Settings, Save with the field empty | fixed | the round 1 data commit: "Paste a key first.", checked in chat.spec |
| Q-017 | S3 | LD01 | With no key, the landing page's three lane cards ("Start a hiring chat" and the rest) went to Settings with no `next=`, so after saving a key the lane picked was lost | `/` with no key, "Start a hiring chat", save a key | fixed | the round 1 data commit: Settings, then on to `/chat?lane=...`, checked in ac1.spec |
| Q-018 | S3 | CS02 | `/chat?lane=hiring&as=` with a company the picker doesn't list showed Fernquill in the picker and "0 posts" from the other company | `/chat?lane=hiring&as=h-c-thalmere` | fixed | the round 1 data commit: the picker shows the subject it uses |
| Q-019 | S2 | DT04 | One generated builder's first name (b-1603) is a clean-room term, in both committed stores. The file scan in CI and the hook read text files only, so neither had ever looked inside a store | The docs walk: the stores' properties against the local denylist | fixed | the round 1 data commit: the generator redraws a blocked name token (kept as a SHA-256, so the build is the same without the denylist), `data/demo-session.rl` is patched through a copy, and `pnpm data:cleanroom` scans every store property in CI and in the hook |
| Q-020 | S2 | DT03 | Two names belong to well-known real people: the hero "Tomasz Lis" and "Rui Costa", the example a new builder sees | The docs walk | fixed | the round 1 data commit: Tomasz Ostrowiak and Rui Almada, in the store, the replay store, the tests, the recorded fixtures and the docs. The rendered videos still show the old surname until P11.T11 |
| Q-021 | S2 | DC04 | The 713 certifications (eight real vendor certifications) were in the store but not in `data/sources/LICENSES.md` or the Source node's datasets | The docs walk | fixed | the round 1 data commit |
| Q-022 | S2 | DC01 | The README's hero.png, results.png and the Devpost list's explorer.png show the removed Search page, "Search the graph", "Edit brief" and the old surname | README lines 5 and 23, `plan/devpost.md` | fixed | recaptured on the Docker build after the live pass |
| Q-023 | S3 | AX07 | Two screen-reader summaries of the vector comparison said "Pathfit ranks them 102" and "by route they are 102nd" | `/` and `/results?view=vector`, the chart's label | fixed | the round 1 data commit: the builder is named, and the rank is an ordinal |
| Q-024 | S3 | DC02 | `docs/ARCHITECTURE.md` drew the confirm call as `POST /confirmations/:cid`, and `docs/queries.md` said nine queries while the README said eleven (there are twelve) | The docs walk | fixed | the round 1 data commit |
| Q-025 | S2 | DC01 | `pnpm data:build`, the README's rebuild step, built the small v0 store over the committed v1 store when run with no `--size` | Run `pnpm data:build` | fixed | 5b1464e: with no `--size` it rebuilds the committed size |
| Q-026 | S3 | CH06 | A reply's markdown heading showed as "### Projects" in the chat; bold and lists were drawn, headings weren't | Live, OpenAI: ask the builder lane for every role and project in detail | fixed | the live-pass commit: a heading line is drawn bold, without its hashes, with a unit test |
| Q-027 | S2 | CH01 | Telling the builder lane about a project already on the profile saved a second copy, and Inês's fit rose from 66 to 68 on the same facts | Live, Gemini: after the OpenAI pass, tell it about the ad events pipeline again and confirm | fixed | the live-pass commit: a role or project with the title and start month of one on the profile is refused, naming it, with a chat test |
| Q-028 | S3 | CH01 | After a rejected card, Gemini said the tool had rejected Rust as unknown, and two models filled "in 2023" as January to December without asking | Live, OpenAI and Gemini: reject the Rust CLI card | fixed | the live-pass commit: the builder prompt says a rejected card saved nothing and not to guess why, and that a year alone is a vague date |
| Q-029 | S2 | CH10 | In a 20-turn find-work chat, "Which ones pay the most?" got no answer: find_jobs listed no pay, so the model read seven posts one by one and the turn stopped at the step limit ("Stopped after the most tool steps a turn may take.") | Live, OpenAI: find-work as Joris, ask for remote roles in Europe, then which pay the most | fixed | the currency commit: each find_jobs line carries the post's pay, with a chat test |
| Q-030 | S2 | CH04 | A pasted JD paying "Up to 130,000 EUR a year" was posted as 130,000 USD: the brief had no currency and propose_job wrote USD on every post | Code reading during Q-029; the post from CH04 | fixed | the currency commit: the brief's rate keeps the currency the parser or the model gives, the post stores it, and an hourly budget is compared with builders' USD rates only when it is in USD. The chat's brief panel names the currency too, and reads an hourly budget as "an hour", not "a hour" |
| Q-031 | S1 | DK10 | The server leaked a thread for every Relate query: a new connection per read and per write, and Relate 1.1.0 keeps a thread for each connection, with no close(). Docker's health check (three reads every 5 s) left the round 1 QA container at 95,039 threads and 9.7 GB after three days, until Docker itself couldn't start a process | `docker stats` on the round 1 container while building another; then 300 health checks on the scripted server took it from 148 threads to 1,048, and 100 rankings to 2,048 | fixed | the Q-031 commit: reads share up to 8 pooled connections and the write queue keeps one, replaced only when Relate says it's broken. A pool test and a server test count the process's threads; 300 health checks and 100 rankings now leave it at 17 and 18. A Docker build of 826a57f then ran 16.7 hours (about 12,000 health checks): 28 to 33 PIDs and 617 to 658 MiB |
| Q-032 | S3 | DT02 | 168 degrees (157 of 1,486 generated graduates) came from places that can't grant them: US community and technical colleges (South Plains College, Moraine Park Technical College), teacher-training, art, religious, police and physical education schools, and places that grant no degree (Dublin Institute for Advanced Studies, Nevada System of Higher Education). I-09's own check used the generator's rule, so it passed | The round 2 data walk: every STUDIED edge in the store against a word list | fixed | the D-064 commit: a school must read as a university or a technical school, misfit words are matched without accents, two-year colleges and systems grant nothing, with a test naming the walk's examples. An independent word list over the rebuilt store finds 0 of 2,045 degrees |
| Q-033 | S3 | DT02 | 213 builders in ten countries with no Latin-script faker locale had English faker names ("Toy Hamill" in Tokyo, "Linwood Labadie" in Dubai) | The walk: names against cities | fixed | the D-064 commit: common romanized names for JP, KR, TW, IL, UA, AE, EG, PH, EE and GR, each full name drawn once |
| Q-034 | S3 | DT02 | 454 summaries read "N years of data engineer work" | The walk: the summary templates | fixed | the D-064 commit: "data engineering work", with a test |
| Q-035 | S3 | DT02 | 17 roles and 6 projects that ended before 2021 built "a retrieval-augmented assistant" | The walk: dated work against what it built | fixed | the D-064 commit: work that ended before 2022 draws from the rest of its track's list; the earliest such work now ends in 2022-03 |
| Q-036 | S3 | DT02 | A school name from the upstream list is mis-encoded ("Polonia University in Czêstochowa"), and another has a typo ("Ciênicas") | The walk | fixed | the D-064 commit: corrected where the list is reduced |
| Q-037 | S3 | DT03 | A generated builder was named Christian Schmidt, which is the name of a German federal minister | The walk: every generated name, with a web search for the suspicious ones | fixed | the D-064 commit: names on a short list of well-known people are drawn again. The hero Marcus Bell shares a name with a former NFL player; that one is the author's call (I-17) |
| Q-038 | S3 | DC02 | `docs/ARCHITECTURE.md` still said a stored job ranks 313, didn't mention Q-031's connection pool, and had a broken sentence about `parse_job_description` | The docs walk | fixed | the D-064 commit |
| Q-039 | S3 | DC04 | The README's sources table had no row for the certification names, and the Source nodes named GeoNames cities15000 but not countryInfo, where currencies and languages come from | The docs walk | fixed | the D-064 commit |
| Q-040 | S3 | DC04 | `data/demo-session.rl` predates D-063, D-064 and Q-021: its Source node doesn't list the certifications its store holds, and its posts are all in USD | The docs walk | fixed | P11.T11 recorded the replay again on 2026-12-04 from the current store: its Source node lists the certification names, and its posts carry the same currencies as `data/pathfit.rl` (161 in EUR, 123 in USD, 32 in INR, 24 in GBP, and so on) |
| Q-041 | S3 | AX09 | With the server stopped, the explorer's notice repeats its title as its detail line ("Can't reach the server." under "Can't reach the server"), and its one link reads "Open Inês Duarte". Once the server is back, that link changes the URL but doesn't load again, so the notice stays; another page and back recovers | Docker build: open /jobs, `docker stop`, open the explorer, start the server, click the link | open | the author's pick (I-18): a visible change, so it goes through Claude Design (D-018) |
| Q-042 | S1 | CH02 | "A new builder, from nothing" started a chat as Inês, and "A new company" as Fernquill: the start page dropped an empty `as` from the chat's URL, and the chat page then used the lane's default subject. A judge following the start page's own example ("I'm Rui Almada...") renames the hero Inês in their store, and the card hid it, titled with the new name ("Update Mira Talvik's profile?") | Live, OpenAI: `/chat?lane=builder`, pick "A new builder, from nothing", Start chat, introduce someone new, confirm | fixed | the Q-042 commit: the URL keeps `as=` for a new subject, and a card for a stored builder is titled with their name and shows a rename as "Name: Inês Duarte, renamed to ...". A browser test and a server test |
| Q-043 | S3 | CH02 | Told "from 2019 to 2020", gpt-6-luna filled January 2019 to December 2020 without asking, which Q-028's prompt change says not to do | Live, OpenAI: the CH02 introduction | open | prompt wording; models follow it some of the time |
| Q-044 | S2 | CH04 | A job posted from the hiring chat lost the years its brief asked for: the card said "Experience: 8+ years", but the post stored only its seniority, so fit notes read "the role asks for 9 or more" (the staff range) and the find-work chat quoted 9+ | Live, OpenAI: paste a JD with "8+ years", post it, then ask the find-work chat about it as Inês | fixed | the Q-044 commit: the post stores the brief's years and the job's brief reads them back; generated posts keep their seniority's range. The posting test checks the stored years |

## Improvements

Ideas and S3 items for the author to choose from. The chosen ones are done by Dec 2.

| ID | Idea | Where | Picked |
|---|---|---|---|
| I-01 | A hybrid or on-site role still ranks a builder abroad who won't relocate first, as a strong match (Ciarán Byrne in Edinburgh for a hybrid Amsterdam role). Cap the label at match, or rank them lower | Ranker, place score | yes, fixed in c03ea07 |
| I-02 | The stored job picker is a native select of 604 posts in no visible order. A type-to-filter box, or the heroes first and the rest by company | `/search` | n/a, `/search` was removed (D-059) |
| I-03 | Current roles read like a job ad ("Extract, transform, and load (ETL) data..."). Present tense would read like a profile, and descriptions repeat across one career | Generator, role descriptions | yes, fixed in 0b2ce89 |
| I-04 | The README could say to run `docker compose up --build` after pulling changes: `image: pathfit:local` makes a plain `up` reuse an image built earlier | README, "Setup and run" | yes, fixed in 0b2ce89 |
| I-05 | "Looking for freelance or contract or part-time work" reads better as "freelance, contract or part-time work" | Result notes | yes, fixed in c03ea07 |
| I-06 | The hand-written hero roles read in an implied first person ("Run the ClickHouse cluster..."), while generated current roles now read in the third person ("Runs..."). One voice for both would read better | `data/sources/personas.yaml`, then a store rebuild | yes, fixed in the I-06 commit: the twelve current hero roles read "Runs...", "Owns...", "Leads..."; the summaries stay in the builder's own words |
| I-07 | A pasted JD: the live model reads it, saves the brief and searches in one turn, while the hiring prompt and the start page ("It says what it read before it searches") say it waits for the user's OK. Pick one | Hiring prompt, or the start page copy | yes, D-060: it searches in the same turn, as every model already did. The brief card shows what it read before the results, the reply starts with what it read, and the start page says "It shows the brief it read, then searches." |
| I-08 | Generated posts: 6 of 20 sampled name a product the company doesn't make (a classroom tools company hiring for "a fitness tracker"), every post is priced in USD (161 are in eurozone cities), the 26 part-time posts carry a full yearly salary, and 20 descriptions open with "As a ..." twice. Pick the product from the company's industry, price in the local currency, prorate part-time pay and drop the repeated opening. Post texts are embedded, so the vector numbers and the video's would move | Generator, posts || yes, fixed in the I-08 and I-09 commit: what a post's team builds now fits its company's industry, a post pays in its city's currency (in USD where the currency moves too fast to price in) and the scorer compares an hourly budget in another currency at a rough rate (`fx.ts`), contract and part-time posts pay by the hour with the part-time hours stated, and the post no longer opens with "As a ..." twice. The two hero jobs in Berlin and Dublin pay in EUR. Five generator tests hold it |
| I-09 | Generated profiles: 586 of 1,056 summaries claim a project the career doesn't hold, every MSc takes 3 to 4 years, every PhD starts as a junior, some schools can't grant the degree listed, 384 builders work full-time before they graduate, and 853 of 1,402 never worked in their own country. Draw the summary from the builder's own work and tighten the education and employer rules. Summaries are embedded and careers set the scores, so the ranks and the video's numbers would move | Generator, profiles || yes, fixed in the I-08 and I-09 commit: a summary names work the builder's own roles did, a master's follows a bachelor's and takes one or two years, a doctorate follows a master's and its holder starts above junior, every school grants the degree it's listed with (business, economics, law and design schools are out), the last degree ends before the first job, and careers lean to companies in the builder's own country (about one in eight never worked there, against 853 of 1,402 before) |
| I-10 | Pay looks low: Zürich comes out below the US (a senior ML engineer at CHF 75 to 110k), a London senior at GBP 55 to 70k, a Chicago junior at USD 40 to 50k. The base pay runs under market; yearly budgets don't score, so raising it is cheap, but it moves hourly budgets | `tools/datagen/src/generate/places.ts` `rateFactor`, base pay | |
| I-11 | Benefits repeat: 11 fixed bundles in a fixed order across 600 posts, US-centric (FSAs in Lagos and Pune), in Title Case, with relocation on remote roles. Sampling four or five per post, in sentence case, would read better | Generator, benefits | |
| I-12 | 23 posts come from "X Clinic" companies, which read as medical practices rather than software companies | Generator, company names | |
| I-13 | A company's size word contradicts its founding year ("early-stage", founded 2007). Store only: the UI doesn't show `founded` | Generator, companies | |
| I-14 | A few stacks read oddly ("Julia and MLOps", R plus Vercel for a staff data engineer) | Generator, job stacks | |
| I-15 | 581 builders' headlines are one level above their latest role ("Staff Mobile Engineer" whose highest role is Senior) | Generator, headlines | |
| I-16 | 15 roles at real employers keep the dataset's parentheticals ("Facebook, Inc. (now Meta Platforms, Inc.)", "IBM (International Business Machines Corporation)") | Generator, real employers | |
| I-17 | The hero Marcus Bell shares a name with an NFL defensive tackle of 2001 to 2007. A common name, and not the kind of match Q-020 changed, but it could be renamed | `data/sources/personas.yaml` | |
| I-18 | Q-041: the network notice could drop its repeated line, and the explorer's error notice could offer Retry, which loads the graph again, instead of a link to Inês | `apps/web/src/ds/notice.tsx`, `apps/web/src/pages/explorer.tsx`; a Claude Design pass first | |
| I-19 | The hiring chat's cards print money without separators ("Budget: up to 130000 EUR a year"), where the rest of the app writes "130k EUR a year" | `describeBrief` in `packages/pathfit/src/lanes/hiring.ts` | |

