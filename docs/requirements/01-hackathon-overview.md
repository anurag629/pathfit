# Hackathon overview

Source: <https://relate.devpost.com/>, retrieved 2026-11-17.

## At a glance

| Field | Value |
|---|---|
| Name | Relate by Neo4j Hackathon |
| Tagline | An open source, embedded database for AI agents |
| Theme | "Context, connected" |
| Host platform | Devpost, challenge id `32024` |
| Sponsor | Neo4j, Inc., 400 Concar Dr, San Mateo, CA 94402, USA |
| Format | Online, public |
| Devpost tags | Databases, Machine Learning/AI, Productivity |
| Registered participants | 433 (header count on 2026-11-17) |
| Submissions visible in gallery | 25 (on 2026-11-17) |
| Prizes | 3 non-cash prizes, about $6,197 total retail value |
| Submission deadline | Friday, December 11, 2026, 6:00 PM PST (Saturday, December 12, 02:00 UTC) |
| Who can join | Above the legal age of majority in your country of residence. All countries and territories except Devpost's "standard exceptions" (sanctioned regions) |
| Organizer contact | hackathons@neo4j.com (the "Email the hackathon manager" link on the overview page) |
| Hackathon manager on Devpost | Ari Waller ("Ari Neo4j"), <https://devpost.com/ari-waller> |
| Intro video | "Relate by Neo4j Hackathon 2026. Build AI Agents on an Embedded Database", <https://www.youtube.com/watch?v=rDe5rnqO7uM> |
| Launch event | NODES 2026 (Neo4j's community conference, November 12, 2026), <https://neo4j.com/nodes/> |

## The challenge

The hackathon is a month-long online event for the launch of Relate at NODES 2026. The brief, in the organizer's words: build a project that shows how connected data helps agents, apps, or people find and use the relationships that matter, then share the code and documentation so others can learn from it and reuse it.

The overview page says a project "can be new or extend something you already have". The official rules say the opposite (new projects only, started on or after November 11). The rules are the legal document, so plan for a new project. Details in [09-discrepancies-and-open-questions.md](09-discrepancies-and-open-questions.md).

Participation notes from the overview page:

- You can hack alone or with teammates. Prizes are awarded per winning entry, not per team member.
- The overview says Neo4j employees may participate but can't win. The rules say they can't enter at all.

## What Relate is (as the organizer describes it)

Relate is an open source (Apache-2.0) embedded graph database for AI agents and the engineers who build them. It runs as a library inside your application, so there is no signup and no server to deploy. You can use it from the command line, as a library (the overview names Rust and Python; the repo also ships Node.js, browser WASM, Java, Go, Swift and C bindings), or in a browser tab through WebAssembly. One command installs a skill into the coding agents you already use. It connects back to the Neo4j ecosystem through Cypher, Bolt, HTTP and MCP.

The selling points listed on the page:

| Claim | What it means in practice |
|---|---|
| Install and go | `relate skill install` adds Relate to your coding agent with one command. No server. |
| Query the graph in process | Traversals and vector search run without network calls. |
| Agent-ready results | JSON output with row limits, and errors that explain how to fix them. |
| Share graph state safely | Transactions let several agents update one graph without clobbering each other. |
| Keep it lightweight | One graph per file, memory limits, delete it when done. |
| Build locally, connect when needed | Pull a subgraph from Neo4j and query it with Cypher through MCP, Bolt or HTTP. |
| Explore in the browser | The WebAssembly build gives interactive graph views with nothing to install. |

The technical detail behind these claims is in [10-relate-technical-primer.md](10-relate-technical-primer.md).

## Get started links (from the overview and the Resources tab)

| Resource | URL |
|---|---|
| Website | <https://relatedb.ai/> |
| Quickstart and installation | <https://relatedb.ai/docs/get-started/install/> |
| GitHub (engine source) | <https://github.com/relatedb/relate> |
| Relate Ideas (curated idea vault) | <https://github.com/jexp/relate-ideas> |

The overview adds: "Your idea doesn't have to fit a category." See [12-relate-ideas-catalog.md](12-relate-ideas-catalog.md) for the idea list.

## Prizes

| Place | Winners | Prize | Listed value (USD) |
|---|---|---|---|
| First | 1 entry | Mac Studio (M5 Max, 64GB / 1TB) | $3,799 |
| Second | 1 entry | Mac mini (M6, 32GB / 512GB) | $1,499 |
| Third | 1 entry | Mac mini (M6, 16GB / 256GB) | $899 |

Total is $6,197, which matches the rules. Each prize is one physical item per winning entry, so a team gets one machine and has to name one recipient. The recipient pays any taxes, import duties and customs fees. Full prize terms are in [03-eligibility-and-rules-summary.md](03-eligibility-and-rules-summary.md).

A Devpost update announced public voting for a "Popular Choice award", but no such prize appears on the prize list or in the rules. See the discrepancies doc.

## Judges

All eight judges are Neo4j staff.

| Judge | Title on Devpost |
|---|---|
| Michael Hunger | VP Product Innovation at Neo4j |
| Andreas ("ABK") Kollegger | Director, Developer Advocacy at Neo4j |
| William Lyon | Senior Product Manager, AI Innovation at Neo4j |
| Oskar Hane | Senior Software Engineer at Neo4j |
| Yaru Lin | Lead Product Manager @ Neo4j |
| Kate Smith | Developer Marketing Manager, AI Capabilities at Neo4j |
| Jennifer Reif | Senior Developer Advocate at Neo4j |
| Stephen Chin | VP, Developer Relations, at Neo4j |

Michael Hunger is also the author of the Relate Ideas repo (`jexp` on GitHub). That repo is a decent signal of what the judging panel finds interesting.

## Devpost page structure

These are the tabs on the hackathon site and what each one held on 2026-11-17.

| Tab | URL | Contents |
|---|---|---|
| Overview | <https://relate.devpost.com/> | Challenge, requirements, checklist, README template, prizes, judges, weighted judging criteria |
| My projects | <https://devpost.com/submit-to/32024-relate-by-neo4j-hackathon/manage/submissions> | Your own submission (login required) |
| Participants (433) | <https://relate.devpost.com/participants> | Login required |
| Resources | <https://relate.devpost.com/resources> | The same four get-started links as the overview |
| Rules | <https://relate.devpost.com/rules> | Official rules, 13 sections, last updated Nov 13, 2026 |
| Project gallery | <https://relate.devpost.com/project-gallery> | 25 submissions across 2 pages |
| Updates | <https://relate.devpost.com/updates> | 1 update: "Public voting is now open" |
| Discussions | <https://relate.devpost.com/forum_topics> | 2 organizer posts, no comments |
| Schedule | <https://relate.devpost.com/details/dates> | Submission, voting, judging and announcement windows |
| Discord (header link) | <https://discord.com/invite/HP4BhW3hnp> | Devpost's general server, not the Neo4j one. Use the invite in the forum post instead. |

`https://relate.devpost.com/discussions` returns 404. The real discussions URL is `/forum_topics`.
