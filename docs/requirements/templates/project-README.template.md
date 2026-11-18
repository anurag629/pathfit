<!--
Project README template for the Relate by Neo4j Hackathon.

The title plus the four headings Use case, How it uses Relate, Setup and
run, and Where the data lives are the organizer's required template, in
the organizer's order. The extra sections after them map to the judging
criteria and rules section 4 (tools and AI disclosure). Delete this
comment before committing.
-->

# Project name

One-line pitch.

![Screenshot or GIF of the graph and the answer it produces](docs/media/hero.png)

Demo video (under 2 minutes): <link>
Live demo (optional): <link>

## Use case

What problem it solves and which relationships matter.

- Who the user is:
- What they do today without this:
- The question this project answers that a table or a vector store can't:

## How it uses Relate

- Mode: in memory | directory | single file
- Why this mode:
- What the graph models:
- Relate version: <exact version at submission; latest was 1.1.0 on 2026-11-18>
- Relate surfaces used: CLI | Python | Node.js | WASM | MCP | Bolt | HTTP | pull/push from Neo4j
- Relate features used: traversal | vector search | full-text | hybrid retrieval | geospatial | transactions

Graph model:

```text
(:Label)-[:REL_TYPE]->(:Label)
```

The query at the heart of the project:

```cypher
MATCH ...
RETURN ...
```

## Setup and run

Prerequisites:

- 

Install:

```bash
curl -sSfL https://relatedb.ai/install.sh | bash
# project install steps
```

Reach a first result:

```bash
# one command that shows the graph answering the core question
```

## Where the data lives

Path to the persistent store in this repo: `data/<name>.rl`

Inspect it without running the app:

```bash
relate --read-only -d ./data/<name>.rl "MATCH (n) RETURN labels(n) AS label, count(*) AS n"
```

How to rebuild it from scratch:

```bash
# seed or import command
```

## Data sources and licenses

| Dataset or asset | Source | License |
|---|---|---|
| | | |

No sensitive, regulated or production data is included.

## Tools and AI used

Required by rules section 4.

| Kind | What | Used for |
|---|---|---|
| Relate capabilities | | |
| Third-party libraries and services | | |
| AI tools and models (development) | | |
| AI models (runtime, if any) | | |

Reused code written before Nov 11, 2026 (disclosure required by rules section 3): none | <describe>

## Limitations and next steps

- 

## License

MIT | Apache-2.0
