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

- [ ] P02.AC1 OpenAI and at least one of Gemini or OpenRouter pass the matrix, including tool calls while streaming
- [ ] P02.AC2 MiniLM embeds 3k short texts in under 60 seconds in arm64 Docker, loading the model from the image with no network
- [ ] P02.AC3 Embeddings of the same text differ by less than 1e-3 cosine distance across darwin, Linux arm64 and Linux amd64

## Tasks

- [ ] P02.T01 Transport on the `openai` SDK with a configurable base URL, API key and model per provider
- [ ] P02.T02 OpenAI matrix: one tool call, parallel tool calls, streamed tool-call deltas, usage numbers, error shapes (bad key, rate limit, invalid schema)
- [ ] P02.T03 Gemini matrix on `https://generativelanguage.googleapis.com/v1beta/openai/`, plus a JSON-schema sanitizer for whatever it rejects. Streamed tool calls aren't documented there, so test them.
- [ ] P02.T04 OpenRouter matrix with one default model
- [ ] P02.T05 Normalize responses to the parts Loom will use (text, tool calls, usage, stop reason) and save fixtures
- [ ] P02.T06 MiniLM (`Xenova/all-MiniLM-L6-v2`) through `@huggingface/transformers` on darwin, Linux arm64 and amd64; bake the model into the image; measure speed and drift
- [ ] P02.T07 Write `plan/spikes/providers.md` and `.env.example`

## Detailed plan

Not planned yet. Run a plan-mode session for this part before starting it.

## Notes

- The user has keys for OpenAI, Gemini and OpenRouter. Keys stay in `.env` locally and in memory in the app; they're never written to the graph, logs or fixtures.
- MiniLM truncates input at 256 tokens, so profile text is embedded as several short fields, not one long blob.
