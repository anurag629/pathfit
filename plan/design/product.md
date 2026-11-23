# Pathfit product: design notes

Seed notes, 2026-11-18. The plan sessions for P04, P06, P07 and P08 refine these into `graph-schema.md`, [lanes-and-tools.md](lanes-and-tools.md) and [matching.md](matching.md).

## The problem

Hiring tools treat skills as a flat list of strings and match by keyword or by text embedding. Both get the same things wrong:

- "React" and "React Native" look close; "Next.js" and "React" look unrelated. Neither is true for hiring.
- A search for ClickHouse returns people who know Postgres, because the embeddings for "analytical SQL database" sit near each other.
- A job's tech list has no priority, so a must-have skill and a nice-to-have count the same, and "missing a must-have" can't be detected.
- Seniority gets guessed from a years bucket or from words in a title.
- Location and time zone are free text, so "can this person overlap 4 hours with our team" isn't answerable.
- Nobody can say why a candidate ranked where they did, so nobody trusts the ranking.

Pathfit fixes these by putting the skills, the evidence for them and the places into a graph, and by returning the path behind every match.

## Who uses it

- A builder (a developer or freelancer) who wants work and doesn't want to fill in a profile form.
- A hiring company that wants a shortlist it can trust and explain.
- The judge, who has a few minutes, probably no API key, and wants to see the graph do something.

## Lanes

A lane is a kind of chat with its own prompt and its own toolset. A tool called from the wrong lane is refused, and an unknown lane is an error, never a fallback to some default toolset.

| Lane | For | Tier |
|---|---|---|
| Builder profile | The builder describes themselves, or pastes a resume, and the agent proposes profile changes | Must |
| Hiring | A company describes a role; the agent turns it into a job post and a search brief, then shows explained matches | Must |
| Find work | A builder asks what jobs fit; the agent runs the reverse match and can apply on their behalf | Should |
| Messages | A company and a builder exchange messages about a job | Could |

## Tools

| Tool | Lane | Writes? | What it does |
|---|---|---|---|
| `read_profile` | builder, find work | no | The builder's current profile with the source of each fact |
| `propose_profile_changes` | builder | yes, confirmed | All profile facts from this turn in one batch: skills with level and years, projects, roles, education, credentials, languages, preferences |
| `import_text` | builder | yes, confirmed | A pasted resume or bio becomes one `propose_profile_changes` batch |
| `propose_job` | hiring | yes, confirmed | A job post from the conversation: title, description, requirements with weight and must-have, location, time zone, engagement, budget |
| `update_brief` | hiring | no confirmation | Edits the search brief; the next search shows the effect, which is confirmation enough |
| `search_candidates` | hiring | no | Runs the ranker; returns a result handle and a short summary, and sends a results card to the UI |
| `explain_candidate` | hiring | no | The full evidence for one result: paths, near misses, time zone and distance |
| `find_jobs` | find work | no | The reverse match for the current builder |
| `apply_to_job` | find work | yes, confirmed | Applies, freezing the fit (score, matched and missing skills) at that moment |

Search results are stored as nodes and addressed by run id and rank, so the model only needs a short handle in its context. The details are re-read when needed.

## Confirmation

One card per turn. The card lists every change in the batch. Confirm applies exactly the stored payload; Reject discards it. The model never re-sends the data to confirm (see [engine.md](engine.md)).

## Profile depth

The more detail a profile has, the better filtering and ranking get, so the builder lane asks for all of it, in conversation, a few questions at a time.

