# Provider and embedding spike results

Filled in by [P02](../parts/P02-provider-and-embedding-spike.md). The tests live in `tools/spike/embed/` and `tools/spike/providers/`. The embedding suite and the provider replay run on every push in CI. The live provider matrix runs only by hand, with `PATHFIT_LIVE=1` and keys in `.env`.

## Chat providers

Transport: the `openai` npm SDK (7.57.0) with a per-provider base URL, Chat Completions only. Gemini's compatibility layer documents no Responses API.

| Check | OpenAI | Gemini (compat endpoint) | OpenRouter |
|---|---|---|---|
| Base URL | default | `https://generativelanguage.googleapis.com/v1beta/openai/` | `https://openrouter.ai/api/v1` |
| Model used | | | |
| Single tool call | | | |
| Full round trip (call, result, answer) | | | |
| Opaque data that must come back (thought signatures, `reasoning_details`) | | | |
| Parallel tool calls | | | |
| Streamed text | | | |
| Streamed tool-call deltas | | | |
| Usage reported (streamed with `include_usage`) | | | |
| `strict: true` | | | |
| `reasoning_effort` accepted | | | |
| Schema features rejected (sanitizer needed) | | | |
| Error shape: bad key | | | |
| Error shape: invalid schema | | | |
| Error shape: rate limit | Replayed from a synthetic 429 with `Retry-After` (not forced live) | same | same |

Offline checks that already pass in CI, through the real SDK against a local server:

- Parallel tool-call deltas split across chunks, matched by `index`.
- A whole tool call in one chunk with no `index`, an opaque signature, and finish reason `stop`. It normalizes to `tool_use` with the signature kept.
- OpenRouter-style `reasoning` and `reasoning_details` on the message, kept in `extra` and sent back by `toWire`.
- A 429 with `Retry-After: 7` maps to `rate_limit`, retryable, 7,000 ms.
- An error event in the middle of a stream maps to `server`, retryable.

## Embeddings

Model: `Xenova/all-MiniLM-L6-v2` at revision `751bff3`, Apache-2.0, through `@huggingface/transformers` 4.3.2 on `onnxruntime-node` 1.30.0 (CPU). 384 dimensions, mean pooling, unit length, input cut at 256 tokens. The files are pinned by SHA-256 in `tools/models/pin.json`, fetched by `tools/models/fetch.mjs`, and loaded with remote loading off.

| Check | darwin arm64 | Linux arm64 (Docker) | Linux amd64 (Docker, QEMU) | Linux amd64 (CI, native) |
|---|---|---|---|---|
| Loads from the baked model, no network | Pass (fetch stubbed to throw) | Pass, `--network none` | Pass, `--network none` | Pass, `--network none` |
| 3k texts, batch 32 | 1.9 s | 9.5 s | 15.5 s (emulated, not asserted) | 20.8 to 23.0 s (GitHub's small runner) |
| Max cosine drift vs darwin golden (budget 1e-3) | golden | 7.5e-13 | 8.5e-13 | 8.5e-13 |
| Same vector alone and in a padded batch | exact | exact | exact | exact |
| Text past 256 tokens changes nothing | exact | exact | exact | exact |
| Model load | 125 ms | 189 ms | 988 ms | 251 to 304 ms |

The 8-bit build of the same model (`dtype: q8`, 23 MB instead of 90 MB) was measured and rejected:

| | darwin arm64 | Linux arm64 (Docker) | Linux amd64 (QEMU) |
|---|---|---|---|
| Max drift vs its own darwin vectors | golden | 0.0099 | 0.011 |
| 3k texts | 2.4 s | 5.8 s | 23.2 s |
| Top-10 overlap with fp32 over the 3k texts (20 queries) | 91% mean, 80% min | 85.5% mean, 70% min | 85.5% mean, 70% min |

Its integer kernels give different results on different CPUs, so a store built on a Mac and queried in Docker would rank differently. fp32 is exact across platforms and fast enough, so the 8-bit file isn't pinned or fetched.

Install notes:

- `onnxruntime-node`'s postinstall is blocked in `pnpm-workspace.yaml`. On linux/x64 it downloads the CUDA 12 runtime from NuGet by default, and the CPU binaries already ship in the package.
- The package is about 300 MB unpacked (darwin 85 MB, linux 68 MB, win32 133 MB). P09 prunes the other platforms from the image.

## Verdict

Written at G0 (Nov 20).
