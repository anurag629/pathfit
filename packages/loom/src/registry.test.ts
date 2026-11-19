// P05.T04: lanes scope the toolset; the registry refuses what isn't allowed, with readable reasons.
import { describe, expect, test } from "vitest";
import { z } from "zod";
import { defineLane, defineTool, ToolRegistry, toolSpec } from "./registry.ts";

const readNote = defineTool({
  name: "read_note",
  description: "Read a note",
  kind: "read",
  input: z.object({ id: z.string().describe("The note id") }),
  execute: ({ id }) => ({ text: `note ${id}` }),
});

const saveNote = defineTool({
  name: "save_note",
  description: "Save a note after the user confirms",
  kind: "confirm",
  input: z.object({ text: z.string().min(1), tags: z.array(z.string()).default([]) }),
  prepare: (args) => ({ payload: args, preview: args }),
  apply: () => ({ text: "saved" }),
});

const registry = new ToolRegistry(
  [readNote, saveNote],
  [
    defineLane({ id: "notes", system: "You keep notes.", tools: ["read_note", "save_note"] }),
    defineLane({ id: "reader", system: "You read notes.", tools: ["read_note"] }),
  ],
);

describe("ToolRegistry", () => {
  test("an unknown lane is an error, never a default toolset", () => {
    expect(() => registry.specs("nope")).toThrow(expect.objectContaining({ kind: "unknown_lane" }));
    expect(() => registry.decide("nope", "read_note", "{}")).toThrow(
      expect.objectContaining({ kind: "unknown_lane" }),
    );
  });

  test("each lane sends only its own tools", () => {
    expect(registry.specs("reader").map((s) => s.name)).toEqual(["read_note"]);
    expect(registry.specs("notes").map((s) => s.name)).toEqual(["read_note", "save_note"]);
  });

  test.each([
    ["an unknown tool", "reader", "drop_table", "{}", /no tool named drop_table/],
    [
      "a tool outside the lane",
      "reader",
      "save_note",
      '{"text":"x"}',
      /isn't available in the reader lane/,
    ],
    ["arguments that aren't JSON", "reader", "read_note", "{id:", /weren't valid JSON/],
    [
      "arguments that fail the schema",
      "reader",
      "read_note",
      '{"id":3}',
      /Invalid arguments for read_note/,
    ],
  ])("refuses %s", (_, lane, name, args, reason) => {
    const decision = registry.decide(lane, name, args);
    expect("reason" in decision && decision.reason).toMatch(reason);
  });

  test("accepts a valid call and applies schema defaults", () => {
    const decision = registry.decide("notes", "save_note", '{"text":"hello"}');
    expect(decision).toMatchObject({ args: { text: "hello", tags: [] } });
    expect(registry.decide("notes", "read_note", "")).toMatchObject({
      reason: expect.stringMatching(/Invalid arguments/),
    });
  });

  test("tool specs are plain object schemas built from zod", () => {
    const spec = toolSpec(saveNote);
    expect(spec.parameters).not.toHaveProperty("$schema");
    expect(spec.parameters).toMatchObject({
      type: "object",
      properties: { text: { type: "string", minLength: 1 }, tags: { type: "array" } },
      required: ["text"],
    });
    expect(toolSpec(readNote).parameters).toMatchObject({
      properties: { id: { description: "The note id" } },
    });
  });

  test("bad definitions fail at startup", () => {
    expect(() => new ToolRegistry([readNote, readNote], [])).toThrow(/defined twice/);
    expect(
      () => new ToolRegistry([readNote], [{ id: "x", system: "", tools: ["save_note"] }]),
    ).toThrow(/unknown tool save_note/);
    expect(
      () =>
        new ToolRegistry(
          [
            defineTool({
              name: "bad name!",
              description: "",
              kind: "read",
              input: z.object({}),
              execute: () => ({}),
            }),
          ],
          [],
        ),
    ).toThrow(/bad tool name/);
  });
});
