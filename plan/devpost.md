# Devpost submission draft

The text for the Devpost form (P10.T06), from [docs/requirements/templates/devpost-submission.template.md](../docs/requirements/templates/devpost-submission.template.md). Items marked (rules) are in official rules section 4, and (overview) is the overview page's checklist. It says the same as the README, and the README is the source when they differ.

Still open:

- [x] The video link (P11.T07) and the gallery images (P11.T08), 2026-12-10.
- [x] The author's wording approval of "AI tools used during development" (P10.T04), 2026-11-22.
- [x] Any custom questions on the form: four questions and one confirmation, on the form's "Additional info" step. They and the answers given are under "Additional info" below, 2026-12-10.
- [x] The author's Devpost username in the team table.

## Project name (rules)

Pathfit

## Elevator pitch

Hiring matches you can check. Builders and companies chat with an agent, every fact lands in a Relate graph, and each match is a route from requirement to skill to the dated project behind it.

## About the project

### Where to look, by judging criterion

In the order of the points (D-062). Every path is in the repo.

- Relate and connected context (30): the README's "How it uses Relate", then any query in `docs/queries.md`, pasted into `relate --read-only -d data/pathfit.rl`. `docker compose --profile inspect up` serves the live graph read-only over HTTP, Bolt and MCP. In the app, the explorer's session layer shows the agent's own turns, tool calls and writes in the same graph.
- Functionality and completeness (25): with a key, "Run this search in the hiring chat" on the start page ranks Fernquill's job, and "Why is Inês Duarte a match?" explains it down to Inês's own sentence. The builder and find-work chats are one click away. With no key, the Jobs page, the explorer and the replay.
- Usefulness (20): the README's "Use case", and the "Vector search alone" toggle on Fernquill's ranking, where Lena drops from 1st to 103rd.
- Documentation and reproducibility (15): the README's "Setup and run" and "Without Docker". From a fresh clone, `docker compose up` reached the first match in 298 s in our clean-machine test.
- Creativity (10): the agent's sessions live in the graph it writes to, so the explorer follows any fact a chat wrote back to the sentence behind it. A near miss is drawn as a dashed line and never counts as a match.

### Inspiration

Ask a vector index for a ClickHouse engineer and it returns people who sound like the job ad. In our data, the top hit for an analytics role has no ClickHouse at all. Her summary just reads like the ad. Keyword filters fail the other way: someone who has run Kafka Connect pipelines for years but never typed "Kafka" drops out. Both answer "who looks similar?". A hiring lead needs a different answer: can this person do the job, and what proves it? That's a path question, so we built the matching on a graph.

### What it does (rules: what it does and why it's useful)

- With your own key (OpenAI, Gemini or OpenRouter), three chat lanes, and no form to fill anywhere. In the hiring lane, a hiring lead starts from a posted job or pastes a job description, and the agent writes the brief, ranks builders and explains any match down to the builder's own sentence. Each match is drawn as one route per requirement. A route goes from the builder through a skill (the skill itself, an alias, or a skill that implies it within two hops) to the dated project or role behind it. A near miss, where a builder has a neighbouring skill but not the one asked for, is drawn as a dashed line and never counts as a match. A toggle shows what vector search alone would have ranked. In the builder lane, a builder describes their work in plain words, and the agent proposes one card of profile changes. Only what the builder confirms is written. In the find-work lane, a builder sees the jobs that fit, the ones one skill away, and the skill that would open the most doors.
- With no key, the Jobs page lists every post, ranked for the builder you pick, with the route that reaches each must-have.
- An explorer shows any node's neighbourhood with three layers: the domain, provenance and the agent's session. A replay steps through a recorded chat with the facts each step wrote.

It helps a hiring lead stop guessing from similarity scores and see the evidence instead. It helps a builder whose experience doesn't match an ad's wording get found for what they've done.

### The use case and what connects to what (overview)

- Builders `HAS_SKILL` skills, with a level worked out from the dates of the roles and projects where they used each skill (`BUILT`/`USES`, `WORKED_AS`/`USED`).
- Companies `POSTED` jobs that `REQUIRES` skills, each with a weight, a minimum level and a must-have flag.
- Skills connect through `ALIAS_OF`, `IMPLIES` (Kafka Connect implies Kafka), `PART_OF` and `RELATED_TO` (RabbitMQ is related to Kafka, which makes it a near miss).
- Builders and jobs are placed in real cities, each with a point and a time zone.
- The agent's sessions are in the same graph: Session, Entry, ToolCall, ToolExecution and Confirmation. Every fact carries a `src`, and a chat-written fact's `src` names the tool execution that wrote it, which leads back to the user's message.

