---
id: P09
name: Docker and reproducibility
start: 2026-11-22
due: 2026-12-08
depends: [P01, P03]
gate: [G1, G4]
---

# P09 Docker and reproducibility

## Goal

A judge clones the repo, runs one command, and sees the graph, on a Mac (arm64) or on Linux (x64), with no API key and no step the README doesn't state.

## Scope

In: a multi-stage Dockerfile, an entrypoint that clones the seed store onto a volume, a compose file, the optional `inspect` sidecar, a native run path without Docker, a CI build and smoke test, two clone tests.

Out: cloud deploy (D-006), Kubernetes, Windows containers.

## Deliverables

- `docker/Dockerfile` with its own `Dockerfile.dockerignore`, `compose.yaml` at the repo root (so the command is just `docker compose up`), and the existing version and SHA256 pins. No `entrypoint.sh`: `bootStore` clones the seed into an empty volume, and compose's `init: true` handles signals (D-043)
- CI job that builds the amd64 image and runs the smoke suite
- Clone-test notes in the JOURNAL

## Acceptance

- [x] P09.AC1 On a clean machine, `git clone` then `docker compose up` reaches a match result in under 10 minutes with no key
- [x] P09.AC2 The image works on arm64 and amd64
- [x] P09.AC3 `docker compose down -v` then `up` resets to the committed store

## Tasks

