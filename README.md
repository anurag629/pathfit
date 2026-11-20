# Pathfit

Hiring matches you can argue with. Builders and companies talk to an agent instead of filling in forms, every fact they give lands in a Relate graph, and every match comes back as a path you can check: which skill, proven by which project, how close in time zone, and what's one skill away.

Built for the [Relate by Neo4j Hackathon](https://relate.devpost.com/). Work in progress: the plan and live status are in [plan/STATUS.md](plan/STATUS.md).

## Use case

To be written (P10.T01).

## How it uses Relate

To be written (P10.T01). Planned mode: a directory store at runtime, so a read-only follower can run beside the single writer, and a single `.rl` file committed to the repo, so judges get one file to inspect.

## Setup and run

You need Docker (Docker Desktop on a Mac, or Docker Engine with Compose on Linux). No API key.

```sh
git clone https://github.com/anurag629/pathfit.git
cd pathfit
docker compose up
```

The first run builds the image, a few minutes. It downloads the pinned Relate binary and embedding model and checks both against their SHA-256 pins, and builds the web UI. The server then clones the committed graph into a Docker volume and listens on http://localhost:8787.

Open http://localhost:8787 in a browser. With no key you can search a stored job or write a brief, follow any match's routes down to the project behind each skill, open the graph explorer, and step through the recorded chat in the replay. The same data answers over HTTP, for example:

```sh
curl http://localhost:8787/api/jobs/h-j-analytics/matches?limit=3
```

- The chat lanes need a model key. Put `OPENAI_API_KEY` (or `GEMINI_API_KEY`, `OPENROUTER_API_KEY`) in a `.env` file next to `compose.yaml`, or set it in the app's settings. The key stays in the server's memory.
- To use another port, run `PATHFIT_PORT=9000 docker compose up`. Every port binds to this machine only.
- To start over, `docker compose down -v` deletes the volume, and the next `up` clones the committed graph again.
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

- `data/pathfit.rl` is the committed graph: one compact Relate store, rebuilt by `pnpm data:build` from the sources in `data/sources`.
- At runtime the server clones it once into a directory store, in the Docker volume or `.data/store`, and writes only there. The committed file is never written.

## License

[MIT](LICENSE)