The question only the graph answers: for each must-have, which route reaches it from this builder, and what dated work backs that route? In the committed data, vector search ranks Lena first for Fernquill's analytics role. Pathfit ranks her 103rd of 316, because no route of hers reaches ClickHouse. Only 3 of the vector top 10 are in Pathfit's top 10.

### How we built it

- Relate mode: directory at runtime, and a single file committed (overview). A directory store at runtime, so a read-only follower (`relate serve --read-only=live`) can run beside the single writer. A single `.rl` file committed (`data/pathfit.rl`, 8.5 MB), so judges get one file to inspect. The server clones it into its directory store at first boot and never writes it.
- Relate version: 1.1.0, pinned, with the SHA-256 checked.
- Relate capabilities used (rules): the Node.js binding for every read and write; the CLI for `clone` and read-only inspection; `relate serve` for HTTP, Bolt and MCP as a read-only follower. In Cypher: quantified `IMPLIES` paths (`{1,2}`, `{0,2}`), vector `SEARCH` on builders, jobs and skills, full-text `SEARCH`, `point.distance` with a point index, `EXISTS` and `COUNT` subqueries, and transactions (one write queue, with a tool's facts and its execution status committed together).
- Third-party tools, libraries and datasets used (rules):
  - Code: Hono, React, Vite, cytoscape.js, zod, the OpenAI SDK (one transport for OpenAI, Gemini and OpenRouter), transformers.js with all-MiniLM-L6-v2 for local embeddings, faker for fictional names, Vitest, Playwright, Biome and TypeScript.
  - Data: the O\*NET 31.0 Database (CC BY 4.0) for which technologies go together, and GeoNames (CC BY 4.0) for cities.
  - Fonts: Barlow Semi Condensed, Public Sans and IBM Plex Mono (OFL 1.1).
  - Every person, company and job is fictional.
- AI tools used during development, and for what (rules: describe any significant AI use): Pathfit was built by one person working with Claude Code (Claude Opus 5.5) as the main coding agent. The author chose the idea, the data policy, the design direction and every trade-off, planned each part with the agent, and reviewed and approved its work step by step. Claude Code researched the rules and the Relate docs, ran the Relate and provider spikes, and wrote most of the code, tests, prompts and docs. The design system and screens were made in Claude Design and approved before any UI code. The demo videos are footage of the running app, captured by Playwright and edited in HyperFrames by Claude Code, with a generated narrator voice (Qwen3-TTS, run on Google Colab). The author approved the script, the voice and the storyboard. The day-by-day record is in `plan/JOURNAL.md` in the repo.
- Code reused from before Nov 11, 2026 (rules: disclose): none. The first commit is dated Nov 18, 2026.

### Challenges we ran into

- Where a Cypher query starts decides its speed. On this data, the same question ran 10 to 100 times faster when it started from the selective side (a skill, an index, an industry) and narrowed builders by id. One pattern comprehension took 4 seconds, and the same lookup as two plain reads took 5 ms.
- Relate stores a vector property at about 17 bytes per dimension. Rounding embeddings to 4 decimals cut their size by 3.5 times, and the committed store is 8.5 MB.
- Models misread labels. Asked about a builder one level short on a skill, models called that a near miss. The hiring tools now say what each label means right next to it, and the lane prompts define the labels.
- Gemini refuses the next turn without the thought signatures from its last response, so the agent engine stores opaque provider data on each entry and sends it back only to the provider that produced it.
- Relate's Linux builds need glibc 2.39, so the Docker image is based on Debian trixie.

### Accomplishments we're proud of

- Every match can be checked: each route is a path in the graph, and [docs/queries.md](../docs/queries.md) has queries a judge can paste to see the same paths, each one checked in CI.
- The agent engine keeps its whole state in the same graph. A server restart mid-chat settles from what's stored, and any chat-written fact leads back to the sentence that produced it.
- One `docker compose up`, the Jobs page, explorer and replay with no key, and the graph is one file you can open with the Relate CLI.

### What we learned

- With a graph, the query plan is the design. Starting from the few nodes that matter beats filtering the many.
- An agent behaves better when its tools return plain sentences that say what each value means.
- Keeping the agent's memory as graph data made provenance free: "where did this fact come from?" is a traversal.

### What's next

- Ask builders for their working hours in the chat, instead of assuming 9 to 17 local.
- Let builders state salary expectations, so yearly budgets can score.

## Built with

relate, cypher, typescript, node.js, hono, react, vite, cytoscape.js, openai, gemini, openrouter, transformers.js, docker, playwright, vitest

## Try it out (rules)

- GitHub repo (public from Dec 9, topics `relate`, `relate-neo4j-hackathon`, `relatedb`): https://github.com/anurag629/pathfit
- Live demo: none. It runs locally with `docker compose up`.
- The chat, where matching runs, needs the judge's own model key in `.env` (copied from `.env.example`) or pasted in Settings: OpenAI (`gpt-6-luna`, the default), or at no cost OpenRouter (`nvidia/nemotron-3-ultra-550b-a55b:free`) or Gemini's free tier (`gemini-3.5-flash-lite`). The Jobs list, the explorer, the replay and the API work without one.

## Video demo link (rules, overview)

- Unlisted YouTube, 2:00 or shorter, no login needed: <https://www.youtube.com/watch?v=IBXasKvMu5Q> (1:46).
- The longer walkthrough, linked at the top of the description: <https://youtu.be/qpXKkm0I7kY> (5:38, with chapters).

## Image gallery

Picked (P11.T08), in this order, with these captions. They are the README's images, so the gallery and the repo show the same thing.

1. [docs/media/hero.png](../docs/media/hero.png): "Every match is a route you can check. Agnieszka reaches Apache Kafka through Kafka Connect; Tomasz is one skill short of ClickHouse."
2. [docs/media/results.png](../docs/media/results.png): "Fernquill's job, ranked from the graph, with the roles and projects behind each of Agnieszka's routes."
3. [docs/media/builder-chat.gif](../docs/media/builder-chat.gif): "Inês confirms one card in the builder chat, and her routes redraw: Partial 40 becomes Match 66."
4. [docs/media/explorer.png](../docs/media/explorer.png): "The explorer on Inês: the chat session sits in the same graph, and each new fact links back to the sentence it came from."

The architecture diagram stays out of the gallery. It is Mermaid, and an image of it would need a renderer download or an outside service while the repo is private (D-058). The description links [docs/ARCHITECTURE.md](../docs/ARCHITECTURE.md), where GitHub draws it.

The images were captured on Nov 24 (hero, explorer), Nov 28 (results) and Nov 20 (the GIF, which crops out the nav, so the D-059 redesign doesn't show in it). P11.T11 runs the README capture again after the re-render and replaces any image that changed. On Dec 10, check the form's file size and shape limits before uploading.

## Additional info (the form's own questions, for judges and organizers)

- Public GitHub repo URL: https://github.com/anurag629/pathfit
- Which Relate mode does your project use? (one choice, shown in the project gallery): Directory. The form allows one mode and asks how the project runs Relate. The README's "Mode" line says directory at runtime and a single file committed, and the answer below says both.
- Path to the persistent store in your repo: `data/pathfit.rl`
- Why did you choose this mode? "A directory store at runtime, so a read-only follower (relate serve --read-only=live) can run beside the single writer and follow its commits. The graph is committed as one compact file, data/pathfit.rl, which the server clones into its directory store at boot and never writes, so judges get one file to inspect with relate --read-only -d data/pathfit.rl."
- "I confirm my repo is public and Relate is running in my code." Ticked.

## Team members (rules: one submitter lists the others)

| Name | Devpost username | Role |
|---|---|---|
| Anurag Verma | [anurag629](https://devpost.com/anurag629) | everything, with the AI tools listed above |

Solo entry.

## Before pressing submit

- [x] Repo is public and has topics `relate`, `relate-neo4j-hackathon`, `relatedb`
- [x] README follows the organizer template and names the Relate mode
- [x] Persistent store committed and its path is in the README
- [x] Video plays with no login (YouTube's oEmbed answers 200 logged out, for both videos)
- [x] Every (rules) item above is filled in
- [x] Submitted on Thu Dec 10, 2026, at about 08:50 PST, before the Fri Dec 11, 6:00 PM PST deadline. The author pressed Submit; Devpost lists the project as submitted to the hackathon.
