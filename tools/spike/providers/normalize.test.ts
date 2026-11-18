// P02.T01 and T05: the normalizer's small rules, with no network.
import { describe, expect, test } from "vitest";
import { retryAfterMs, toStop, toWire } from "./normalize.ts";
import { sanitizeSchema } from "./sanitize.ts";

describe("stop reasons", () => {
  test("tool calls win over the provider's finish reason", () => {
    expect(toStop("stop", 1)).toBe("tool_use");
    expect(toStop("tool_calls", 2)).toBe("tool_use");
  });
  test("plain finishes", () => {
    expect(toStop("stop", 0)).toBe("end");
    expect(toStop("length", 0)).toBe("max_tokens");
    expect(toStop("content_filter", 0)).toBe("filter");
    expect(toStop("tool_calls", 0)).toBe("other");
    expect(toStop(null, 0)).toBe("other");
  });
});

describe("retry-after", () => {
  test("seconds, milliseconds and HTTP dates", () => {
    expect(retryAfterMs(new Headers({ "retry-after": "3" }))).toBe(3000);
    expect(retryAfterMs(new Headers({ "retry-after-ms": "250", "retry-after": "3" }))).toBe(250);
    const now = Date.parse("2026-11-18T10:00:00Z");
    expect(retryAfterMs(new Headers({ "retry-after": "Wed, 18 Nov 2026 10:00:05 GMT" }), now)).toBe(
      5000,
    );
    expect(retryAfterMs(new Headers())).toBeUndefined();
  });
});

describe("toWire", () => {
  test("puts opaque provider data back on the call and the message", () => {
    const wire = toWire([
      {
        role: "assistant",
        content: "",
        extra: { reasoning_details: [{ type: "reasoning.text", text: "x" }] },
        toolCalls: [
          {
            id: "g1",
            name: "search_builders",
            argumentsJson: '{"skill":"Rust"}',
            extra: { extra_content: { google: { thought_signature: "c2ln" } } },
          },
        ],
      },
      { role: "tool", toolCallId: "g1", content: "[]" },
    ]);
    expect(wire[0]).toEqual({
      role: "assistant",
      content: "",
      reasoning_details: [{ type: "reasoning.text", text: "x" }],
      tool_calls: [
        {
          id: "g1",
          type: "function",
          function: { name: "search_builders", arguments: '{"skill":"Rust"}' },
          extra_content: { google: { thought_signature: "c2ln" } },
        },
      ],
    });
    expect(wire[1]).toEqual({ role: "tool", tool_call_id: "g1", content: "[]" });
  });
});

describe("schema sanitizer", () => {
  const schema = {
    type: "object",
    $defs: { City: { type: "object", properties: { name: { type: "string" } } } },
    properties: {
      city: { $ref: "#/$defs/City", description: "where" },
      remote: { type: ["boolean", "null"] },
      kind: { const: "builder" },
      format: { type: "string", format: "date" },
    },
    additionalProperties: false,
  };

  test("no rules: the schema passes through unchanged", () => {
    expect(sanitizeSchema(schema, "openai", {})).toEqual(schema);
  });

  test("rewrites when the rules ask for them", () => {
    const out = sanitizeSchema(schema, "gemini", {
      inlineRefs: true,
      nullableTypes: true,
      constToEnum: true,
      drop: ["additionalProperties", "format"],
    });
    expect(out).toEqual({
      type: "object",
      properties: {
        city: { type: "object", properties: { name: { type: "string" } }, description: "where" },
        remote: { type: "boolean", nullable: true },
        kind: { enum: ["builder"] },
        // A property named "format" is data and stays; the `format` keyword inside it goes.
        format: { type: "string" },
      },
    });
  });
});
