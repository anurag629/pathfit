# Pathfit

Hiring matches you can argue with. Builders and companies talk to an agent instead of filling in forms, every fact they give lands in a Relate graph, and every match comes back as a route you can check: which skill, proven by which dated project, reached directly or through a skill that implies it, and what's one skill away.

![Two routes to the same job: Agnieszka reaches Apache Kafka through Kafka Connect, and Tomasz is one skill short of ClickHouse, drawn as a dashed line](docs/media/hero.png)

<a href="https://relatedb.ai/"><img src="docs/media/brand/relate-header.png" alt="Relate, the agent-native graph database" width="300"></a>

Built on [Relate](https://relatedb.ai/) for the [Relate by Neo4j Hackathon](https://relate.devpost.com/). Pathfit isn't affiliated with or endorsed by Neo4j. Demo video (1:46): <https://youtu.be/IBXasKvMu5Q>. The longer walkthrough (5:38, with chapters): <https://youtu.be/qpXKkm0I7kY>. The plan and its live status are in [plan/STATUS.md](plan/STATUS.md).

## Use case

Hiring for a technical role usually starts with a keyword filter or, lately, a similarity search over profiles. Both reward people who describe themselves the way the job ad does, and neither can say why someone fits.

- Who the user is: a hiring lead at a small company who needs, say, an analytics engineer with Kafka and ClickHouse. And on the other side, a builder who wants work that fits what they've actually done.
- What they do today without this: filter on listed skills and read profiles by hand, or trust a similarity score. A builder who runs Kafka Connect pipelines but never typed "Kafka" drops out of the filter. Someone whose summary reads like the ad rises to the top of the similarity list without the skills.
- The question this project answers that a table or a vector store can't: can this person do this job, and what proves it? Pathfit answers with one route per requirement. Each route runs from the builder through the skill that reaches the requirement (the skill itself, an alias, or a skill that implies it, up to two hops away) and ends at the dated project or role behind that skill. When no route reaches a must-have, Pathfit names the neighbouring skill the builder has instead. That's a near miss, and it never counts as a match.

An example from the committed data. For Fernquill Analytics' Senior Analytics Engineer (must-haves: Apache Kafka at level 2, ClickHouse at level 3), vector search alone puts Lena Hoffmann first, and Lena's profile has no ClickHouse. Pathfit ranks Lena 103rd of 316, and only 3 of the vector top 10 are in Pathfit's top 10. Agnieszka Wróbel never lists Kafka, but Agnieszka's Kafka Connect and Kafka Streams work reaches it through `IMPLIES`, so it's a match. Tomasz Ostrowiak has Apache Druid instead of ClickHouse: a near miss, one skill away.

Everything happens in a chat, with no form to fill. A hiring lead starts from one of their posts or pastes a job description into the hiring chat, which shows the brief it read and then searches. A builder asks the find-work chat for jobs by skill, city or level. The chat runs on your own model key. Without one, the Jobs page still lists every post on Pathfit, ranked for the builder you pick, with each must-have drawn as the line that reaches it.

Both sides also chat. A builder tells the builder lane about their work in plain words. The agent proposes one card of profile changes, and only what the builder confirms is written. Every fact it writes points at the tool execution that wrote it, which points back to the builder's sentence. A hiring lead describes a role in the hiring lane, and the agent writes the brief, ranks builders and explains any match down to the builder's own words.

![The ranked list for Fernquill's job, with Agnieszka's routes: Apache Kafka through Kafka Connect, ClickHouse directly, each with the roles and projects behind it](docs/media/results.png)

![Inês confirms one card in the builder chat, and her routes to Fernquill's role redraw: Partial at 40 becomes Match at 66, each new route marked as from her chat](docs/media/builder-chat.gif)

## How it uses Relate

- Mode: directory at runtime, and a single file committed to the repo.
- Why this mode: a directory store at runtime, so a read-only follower (`relate serve --read-only=live`) can run beside the single writer and follow its commits. A single `.rl` file committed, `data/pathfit.rl`, so judges get one file to inspect. At boot the server clones that file into its directory store with `relate clone` and never writes the committed file.
- What the graph models: builders, the dated roles and projects they used each skill in, companies and the jobs they posted with each job's required skills, a skill ontology (aliases, `IMPLIES`, `PART_OF`, `RELATED_TO`), real cities with points and time zones, and the agent's own sessions: every message, model response, tool call, tool execution and confirmation. Every node and relationship has a `src` that says where it came from.
- Relate version: 1.1.0, both the CLI and the `@relate/relate` Node.js binding. The installer checks the binary's SHA-256, and the release signature when `ssh-keygen` is available ([tools/relate/pin.json](tools/relate/pin.json)).
- Relate surfaces used:
  - Node.js: the embedded binding runs every read and write in the server, through one write queue ([packages/relate-kit](packages/relate-kit)).
  - CLI: `relate clone` at boot and when building the data, and read-only inspection of the committed file.
  - HTTP, Bolt and MCP: the `inspect` profile in [compose.yaml](compose.yaml) serves the live store read-only beside the app.
- Relate features used:
  - Traversal: quantified `IMPLIES` paths for routes, and `NEXT` chains through the agent's sessions.
  - Vector search: indexes on builders, jobs and skills, 384 dimensions, with seniority as a filter on builders and jobs.
  - Full-text: indexes on builders, jobs and skills.
  - Hybrid retrieval: candidates are recalled by the skill graph, the vector index and full text, and then every candidate is scored by traversal and evidence.
  - Geospatial: `point.distance` between cities, with a point index.
  - Transactions: a tool's facts and its execution status commit together, and each session entry is appended in one transaction.

Graph model:

```text
(:Builder)-[:HAS_SKILL {level, years, last_used}]->(:Skill)
(:Builder)-[:BUILT]->(:Project)-[:USES]->(:Skill)
(:Builder)-[:WORKED_AS]->(:Role)-[:AT]->(:Company)       (:Role)-[:USED]->(:Skill)
(:Builder)-[:LIVES_IN]->(:City)-[:IN]->(:Country)
(:Company)-[:POSTED]->(:Job)-[:REQUIRES {weight, must_have, min_level}]->(:Skill)
(:Job)-[:LOCATED_IN]->(:City)
(:Skill)-[:ALIAS_OF | IMPLIES | PART_OF | RELATED_TO]->(:Skill)

(:Session)-[:HEAD]->(:Entry)-[:NEXT]->(:Entry)-[:CALLED]->(:ToolCall)
  -[:EXECUTED_AS]->(:ToolExecution)-[:AWAITS]->(:Confirmation)

src on every fact: 'seed:v1' (generated), 'seed:personas' (written by hand),
                   'exec:<ToolExecution id>' (written by the chat)
```

The query at the heart of the project: every way Agnieszka reaches each must-have of Fernquill's job, and the dated project behind each route. `{0,2}` covers the skill itself (zero hops) and skills that imply it. The ranker runs the same shape for every candidate at once ([reach.cypher](packages/pathfit/src/match/queries/reach.cypher)), adds aliases and near misses, and scores the evidence.

```cypher
MATCH (:Job {id: 'h-j-analytics'})-[:REQUIRES {must_have: true}]->(req:Skill)
MATCH route = (b:Builder {id: 'h-agnieszka'})-[:HAS_SKILL]->(held:Skill)-[:IMPLIES]->{0,2}(req)
MATCH (b)-[:BUILT]->(p:Project)-[:USES]->(held)
RETURN req.name AS requirement, [n IN nodes(route)[1..] | n.name] AS route,
  p.title AS proof, p.from AS since
ORDER BY requirement, since, size(route);
```

| requirement    | route                                         | proof                            | since     |
|----------------|-----------------------------------------------|----------------------------------|-----------|
| "Apache Kafka" | ["Kafka Streams", "Apache Kafka"]             | "Clickstream enrichment"         | "2021-03" |
| "Apache Kafka" | ["Kafka Connect", "Apache Kafka"]             | "Change data capture from MySQL" | "2022-09" |
| "Apache Kafka" | ["Debezium", "Kafka Connect", "Apache Kafka"] | "Change data capture from MySQL" | "2022-09" |
| "ClickHouse"   | ["ClickHouse"]                                | "Clickstream enrichment"         | "2021-03" |
| "ClickHouse"   | ["ClickHouse"]                                | "Change data capture from MySQL" | "2022-09" |

More queries to paste, each with its result: [docs/queries.md](docs/queries.md). How the server, the agent engine and the store fit together: [docs/ARCHITECTURE.md](docs/ARCHITECTURE.md).

## Setup and run

Prerequisites:

- Docker: Docker Desktop on a Mac, or Docker Engine with Compose on Linux. The image takes about 800 MB.
- One model key, for the chat, where matching runs. An OpenAI key is the default (model `gpt-6-luna`). With no paid key, a free OpenRouter account works (model `nvidia/nemotron-3-ultra-550b-a55b:free`, rate limited), and so does a Gemini key on Google's free tier (`gemini-3.5-flash-lite`). The Jobs list, the explorer, the replay and the API work without a key.

Install and run:

```sh
git clone https://github.com/anurag629/pathfit.git
cd pathfit
cp .env.example .env
```

Open `.env` and fill in one key: `OPENAI_API_KEY`, `GEMINI_API_KEY` or `OPENROUTER_API_KEY`. Then:

```sh
docker compose up
```

The first run builds the image, which takes a few minutes. It downloads the pinned Relate binary and embedding model, checks both against their SHA-256 pins, and builds the web UI. The server then clones the committed graph into a Docker volume and listens on http://localhost:8787.

Reach a first result, Fernquill's job ranked by route, with each builder's routes:

```sh
curl "http://localhost:8787/api/jobs/h-j-analytics/matches?limit=3"
```

Or open http://localhost:8787 in a browser. Matching runs in the hiring chat. "Run this search in the hiring chat" on the start page ranks Fernquill's job, and the results card opens the full ranking: each builder's routes requirement by requirement, the "Near miss" filter, and "Vector search alone" beside "Ranked by route".

Without a key, these still work, each three clicks or fewer from the start page:

- Jobs: "Browse jobs" lists every post, ranked for the builder you pick. A post shows each must-have with the route that reaches it.
- A fact's source: "Explorer". It opens on Inês, and the panel follows a selected fact back to where it came from.
- The replay: "Replay" steps through the chat recorded for the demo, `data/demo-session.rl`, which is committed with the demo video.

Notes:

- The server uses the first key `.env` holds, in the order OpenAI, Gemini, OpenRouter, or the provider `PATHFIT_PROVIDER` names. Each provider has a default model (`gpt-6-luna`, `gemini-3.5-flash-lite`, `nvidia/nemotron-3-ultra-550b-a55b:free`), and the `*_MODEL` lines in `.env` pick another. Instead of `.env`, you can paste a key in the app's Settings. The key stays in the server's memory, and no key is committed to this repo.
- To use another port, run `PATHFIT_PORT=9000 docker compose up`. Every port binds to this machine only.
- To start over, `docker compose down -v` deletes the volume, and the next `up` clones the committed graph again.
- After pulling changes, run `docker compose up --build`. Compose tags the image `pathfit:local`, so a plain `up` keeps using an image it built before.
- To inspect the live graph, `docker compose --profile inspect up` also runs `relate serve` read-only beside the server: Relate's HTTP API on 7474, Bolt on 7687 (Neo4j Browser connects at bolt://localhost:7687) and MCP on 7475. The login is `pathfit` / `pathfit-local`, or set `PATHFIT_INSPECT_AUTH=user:password`.

### Without Docker

Node 24 and pnpm (through corepack), on macOS or Linux with glibc 2.39 or newer:

```sh
corepack enable
pnpm install
node tools/relate/install.mjs     # the pinned Relate CLI, into .bin/
node tools/models/fetch.mjs       # the pinned embedding model, into .models/
pnpm web:build                    # the web UI, into apps/web/dist
pnpm serve                        # clones data/pathfit.rl into .data/store, serves on 8787
```

`pnpm chat --lane builder --as h-ines` then talks to the builder lane from a terminal (with a key in `.env`). `pnpm serve:scripted` runs the same server with a scripted model and no key, on a throwaway copy of the store, and `pnpm web:e2e` walks the UI in Chromium against it. `pnpm web:live` walks the demo video's flow on a real model, against a server that already holds a key (see [apps/web/playwright.live.config.ts](apps/web/playwright.live.config.ts)). It calls the provider, so it never runs in CI.

## Where the data lives

Path to the persistent store in this repo: `data/pathfit.rl` (8.6 MB, one compact Relate store).

Inspect it without running the app:

```sh
curl -sSfL https://relatedb.ai/install.sh | bash
relate --read-only -d ./data/pathfit.rl "MATCH (n) RETURN labels(n)[0] AS label, count(*) AS n"
```

`--read-only` never changes the file. If you've cloned the repo and have Node, `node tools/relate/install.mjs` installs the exact pinned CLI into `.bin/` instead. With the app running, `docker compose exec pathfit relate --read-only -d data/pathfit.rl` opens the Relate shell inside the container with nothing installed. [docs/queries.md](docs/queries.md) has twelve queries to paste, each with the result it gives.

At runtime the server clones the committed file once into a directory store, in the Docker volume or `.data/store`, and writes only there. Chats and confirmed facts land in that store, never in the committed file. A job posted or a profile made in chat shows on the Jobs page, in the next search and in the pickers at once, and `docker compose down -v` goes back to the committed data.

The chats from the demo videos are committed too, as `data/demo-session.rl`: a clone of the store right after they were recorded, with the agent's sessions and the facts each chat wrote. The replay reads it read-only, and the last two queries in docs/queries.md run against it.

How to rebuild it from scratch, with the "Without Docker" setup above:

```sh
pnpm data:sources    # the pinned O*NET, GeoNames and university downloads, checked by SHA-256
pnpm data:build      # generates the graph from data/sources and writes data/pathfit.rl
pnpm data:check      # two builds match, the committed store is current and under 25 MB
```

## Data sources and licenses

| Dataset or asset | Source | License |
|---|---|---|
| O\*NET 31.0 Database, software skills of computer and mathematical occupations | [USDOL/ETA](https://www.onetcenter.org/database.html) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| GeoNames cities and country info | [GeoNames](https://www.geonames.org/) | [CC BY 4.0](https://creativecommons.org/licenses/by/4.0/) |
| Job Description Dataset (synthetic postings): role texts, responsibilities, benefit bundles and company names, reduced to [data/sources/job-roles.json](data/sources/job-roles.json) | [Kaggle, Ravender Singh Rana](https://www.kaggle.com/datasets/ravindrasinghrana/job-description-dataset) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) |
| university-domains-list: university names by country | [Hipo](https://github.com/Hipo/university-domains-list) | [MIT](https://github.com/Hipo/university-domains-list/blob/master/LICENSE.txt) |
| Skill ontology, [data/sources/skills.yaml](data/sources/skills.yaml) | written for Pathfit | MIT (this repo) |
| Hero personas, [data/sources/personas.yaml](data/sources/personas.yaml): invented people, companies and jobs | written for Pathfit | MIT (this repo) |
| Certification names: eight real vendor certifications and their issuers, in [tools/datagen/src/generate/index.ts](tools/datagen/src/generate/index.ts), named only to identify them | written for Pathfit | MIT (this repo); the names belong to their issuers |
| all-MiniLM-L6-v2, ONNX export by Xenova | [Hugging Face](https://huggingface.co/Xenova/all-MiniLM-L6-v2) | [Apache-2.0](https://www.apache.org/licenses/LICENSE-2.0) |
| Barlow Semi Condensed, Public Sans, IBM Plex Mono (through @fontsource 5.3.0) | [Fontsource](https://fontsource.org/) | [SIL OFL 1.1](https://openfontlicense.org/) |
| The Relate logo and mascot, unmodified, in [docs/media/brand](docs/media/brand/README.md) | [relatedb.ai](https://relatedb.ai/) and [github.com/relatedb/relate](https://github.com/relatedb/relate) | Trademarks of Neo4j, Inc., used as section 8 of the hackathon rules allows. Not covered by this repo's license |

This product includes information from the O\*NET 31.0 Database by the U.S. Department of Labor, Employment and Training Administration (USDOL/ETA). Used under the CC BY 4.0 license. O\*NET® is a trademark of USDOL/ETA. Pathfit has modified all or some of this information. USDOL/ETA has not approved, endorsed, or tested these modifications. City and country data from GeoNames, licensed under CC BY 4.0, filtered and reduced to the fields Pathfit uses.

No sensitive, regulated or production data is included, and nothing describes a real person. Every builder and every company that posts a job is fictional and generated from a fixed seed. Post texts are adapted from the CC0 dataset's synthetic role texts. Places, technologies and universities are real, and one earlier role in some careers is at a real large company from the CC0 company list, named only as a place someone worked. The data policy and every modification are in [data/sources/LICENSES.md](data/sources/LICENSES.md).

## Tools and AI used

| Kind | What | Used for |
|---|---|---|
| Relate capabilities | Relate 1.1.0: the Node.js binding, the CLI (`clone`, `--read-only`), `relate serve` (HTTP, Bolt, MCP, `--read-only=live`); Cypher with quantified paths, vector and full-text `SEARCH`, `point.distance`, `EXISTS` and `COUNT` subqueries, transactions | the store, matching, the agent's state, inspection |
| Third-party libraries and services | Hono 4.13.19, React 19.3.1, Vite 8.3.8, cytoscape.js 3.34.4, zod 4.6.7, the OpenAI SDK 7.57.0, transformers.js 4.3.2 (local embeddings), faker 10.6.0 and yaml 2.9.1 (data generator); Vitest 5.1.1, Playwright 1.64.1, Testing Library, Biome 2.6.8, TypeScript 7.0.2 | the server, the web UI, the provider calls, embeddings, the data, tests |
| AI tools and models (development) | Claude Code with Claude Opus 5.5; Claude Design | most of the code, tests and docs, under the author's direction; the design system and screens |
| AI models (runtime) | Your own key: OpenAI `gpt-6-luna` by default, Google `gemini-3.5-flash-lite`, or `nvidia/nemotron-3-ultra-550b-a55b:free` on OpenRouter. all-MiniLM-L6-v2, locally, for embeddings | the chat lanes' agent; recall by meaning |
| Video tools and models | Playwright (capture), HyperFrames 0.8.119 (HTML to video), Qwen3-TTS 12Hz 1.7B CustomVoice and faster-whisper small.en (word times), run on Google Colab through google-colab-cli 0.7.5, and macOS's Vision OCR for the frame check | the demo videos: footage of the running app and a generated narrator voice |

AI use in development: Pathfit was built by one person working with Claude Code (Claude Opus 5.5) as the main coding agent, from Nov 18, 2026. The author chose the idea, the data policy, the transit-map design direction and every trade-off recorded in [plan/DECISIONS.md](plan/DECISIONS.md), planned each part with the agent, and reviewed and approved its work step by step. Claude Code researched the hackathon rules and the Relate docs, ran the Relate and provider spikes, and wrote most of the code, tests, prompts and docs: the data generator and skill ontology, the Loom engine, the ranker, the server, the web UI, the Docker setup and CI. The design system and the screens were made in Claude Design and approved by the author before any UI code. The demo videos are footage of the running app, captured by Playwright and edited in HyperFrames by Claude Code, with a generated narrator voice (Qwen3-TTS, run on Google Colab). The author approved the script, the voice and the storyboard. Model choices came from each provider's price page and live probes with the author's keys. The day-by-day record of what AI did is in [plan/JOURNAL.md](plan/JOURNAL.md).

Reused code written before Nov 11, 2026: none. The first commit is dated Nov 18, 2026.

## Limitations and next steps

- Working hours aren't stored, so everyone is assumed to work 9 to 17 local time when time zone overlap is worked out. Asking for them in the builder chat is the next step.
- There are no salary expectations, so yearly budgets don't score. Hourly rates do.
- The skill leg of recall keeps the 300 best prescored candidates. A brief whose only must-have is very common (Python, say) cuts among near equals.
- A turn stopped mid-answer loses the text that was streaming, because Loom stores whole model responses only. "Pick it up" asks the model again.
- One server process writes to a store. That's by design, and the read-only follower is how anything else reads it live.

## License

[MIT](LICENSE), except the Relate logo and mascot in `docs/media/brand/`, which are trademarks of Neo4j, Inc. and are used unmodified to identify Relate.
