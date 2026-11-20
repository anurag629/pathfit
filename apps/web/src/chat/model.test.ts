import type { ServerEvent, SessionView } from "@pathfit/contracts";
import { describe, expect, it } from "vitest";
import {
  answered,
  applyEvent,
  type ChatItem,
  fromView,
  latestCard,
  savedCount,
  storedError,
  toolLine,
  toolSummary,
  waitingCard,
} from "./model.ts";

const S = "s-1";
const later = new Date(Date.now() + 10 * 60_000).toISOString();

function run(events: ServerEvent[], start: ChatItem[] = []): ChatItem[] {
  return events.reduce(applyEvent, start);
}

describe("applyEvent", () => {
  it("groups a response's text and calls, and starts a new turn after the results", () => {
    const items = run([
      { type: "text_delta", session: S, text: "Let me " },
      { type: "text_delta", session: S, text: "look." },
      { type: "tool_call", session: S, callId: "c1", name: "update_brief", args: {} },
      { type: "tool_call", session: S, callId: "c2", name: "search_candidates", args: {} },
      {
        type: "card",
        session: S,
        callId: "c2",
        card: { kind: "results", total: 313, results: [] },
      },
      {
        type: "tool_done",
        session: S,
        callId: "c1",
        name: "update_brief",
        status: "completed",
        text: "Brief saved.\nMore",
        isError: false,
      },
      {
        type: "tool_done",
        session: S,
        callId: "c2",
        name: "search_candidates",
        status: "completed",
        text: "313 ranked",
        isError: false,
      },
      { type: "text_delta", session: S, text: "Joris leads." },
    ]);
    expect(items).toHaveLength(2);
    const [first, second] = items;
    expect(first).toMatchObject({ kind: "assistant", text: "Let me look." });
    expect(first?.kind === "assistant" && first.calls.map((c) => [c.name, c.status])).toEqual([
      ["update_brief", "completed"],
      ["search_candidates", "completed"],
    ]);
    expect(second).toEqual({ kind: "assistant", text: "Joris leads.", calls: [] });
    expect(latestCard(items, "results")).toMatchObject({ total: 313 });
  });

  it("puts a confirmation card on its call and waits for it", () => {
    const items = run([
      { type: "tool_call", session: S, callId: "c1", name: "propose_profile_changes", args: {} },
      {
        type: "card",
        session: S,
        callId: "c1",
        card: {
          kind: "confirmation",
          confirmationId: "k1",
          payloadHash: "h1",
          tool: "propose_profile_changes",
          preview: { title: "Update Inês Duarte's profile?", changes: [] },
          expiresAt: later,
        },
      },
      { type: "done", session: S, status: "blocked" },
    ]);
    const call = waitingCard(items);
    expect(call?.status).toBe("pending");
    expect(call?.confirmation).toMatchObject({ id: "k1", payloadHash: "h1", state: "pending" });
    expect(call?.cards).toEqual([]);

    const confirmed = run(
      [
        {
          type: "tool_done",
          session: S,
          callId: "c1",
          name: "propose_profile_changes",
          status: "completed",
          text: "Saved.",
          isError: false,
        },
      ],
      answered(items, "k1", "confirmed"),
    );
    expect(waitingCard(confirmed)).toBeUndefined();
    expect(savedCount(confirmed)).toBe(1);
    expect(savedCount(answered(items, "k1", "rejected"))).toBe(0);
  });

  it("doesn't wait on an expired card", () => {
    const items = run([
      { type: "tool_call", session: S, callId: "c1", name: "apply_to_job", args: {} },
      {
        type: "card",
        session: S,
        callId: "c1",
        card: {
          kind: "confirmation",
          confirmationId: "k1",
          payloadHash: "h1",
          tool: "apply_to_job",
          preview: {},
          expiresAt: new Date(Date.now() - 1000).toISOString(),
        },
      },
    ]);
    expect(waitingCard(items)).toBeUndefined();
  });

  it("shows an error event as a note with its code", () => {
    const items = run([{ type: "error", session: S, kind: "provider", message: "Bad key" }]);
    expect(items).toEqual([{ kind: "note", tone: "error", text: "Bad key", code: "provider" }]);
  });
});

