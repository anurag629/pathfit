# Relate technical primer

What we need to know about Relate to meet the hackathon requirements. Distilled from the Relate README, <https://relatedb.ai/llms.txt>, and the docs pages linked below. Checked 2026-11-17 against release 1.0.2. Versions updated 2026-11-18 for 1.1.0.

## What it is

Relate is an embedded, in-memory property graph database written in Rust. You query it with Cypher (openCypher plus Cypher 25 features like quantified path patterns, path selectors and `GROUP BY`). It runs inside your process as a library or as a single CLI binary, so there's no server to operate. Persistence is an fsync'd write-ahead log plus a snapshot, stored either as a directory or as a single `.rl` file. It also does vector search, full-text search, hybrid retrieval and geospatial queries, and it can serve Bolt, HTTP and MCP from one process when you want a socket. License: Apache-2.0. Repo: <https://github.com/relatedb/relate>.

The shape matters for project choice. The whole graph lives in memory while open, one process writes a store at a time, and there's no clustering. Projects that need a graph bigger than RAM or many concurrent writers are a bad fit.

## Versions (2026-11-17)

| Artifact | Version |
|---|---|
| GitHub release | v1.1.0 (2026-11-17) |
| PyPI `relate-db` | 1.1.0 |
| npm `@relate/relate` | 1.1.0 |
| npm `@relate/relate-wasm` | 1.1.0 |
| Most docs pages | "Verified against relate 1.0.1" |

The rules warn that some features are experimental. Our policy is to build on the latest release, read each release's notes before upgrading, and pin the exact version in the lockfile and README at submission time. 1.1.0 (Nov 17) serves equality `MATCH`/`MERGE` lookups without a declared index, makes shortest-path queries much faster, and adds `relate feedback` for reporting problems from an agent session. Release notes: <https://github.com/relatedb/relate/releases>.

## Install

| Target | Command |
|---|---|
| CLI, macOS and Linux | `curl -sSfL https://relatedb.ai/install.sh \| bash` (installs to `$HOME/.local/bin`, checks the SSHSIG signature and SHA256SUMS). It always installs the latest release and can't pin a version; our pinned installer is `tools/relate/install.mjs`. |
| CLI, Windows | PowerShell block on the install page's Windows tab. The `install.ps1` URL in the README returned 404 on 2026-11-17 and works as of 2026-11-18. |
| Python | `pip install relate-db`, then `import relate` |
| Node.js 18+ | `npm install @relate/relate` |
| Browser (WASM) | `npm install @relate/relate-wasm` |
| Rust | `cargo add --git https://github.com/relatedb/relate relate` |
| Java 17+ | `ai.relatedb:relate` jar from the releases page (Maven Central not live yet) |
| Go | `github.com/relatedb/relate/clients/go` (cgo against `librelate_ffi`) |
| Swift | SwiftPM package from the repo (iOS 16+, macOS 13+) |
| Agent skill | `relate skill install` (or `--agent claude-code` for one agent) |
| Update | `relate upgrade`, or `relate upgrade --check` to only compare |

Install guide: <https://relatedb.ai/docs/get-started/install/>.

## Storage modes and which to pick

The README template makes us name our mode and justify it, and the overview requires a persistent store judges can inspect. The `--database` (`-d`) path picks the mode.

| | In memory | Single file (`.rl`) | Directory store |
|---|---|---|---|
| How to open | `:memory:` (the default) | a path ending in `.rl` | any other path |
| Survives the process | No | Yes | Yes |
| On disk | Nothing | One file holding WAL, snapshot and catalog | A folder with snapshot files and a WAL folder |
| Snapshot codec | n/a | built in | Parquet (default) or JSON (`--snapshot-format json`, empty store only) |
| Reader beside a writer | No | No (`--read-only` refused while a writer holds it) | Yes, with `--read-only`, or `--read-only=live` to tail the WAL |
| Diffable in git | No | No | Yes with the JSON codec (`graph.json` is text) |
| Size | None | Grows to its peak and reuses space. `relate clone` writes a compact copy. | Snapshot plus WAL since the last checkpoint |

There's also a markdown vault codec (`--snapshot-format markdown`), where a folder of notes is the store: one `Label/name.md` per node, frontmatter as properties, `[[wikilinks]]` as relationships. The judge-authored ideas repo is itself stored this way.

What fits the hackathon:

- A committed `.rl` file is the simplest thing for a judge to open: `relate --read-only -d ./data/graph.rl "MATCH (n) RETURN labels(n), count(*)"`. Run `relate clone` to compact it before committing.
- A directory store with the JSON codec lets judges read the graph on GitHub and lets us diff it between commits. Better if "inspectable" matters more than a single download.
- In memory is fine for scratch work and tests, but on its own it fails the persistent-store requirement.
- Don't mix Parquet shards and `graph.json` in one directory.

