// P02.T02 to T04: the provider matrix, against the real APIs.
//
//   PATHFIT_LIVE=1 pnpm exec vitest run tools/spike/providers/live.test.ts
//
// Runs only with PATHFIT_LIVE=1, a key in .env, and a model (providers.ts or *_MODEL). Never in
// CI. Every exchange is saved as a fixture (bodies only, no headers) for replay.test.ts, and every
// outcome is appended to tools/spike/.results/ for plan/spikes/providers.md. Prompts are synthetic
// hiring text. A full run is a few dozen short requests per provider.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { REPO_ROOT, record } from "../common.ts";
import { type Fixture, recordingFetch, saveFixture } from "./fixtures.ts";
import { type ChatResult, type Message, type ProviderError, toProviderError } from "./normalize.ts";
import { apiKey, modelFor, PROVIDERS, type ProviderConfig } from "./providers.ts";
import { type JsonSchema, RULES, sanitizeSchema } from "./sanitize.ts";
import { type ChatRequest, collect, createTransport, type ToolSpec } from "./transport.ts";

const LIVE = process.env.PATHFIT_LIVE === "1";
const envFile = join(REPO_ROOT, ".env");
if (LIVE && existsSync(envFile)) process.loadEnvFile(envFile);

const SEARCH: ToolSpec = {
  name: "search_builders",
  description: "Search builder (developer) profiles by skill. Returns matching builders.",
  parameters: {
    type: "object",
    properties: {
      skill: { type: "string", description: "One skill, like Rust or React" },
      city: { type: "string", description: "Optional city" },
    },
    required: ["skill"],
  },
};
const GET_JOB: ToolSpec = {
  name: "get_job",
  description: "Fetch one job post by its id.",
  parameters: {
    type: "object",
    properties: { job_id: { type: "string" } },
    required: ["job_id"],
  },
};

/** One schema feature per probe, to find exactly what a provider rejects. */
const SCHEMA_PROBES: Record<string, JsonSchema> = {
  enum: { type: "string", enum: ["junior", "mid", "senior"] },
  minimum_maximum: { type: "integer", minimum: 0, maximum: 40 },
  default: { type: "integer", default: 2 },
  pattern: { type: "string", pattern: "^[A-Z]{2}$" },
  format_date: { type: "string", format: "date" },
  nullable_type_array: { type: ["boolean", "null"] },
  const: { const: "builder" },
  any_of: { anyOf: [{ type: "number" }, { type: "string" }] },
  array_min_items: { type: "array", items: { type: "string" }, minItems: 1 },
  array_of_objects: {
    type: "array",
    items: {
      type: "object",
      properties: { field: { type: "string" }, value: { type: "string" } },
      required: ["field", "value"],
    },
  },
  additional_properties_false: {
    type: "object",
    properties: { a: { type: "string" } },
    additionalProperties: false,
  },
};

const KITCHEN_SINK: JsonSchema = {
  type: "object",
  $defs: {
    Location: {
      type: "object",
      properties: { city: { type: "string" }, country: { type: "string", pattern: "^[A-Z]{2}$" } },
      required: ["city"],
      additionalProperties: false,
    },
  },
  properties: {
    skills: { type: "array", items: { type: "string" }, minItems: 1 },
    seniority: { type: "string", enum: ["junior", "mid", "senior", "staff"] },
    min_years: { type: "integer", minimum: 0, maximum: 40, default: 2 },
    location: { $ref: "#/$defs/Location" },
    remote: { type: ["boolean", "null"] },
    kind: { const: "builder" },
    available_from: { type: "string", format: "date" },
    salary: { anyOf: [{ type: "number" }, { type: "string" }] },
    filters: SCHEMA_PROBES.array_of_objects,
  },
  required: ["skills"],
  additionalProperties: false,
};

function short(error: ProviderError): object {
  return { ...error, message: error.message.slice(0, 300) };
}

