# Provider and embedding spike results

Filled in by [P02](../parts/P02-provider-and-embedding-spike.md).

## Chat providers

Transport: the `openai` npm SDK with a per-provider base URL.

| Check | OpenAI | Gemini (compat endpoint) | OpenRouter |
|---|---|---|---|
| Base URL | default | `https://generativelanguage.googleapis.com/v1beta/openai/` | `https://openrouter.ai/api/v1` |
| Model used | | | |
| Single tool call | | | |
| Parallel tool calls | | | |
| Streamed text | | | |
| Streamed tool-call deltas | | | |
| Usage reported | | | |
| `reasoning_effort` accepted | | | |
| Schema features rejected (sanitizer needed) | | | |
| Error shape: bad key | | | |
| Error shape: rate limit | | | |

## Embeddings

Model: `Xenova/all-MiniLM-L6-v2` through `@huggingface/transformers`, 384 dimensions, input truncated at 256 tokens. License Apache-2.0.

| Check | darwin arm64 | Linux arm64 (Docker) | Linux amd64 (Docker) |
|---|---|---|---|
| Loads from the baked model, no network | | | |
| 3k texts, seconds | | | |
| Cosine drift vs darwin | n/a | | |

## Verdict

Written at G0 (Nov 20).