Durability modes (`--durability-mode`): `full` is the default and acknowledges after the WAL barrier. `everysecond` can lose about a second of writes. `snapshot` can lose everything since the last checkpoint. For bulk seeding, batch writes with `UNWIND` (a few thousand rows per statement) and optionally seed under `everysecond`.

Guide: <https://relatedb.ai/docs/guides/storage/choose-a-store-layout/>.

## Surfaces (ways to use it)

| Surface | Minimal usage |
|---|---|
| CLI one-shot | `relate -d ./friends.rl "MATCH (p:Person) RETURN p.name"` |
| CLI shell | `relate query --database ./friends` (statements end with `;`, `.help` for dot-commands) |
| CLI script | `relate -d ./friends < setup.cypher` |
| Python | `db = relate.connect("./friends.rl")`, then `db.execute("MATCH ... RETURN ...", {"param": 1})` returns rows as dicts. `execute_arrow()` gives Arrow IPC bytes for pandas or Polars. |
| Node.js | `const db = Database.open("./friends")`, then `db.connect().query("MATCH ...")`. Results have `.rows` and `.stats`. |
| Browser WASM | `await init(); const db = new RelateDb();` then `JSON.parse(db.execute("RETURN 1 AS n", null))`. Durable browser storage with `await RelateDb.open("opfs://graph")`, dedicated worker only. |
| Rust | `relate::Database::open("./friends")?.connect()?.query(...)` |
| Java, Go, Swift, C | Thin wrappers over the typed C ABI |
| Network server | `relate serve --database ./friends --bolt 7687 --http 7474 --mcp 7475` |

`relate serve` details:

- Bolt works with Neo4j drivers and neo4j-browser.
- HTTP is the Neo4j Query API v2 (`POST /db/<name>/query/v2`).
- MCP runs over streamable HTTP (`--mcp PORT`) or stdio (`--mcp stdio`). MCP tools in 1.1.0: `get_schema`, `read_cypher` and `write_cypher` (hidden under `--read-only`). Checked against a running server on 2026-11-18; an earlier version of this primer listed six.
- Binds to loopback only, with no default ports. Auth is on by default. A generated token is printed at startup and saved as `.auth-token`. `--auth user:password` presets one and `--auth none` disables it.
- No TLS. Put a TLS proxy in front if it's ever exposed.
- Docker: `make docker` in the repo builds a scratch image. Env vars like `RELATE_QUERY`, `RELATE_LOAD` and `RELATE_PULL_FROM` seed the store at startup.
- Linux needs glibc 2.39 or newer for the CLI on both architectures and for the amd64 Node library. Debian bookworm (2.36) and Alpine don't work; `node:24-trixie-slim` and Ubuntu 24.04 do. Tested in P01 ([plan/spikes/relate.md](../../plan/spikes/relate.md)).

## Agent-oriented features

These are what the "Relate and connected context" criterion is likely looking for.

