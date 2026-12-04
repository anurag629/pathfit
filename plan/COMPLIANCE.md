# Compliance

Every requirement from [docs/requirements/04-submission-requirements.md](../docs/requirements/04-submission-requirements.md), mapped to the task or acceptance criterion that satisfies it. An item is done when every referenced task is done; STATUS.md lists the required items still open. Don't mark an item done here: tick the task.

Sources in the last column: O is the overview page, R the official rules, F the organizer's forum post, A the organizer's answers to our questions (`plan/organizer-questions.md`, 2026-11-24).

## Repository

| ID | Requirement | Level | Tasks | Evidence | From |
|---|---|---|---|---|---|
| C01 | Public GitHub repository | Required | P10.T07 | `gh repo view --json visibility` shows PUBLIC | O, R |
| C02 | GitHub topic `relate` | Required | P00.T01 | `gh repo view --json repositoryTopics` | O, R, F |
| C03 | GitHub topic `relate-neo4j-hackathon` | Recommended | P00.T01 | same | O, R, F |
| C04 | GitHub topic `relatedb` | Optional | P00.T01 | same | F |
| C05 | Repo stays public and tagged until winners are announced (Dec 17, 2026) | Required | P10.T09 | checked on Dec 17 | R |
| C06 | Open-source license | Encouraged | P00.T01 | `LICENSE` (MIT) | R |
| C07 | First commit dated on or after Nov 11, 2026 | Required | P00.AC4 | `git log --reverse` first commit 2026-11-18 | R |
| C08 | Reused earlier code or libraries disclosed | Required if any | P10.T04 | README "Tools and AI used" section | R |
| C38 | A `.env.example` in the repo, and no real API key committed | Required | P02.T07, P13.T10 | `git ls-files .env.example`; `.env` is ignored; `pnpm keys:scan` (every tracked file and both stores) in CI and the pre-commit hook; QA DT05 | A |
| C39 | Relate logo and mascot used only unmodified, per the Neo4j brand guidelines | Required if used | P10.T06, P11.T11 | The README header uses `relate-header.png` whole, with the trademark and no-endorsement lines (README, `data/sources/LICENSES.md`, `docs/media/brand/README.md`, SHA-256 there). The app (P08.T12) draws the logomark from the file's own two paths in its own two colors, follows the app's theme, and serves the mascot byte for byte; `apps/web/src/brand.test.ts` checks both against `docs/media/brand/`, and `apps/web/e2e/brand.spec.ts` checks in Chromium, Firefox and WebKit that no filter, transform, opacity or shadow touches either mark (QA LD04). Both videos (P11.T11) show the logomark and "Built on Relate" on the title card, and the mascot, the logomark and the trademark and no-endorsement line on the end card, copied byte for byte by `video/build.mjs` and never animated | A |

## README

| ID | Requirement | Level | Tasks | Evidence | From |
|---|---|---|---|---|---|
| C09 | README explains setup and use | Required | P10.T01 | README "Setup and run" | O, R |
| C40 | README names the chat provider and model and where the key goes | Required | P10.T01 | README "Setup and run": the key in Prerequisites, the `.env` step, the notes; QA DK09 | A |
| C41 | README documents a way to run without Docker | Required | P09.T07 | README "Without Docker"; P13 DK08 | A |
| C10 | README answers "how are you using Relate, and why?" | Required | P10.T01 | README "How it uses Relate" | O |
| C11 | README states the Relate mode and why | Required | P10.T01 | README mode statement | O |
| C12 | README says what the graph models | Required | P10.T01 | README graph model block | O |
| C13 | README gives prerequisites, install steps and the commands to reach a first result | Required | P10.T01, P09.T07 | Clone test #1 followed the README word for word | O, R |
| C14 | README gives the path to the persistent store | Required | P10.T01 | README "Where the data lives" | O |
| C15 | README follows the organizer's template | Required | P10.T01 | Headings match the template | O |

## Running code and data

| ID | Requirement | Level | Tasks | Evidence | From |
|---|---|---|---|---|---|
| C16 | Working code with Relate actually running | Required | P09.T07, P09.T08 | Both clone tests reach a match result | O |
| C17 | Meaningful use of Relate | Required | P07.T03, P05.T01 | Matches are traversals; the agent's state is in the graph | R |
| C18 | Persistent Relate store judges can inspect | Required | P04.T07 | `relate --read-only -d ./data/pathfit.rl "MATCH (n) RETURN labels(n), count(*)"` | O |
| C19 | Store committed to the repo, or shown in the demo | Required | P04.T07, P11.T05 | `data/pathfit.rl` and `data/demo-session.rl` in `git ls-files` | O |
| C20 | No sensitive, regulated or production data | Required | P04.T09, P11.T05, P12.T03 | Data policy in `data/sources/LICENSES.md`; secret scan of the session store; the LinkedIn sample dropped at its gate, nothing from it in the repo (D-057) | R |
| C21 | Third-party datasets, models and assets used within their licenses | Required | P04.T09, P10.T05, P12.T10 | `data/sources/LICENSES.md` and README attribution, including the CC0 job dataset and Hipo's list (MIT), pinned in `sources.json` | R |

## Devpost submission form

| ID | Requirement | Level | Tasks | Evidence | From |
|---|---|---|---|---|---|
| C22 | Registered for the hackathon on Devpost | Required | P00.T09 | Devpost shows the user as a participant | R |
| C23 | Project title | Required | P10.T06 | Devpost draft | R |
| C24 | Description: the use case, what connects to what, and why it's useful | Required | P10.T06 | Devpost draft | O, R |
| C25 | Link to the public GitHub repo | Required | P10.T06 | Devpost draft | O, R |
| C26 | Demo video, 1 to 2 minutes | Required | P11.T07 | Unlisted YouTube link in the Devpost form | O, R |
| C27 | Screenshots | Optional | P11.T08 | Devpost image gallery | R |
| C28 | Statement of the Relate capabilities, third-party tools and AI tools used | Required | P10.T04 | README and Devpost "How we built it" | R |
| C29 | Description of any significant AI use in development | Required | P10.T04 | Built from JOURNAL.md | R |
| C30 | Disclosure of reused earlier code | Required if any | P10.T04 | Statement says none | R |
| C31 | All team members listed | Not applicable (solo entry) | P10.T06 | Solo entry | R |
| C32 | Submitted before Fri Dec 11, 2026, 6:00 PM PST | Required | P10.T08 | Devpost shows "Submitted" by Dec 10 | R |

## Demo video

| ID | Requirement | Level | Tasks | Evidence | From |
|---|---|---|---|---|---|
| C33 | No longer than 2 minutes | Required | P11.T06 | Final cut length | O, R |
| C34 | Our own filming, editing and graphics | Required | P11.T06 | Recorded and edited by the user | R |
| C35 | Music, images and other third-party material used with permission | Required | P11.T06 | No unlicensed music; credits listed | R |
| C36 | Viewable without login or payment | Required | P11.T07 | Plays in a private browser window | R |
| C37 | Shows Relate running, ideally with the persisted graph | Required | P11.T04 | Beats 2 to 5 of the script | O |
