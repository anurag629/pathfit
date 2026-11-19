// P02.T05: every fixture goes back through the real SDK against a local server, so the normalizer
// is checked in CI with no keys. Synthetic cases cover shapes a live run can't force (a 429, an
// error in the middle of a stream) and the quirks the providers are known for.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  collect,
  createTransport,
  PROVIDERS,
  type ProviderId,
  toProviderError,
} from "@pathfit/loom-openai";
import { type Fixture, loadFixtures, replayServer } from "@pathfit/loom-openai/testing";
import { afterAll, beforeAll, describe, expect, test } from "vitest";

const SEARCH_TOOL = {
  name: "search_builders",
  description: "Search builder profiles by skill",
  parameters: {
    type: "object",
    properties: { skill: { type: "string" } },
    required: ["skill"],
  },
};

const chunk = (delta: object, extra: object = {}) =>
  JSON.stringify({
    id: "c1",
    object: "chat.completion.chunk",
    created: 1,
    model: "synthetic",
    choices: [{ index: 0, delta, finish_reason: null }],
    ...extra,
  });
const finishChunk = (reason: string) =>
  JSON.stringify({
    id: "c1",
    object: "chat.completion.chunk",
    created: 1,
    model: "synthetic",
    choices: [{ index: 0, delta: {}, finish_reason: reason }],
  });
const usageChunk = JSON.stringify({
  id: "c1",
  object: "chat.completion.chunk",
  created: 1,
  model: "synthetic",
  choices: [],
  usage: {
    prompt_tokens: 50,
    completion_tokens: 12,
    total_tokens: 62,
    completion_tokens_details: { reasoning_tokens: 4 },
  },
});

const SYNTHETIC: Fixture[] = [
  {
    provider: "openai",
    case: "synthetic-stream-parallel-calls",
    source: "synthetic",
    model: "synthetic",
    mode: "stream",
    request: {
      messages: [{ role: "user", content: "find rust and go builders" }],
      tools: [SEARCH_TOOL],
    },
    wireRequest: null,
    response: {
      status: 200,
      contentType: "text/event-stream",
      sse: [
        chunk({ role: "assistant", content: null }),
        chunk({
          tool_calls: [
            {
              index: 0,
              id: "call_a",
              type: "function",
              function: { name: "search_builders", arguments: "" },
            },
          ],
        }),
        chunk({ tool_calls: [{ index: 0, function: { arguments: '{"skill":' } }] }),
        chunk({
          tool_calls: [
            {
              index: 1,
              id: "call_b",
              type: "function",
              function: { name: "search_builders", arguments: '{"skill":"Go"}' },
            },
          ],
        }),
        chunk({ tool_calls: [{ index: 0, function: { arguments: '"Rust"}' } }] }),
        finishChunk("tool_calls"),
        usageChunk,
        "[DONE]",
      ],
    },
    expected: {
      result: {
        text: "",
        toolCalls: [
          { id: "call_a", name: "search_builders", argumentsJson: '{"skill":"Rust"}' },
          { id: "call_b", name: "search_builders", argumentsJson: '{"skill":"Go"}' },
        ],
        usage: { input: 50, output: 12, reasoning: 4 },
        stop: "tool_use",
        finishReason: "tool_calls",
        model: "synthetic",
      },
    },
  },
  {
    // Whole calls in one chunk, no `index`, an opaque signature, and finish_reason "stop".
    provider: "gemini",
    case: "synthetic-stream-call-without-index",
    source: "synthetic",
    model: "synthetic",
    mode: "stream",
    request: { messages: [{ role: "user", content: "find rust builders" }], tools: [SEARCH_TOOL] },
    wireRequest: null,
    response: {
      status: 200,
      contentType: "text/event-stream",
      sse: [
        chunk({
          role: "assistant",
          tool_calls: [
            {
              id: "g1",
              type: "function",
              function: { name: "search_builders", arguments: '{"skill":"Rust"}' },
              extra_content: { google: { thought_signature: "c2lnLTE=" } },
            },
          ],
        }),
        finishChunk("stop"),
        "[DONE]",
      ],
    },
    expected: {
      result: {
        text: "",
        toolCalls: [
          {
            id: "g1",
            name: "search_builders",
            argumentsJson: '{"skill":"Rust"}',
            extra: { extra_content: { google: { thought_signature: "c2lnLTE=" } } },
          },
        ],
        stop: "tool_use",
        finishReason: "stop",
        model: "synthetic",
      },
    },
  },
  {
    provider: "openrouter",
    case: "synthetic-chat-reasoning-details",
    source: "synthetic",
    model: "synthetic",
    mode: "chat",
    request: { messages: [{ role: "user", content: "say ok" }] },
    wireRequest: null,
    response: {
      status: 200,
      contentType: "application/json",
      body: {
        id: "r1",
        object: "chat.completion",
        created: 1,
        model: "synthetic",
        choices: [
          {
            index: 0,
            finish_reason: "stop",
            message: {
              role: "assistant",
              content: "ok",
              reasoning: "short",
              reasoning_details: [{ type: "reasoning.text", text: "short" }],
            },
          },
        ],
        usage: { prompt_tokens: 5, completion_tokens: 3, total_tokens: 8 },
      },
    },
    expected: {
      result: {
        text: "ok",
        toolCalls: [],
        usage: { input: 5, output: 3 },
        stop: "end",
        finishReason: "stop",
        model: "synthetic",
        extra: {
          reasoning: "short",
          reasoning_details: [{ type: "reasoning.text", text: "short" }],
        },
      },
    },
  },
  {
    provider: "openai",
    case: "synthetic-rate-limit",
    source: "synthetic",
    model: "synthetic",
    mode: "chat",
    request: { messages: [{ role: "user", content: "hi" }] },
    wireRequest: null,
    response: {
      status: 429,
      contentType: "application/json",
      retryAfter: "7",
      body: {
        error: { message: "Rate limit reached", type: "requests", code: "rate_limit_exceeded" },
      },
    },
    expected: {
      error: {
        kind: "rate_limit",
        status: 429,
        retryable: true,
        retryAfterMs: 7000,
        code: "rate_limit_exceeded",
      },
    },
  },
  {
    provider: "openrouter",
    case: "synthetic-error-mid-stream",
    source: "synthetic",
    model: "synthetic",
    mode: "stream",
    request: { messages: [{ role: "user", content: "hi" }] },
    wireRequest: null,
    response: {
      status: 200,
      contentType: "text/event-stream",
      sse: [
        chunk({ role: "assistant", content: "Hel" }),
        JSON.stringify({ error: { message: "upstream provider failed", code: 502 } }),
      ],
    },
    expected: { error: { kind: "server", status: undefined, retryable: true, code: "502" } },
  },
];