describe("fromView", () => {
  it("builds the same items from a stored session, with stops as notes", () => {
    const view: SessionView = {
      session: { id: S, lane: "builder", subject: "h-ines", title: "Ad events", created_at: "" },
      status: "idle",
      items: [
        { kind: "user", turn: 1, at: "", text: "Hello" },
        {
          kind: "assistant",
          turn: 1,
          at: "",
          text: "",
          provider: "openai",
          model: "m",
          usage: { input: 1, output: 1 },
          calls: [
            {
              callId: "c1",
              executionId: "x1",
              name: "propose_profile_changes",
              args: {},
              status: "completed",
              resultText: "Saved.",
              isError: false,
              cards: [{ kind: "confirmation" }, { kind: "profile", src: "exec:e1" }],
              confirmation: {
                id: "k1",
                state: "confirmed",
                payloadHash: "h",
                preview: {},
                expiresAt: later,
              },
            },
          ],
        },
        { kind: "turn_end", turn: 1, at: "", reason: "end", error: null },
        { kind: "user", turn: 2, at: "", text: "More" },
        { kind: "turn_end", turn: 2, at: "", reason: "cancelled", error: null },
      ],
    };
    const items = fromView(view);
    expect(items.map((i) => i.kind)).toEqual(["user", "assistant", "user", "note"]);
    expect(savedCount(items)).toBe(1);
    expect(latestCard(items, "profile")).toEqual({ kind: "profile", src: "exec:e1" });
    expect(latestCard(items, "confirmation")).toBeUndefined();
  });

  it("keeps a failed turn's kind as its code, so a refused key says so after a reload", () => {
    expect(storedError("auth: auth: 401 Incorrect API key provided: [redacted]")).toEqual({
      text: "401 Incorrect API key provided: [redacted]",
      code: "provider_auth",
    });
    expect(storedError("timeout: the model didn't answer within 60000 ms").code).toBe(
      "provider_timeout",
    );
    expect(storedError(null)).toEqual({ text: "The turn failed." });
    expect(storedError("no kind here")).toEqual({ text: "no kind here" });
  });
});

describe("stream errors", () => {
  it("a provider failure becomes a provider_ note; other codes stay as they are", () => {
    const items = run([
      { type: "error", session: S, kind: "rate_limit", message: "rate_limit: 429 slow down" },
      { type: "error", session: S, kind: "busy", message: "already running" },
    ]);
    expect(items).toEqual([
      { kind: "note", tone: "error", text: "429 slow down", code: "provider_rate_limit" },
      { kind: "note", tone: "error", text: "already running", code: "busy" },
    ]);
  });
});

describe("toolSummary", () => {
  it("keeps the first line and shortens a long one", () => {
    expect(toolSummary("One\nTwo")).toBe("One");
    expect(toolSummary(null)).toBeNull();
    expect(toolSummary("x".repeat(200))?.length).toBe(158);
  });
});

describe("toolLine", () => {
  const call = {
    callId: "c",
    name: "search_candidates",
    status: "completed",
    text: "Search 0269bd36-9b81-4b3e-bd2c-7b315616fb10: 304 builders ranked. Role: x",
    isError: false,
    cards: [] as { kind: string; [k: string]: unknown }[],
    confirmation: null,
  };

  it("reads the card the tool sent, not the model-facing text", () => {
    expect(toolLine({ ...call, cards: [{ kind: "results", total: 304 }] })).toBe(
      "304 builders ranked.",
    );
    expect(
      toolLine({
        ...call,
        name: "update_brief",
        cards: [
          {
            kind: "brief",
            brief: {
              requirements: [
                { name: "Apache Kafka", must: true },
                { name: "dbt", must: false },
              ],
            },
          },
        ],
      }),
    ).toBe("Brief saved. Must have: Apache Kafka.");
  });

  it("falls back to the first sentence without run ids", () => {
    expect(toolLine(call)).toBe("Search 304 builders ranked.");
  });

  it("says what a card waits for and what became of it", () => {
    const conf = {
      id: "k",
      state: "pending",
      payloadHash: "h",
      preview: { changes: ["a"], builder: { name: "Inês Duarte" } },
      expiresAt: later,
    };
    expect(toolLine({ ...call, confirmation: conf })).toBe("1 change for Inês Duarte to confirm.");
    expect(
      toolLine({
        ...call,
        cards: [{ kind: "profile", src: "exec:e" }],
        confirmation: { ...conf, state: "confirmed" },
      }),
    ).toBe("Saved.");
    expect(
      toolLine({
        ...call,
        name: "apply_to_job",
        text: "Applied to Data Engineer at Emberbrook Shield as match (67). More.",
        confirmation: { ...conf, state: "confirmed", preview: { changes: ["a"] } },
      }),
    ).toBe("Applied to Data Engineer at Emberbrook Shield as match (67).");
    expect(toolLine({ ...call, confirmation: { ...conf, preview: {} } })).toBe(
      "Waiting for your confirm.",
    );
    expect(toolLine({ ...call, confirmation: { ...conf, state: "superseded" } })).toBe(
      "Not saved.",
    );
  });
});