- [x] P09.T01 Multi-stage Dockerfile on `node:24-trixie-slim` (glibc 2.41; Relate's Linux builds need 2.39, see P01): workspace install inside the image, the Relate binary per architecture pinned by SHA256, the MiniLM model baked in
- [x] P09.T02 Entrypoint: clone `data/pathfit.rl` to the volume when the volume is empty
- [x] P09.T03 Compose file with a named volume, configurable ports, `.env` support
- [x] P09.T04 `inspect` profile: `relate serve --read-only=live` sidecar for Neo4j Browser, Bolt and MCP (cut X2)
- [x] P09.T05 Native run path without Docker, documented
- [x] P09.T06 CI: amd64 image build and smoke test
- [x] P09.T07 Clone test #1 on Dec 3 on a fresh GitHub ubuntu-latest x64 runner (`.github/workflows/clone-test.yml`) and in a fresh folder on the author's Mac with its own compose project and a no-cache build, following the README word for word (D-058)
- [x] P09.T08 Clone test #2 on Dec 7 on the runner and a fresh Mac folder at the release candidate commit; then on Dec 9, once the repo is public, an anonymous clone from the public URL on the runner, plus `relate --load` of the committed store from its GitHub blob URL
- [x] P09.T09 Fixes from the clone tests

## Detailed plan

Planned on 2026-11-19, after P06 and before P08 (the user's order), and T01 to T06 were done the same day. T07 to T09 are the clone tests on their dates.

- Image: four stages on `node:24-trixie-slim` (the `web` stage came with P08 step 6).
  - `tools`: the Relate CLI and the model, checked against their pins, with `openssh-client` so the release signature is checked too.
  - `deps`: production dependencies for `@pathfit/server` only, with `onnxruntime-node` pruned to the platform and `onnxruntime-web` dropped.
  - `web`: the web app's own dependencies and `vite build`; only `apps/web/dist` leaves it.
  - `runtime`: runs as `node`, with a healthcheck.
- Compose at the root: loopback-only port, optional `.env` (the container's own host, port and store settings can't be overridden from it), a named volume, and `init: true`. The `inspect` profile runs `relate serve --read-only=live` on the same volume, mounted read-only.
- `tools/docker/smoke.mjs`: a dependency-free check of a running server, with no key, including the UI's start page and script. The CI job builds with compose, smoke-tests, then checks `down -v` resets.
- README: how to run it, with and without Docker.

## Notes

- 2026-12-10, the public half of T08: with the author's yes, the repo went public at fa00260. An anonymous clone from the public URL on a fresh runner reached the first match in 43 s (Joris 95, Kohler 93, Oluwakemi 90; smoke 6/6), and `relate --load https://raw.githubusercontent.com/anurag629/pathfit/main/data/pathfit.rl` answered a README query in 3 s (2,012 builders). T09 needed no code fix; Q-045 (S3, a slow-link build timeout) stays the author's call.
- 2026-12-05, clone test #2 at the release candidate 179811f, two days early with the author's go-ahead: 64 s on a fresh ubuntu runner, and 284 s on this Mac in a fresh folder with a no-cache build, both reaching Joris 95, Kohler 93 and Oluwakemi 90 with no key. That meets AC1. The first Mac try failed in `pnpm install` on a slow link (Q-045, S3), and a retry minutes later passed. The Dec 9 half, an anonymous clone from the public URL and `relate --load` of the store's blob URL, waits for the repo to go public. T09 has nothing to fix so far.
- Relate publishes no Docker image, and its container guide compiles from source. The v1.1.0 release ships `relate-linux-amd64` and `relate-linux-arm64` binaries; download those instead.
- From P02: `onnxruntime-node` is about 300 MB unpacked because it bundles every platform's binaries. Prune the other platforms in the final image. Fetch the model with `tools/models/fetch.mjs --dest /models`, and keep its postinstall blocked so linux/x64 doesn't download CUDA.
- Measured on 2026-11-19:
  - arm64 natively on this Mac: build about 3 min, boot in 6 s, 6/6 smoke checks.
  - amd64 under emulation: build 164 s, then boot and 6/6 checks with no key in 6 s.
  - AC1 rehearsal from a fresh `git clone` of HEAD with no `.env` and `--no-cache --pull`: build 163 s, up 6 s, 6/6 checks with no key, 170 s in total. The base image was already on the machine, so a clean one adds its download.
  - Image: 224 MB compressed, about 780 MB unpacked: node_modules 141 MB after pruning, model 87 MB, Relate binary 32 MB, store 8 MB.
  - The inspect sidecar counted the 2,012 builders, refused a write, and saw a session the app created within 2 s.
- Found while building:
  - `relate clone` writes `data/pathfit.rl` as mode 0600 in the working copy (git stores 0644), so the image couldn't read it as `node`. The Dockerfile now `chmod`s the data files. `COPY --chmod` didn't work: it applied 0644 to the directory too.
  - The server used to start on an empty store when the seed was missing. It now exits with an error instead.
  - `onnxruntime-web` (140 MB) isn't needed under Node: embeddings are identical without it.
- From P06: `pnpm serve` (`node apps/server/src/main.ts`) is the process to run. `PATHFIT_STORE` (default `.data/store`), `PATHFIT_PORT` (8787) and `PATHFIT_HOST` (127.0.0.1; set 0.0.0.0 in the container). First boot clones `data/pathfit.rl` with the Relate CLI, so the image needs it. The embedding model is loaded at boot when it's present.
- Rehearsal on 2026-11-20, with the P10 README (not T07 itself, which needs a second machine): a fresh clone from GitHub, `docker compose build --no-cache`, `up`, and the README's first-result `curl` took 271 s with no key and returned 313 ranked. `docker compose exec pathfit relate --read-only -d data/pathfit.rl` opened the Relate shell, and a query piped to `relate query` inside the container printed its table. The base image was already pulled, so a clean machine adds its download.
- 2026-12-02, T07 (a day early, with the author's go-ahead): clone test #1 passed at 9cdfdc0, 71 s on a fresh GitHub runner and 269 s on this Mac in a fresh folder with its own compose project and a no-cache build, both with no key. Earlier runs at 95427d2 (66 s and 297 s), a9f1883 (85 s, and 1,032 s on the Mac when a slow link made the 39 MB clone take 869 s) and 371dd50 (61 s) passed too. The fixes in between were round 2's (D-064, Q-042, Q-044). The judge's path (DK09) and "Without Docker" (DK08) passed on the same fresh clone. R11 fired: the clone downloads 39 MB now, and squashing the stores' history before Dec 9 is the author's call.
