---
id: P02
name: Provider and embedding spike
start: 2026-11-19
due: 2026-11-20
depends: [P00]
gate: G0
---

# P02 Provider and embedding spike

## Goal

One OpenAI-compatible transport that works with OpenAI, Gemini and OpenRouter for tool-calling chat, and local embeddings that give the same vectors on every platform.

## Scope

In: the `openai` npm SDK with a configurable base URL, a test matrix per provider, a JSON-schema sanitizer, recorded fixtures for Loom's fake provider, MiniLM through transformers.js.

Out: provider-specific SDKs, images and audio, hosted embeddings.

## Deliverables

- A small transport module that P05 can lift into `packages/loom-openai`
- Recorded request and response fixtures for the fake provider
- [plan/spikes/providers.md](../spikes/providers.md) with the matrix results
- `.env.example` with the variables the app reads

## Acceptance

- [x] P02.AC1 OpenAI and at least one of Gemini or OpenRouter pass the matrix, including tool calls while streaming
- [x] P02.AC2 MiniLM embeds 3k short texts in under 60 seconds in arm64 Docker, loading the model from the image with no network
- [x] P02.AC3 Embeddings of the same text differ by less than 1e-3 cosine distance across darwin, Linux arm64 and Linux amd64

## Tasks

- [x] P02.T01 Transport on the `openai` SDK with a configurable base URL, API key and model per provider
- [x] P02.T02 OpenAI matrix: one tool call, parallel tool calls, streamed tool-call deltas, usage numbers, error shapes (bad key, rate limit, invalid schema)
- [x] P02.T03 Gemini matrix on `https://generativelanguage.googleapis.com/v1beta/openai/`, plus a JSON-schema sanitizer for whatever it rejects. Streamed tool calls aren't documented there, so test them.
- [x] P02.T04 OpenRouter matrix with one default model
- [x] P02.T05 Normalize responses to the parts Loom will use (text, tool calls, usage, stop reason) and save fixtures
- [x] P02.T06 MiniLM (`Xenova/all-MiniLM-L6-v2`) through `@huggingface/transformers` on darwin, Linux arm64 and amd64; bake the model into the image; measure speed and drift
- [x] P02.T07 Write `plan/spikes/providers.md` and `.env.example`

## Detailed plan

Planned on 2026-11-18. What the research changed:

- **onnxruntime-node's postinstall** downloads the CUDA 12 runtime from NuGet on linux/x64 (and nowhere else). The CPU binaries ship in the package, so the script is blocked in `pnpm-workspace.yaml`.
- **Chat Completions for every provider.** Gemini's compatibility layer documents no Responses API.
- **Gemini 3 and newer return thought signatures** on tool calls that must be echoed on the next turn. The normalized tool call keeps an opaque `extra` field for that, and for OpenRouter's `reasoning_details`. The matrix tests a full round trip.
- **Default models are chosen at run time** from each provider's `/models` list (the current small or Flash model with tools), recorded in the matrix, and overridable with `OPENAI_MODEL`, `GEMINI_MODEL`, `OPENROUTER_MODEL`.
- **MiniLM is pinned** to revision `751bff37182d3f1213fa05d7196b954e230abad9` with a SHA-256 per file, fetched by `tools/models/fetch.mjs` into `.models/` (or `/models` in the image).

Layout:

- `tools/models/`: `pin.json` and `fetch.mjs`.
- `tools/spike/common.ts`: `record()`, `percentile()`, `seededRandom()`, shared by both spikes.
- `tools/spike/embed/`: `embedder.ts`, `golden.json` (darwin vectors), `embed.test.ts`.
- `tools/spike/providers/`: `providers.ts`, `transport.ts`, `normalize.ts`, `sanitize.ts`, `fixtures/`, `live.test.ts` (runs only with `PATHFIT_LIVE=1` and a key), `replay.test.ts` (replays fixtures through the SDK against a local server, runs in CI).

The normalized result is `text`, `toolCalls[] {id, name, argumentsJson, extra}`, `usage {input, output, reasoning?, cached?}` and `stop` (`end`, `tool_use`, `max_tokens`, `filter`, `other`) plus the raw finish reason. `stop` comes from whether tool calls are present, not from the provider's finish reason alone. Errors map to `auth`, `rate_limit`, `bad_request`, `server` or `network`, with `retryable` and `retryAfterMs`.

Order:

1. T06 (no keys needed), on the Mac, in Docker on both architectures, then in CI, including a `--network none` run.
2. T01 and the offline half of T05.
3. T02 to T04 once `.env` has keys. Prompts are synthetic hiring text.
4. T07 and the G0 verdict.

The embedding dtype is fp32 unless q8 also passes AC3 with little quality loss, since q8 saves 67 MB in the image. The 60 s timing assertion is skipped under QEMU emulation, but the number is still recorded.

## Notes

- The user has keys for OpenAI, Gemini and OpenRouter. Keys stay in `.env` locally and in memory in the app; they're never written to the graph, logs or fixtures.
- MiniLM truncates input at 256 tokens, so profile text is embedded as several short fields, not one long blob.
- Results and the G0 verdict are in [plan/spikes/providers.md](../spikes/providers.md). Defaults: `gpt-6-luna`, `gemini-3.5-flash-lite` (free) and `nvidia/nemotron-3-ultra-550b-a55b:free` (free).
