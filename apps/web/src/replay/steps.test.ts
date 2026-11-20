import { describe, expect, test } from "vitest";
import type { ChatCall, ChatItem } from "../chat/model.ts";
import { executionOf, itemsAt, stepLine, stepOfExecution, stepsOf } from "./steps.ts";

const propose: ChatCall = {
  callId: "c1",
  executionId: "x1",
  name: "propose_profile_changes",
  status: "completed",
  text: "Saved. 1 project.",
  isError: false,
  cards: [{ kind: "profile", src: "exec:x1" }],
  confirmation: {
    id: "f1",
    state: "confirmed",
    payloadHash: "h",
    preview: {
      changes: ["Project: Ad events pipeline, 2025-03 to now"],
      claims: [
        { name: "Apache Kafka", before: null },
        { name: "ClickHouse", before: null },
        { name: "Go", before: { level: 4, years: 6.1 } },
      ],
    },
    expiresAt: "2026-11-20T10:00:00Z",
  },
};

const builder: ChatItem[] = [
  { kind: "user", text: "Since March 2025 I've been building an ad events pipeline." },
  { kind: "assistant", text: "", calls: [propose] },
  { kind: "assistant", text: "Saved. What else have you built with Kafka?", calls: [] },
];

describe("the replay's steps", () => {
  test("a builder turn: the message, the call, the card, the reply", () => {
    const steps = stepsOf(builder);
    expect(steps.map((s) => s.kind)).toEqual(["user", "tool", "card", "reply"]);
    expect(steps.map((s) => stepLine(s, builder))).toEqual([
      "Since March 2025 I've been building an ad events pipeline.",
      "propose_profile_changes",
      "Confirmed: 1 change, 2 new skills",
      "Saved. What else have you built with Kafka?",
    ]);
  });

  test("before its card, a call shows as made and running, with nothing saved yet", () => {
    const steps = stepsOf(builder);
    const atTool = itemsAt(builder, steps, 1);
    expect(atTool).toHaveLength(2);
    const call = (atTool[1] as Extract<ChatItem, { kind: "assistant" }>).calls[0];
    expect(call).toMatchObject({ status: "running", confirmation: null, cards: [], text: null });
    const atCard = itemsAt(builder, steps, 2);
    expect((atCard[1] as Extract<ChatItem, { kind: "assistant" }>).calls[0]).toBe(propose);
    expect(itemsAt(builder, steps, 3)).toHaveLength(3);
  });

  test("a fact's execution opens its card's step; a call with no card shows its own facts", () => {
    const steps = stepsOf(builder);
    expect(stepOfExecution(builder, steps, "x1")).toBe(2);
    expect(stepOfExecution(builder, steps, "nope")).toBeUndefined();
    expect(executionOf(steps[1] as (typeof steps)[number], builder)).toBeUndefined();
    expect(executionOf(steps[2] as (typeof steps)[number], builder)).toBe(propose);

    const brief: ChatCall = {
      ...propose,
      callId: "c2",
      executionId: "x2",
      name: "update_brief",
      cards: [{ kind: "brief" }],
      confirmation: null,
    };
    const search: ChatCall = {
      ...brief,
      callId: "c3",
      executionId: "x3",
      name: "search_candidates",
      cards: [{ kind: "results", total: 313, results: [] }],
    };
    const hiring: ChatItem[] = [
      { kind: "user", text: "Find me someone for job A." },
      { kind: "assistant", text: "Saving the brief, then searching.", calls: [brief, search] },
    ];
    const hs = stepsOf(hiring);
    expect(hs.map((s) => s.kind)).toEqual(["user", "reply", "tool", "tool", "card"]);
    expect(executionOf(hs[2] as (typeof hs)[number], hiring)).toBe(brief);
    expect(executionOf(hs[3] as (typeof hs)[number], hiring)).toBeUndefined();
    expect(stepOfExecution(hiring, hs, "x3")).toBe(4);
    expect(stepLine(hs[4] as (typeof hs)[number], hiring)).toBe("313 builders ranked.");
  });
});
