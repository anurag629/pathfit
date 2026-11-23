// P05.T07: the projection from stored entries to provider messages, one case per shape.
import { describe, expect, test } from "vitest";
import type { StoredCall, StoredConfirmation, StoredEntry } from "./entries.ts";
import type { ExecutionStatus } from "./executions.ts";
import { CONFIRMED, project } from "./project.ts";

const AT = "2026-11-19T10:00:00.000Z";
let seq = 0;

function user(text: string): StoredEntry {
  seq++;
  return { id: `u${seq}`, session: "s", seq, turn: 1, kind: "user", at: AT, text, calls: [] };
}

function assistant(
  text: string,
  calls: StoredCall[] = [],
  extra: { provider?: string; extra_json?: string } = {},
): StoredEntry {
  seq++;
  return {
    id: `a${seq}`,
    session: "s",
    seq,
    turn: 1,
    kind: "assistant",
    at: AT,
    text,
    provider: extra.provider ?? "openai",
    ...(extra.extra_json ? { extra_json: extra.extra_json } : {}),
    calls,
  };
}

function call(
  order: number,
  name: string,
  status: ExecutionStatus,
  result?: string,
  extraJson?: string,
): StoredCall {
  return {
    order,
    call: {
      id: `c${order}`,
      provider_id: `p${order}`,
      name,
      args_json: `{"n":${order}}`,
      ...(extraJson ? { extra_json: extraJson } : {}),
    },
    execution: {
      id: `x${order}`,
      session: "s",
      turn: 1,
      status,
      ...(result !== undefined ? { result_text: result } : {}),
    },
  };
}

function marker(kind: "cancel_requested" | "turn_finish"): StoredEntry {
  seq++;
  return { id: `m${seq}`, session: "s", seq, turn: 1, kind, at: AT, calls: [] };
}

describe("project", () => {
  test("a plain exchange", () => {
    expect(project([user("hi"), assistant("hello"), marker("turn_finish")], "openai")).toEqual([
      { role: "user", content: "hi" },
      { role: "assistant", content: "hello" },
    ]);
  });

  test("tool calls are followed by their results, in call order", () => {
    const messages = project(
      [
        user("go"),
        assistant("", [call(0, "a", "completed", "A"), call(1, "b", "rejected", "no")]),
        assistant("done"),
      ],
      "openai",
    );
    expect(messages).toEqual([
      { role: "user", content: "go" },
      {
        role: "assistant",
        content: "",
        toolCalls: [
          { id: "p0", name: "a", argumentsJson: '{"n":0}' },
          { id: "p1", name: "b", argumentsJson: '{"n":1}' },
        ],
      },
      { role: "tool", toolCallId: "p0", content: "A" },
      { role: "tool", toolCallId: "p1", content: "no" },
      { role: "assistant", content: "done" },
    ]);
  });

  test("every finished state gives the model its stored text", () => {
    const states: ExecutionStatus[] = [
      "completed",
      "failed",
      "rejected",
      "interrupted",
      "cancelled",
    ];
    const messages = project(
      [
        user("x"),
        assistant(
          "",
          states.map((s, i) => call(i, "t", s, s)),
        ),
      ],
      "openai",
    );
    expect(messages.filter((m) => m.role === "tool").map((m) => m.content)).toEqual(states);
  });

  test("a confirmed card's result says the user confirmed it; a failed apply doesn't", () => {
    const card = (state: "confirmed" | "pending"): StoredConfirmation => ({
      id: "f",
      session: "s",
      state,
      tool: "t",
      payload_json: "{}",
      payload_hash: "h",
      preview_json: "{}",
      created_at: AT,
      expires_at: AT,
    });
    const saved = {
      ...call(0, "t", "completed", "Created the profile u-1."),
      confirmation: card("confirmed"),
    };
    const broke = call(1, "t", "completed", "The city is unknown.");
    broke.execution.is_error = true;
    broke.confirmation = card("confirmed");
    const plain = call(2, "t", "completed", "Read it.");
    const messages = project([user("x"), assistant("", [saved, broke, plain])], "openai");
    expect(messages.filter((m) => m.role === "tool").map((m) => m.content)).toEqual([
      `${CONFIRMED} Created the profile u-1.`,
      "The city is unknown.",
      "Read it.",
    ]);
  });

  test("provider extras go back only to the provider that made them", () => {
    const entries = [
      user("x"),
      assistant("", [call(0, "t", "completed", "ok", '{"extra_content":{"sig":"abc"}}')], {
        provider: "gemini",
        extra_json: '{"reasoning":"r"}',
      }),
    ];
    const gemini = project(entries, "gemini")[1];
    expect(gemini).toMatchObject({
      extra: { reasoning: "r" },
      toolCalls: [{ extra: { extra_content: { sig: "abc" } } }],
    });
    const openai = project(entries, "openai")[1];
    expect(openai).not.toHaveProperty("extra");
    expect(openai?.role === "assistant" && openai.toolCalls?.[0]).not.toHaveProperty("extra");
  });

  test("cancel and turn markers add nothing", () => {
    expect(
      project([user("a"), marker("cancel_requested"), marker("turn_finish"), user("b")], "openai"),
    ).toEqual([
      { role: "user", content: "a" },
      { role: "user", content: "b" },
    ]);
  });

  test.each(["pending", "running"] as const)("a %s call can't be sent to the model", (status) => {
    expect(() => project([user("x"), assistant("", [call(0, "t", status)])], "openai")).toThrow(
      /has no result yet/,
    );
  });
});
