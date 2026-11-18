# Links and resources

Every link found on the hackathon's Devpost pages (overview, rules, resources, schedule, updates, discussions, gallery), plus the Relate links you'll actually need while building. Each one was requested on 2026-11-17. Devpost's global navigation and footer links are left out.

Status key: "200" means the page loaded. "Login" means it works but needs a Devpost, Google or Outlook account. Redirects are noted.

## Devpost hackathon pages

| Page | URL | Status |
|---|---|---|
| Overview | <https://relate.devpost.com/> | 200 |
| Official rules | <https://relate.devpost.com/rules> | 200 |
| Resources | <https://relate.devpost.com/resources> | 200 |
| Schedule | <https://relate.devpost.com/details/dates> | 200 |
| Updates | <https://relate.devpost.com/updates> | 200, 1 update |
| Update: public voting is open | <https://relate.devpost.com/updates/47649-public-voting-is-now-open> | 200 |
| Discussions forum | <https://relate.devpost.com/forum_topics> | 200, 2 topics |
| Forum: required `relate` topic | <https://relate.devpost.com/forum_topics/45874-required-add-the-relate-topic-to-your-github-repo> | 200 |
| Forum: join Discord | <https://relate.devpost.com/forum_topics/45867-join-the-discussion-on-discord> | 200 |
| New forum topic | <https://relate.devpost.com/forum_topics/new?flow%5Bdata%5D%5Bchallenge_id%5D=32024&flow%5Bname%5D=new_forum_topic> | Login |
| Project gallery, page 1 | <https://relate.devpost.com/project-gallery> | 200, 24 projects |
| Project gallery, page 2 | <https://relate.devpost.com/project-gallery?page=2> | 200, 1 project |
| Participants | <https://relate.devpost.com/participants> | Login |
| Join hackathon | <https://relate.devpost.com/register?flow%5Bdata%5D%5Bchallenge_id%5D=32024&flow%5Bname%5D=register_for_challenge> | Login (redirects to Devpost sign up) |
| My projects (manage submission) | <https://devpost.com/submit-to/32024-relate-by-neo4j-hackathon/manage/submissions> | Login |
| Deadline calendar (.ics) | <https://relate.devpost.com/calendar> | 200 |
| Deadline in Google Calendar | <https://relate.devpost.com/calendar/google> | Login (Google) |
| Deadline in Outlook | <https://relate.devpost.com/calendar/outlook> | Login (redirects to outlook.live.com compose) |
| Hackathon manager profile | <https://devpost.com/ari-waller> | 200 |
| `/discussions` | <https://relate.devpost.com/discussions> | 404. Use `/forum_topics`. |

## Organizer contact and community

| Channel | Link | Notes |
|---|---|---|
| Email | hackathons@neo4j.com | Behind Cloudflare email protection on the overview page ("Email the hackathon manager") |
| Neo4j Discord, hackathon channel | <https://discord.gg/4Ty7zjBAH> | From the organizer's forum post. Server "Neo4j", channel "hackathon-particpant-discussion" (sic), about 9,964 members. The invite expires 2026-12-12 17:04 UTC. This is the "Contest channel in the Neo4j Community Discord" that rules section 13 refers to. |
| Discord link in the Devpost header | <https://discord.com/invite/HP4BhW3hnp> | Works, but goes to Devpost's general server (channel "resources", about 72,433 members), not Neo4j's. |
| Devpost forum | <https://relate.devpost.com/forum_topics> | For contest questions |
| Relate issue tracker | <https://github.com/relatedb/relate/issues> | For Relate bugs (rules section 13). 29 open issues on 2026-11-17. |

## Get-started links from the overview and Resources tab