function runner(provider: ProviderConfig) {
  const key = apiKey(provider) as string;
  const model = modelFor(provider) as string;

  async function run(
    caseName: string,
    request: ChatRequest,
    mode: "chat" | "stream" = "chat",
    options: { apiKey?: string; save?: boolean } = {},
  ): Promise<{ result?: ChatResult; error?: ProviderError; argChunks?: number }> {
    const rec = recordingFetch();
    const transport = createTransport({
      provider,
      apiKey: options.apiKey ?? key,
      model,
      fetch: rec.fetch,
      timeoutMs: 120_000,
      // Free tiers answer 503 "high demand" now and then. The SDK retries 429 and 5xx with
      // backoff and honors Retry-After; whatever still fails is recorded as the outcome.
      maxRetries: 2,
    });
    let result: ChatResult | undefined;
    let error: ProviderError | undefined;
    let argChunks: number | undefined;
    try {
      if (mode === "stream") {
        const { events, result: r } = await collect(transport.stream(request));
        argChunks = events.filter((e) => e.type === "tool_call_args").length;
        result = r;
      } else {
        result = await transport.chat(request);
      }
    } catch (e) {
      error = toProviderError(e);
    }
    const exchange = rec.last();
    if (exchange && options.save !== false) {
      const { message: _m, ...errorRest } = error ?? { message: "" };
      const fixture: Fixture = {
        provider: provider.id,
        case: caseName,
        source: "recorded",
        recordedAt: new Date().toISOString(),
        model,
        mode,
        request,
        wireRequest: exchange.wireRequest,
        response: exchange.response,
        expected: error
          ? { error: errorRest as Omit<ProviderError, "message"> }
          : { result: result as ChatResult },
      };
      saveFixture(fixture);
    }
    record(`provider ${provider.id} ${caseName}`, {
      model,
      ...(result
        ? {
            stop: result.stop,
            finishReason: result.finishReason,
            calls: result.toolCalls.map((c) => ({
              name: c.name,
              args: c.argumentsJson,
              extraKeys: Object.keys(c.extra ?? {}),
            })),
            text: result.text.slice(0, 120),
            usage: result.usage,
            extraKeys: Object.keys(result.extra ?? {}),
          }
        : {}),
      ...(argChunks !== undefined ? { argChunks } : {}),
      ...(error ? { error: short(error) } : {}),
    });
    return {
      ...(result ? { result } : {}),
      ...(error ? { error } : {}),
      ...(argChunks !== undefined ? { argChunks } : {}),
    };
  }
  return { run, model };
}

const user = (content: string): Message => ({ role: "user", content });

