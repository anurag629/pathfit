# Provider and embedding spike results

Filled in by [P02](../parts/P02-provider-and-embedding-spike.md). The tests live in `tools/spike/embed/` and `tools/spike/providers/`. The embedding suite and the provider replay run on every push in CI. The live provider matrix runs only by hand, with `PATHFIT_LIVE=1` and keys in `.env`.

## Chat providers

Transport: the `openai` npm SDK (7.57.0) with a per-provider base URL, Chat Completions only. Gemini's compatibility layer documents no Responses API.

| Check | OpenAI | Gemini (compat endpoint) | OpenRouter |
|---|---|---|---|
| Base URL | default | `https://generativelanguage.googleapis.com/v1beta/openai/` | `https://openrouter.ai/api/v1` |
| Model used | `gpt-6-luna` ($0.10 in, $0.50 out per 1M tokens) | `gemini-3.5-flash-lite` (free tier) | `nvidia/nemotron-3-ultra-550b-a55b:free` (free) |
| Single tool call | Pass | Pass | Pass |
| Full round trip (call, result, answer) | Pass | Pass | Pass |
| Opaque data that must come back | None | Yes. The first tool call carries `extra_content.google.thought_signature`. Without it the next turn fails with 400 "Function call is missing a thought_signature". | `reasoning` and `reasoning_details` on the message. Sending them back is optional for this model (the round trip without them also passes). |
| Parallel tool calls | Pass (2 calls) | Pass (2 calls; only the first carries a signature) | Pass (2 calls) |
| Streamed text | Pass | Pass | Pass |
| Streamed tool-call deltas | Pass, arguments in 7 pieces | Pass, each call whole in one chunk, and finish reason `stop` instead of `tool_calls` | Pass, each call whole in one chunk |
| Usage reported (streamed with `include_usage`) | Yes, with reasoning and cached tokens | Yes, input and output only | Yes, with reasoning and cached tokens |
| `strict: true` | Accepted | Accepted | Accepted |
| `reasoning_effort` accepted | `none`, `low`, `medium`, `high` (and `xhigh`). `minimal` is rejected. Tools in Chat Completions need `none`. | `minimal`, `low`, `medium`, `high`. `none` is rejected (400). | All five; `none` turns reasoning off |
| Schema features rejected (sanitizer needed) | None of the 11 probes, and the kitchen-sink schema with `$ref` passes raw | None, same | None, same |
| Error shape: bad key | 401, code `invalid_api_key`, mapped to `auth` | 400 `INVALID_ARGUMENT` "Please pass a valid API key", in an array body; mapped to `auth` by the message | 401 "Missing Authentication header", mapped to `auth` |
| Error shape: invalid schema | 400, code `invalid_function_parameters` | 400 `INVALID_ARGUMENT` naming the field | Accepted silently: the call succeeds |
| Error shape: rate limit | Replayed from a synthetic 429 with `Retry-After` (none happened live) | same; 503 "high demand" seen on `gemini-3.8-flash` and `gemini-3.1-flash-lite` while choosing models | same |

How the models were chosen (Nov 18, from each provider's model list and price page, then one tool-call probe each):

- **OpenAI:** `gpt-6-luna` is the newest small model and costs $0.10 in, $0.50 out per 1M tokens. `gpt-5-nano` is cheaper ($0.05 / $0.40) but older.
- **Gemini:** `gemini-3.8-flash` is free and stronger, but answered 503 "high demand" twice and once timed out after 90 s. `gemini-3.5-flash-lite` is free and answered every request. `GEMINI_MODEL=gemini-3.8-flash` switches when capacity allows. On the free tier, Google may use prompts to improve its products, so free-tier keys should only see synthetic data, which is all Pathfit holds.
- **OpenRouter:** 14 free models support tools. Four were probed and all called the tool correctly; `nemotron-3-ultra` is the largest of them. `nvidia/nemotron-3.5-super-vl:free` was the fastest (0.9 s) and is the fallback.

Every live exchange above is saved under `tools/spike/providers/fixtures/` (request and response bodies only, 34 files) and replayed in CI through the real SDK against a local server, with a scan for keys. Synthetic cases cover what a live run can't force:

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

The provider half of G0 is a go, so G0 is met (D-026). All three providers pass every check through one transport, including tool calls while streaming, which P02.AC1 asked for from OpenAI and at least one other. Local embeddings are identical across macOS and Linux.

What P05 (Loom) inherits:

- **Keep and return opaque provider data.** Gemini refuses the next turn without its thought signature. The normalized `ToolCall.extra` and message `extra` do this, and `toWire` puts them back.
- **Decide `tool_use` from the calls, not the finish reason.** Gemini streams `stop` even when it returns tool calls.
- **Treat reasoning effort per model.** Each model accepts a different set of values. `gpt-6-luna` needs `none` whenever tools are present (`MODEL_QUIRKS` in `providers.ts`). Loom should send a value only when the model is known to take it.
- **Validate tool schemas locally.** OpenRouter's free model accepted a schema with an invalid type. No provider needed the sanitizer, so its rules stay empty, but it stays in place for the next model that does.
- **Retry 429 and 5xx with backoff.** The free tiers answer 503 under load. The SDK's own retries, which honor `Retry-After`, are enough.
