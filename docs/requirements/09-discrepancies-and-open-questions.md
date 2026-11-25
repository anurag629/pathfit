# Discrepancies and open questions

The overview page, the official rules, the schedule tab, the forum and the Relate docs disagree in several places. This file lists each conflict, what we'll assume until the organizer clarifies, and the questions worth sending.

The rule of thumb used throughout: when two sources differ, follow the stricter one. That way the entry is valid under either reading.

## Conflicts between hackathon pages

| # | Topic | Overview page says | Official rules say | Our working assumption |
|---|---|---|---|---|
| 1 | New vs. existing projects | "Your project can be new or extend something you already have." Also: "New projects and extensions of existing ones are both welcome." | Section 3: "New projects only. The project must be started on or after Wednesday, November 11, 2026. Pre-existing projects will not be accepted." Earlier code may be reused if disclosed, and only contest-period work is judged. | New repo, first commit after Nov 11. Disclose any reused code. |
| 2 | Judging weights | Five criteria with points: Relate and connected context 30, Functionality and completeness 25, Usefulness 20, Documentation and reproducibility 15, Creativity 10. | Section 5: five criteria "weighted equally": Creativity, Usefulness, Completeness, Clarity, Effective use of connected context. | Resolved 2026-11-24: the overview's points apply, and section 5 now matches them ([plan/organizer-questions.md](../../plan/organizer-questions.md)). |
| 3 | Neo4j employees | "May participate but are not eligible for the three prizes." | Section 2: not eligible "to enter or win", family and household included. | Not relevant unless a team member works for Neo4j. If one does, they can't be on the team. |
| 4 | Team size | "Hack as an individual. You can work with teammates." No size given. | Section 3: teams of 1 to 4. | Max 4 people. |
| 5 | Demo format | Demo video, 1 to 2 minutes. | Section 4: a video of up to 2 minutes, or a link to a working demo. | Video between 1:30 and 2:00. Add a live demo link too if it's cheap. |
| 6 | Persistent store and README "mode" | Required: a persistent store (directory or single file) judges can inspect, and the README must say which mode and why. | Not mentioned. | Required. Commit the store. |
| 7 | AI-use and tools statement | Not mentioned. | Section 4: a statement of which Relate capabilities, third-party tools and AI tools are used. Section 3: describe any significant AI use. | Required. Put it in both the README and the Devpost description. |
| 8 | License | Not mentioned. | Section 3: an open-source license is encouraged (MIT or Apache-2.0). | Add one. |
| 9 | Prompts as the deliverable | Checklist: "Working code (or the prompts you used) with Relate actually running." Good-to-know box: prompt-only entries "won't be considered". | "Setup instructions that let a judge install and run the project." | Ship running code. Prompts can go in the repo as extra material. |
| 10 | Popular Choice award | Not listed under prizes. | Only three judged prizes. | The Nov 12 update invites votes for a "Popular Choice award". Likely Devpost boilerplate with no prize attached. Don't spend effort chasing votes. |
| 11 | Judging start date | n/a | Section 1: judging Sat Dec 12 to Wed Dec 16. | Schedule tab: Dec 11, 6:15 PM PST to Dec 16, 11:45 PM PST. Same window give or take a few hours. The deadline itself doesn't change. |
| 12 | Extra GitHub topic | Recommends `relate-neo4j-hackathon`. | Recommends `relate-neo4j-hackathon`. | The forum post also suggests `relatedb`. Add all three. |
| 13 | Age | Header: "Above legal age of majority in country of residence." | Section 2: at least 18, or the local age of majority if higher. | 18+ minimum. |

## Things the rules reference that don't exist on the site

| # | Rules text | What's actually there |
|---|---|---|
| 14 | Section 8: brand guidelines "made available on the Contest page" | Resolved 2026-11-24: section 8 now links <https://neo4j.design/40a8cff71/p/885563-logo> and says the logo and mascot may not be modified. They may be used unmodified. |
| 15 | Section 10: "the Neo4j Code of Conduct" | Not linked. |
| 16 | Section 13: Discord and issue tracker "linked from the Contest page" | The Devpost header's Discord link goes to Devpost's general server. The Neo4j server invite is only in a forum post, and it expires 2026-12-12 17:04 UTC. The issue tracker isn't linked directly (only the repo root). |
| 17 | Section 2: sanctions link | Goes through a `bing.com/ck/a?...` tracking redirect instead of linking Devpost directly. It still resolves to Devpost's standard-exceptions article. |

## Issues in Relate's own docs and tooling

| # | Issue | Impact |
|---|---|---|
| 18 | The Relate README tells Windows users to run `irm https://relatedb.ai/install.ps1 \| iex`. That URL returned 404 on 2026-11-17. | Fixed: it returns 200 as of 2026-11-18. The `install.ps1` attached to each GitHub release is a fallback. |
| 19 | The README's example session printed "Relate v1.0.3" while every package was at 1.0.2. Many docs pages say "Verified against relate 1.0.1". 1.1.0 shipped on 2026-11-17, one day after 1.0.2. | Releases move fast. Use the latest release, read the changelog before each upgrade, and pin the exact version in the README at submission. |
| 20 | The overview says Relate is usable "as a library in Rust or Python". The repo also ships Node.js, browser WASM, Java, Go, Swift and C bindings. | No conflict, just more options than the page suggests. |
| 21 | The rules call some Relate features "experimental" and say Neo4j has no duty to fix them. | Avoid depending on the newest features for the core path. Have a fallback. |

## Questions to send the organizer

Post these on the Devpost forum (public answers help everyone) or email hackathons@neo4j.com. Send them early, before the idea is locked.

1. Which judging scheme applies: the 100-point weighted criteria on the overview page, or the equal weighting in rules section 5?
2. The overview says extensions of existing projects are welcome, but rules section 3 says new projects only. Which applies? If extensions are allowed, how should we mark the pre-contest work?
3. Is there a prize or any recognition for the Popular Choice vote mentioned in the Nov 12 update?
4. Where are the Neo4j brand guidelines that rules section 8 says are on the contest page? Can we use the Relate logo and mascot in our README and video?
5. Does a public demo link (for example a hosted WASM page) count as an alternative to the video, or do you want both?
6. For the persistent store, is there a size limit you'd like us to stay under for committing it to GitHub? Is Git LFS acceptable?
7. Will the Neo4j Discord invite be refreshed after it expires on Dec 12?

We sent a narrower set on 2026-11-18 (judging, store size, Docker, API keys, branding). The organizer answered all five on 2026-11-24, and the answers are recorded in [plan/organizer-questions.md](../../plan/organizer-questions.md). Questions 2, 3, 5 and 7 here weren't sent.
