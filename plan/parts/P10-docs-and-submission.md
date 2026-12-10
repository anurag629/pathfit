---
id: P10
name: Docs, compliance and submission
start: 2026-11-30
due: 2026-12-10
depends: [P04, P06, P07, P08, P09]
gate: [G4, G5]
---

# P10 Docs, compliance and submission

## Goal

No disqualification risk and full marks on documentation: the README answers the organizer's questions in their template, a judge can explore the graph with copy-paste queries, and the Devpost entry is in on Dec 10, a day before the deadline (D-058).

## Scope

In: the README, `docs/queries.md`, the architecture doc and diagram, the statement of Relate capabilities, tools and AI used, data attribution, the Devpost text, making the repo public, the final checklist, keeping the repo public until Dec 17.

Out: marketing pages.

## Deliverables

- `README.md` following [docs/requirements/templates/project-README.template.md](../../docs/requirements/templates/project-README.template.md)
- `docs/queries.md`, `docs/ARCHITECTURE.md`, `docs/media/`
- The Devpost submission, drafted from [docs/requirements/templates/devpost-submission.template.md](../../docs/requirements/templates/devpost-submission.template.md)

## Acceptance

- [ ] P10.AC1 Every Required item in COMPLIANCE.md is done
- [x] P10.AC2 Every query in `docs/queries.md` runs as written against `data/pathfit.rl` with the Relate CLI
- [x] P10.AC3 The README mode statement says: directory store at runtime so a read-only follower can run beside the writer, and a single `.rl` committed so judges get one file to inspect

## Tasks

- [x] P10.T01 README v1 following the organizer template (Nov 30), updated after every gate
- [x] P10.T02 `docs/queries.md`: about 8 Cypher queries a judge can paste into the Relate CLI
- [x] P10.T03 `docs/ARCHITECTURE.md` with a diagram of the server, Loom, the store and the web app
- [x] P10.T04 Statement of the Relate capabilities, third-party tools and AI tools used, AI use in development (from JOURNAL), and the reused-code disclosure (none)
- [x] P10.T05 Data licenses and attribution in the README
- [x] P10.T06 Devpost draft: title, pitch, description, built with, repo link, video link, images
- [x] P10.T07 Make the repo public on Dec 9, with the author's yes that day, and confirm the topics show on github.com/topics/relate
- [x] P10.T08 Final pass through COMPLIANCE.md, then on Dec 10 fill the Devpost form from `plan/devpost.md` with the author's go-ahead; the author checks it and presses Submit
- [ ] P10.T09 Keep the repo public and tagged until winners are announced on Dec 17
- [x] P10.T10 The README makes one model key a prerequisite and copies `.env.example` before `docker compose up`, and the Devpost draft guides judges by criterion (D-062)
- [x] P10.T11 The Relate logo in the README header, linked to relatedb.ai, with the trademark and no-endorsement lines in the README and `data/sources/LICENSES.md` (D-062)

## Detailed plan

Planned on 2026-11-20, ahead of the Nov 30 start, once G2 was met. Four steps, one commit each: `docs/queries.md` and its check (T02, AC2); README v1 on the organizer's template (T01, T05, the T04 statement, AC3); `docs/ARCHITECTURE.md` with Mermaid diagrams (T03); the Devpost draft in `plan/devpost.md` (T06). T07 to T09 stay on their dates. The user approves the AI-use wording before T04 is ticked, and checks the logged-in Devpost form once for custom questions.

## Notes

- 2026-12-10, T08: the author ticked the Official Rules and Terms box and pressed Submit at about 08:50 PST, 33 hours before the deadline. The project page now lists Pathfit under "Submitted to Relate by Neo4j Hackathon", with no incomplete banner. Devpost keeps the entry editable until the deadline. P10.AC1 stays open on C05 alone: the repo stays public and tagged until Dec 17 (T09).
- 2026-12-10, T06 to T08: the agent filled the Devpost form at the author's word ("submit it and complete it all"). Overview: the name, the pitch, and `hero.png` padded to 3:2 with white as the thumbnail, since Devpost crops thumbnails to 3:2 and cut the headline. Details: the About text from `plan/devpost.md` with the repo-relative links made absolute and the internal markers taken out, the 15 Built with tags, the repo as the Try it out link, the four gallery images with their captions, and the cut as the video. The form's own questions and the answers given are in `plan/devpost.md`. Devpost showed a reCAPTCHA on Create project, which the author solved. The last step, agreeing to the Official Rules and Devpost's Terms and pressing Submit, is the author's: the agent's tick on that box was refused. T07: GitHub's topic search finds the repo under `relate` and `relate-neo4j-hackathon`; the topic pages sort by stars, so their first page doesn't list a repo with none.
- 2026-12-10 (Dec 9 in PST), T07: the author said yes, and the repo is public at fa00260 with the topics `relate`, `relate-neo4j-hackathon` and `relatedb`. Before the switch, a scan of all 116 commits' diffs and messages found no key shape, no `.env` key prefix and no clean-room term. The page and the clone URL answer without a login. GitHub's topic search hadn't listed it within the first minutes; T07 is ticked once github.com/topics/relate shows it.
- From P09: the README's "Setup and run" and "Where the data lives" sections are written: Docker and native paths, keys, ports, reset and the inspect profile. Update the line that says the web UI comes with P08 once it does.
- Step 1 (2026-11-20): `docs/queries.md` has nine queries with the result each prints today. `tools/docs/queries.test.ts` pipes every `cypher` block in it and in the README to `relate query --read-only -d data/pathfit.rl --markdown` on stdin and compares the table under it, runs the README's inspection one-liners, and checks relative links. `pnpm docs:results` rewrites the tables after a data change. Session queries against `data/demo-session.rl` go in with P11.T05, marked `<!-- store: data/demo-session.rl -->`.
- Step 2 (2026-11-20): README v1 follows the organizer's template, with the AC3 mode statement, the graph model, the heart query (an `IMPLIES{0,2}` route with its proof, checked by the docs test), the no-key paths, the data table with the O*NET and GeoNames notices, and the tools and AI table. The fonts (OFL 1.1) are added to `data/sources/LICENSES.md`. Two screenshots in `docs/media/` from the scripted server; P11.T08 replaces them. The AI-use paragraph waits for the user's wording approval before T04 is ticked. The video line says "to come" until P11.T07.
- Step 3 (2026-11-20): `docs/ARCHITECTURE.md` with three Mermaid diagrams (components, one chat turn as a sequence, one match), each validated with the Mermaid renderer, a package table with entry files, and the decisions behind it. The README links it, and the docs test checks its links.
- Step 4 (2026-11-20): the Devpost draft in `plan/devpost.md`, every text field filled from the README's facts. Open: the video links (P11.T07, T09), the gallery (P11.T08), the AI-use wording approval (T04), the form's custom questions (the author checks once while logged in), and the author's Devpost username.
- 2026-11-22: the author approved the README's tools and AI statement as written, so T04 is done, and gave the Devpost username (anurag629) for the team table. Still open for T06: the videos, the gallery and the form's custom questions.