for (const provider of Object.values(PROVIDERS)) {
  const ready = LIVE && Boolean(apiKey(provider)) && Boolean(modelFor(provider));
  describe.skipIf(!ready)(`live ${provider.id}`, { timeout: 180_000 }, () => {
    const { run } = runner(provider);

    test("single tool call, then a full round trip", async () => {
      const first = await run("single-tool-call", {
        messages: [user("Find builders who know Rust. Use the search tool.")],
        tools: [SEARCH],
        toolChoice: "auto",
      });
      expect(first.error).toBeUndefined();
      const call = first.result?.toolCalls[0];
      expect(call?.name).toBe("search_builders");
      expect(JSON.parse(call?.argumentsJson ?? "{}").skill).toMatch(/rust/i);

      const history: Message[] = [
        user("Find builders who know Rust. Use the search tool."),
        {
          role: "assistant",
          content: first.result?.text ?? "",
          toolCalls: first.result?.toolCalls ?? [],
          ...(first.result?.extra ? { extra: first.result.extra } : {}),
        },
        ...(first.result?.toolCalls ?? []).map(
          (c): Message => ({
            role: "tool",
            toolCallId: c.id,
            content: JSON.stringify([{ name: "Ana Ruiz", skills: ["Rust", "Go"], city: "Lisbon" }]),
          }),
        ),
      ];
      const second = await run("round-trip", { messages: history, tools: [SEARCH] });
      expect(second.error).toBeUndefined();
      expect(second.result?.text).toMatch(/ana/i);

      // Does the provider insist on getting its opaque data back? Strip it and see.
      const hadExtra = first.result?.toolCalls.some((c) => c.extra) || Boolean(first.result?.extra);
      if (hadExtra) {
        const stripped = history.map((m) => {
          if (m.role !== "assistant") return m;
          return {
            role: "assistant" as const,
            content: m.content,
            toolCalls: m.toolCalls?.map(({ extra: _e, ...c }) => c) ?? [],
          };
        });
        await run("round-trip-without-extra", { messages: stripped, tools: [SEARCH] });
      }
    });

    test("parallel tool calls", async () => {
      const out = await run("parallel-tool-calls", {
        messages: [
          user(
            "In one step, search for builders who know Go and also fetch job j-42. Call both tools at once.",
          ),
        ],
        tools: [SEARCH, GET_JOB],
        parallelToolCalls: true,
      });
      expect(out.error).toBeUndefined();
      expect(out.result?.toolCalls.length).toBeGreaterThanOrEqual(1);
    });

    test("streamed text", async () => {
      const out = await run(
        "stream-text",
        { messages: [user("Reply with exactly the word: ready")] },
        "stream",
      );
      expect(out.error).toBeUndefined();
      expect(out.result?.text).toMatch(/ready/i);
    });

    test("streamed tool-call deltas", async () => {
      const out = await run(
        "stream-tool-calls",
        {
          messages: [
            user(
              "In one step, search for builders who know Go and also fetch job j-42. Call both tools at once.",
            ),
          ],
          tools: [SEARCH, GET_JOB],
        },
        "stream",
      );
      expect(out.error).toBeUndefined();
      for (const call of out.result?.toolCalls ?? [])
        expect(() => JSON.parse(call.argumentsJson)).not.toThrow();
      expect(out.result?.stop).toBe("tool_use");
    });

    test("strict: true", async () => {
      await run("strict", {
        messages: [user("Find builders who know Rust in Lisbon.")],
        tools: [
          {
            ...SEARCH,
            strict: true,
            parameters: {
              type: "object",
              properties: { skill: { type: "string" }, city: { type: ["string", "null"] } },
              required: ["skill", "city"],
              additionalProperties: false,
            },
          },
        ],
        toolChoice: "required",
        rawSchemas: true,
      });
    });

    test("reasoning_effort values", async () => {
      for (const effort of ["none", "minimal", "low", "medium", "high"]) {
        await run(
          `reasoning-${effort}`,
          { messages: [user("Reply with ok.")], reasoningEffort: effort },
          "chat",
          {
            save: effort === "low",
          },
        );
      }
    });

    test("schema features, one at a time", async () => {
      for (const [name, schema] of Object.entries(SCHEMA_PROBES)) {
        await run(
          `schema-${name}`,
          {
            messages: [user("Reply with ok.")],
            tools: [
              {
                name: "probe",
                description: "A test tool.",
                parameters: { type: "object", properties: { value: schema } },
              },
            ],
            rawSchemas: true,
          },
          "chat",
          { save: false },
        );
      }
    });

    test("kitchen-sink schema, raw and sanitized", async () => {
      const tool = {
        name: "search_builders",
        description: "Search builders with filters.",
        parameters: KITCHEN_SINK,
      };
      const request = {
        messages: [
          user(
            "Find senior builders who know Rust and Go, based in Lisbon, Portugal (PT). Use the tool.",
          ),
        ],
        tools: [tool],
        toolChoice: "required" as const,
      };
      await run("kitchen-sink-raw", { ...request, rawSchemas: true });
      record(`provider ${provider.id} sanitizer rules`, RULES[provider.id]);
      record(`provider ${provider.id} sanitized schema`, sanitizeSchema(KITCHEN_SINK, provider.id));
      const sanitized = await run("kitchen-sink-sanitized", request);
      expect(sanitized.error).toBeUndefined();
    });

    test("error shapes: bad key and invalid schema", async () => {
      const badKey = await run("error-bad-key", { messages: [user("Reply with ok.")] }, "chat", {
        apiKey: "invalid-key-for-the-pathfit-spike",
      });
      expect(badKey.error?.kind).toBe("auth");
      await run("error-invalid-schema", {
        messages: [user("Reply with ok.")],
        tools: [
          {
            name: "broken",
            description: "x",
            parameters: { type: "object", properties: { x: { type: "not-a-type" } } },
          },
        ],
        rawSchemas: true,
      });
    });
  });
}

test.skipIf(LIVE)("live provider tests are off (set PATHFIT_LIVE=1 to run them)", () => {
  expect(LIVE).toBe(false);
});