| Feature | How |
|---|---|
| Agent skill | `relate skill install` writes `SKILL.md` and references for CLI, Cypher, vector and spatial into each detected agent (Claude Code, Cursor, Codex, Gemini CLI, Copilot, Windsurf, OpenCode, Cline and others). `skill check` detects drift. |
| Machine-readable output | `--json`, `--jsonl`, `--csv`, `--toon`, or `--mode envelope` (one `{"columns","rows","truncated","notifications"}` object per result set, so "no rows" differs from "no output"). |
| Structured errors | In machine modes a failed statement prints `{"error":{"code","exit_code","kind","message","retryable"}}`. Exit codes: 2 usage, 6 rejected statement, 5 write conflict or locked store, 1 other runtime failure. |
| Row cap | Under a detected agent harness (or `--agent-mode`), output stops at 100 rows and says so in-band. Raise with `--max-rows N` or `RELATE_MAX_ROWS`. |
| Agent briefing | `relate agent-context [COMMAND]` prints a compact command and flag index. |
| Parameters | `--param 'name=value'`, or `--fetch-params 'value=https://...'` to fetch JSON (or read a file) and bind it as a parameter (64 MiB cap, 60 s timeout). |
| Transactions | The overview says transactions let several agents update one graph without clobbering each other. The README documents explicit transactions for the Rust API. Check <https://relatedb.ai/docs/concepts/transactions-and-concurrency/> for the binding we pick before relying on it. |
| Extensions | Small programs that walk a source and write the graph through MCP tool calls. `relate extension init <name> --lang sh\|py\|ts\|rust`. Shipped examples: `fs-to-graph`, `git-to-graph`, and a playable `dungeon`. |
| Framework guides | Claude Agent SDK, LangGraph, Vercel AI SDK, Pydantic AI, OpenAI Agents SDK, LlamaIndex, LangChain, CrewAI, Mastra. Links in [11-relate-docs-map.md](11-relate-docs-map.md#guides-agent-framework-integrations). |

## Search and retrieval

| Capability | Cypher |
|---|---|
| Vector index | `CREATE VECTOR INDEX name FOR (a:Label) ON (a.embedding) OPTIONS {indexConfig: {`vector.dimensions`: 384, `vector.similarity_function`: 'cosine'}}`. Exact top-k: every indexed vector is scored. |
| Vector search | `MATCH (a) SEARCH a IN (VECTOR INDEX name FOR $q WHERE a.topic = 'graph' LIMIT 10)`. Filter properties must be declared in the index's `WITH [...]`. |
| Full-text | `CREATE FULLTEXT INDEX ...` then `SEARCH ... IN (FULLTEXT INDEX ... FOR 'terms')` |
| Hybrid | Chain `MATCH ... SEARCH` clauses through `WITH`. Each search intersects with the candidates already bound. Then traverse from the hits. |
| Similarity functions | `vector.similarity.*` |
| Geospatial | WGS-84 and Cartesian points, `point.distance()`, `point.withinBBox`, `CREATE POINT INDEX`. Points only, no polygons. |
| Profiling | `EXPLAIN` and `PROFILE` |

Relate stores and searches vectors, but we produce the embeddings ourselves (for example with a local model or an API).

## Neo4j interop

| Command | What it does |
|---|---|
| `relate pull --from neo4j.env --query 'MATCH (p:Person) RETURN p' --database ./mirror.rl` | Pulls a subgraph from Neo4j or Aura over the HTTP Query API v2. The env file holds `NEO4J_URI`, `NEO4J_USERNAME`, `NEO4J_PASSWORD`, optional `NEO4J_DATABASE`. Refuses a non-empty destination. |
| `relate push --to neo4j.env --database ./local.rl [--labels L1,L2] [--dry-run]` | The mirror image. Merge keys come from uniqueness and key constraints. |
| `relate clone SOURCE DEST` | Copies a store between layouts (directory and `.rl`), optionally changing the codec. |
| `relate --load https://.../graph.rl "MATCH ..."` | Loads a remote `.rl` into memory read-only. GitHub blob links are rewritten to raw. |
| `LOAD CSV` | Allowed for local files only under `--load-csv-dir PATH` |

## Limits to design around

- The working set must fit in memory. Startup loads the whole graph and replays the WAL, so it grows with graph size.
- One writing process per store. A second writer gets `storage locked: <path>`.
- Single process, no cluster, not a multi-tenant server.
- Guard rails cap memory and stack per statement. The error names the flag that raises the cap.
- Full list: <https://relatedb.ai/docs/reference/limitations/>.

## Telemetry

The CLI and `relate serve` send anonymous usage metrics by default; the Node client never does. Turn off with `relate telemetry off`, `DO_NOT_TRACK=1`, or `RELATE_TELEMETRY=0`. Details: <https://relatedb.ai/docs/reference/privacy-and-telemetry/>.

## Reading list for this hackathon

In rough order. The full list of 159 pages is in [11-relate-docs-map.md](11-relate-docs-map.md).

| Page | Why |
|---|---|
| <https://relatedb.ai/docs/get-started/install/> | Install and verify |
| <https://relatedb.ai/docs/get-started/first-graph/> | First graph in the CLI |
| <https://relatedb.ai/docs/get-started/agent-quickstart/> | Wire Relate into a coding agent |
| <https://relatedb.ai/docs/get-started/python/> or <https://relatedb.ai/docs/get-started/node/> | Embedding, depending on our stack |
| <https://relatedb.ai/docs/get-started/browser/> | If we go WASM |
| <https://relatedb.ai/docs/guides/storage/choose-a-store-layout/> | Needed for the README "mode" answer |
| <https://relatedb.ai/docs/guides/agents/connect-over-mcp/> | MCP surface |
| <https://relatedb.ai/docs/guides/agents/model-agent-memory/> | Agent memory patterns |
| <https://relatedb.ai/docs/guides/cypher/full-text-and-hybrid-search/> | Hybrid retrieval |
| <https://relatedb.ai/docs/guides/cypher/vector-search/> | Vector search |
| <https://relatedb.ai/docs/reference/cypher/differences-from-neo4j/> | Dialect gotchas if we know Neo4j Cypher |
| <https://relatedb.ai/docs/guides/neo4j/pull-from-neo4j/> | Neo4j round trip |
| <https://relatedb.ai/docs/reference/limitations/> | What not to attempt |
| <https://relatedb.ai/docs/guides/operate/troubleshooting/> | When things break |
| <https://relatedb.ai/cookbook/> | 11 tested recipes, good for patterns and idea checks |
| <https://relatedb.ai/playground/> | Try queries with nothing installed |
