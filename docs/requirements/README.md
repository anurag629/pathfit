# Relate by Neo4j Hackathon: requirements

Everything we know about the hackathon at <https://relate.devpost.com/>, collected on 2026-11-17 from every Devpost tab, every link on those tabs, the two linked GitHub repos, and the Relate docs site (all 159 pages checked).

The numbered files are structured notes. Verbatim snapshots of the source pages and a review of the other entries were kept locally and aren't published. If a numbered file and the live site disagree, the live site wins. If the overview page and the official rules disagree, the rules are the legal document.

## Key facts

| | |
|---|---|
| Deadline | **Fri Dec 11, 2026, 6:00 PM PST** (Sat Dec 12, 02:00 UTC) |
| Days left on 2026-11-17 | 24 |
| Build with | Relate, Neo4j's open source embedded graph database for AI agents |
| Theme | "Context, connected": show how connected data helps agents, apps or people use the relationships that matter |
| Team size | 1 to 4 |
| Prizes | Mac Studio M5 Max ($3,799), Mac mini M6 32GB ($1,499), Mac mini M6 16GB ($899). One per winning entry. |
| Judges | 8 Neo4j staff |
| Competition | 433 registered, 25 submitted so far |
| Contact | hackathons@neo4j.com, Neo4j Discord <https://discord.gg/4Ty7zjBAH> |

## The things that get an entry thrown out

1. Repo not public, or missing the GitHub topic `relate`.
2. No persistent Relate store (a directory or `.rl` file) that judges can inspect.
3. No real running Relate integration (prompts or AI-generated text only).
4. Project started before Nov 11, 2026 (rules say new projects only).
5. Missing the statement of Relate capabilities, third-party tools and AI tools used.
6. Video longer than 2 minutes or behind a login.
7. Late. There's no grace period.

The full checklist is in [04-submission-requirements.md](04-submission-requirements.md).

## Files

| File | What's in it |
|---|---|
| [01-hackathon-overview.md](01-hackathon-overview.md) | Challenge, what Relate is, prizes, judges, Devpost tab map |
| [02-timeline-and-deadlines.md](02-timeline-and-deadlines.md) | Every date in PST and UTC, plus suggested internal milestones |
| [03-eligibility-and-rules-summary.md](03-eligibility-and-rules-summary.md) | Plain-language summary of all 13 rules sections, prize terms, IP, conduct |
| [04-submission-requirements.md](04-submission-requirements.md) | Merged checklist from the overview, rules and forum. Organizer's README template. How to add the GitHub topic. Pre-submit test. |
| [05-judging-criteria.md](05-judging-criteria.md) | The judging criteria and points (the weighted scheme, confirmed on Nov 24) and what to optimize for |
| [06-links-and-resources.md](06-links-and-resources.md) | Every link with its checked status, Discord details, package versions |
| [07-updates-and-community.md](07-updates-and-community.md) | Organizer posts, public voting, which Discord to use, where to ask what |
| [09-discrepancies-and-open-questions.md](09-discrepancies-and-open-questions.md) | 21 conflicts and oddities, our working assumptions, questions to send the organizer |
| [10-relate-technical-primer.md](10-relate-technical-primer.md) | Install, storage modes, APIs, MCP/Bolt/HTTP, search, Neo4j interop, limits, reading list |
| [11-relate-docs-map.md](11-relate-docs-map.md) | All 159 relatedb.ai pages, grouped by section |
| [12-relate-ideas-catalog.md](12-relate-ideas-catalog.md) | The judge-curated ideas list, 17 categories |
| [templates/project-README.template.md](templates/project-README.template.md) | Our project README, organizer template plus judging-driven sections |
| [templates/devpost-submission.template.md](templates/devpost-submission.template.md) | Draft text for the Devpost form |

## Layout

```text
docs/requirements/
├── README.md                          this index
├── 01-hackathon-overview.md
├── 02-timeline-and-deadlines.md
├── 03-eligibility-and-rules-summary.md
├── 04-submission-requirements.md
├── 05-judging-criteria.md
├── 06-links-and-resources.md
├── 07-updates-and-community.md
├── 09-discrepancies-and-open-questions.md
├── 10-relate-technical-primer.md
├── 11-relate-docs-map.md
├── 12-relate-ideas-catalog.md
└── templates/
    ├── project-README.template.md
    └── devpost-submission.template.md
```

## Keeping this current

The organizer has already changed the requirements once (the `relate` topic became mandatory on Nov 13). Re-check these every few days and update the snapshot date at the top of each file you touch:

- Rules "Updated" line: <https://relate.devpost.com/rules>
- Updates tab: <https://relate.devpost.com/updates>
- Forum: <https://relate.devpost.com/forum_topics>
- Schedule: <https://relate.devpost.com/details/dates>
- Relate releases: <https://github.com/relatedb/relate/releases>

Pages not captured: Participants and My projects (both need a Devpost login), and the submission form's custom questions (visible only after joining).