let server: Awaited<ReturnType<typeof replayServer>>;
beforeAll(async () => {
  server = await replayServer();
});
afterAll(async () => {
  await server?.close();
});

const recorded = loadFixtures(join(import.meta.dirname, "fixtures"));

async function replay(fixture: Fixture) {
  server.serve(fixture.response);
  const transport = createTransport({
    provider: PROVIDERS[fixture.provider as ProviderId],
    apiKey: "replay-not-a-key",
    model: fixture.model,
    baseURL: server.url,
  });
  try {
    const result =
      fixture.mode === "stream"
        ? (await collect(transport.stream(fixture.request))).result
        : await transport.chat(fixture.request);
    return { result };
  } catch (error) {
    const { message: _message, ...rest } = toProviderError(error);
    return { error: rest };
  }
}

describe("replay", () => {
  for (const fixture of [...SYNTHETIC, ...recorded.map((r) => r.fixture)]) {
    test(`${fixture.provider} ${fixture.case}`, async () => {
      const outcome = await replay(fixture);
      if (fixture.expected.error) {
        expect(outcome.error).toEqual(
          Object.fromEntries(
            Object.entries(fixture.expected.error).filter(([, v]) => v !== undefined),
          ),
        );
      } else {
        expect(outcome.error).toBeUndefined();
        expect(outcome.result).toEqual(fixture.expected.result);
      }
      if (fixture.wireRequest) expect(server.received()).toEqual(fixture.wireRequest);
    });
  }
});

describe("fixtures hold no secrets", () => {
  const patterns = [
    /authorization/i,
    /\bsk-[A-Za-z0-9_-]{16,}/,
    /\bsk-or-v1-[A-Za-z0-9]{16,}/,
    /\bAIza[0-9A-Za-z_-]{30,}/,
  ];
  const keys = Object.values(PROVIDERS)
    .map((p) => process.env[p.keyEnv]?.trim())
    .filter((k): k is string => Boolean(k && k.length >= 8));

  test.each(recorded.map((r) => r.path))("%s", (path) => {
    const text = readFileSync(path, "utf8");
    for (const pattern of patterns) expect(text).not.toMatch(pattern);
    for (const key of keys) expect(text.includes(key)).toBe(false);
  });

  test("the scan runs even with no recorded fixtures", () => {
    expect(patterns.length).toBeGreaterThan(0);
  });
});
