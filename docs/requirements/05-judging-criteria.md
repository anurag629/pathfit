# Judging criteria

Settled on 2026-11-24: the judges use the overview page's 100 points (Version A). The organizer answered our forum question, and section 5 of the rules was rewritten the same day to match ([plan/organizer-questions.md](../../plan/organizer-questions.md)). Version B is kept below only as the old text.

## Version A: overview page (weighted, 100 points)

Source: <https://relate.devpost.com/>, "Judging Criteria".

| Criterion | Points | Organizer's question |
|---|---|---|
| Relate and connected context | 30 | How effectively does the project use Relate's graph relationships to support its main use case? This includes how easily judges can use the submission's instructions, run it, and explore with Relate working as described. |
| Functionality and completeness | 25 | How much of the project's core use case works? |
| Usefulness | 20 | How clearly does the project address a real problem for an intended user? Who benefits, and does the project clearly show this? |
| Documentation and reproducibility | 15 | How clearly does the README explain the project and how to try it? |
| Creativity | 10 | How fresh is the project idea or its use of Relate? Higher scores go to an original idea or an inventive way to use Relate. |

Two of the organizer's sentences have typos ("use the submission of instructions", "Who benefits and the does the project clearly show this"). The wording in the table is my reading of what they meant.

## Version B: official rules section 5 before Nov 24 (withdrawn)

Source: <https://relate.devpost.com/rules>, section 5, as it read until Nov 24. "Judges will score each eligible entry on the following criteria, weighted equally. Neo4j's scoring is in its sole discretion."

| Criterion | Rules wording |
|---|---|
| Creativity | How original the idea and approach are. |
| Usefulness | How well the project solves a real problem. |
| Completeness | Whether it works end to end and can be run from the setup instructions. |
| Clarity | The quality of the written explanation, demo, and visual presentation. |
| Effective use of connected context | How well it uses the Product's graph, retrieval, and agent features. |

## How the two map onto each other

| Overview criterion (pts) | Closest rules criterion | Difference |
|---|---|---|
| Relate and connected context (30) | Effective use of connected context | Rules add "retrieval, and agent features". Overview adds ease of running. |
| Functionality and completeness (25) | Completeness | Rules add "can be run from the setup instructions". |
| Usefulness (20) | Usefulness | Same idea. |
| Documentation and reproducibility (15) | Clarity | Rules include the demo and visual presentation, not just the README. |
| Creativity (10) | Creativity | Overview weights it lowest. Rules give it a full fifth. |

Under the old rules, creativity was worth 20% of the score. Under the overview, 10%. That was the gap that mattered most, and it's closed: section 5 now gives the same five criteria and points as the overview, and adds that the 30-point criterion includes how easily judges can follow the instructions, run the project and explore it.

## What to optimize for

Written when both schemes were possible. The priorities hold under the confirmed weights.

| Priority | Why | Concrete moves |
|---|---|---|
| Relate must be the reason the project works | 30 pts in A, a full fifth in B | The core question the app answers should need a multi-hop traversal or path. Show the Cypher. Use more than one Relate feature where it fits naturally: vector or hybrid search plus traversal, MCP for an agent, WASM for a browser view, `pull` from Neo4j. |
| A judge can run it in minutes | Part of 3 criteria in A, 2 in B | One install line, one run command, a committed `.rl` store, pinned Relate version, no API keys needed for the basic path (or a cached/offline fallback). |
| The core use case works end to end | 25 pts in A | Cut scope rather than ship half-features. One complete path beats five partial ones. |
| A named user with a real problem | 20 pts in A | Say who the user is and what they do today without this. Use realistic data, not `Person {name:'Alice'}`. |
| README and video tell the same story | 15 pts in A, Clarity in B | Use the organizer's template headings. Video: problem, live run, the graph, the answer, in under 2 minutes. |
| Something nobody else did | 10 to 20% | Check the gallery (<https://relate.devpost.com/project-gallery>) before locking the idea. Provenance and "trace the path" tools are already crowded. |

## Tie-breaks and conflicts

- Ties are re-judged by the panel on the same criteria.
- Judges with a family, employment or business tie to a team recuse themselves from that entry.
- Entries Neo4j finds incomplete or ineligible are not scored at all. Missing the `relate` topic or the persistent store is the cheapest way to lose.
