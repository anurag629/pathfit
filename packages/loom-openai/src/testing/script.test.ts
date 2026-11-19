// P05.T06: the fake provider can replay real P02 recordings. Every recorded success becomes the
// same ChatResult the normalizer produced live, and a Gemini tool call keeps its thought signature
// through the fake provider's stream.
import { join } from "node:path";
import { fakeProvider } from "@pathfit/loom/testing";
import { describe, expect, test } from "vitest";
import { collect } from "../transport.ts";
import { loadFixtures } from "./fixtures.ts";
import { scriptFromResponse } from "./script.ts";

const P02 = join(
  import.meta.dirname,
  "..",
  "..",
  "..",
  "..",
  "tools",
  "spike",
  "providers",
  "fixtures",
);
const recorded = loadFixtures(P02).filter(
  ({ fixture }) => fixture.source === "recorded" && fixture.expected.result,
);

describe("scriptFromResponse", () => {
  test("there are recordings to replay", () => {
    expect(recorded.length).toBeGreaterThan(20);
  });

  test.each(recorded.map((r) => [`${r.fixture.provider}/${r.fixture.case}`, r.fixture] as const))(
    "%s matches the recorded result",
    (_, fixture) => {
      expect(scriptFromResponse(fixture.response)).toEqual(fixture.expected.result);
    },
  );

  test("a Gemini tool call keeps its thought signature through the fake provider", async () => {
    const fixture = recorded.find(
      (r) => r.fixture.provider === "gemini" && r.fixture.case === "stream-tool-calls",
    )?.fixture;
    expect(fixture).toBeDefined();
    const step = scriptFromResponse(fixture?.response as NonNullable<typeof fixture>["response"]);
    expect(step.toolCalls[0]?.extra).toBeDefined();

    const provider = fakeProvider([step]);
    const { events, result } = await collect(provider.stream({ messages: [] }));
    expect(result.toolCalls).toEqual(step.toolCalls);
    expect(events.filter((e) => e.type === "tool_call_end")).toHaveLength(step.toolCalls.length);
    expect(provider.remaining()).toBe(0);
  });
});
