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

- `docker/Dockerfile`, `docker/compose.yaml`, `docker/entrypoint.sh`, version and SHA256 pins
- CI job that builds the amd64 image and runs the smoke suite
- Clone-test notes in the JOURNAL

## Acceptance

- [ ] P09.AC1 On a clean machine, `git clone` then `docker compose up` reaches a match result in under 10 minutes with no key
- [ ] P09.AC2 The image works on arm64 and amd64
- [ ] P09.AC3 `docker compose down -v` then `up` resets to the committed store

## Tasks

- [x] P09.T01 Multi-stage Dockerfile on `node:24-trixie-slim` (glibc 2.41; Relate's Linux builds need 2.39, see P01): workspace install inside the image, the Relate binary per architecture pinned by SHA256, the MiniLM model baked in
- [x] P09.T02 Entrypoint: clone `data/pathfit.rl` to the volume when the volume is empty
- [x] P09.T03 Compose file with a named volume, configurable ports, `.env` support
- [x] P09.T04 `inspect` profile: `relate serve --read-only=live` sidecar for Neo4j Browser, Bolt and MCP (cut X2)
- [x] P09.T05 Native run path without Docker, documented
- [x] P09.T06 CI: amd64 image build and smoke test
- [ ] P09.T07 Clone test #1 on Dec 3 (Linux x64 and a second Mac), following the README word for word
- [ ] P09.T08 Clone test #2 on Dec 7 from the public URL, plus `relate --load` of the committed store from its GitHub blob URL
- [ ] P09.T09 Fixes from the clone tests

## Detailed plan

Not planned yet. Run a plan-mode session for this part before starting it.

## Notes

- Relate publishes no Docker image, and its container guide compiles from source. The v1.1.0 release ships `relate-linux-amd64` and `relate-linux-arm64` binaries; download those instead.
- From P02: `onnxruntime-node` is about 300 MB unpacked because it bundles every platform's binaries. Prune the other platforms in the final image. Fetch the model with `tools/models/fetch.mjs --dest /models`, and keep its postinstall blocked so linux/x64 doesn't download CUDA.
- From P06: `pnpm serve` (`node apps/server/src/main.ts`) is the process to run. `PATHFIT_STORE` (default `.data/store`), `PATHFIT_PORT` (8787) and `PATHFIT_HOST` (127.0.0.1; set 0.0.0.0 in the container). First boot clones `data/pathfit.rl` with the Relate CLI, so the image needs it. The embedding model is loaded at boot when it's present.