| Entity | In the graph | Fields |
|---|---|---|
| Builder | `(:Builder)` | name, headline, bio, years of experience (derived), seniority (derived), availability, weekly hours, notice period, work modes, engagement types, rate and currency, open to relocation, work authorization, links |
| Skill claim | `(:Builder)-[:HAS_SKILL {level, years, last_used}]->(:Skill)` | level, years, last used |
| Project | `(:Builder)-[:BUILT {role, from, to}]->(:Project)-[:USES]->(:Skill)` | title, description, role, dates, links |
| Role | `(:Builder)-[:WORKED_AS]->(:Role {title, type, from, to})-[:AT]->(:Company)` and `(:Role)-[:USED]->(:Skill)` | title, employment type, dates, what was used |
| Company | `(:Company)-[:IN_INDUSTRY]->(:Industry)`, `(:Company)-[:BASED_IN]->(:City)` | name, size, industry |
| Education | `(:Builder)-[:STUDIED {degree, field, from, to}]->(:School)` | degree, field, dates |
| Credential | `(:Builder)-[:HOLDS]->(:Credential)-[:ISSUED_BY]->(:Issuer)` | kind, title, dates |
| Language | `(:Builder)-[:SPEAKS {fluency}]->(:Language)` | fluency |
| Place | `(:Builder)-[:LIVES_IN]->(:City {location: point, tz})-[:IN]->(:Country)` | city, country, time zone |
| Skill graph | `(:Skill)-[:ALIAS_OF / IMPLIES / PART_OF / RELATED_TO {weight}]->(:Skill)`, `(:Skill)-[:IN_CATEGORY]->(:Category)` | curated plus weighted from O*NET co-occurrence |
| Job | `(:Company)-[:POSTED]->(:Job)-[:REQUIRES {weight, must_have, min_level}]->(:Skill)`, `(:Job)-[:LOCATED_IN]->(:City)` | title, description, engagement, budget, remote policy, time zone window, seniority |

Every fact also carries where it came from: a `:Source` node for generated seed data, or the tool execution that wrote it (see provenance below).

## Matching

The ranker is deterministic and has no language model in it. It returns evidence with every score, so the explanation is the score, not a story written afterwards.

1. Brief: summary, requirements (weight, must-have), experience range, seniority, domains, location, time zone window, remote only, engagement, rate range, deal-breakers. Collected over the hiring conversation and editable in the structured search form.
2. Recall: candidates reached by skill-anchored traversal, plus vector search over profile text, plus full-text search, merged.
3. Skill evidence, strongest first: has the exact skill; has an alias; has a skill that implies it (up to two hops); has a related skill. The last one is a near miss, not a match.
4. Experience and seniority from dated evidence: projects and roles with dates, not a self-reported bucket.
5. Domain from roles at companies in the brief's industries.
6. Place: hours of time zone overlap with the job's window, and distance when the job isn't remote.
7. Score and label. A missing must-have caps the label; overqualified and underqualified are labelled, not hidden.
8. Near-miss suggestions: "No Kafka, but RabbitMQ in two shipped projects. One skill away."
9. Reverse match runs the same scoring from one builder to many jobs.

When a builder applies, the fit at that moment is copied onto the application, so later profile or job edits don't rewrite what the company saw.

## Provenance

Every write made by a tool links back to the tool execution, and the execution links back through its model response to the user message that prompted it. One query answers "where did we get that this builder knows Kafka?" with the exact sentence. Seed data points to a `:Source` node that names the generator and the dataset.

## UI surfaces

| Surface | Needs a key? | Shows |
|---|---|---|
| Jobs list and posts | no | Every post, ranked for the builder you pick, with the route to each must-have |
| Results | no, but a chat opens it | The full ranking a hiring chat's card links to, with labels and the vector comparison. There is no search form (D-059). |
| Path ribbon | no | For one result: requirement, skill, evidence, with near misses dashed |
| Graph explorer | no | The neighbourhood of any node, with toggles for domain facts, provenance and the agent's session |
| Replay | no | The recorded demo session from `data/demo-session.rl`, turn by turn, with the facts each turn wrote |
| Chat lanes | yes | Builder profile, hiring, find work |

## Open questions for the plan sessions

1. How many skills does the curated ontology need before the near misses look convincing? (P04) Answered: about 420 skills, with at least 90% of the skills a job can require linked to a near miss. v1 has 426 and 90.3%, and a test holds the line.
2. Score formula: weights per dimension, and how a near miss counts. Decide with golden tests, not by guessing. (P07) Answered in [matching.md](matching.md): skills 60%, experience 15%, place 15%, domain 5%, logistics 5%. A near miss earns 0.4 times its RELATED_TO weight and never counts as met. The golden tests passed with these starting weights.
3. Time zone overlap: model a job's working window as hours in its own zone, and compute overlap with the builder's typical hours. (P07) Answered: a builder's day is 9 to 17 local, offsets come from the data's as-of month, and the overlap also checks across midnight UTC (D-038).
4. How the hiring lane turns a role conversation into both a job post and a brief without asking the same questions twice. (P06) Answered in [lanes-and-tools.md](lanes-and-tools.md): one draft brief per hiring session collects everything; search and the job post both read it (D-041).