| Resource | URL | Status | Notes |
|---|---|---|---|
| Relate website | <https://relatedb.ai/> | 200 | Docs, cookbook, playground |
| Install guide | <https://relatedb.ai/docs/get-started/install/> | 200 | Markdown version at <https://relatedb.ai/docs/get-started/install.md> |
| Relate engine repo | <https://github.com/relatedb/relate> | 200 | Apache-2.0, 338 stars, created 2026-11-04, last push 2026-11-18, latest release v1.1.0 (2026-11-17) |
| Relate Ideas repo | <https://github.com/jexp/relate-ideas> | 200 | By Michael Hunger (judge). No license file. 9 stars, last push 2026-11-12. |
| GitHub topic page | <https://github.com/topics/relate> | 200 | GitHub search counted 42 repos with the topic on 2026-11-17 |
| NODES 2026 | <https://neo4j.com/nodes/?utm_source=website&utm_medium=community&utm_campaign=dev> | 200 | "NODES 2026 on November 12" |
| Neo4j | <https://neo4j.com> | 200 | Sponsor logo link |
| Intro video | <https://www.youtube.com/watch?v=rDe5rnqO7uM> | 200 | Embedded on the overview page |

## Links inside the rules and updates

| Link text | URL | Status | Notes |
|---|---|---|---|
| U.S. embargo or comprehensive sanctions | A `bing.com/ck/a?...` tracking URL | 200 | It's a Bing redirect wrapper. The real target is <https://help.devpost.com/article/144-what-are-the-standard-exceptions-for-global-eligibility> |
| Neo4j privacy policy | <https://neo4j.com/privacy-policy/> | 200 | Redirects to <https://neo4j.com/legal-terms/privacy-notice/> |
| Devpost terms of service | <https://info.devpost.com/terms> | 200 | Redirects to <https://info.devpost.com/legal/devpost/terms-of-service> |
| Public voting help | <https://help.devpost.com/article/82-voting-for-a-submission> | 200 | |
| Google privacy / terms (reCAPTCHA footer) | <https://policies.google.com/privacy>, <https://policies.google.com/terms> | 200 | Boilerplate |

## Referenced in the rules but not linked anywhere

| Item | Rules section | What I found |
|---|---|---|
| Neo4j brand guidelines "made available on the Contest page" | 8 | Not linked on any hackathon page. Ask the organizer before using the Relate logo or mascot. |
| Neo4j Code of Conduct | 10 | Not linked. |
| Relate issue tracker "linked from the Contest page" | 13 | Only the repo root is linked. Issues URL is above. |

## Relate install and package links

| Item | URL | Status | Notes |
|---|---|---|---|
| CLI install script (macOS, Linux, WSL) | <https://relatedb.ai/install.sh> | 200 | Verifies an SSHSIG signature and SHA256SUMS before installing |
| Windows installer script | <https://relatedb.ai/install.ps1> | 200 | Returned 404 on 2026-11-17, fixed by 2026-11-18. The `install.ps1` asset on the v1.1.0 GitHub release is a fallback (confirmed present). |
| GitHub releases | <https://github.com/relatedb/relate/releases/latest> | 200 | Redirects to v1.1.0 (2026-11-18) |
| Release metadata | <https://relatedb.ai/releases.json> | 200 | What `relate upgrade` reads |
| Python package `relate-db` | <https://pypi.org/project/relate-db/> | 200 | Version 1.1.0 (2026-11-18) |
| npm `@relate/relate` (Node 18+) | <https://www.npmjs.com/package/@relate/relate> | 403 to scripts, registry shows 1.1.0 | |
| npm `@relate/relate-wasm` (browser) | <https://www.npmjs.com/package/@relate/relate-wasm> | 403 to scripts, registry shows 1.1.0 | |
| Playground | <https://relatedb.ai/playground/> | 200 | Runs in the browser |

## Relate docs for agents

| Item | URL | Status | Notes |
|---|---|---|---|
| Site-level agent summary | <https://relatedb.ai/llms.txt> | 200 | |
| Docs index for agents | <https://relatedb.ai/docs/llms.txt> | 200 | |
| Agent skill | <https://relatedb.ai/skill.md> | 200 | |
| Skill discovery index | <https://relatedb.ai/.well-known/agent-skills/index.json> | 200 | |
| Docs as a graph (JSON) | <https://relatedb.ai/docs/graph.json> | 200 | |
| Docs as a graph (Cypher seed) | <https://relatedb.ai/docs/graph.cypher> | 200 | |
| Changelog feed | <https://relatedb.ai/docs/changelog.json> | 200 | |
| `llms-full.txt` | <https://relatedb.ai/llms-full.txt> | 404 | Not provided |
| Full docs map (159 pages, all 200) | | | [11-relate-docs-map.md](11-relate-docs-map.md) |

