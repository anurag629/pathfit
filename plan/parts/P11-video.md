---
id: P11
name: Video and recorded session
start: 2026-12-03
due: 2026-12-06
depends: [P08]
gate: G4
---

# P11 Video and recorded session

## Goal

A video between 1:30 and 1:55 that shows Relate doing something a search box can't, presented by the user, plus the exact session from the video committed as a store judges can open.

## Scope

In: script, storyboard, dry runs, recording, `data/demo-session.rl`, editing, captions, upload, screenshots.

Out: third-party music or footage without a license.

## Deliverables

- [plan/video/script.md](../video/script.md) and [plan/video/shotlist.md](../video/shotlist.md)
- The unlisted YouTube video
- `data/demo-session.rl`
- Screenshots or a GIF for the README and Devpost

## Acceptance

- [ ] P11.AC1 The final cut is 2:00 or shorter and plays in a private browser window with no login
- [ ] P11.AC2 `data/demo-session.rl` opens read-only with the Relate CLI and a secret scan finds no API key in it
- [ ] P11.AC3 Every beat in the script shows something running, not a slide

## Tasks

- [ ] P11.T01 Script, timed to 1:50
- [ ] P11.T02 Storyboard and a check that the hero data produces every beat
- [ ] P11.T03 Two dry runs
- [ ] P11.T04 Record, resetting the store before each take
- [ ] P11.T05 Stop the app and `relate clone` the live store to `data/demo-session.rl`; secret scan
- [ ] P11.T06 Edit, captions, length check, no unlicensed material
- [ ] P11.T07 Upload as unlisted YouTube and add the link to the README and Devpost
- [ ] P11.T08 Screenshots and a short GIF

## Detailed plan

Not planned yet. Run a plan-mode session for this part before starting it.

## Notes

- From P04 (D-034, D-036): storyboard against the hero personas in `data/sources/personas.yaml`.
  - **Beat 1:** use job A's own description (`h-j-analytics`). Vector-only search puts Lena (`h-lena`, PostgreSQL only) first.
  - **Beat 2:** Inês (`h-ines`) chats.
  - **Beat 3:** the same job, where she has moved from a near miss to a match. Joris is a direct match, Agnieszka matches Kafka through Kafka Streams, Tomasz is one skill away through Apache Druid, and Maya has the skills but almost no overlap with Berlin.
- From P06: `pnpm chat --lane builder --as h-ines` and `--lane hiring --as h-c-fernquill` rehearse beats 2 and 3 before the UI exists. `chat.test.ts` runs the same story with a fake provider. `GET /api/replay` serves `data/demo-session.rl` read-only once it's recorded, with the cards each turn sent. The clone includes the whole graph (8 MB or more), so check its size against R11 before committing it.
