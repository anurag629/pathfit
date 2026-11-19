// P05.AC1 and T05, T09: confirmations, cancel, crash recovery, registry refusals, limits and
// provider errors, all through the fake provider and a real store.
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openStore } from "@pathfit/relate-kit";
import { describe, expect, test } from "vitest";
import { payloadHash } from "./confirm.ts";
import { entriesFrom, type StoredEntry } from "./entries.ts";
import type { ConfirmationCard, LoomEvent } from "./events.ts";
import { provenanceOf } from "./provenance.ts";
import { createLoom, type LoomOptions, RESULT_TEXT } from "./runner.ts";
import {
  callTools,
  type FakeStep,
  fakeProvider,
  NOTES_DDL,
  type NotesOptions,
  notesRegistry,
  quietLog,
  reply,
  seedNotes,
  tempDir,
  tempStore,
  testClock,
} from "./testing/index.ts";

async function until(check: () => boolean | Promise<boolean>, ms = 5000): Promise<void> {
  const deadline = Date.now() + ms;
  while (!(await check())) {
    if (Date.now() > deadline) throw new Error("timed out waiting");
    await new Promise((r) => setTimeout(r, 5));
  }
}

async function setup(
  steps: FakeStep[],
  options: { notes?: NotesOptions; loom?: Partial<LoomOptions>; lane?: string } = {},
) {
  const store = await tempStore(NOTES_DDL);
  await seedNotes(store);
  const clock = testClock();
  const provider = fakeProvider(steps);
  const events: LoomEvent[] = [];
  const loom = createLoom({
    store,
    registry: notesRegistry(options.notes),
    provider,
    log: quietLog,
    hooks: { onEvent: (e) => events.push(e) },
    ...clock,
    ...options.loom,
  });
  const id = await loom.createSession({ lane: options.lane ?? "notes" });
  const entries = () => entriesFrom(store, id, 1);
  const calls = async () => (await entries()).flatMap((e) => e.calls);
  const card = () =>
    events.find((e) => e.type === "card" && e.card.kind === "confirmation") as
      | { card: ConfirmationCard }
      | undefined;
  return { store, clock, provider, events, loom, id, entries, calls, card };
}

const kinds = (entries: StoredEntry[]) => entries.map((e) => `${e.turn}:${e.kind}`);
const toolMessages = (
  provider: { requests: { messages: { role: string; content?: string }[] }[] },
  i: number,
) => provider.requests[i]?.messages.filter((m) => m.role === "tool").map((m) => m.content);

const SAVE = callTools([["save_note", { text: "  Buy milk ", tags: ["Home", "home"] }]]);

describe("confirmations", () => {
  test("a pending confirmation blocks the run until the user answers", async () => {
    const t = await setup([SAVE, reply("Okay, not saved.")]);
    expect(await t.loom.send(t.id, "Save a note: buy milk")).toEqual({ status: "blocked" });
    expect(await t.loom.status(t.id)).toBe("blocked");
    const card = t.card()?.card;
    expect(card).toMatchObject({
      tool: "save_note",
      preview: { title: "Save this note?", text: "Buy milk", tags: ["home"] },
      payloadHash: payloadHash({ text: "Buy milk", tags: ["home"] }),
    });
    const [call] = await t.calls();
    expect(call?.execution.status).toBe("pending");
    expect(call?.confirmation?.state).toBe("pending");
    // Running again changes nothing while the user hasn't answered.
    expect(await t.loom.run(t.id)).toEqual({ status: "blocked" });
    expect(t.provider.requests).toHaveLength(1);
  });

  test("a rejected confirmation writes nothing and tells the model", async () => {
    const t = await setup([SAVE, reply("Okay, not saved.")]);
    await t.loom.send(t.id, "Save a note: buy milk");
    const card = t.card()?.card as ConfirmationCard;
    await t.loom.answer(t.id, card.confirmationId, { decision: "reject" });
    expect(await t.loom.run(t.id)).toEqual({ status: "idle", reason: "end" });

    const [call] = await t.calls();
    expect([call?.execution.status, call?.confirmation?.state]).toEqual(["rejected", "rejected"]);
    expect(toolMessages(t.provider, 1)).toEqual([RESULT_TEXT.rejectedByUser]);
    const notes = await t.store.read("MATCH (n:Note) RETURN count(n) AS n");
    expect(notes.rows).toEqual([{ n: 2 }]);
  });

  test("a confirm whose payload doesn't match the preview is refused; the stored one is applied", async () => {
    const t = await setup([SAVE, reply("Saved.")]);
    await t.loom.send(t.id, "Save a note: buy milk");
    const card = t.card()?.card as ConfirmationCard;

    const tampered = payloadHash({ text: "Buy milk and wire money", tags: ["home"] });
    await expect(
      t.loom.answer(t.id, card.confirmationId, { decision: "confirm", payloadHash: tampered }),
    ).rejects.toMatchObject({ kind: "payload_mismatch" });
    await expect(
      t.loom.answer(t.id, card.confirmationId, { decision: "confirm" }),
    ).rejects.toMatchObject({ kind: "payload_mismatch" });
    expect(await t.loom.status(t.id)).toBe("blocked");

    await t.loom.answer(t.id, card.confirmationId, {
      decision: "confirm",
      payloadHash: card.payloadHash,
    });
    await expect(
      t.loom.answer(t.id, card.confirmationId, { decision: "reject" }),
    ).rejects.toMatchObject({ kind: "not_pending" });
    expect(await t.loom.run(t.id)).toEqual({ status: "idle", reason: "end" });

    const [call] = await t.calls();
    const exec = call?.execution.id as string;
    expect([call?.execution.status, call?.confirmation?.state]).toEqual(["completed", "confirmed"]);
    const note = await t.store.read(
      "MATCH (n:Note {src: $src})-[r:TAGGED]->(t:Tag) RETURN n.text AS text, collect(t.name) AS tags, collect(r.src) AS rels",
      { src: `exec:${exec}` },
    );
    expect(note.rows).toEqual([{ text: "Buy milk", tags: ["home"], rels: [`exec:${exec}`] }]);
    expect(await provenanceOf(t.store, `exec:${exec}`)).toMatchObject({
      user_text: "Save a note: buy milk",
      tool: "save_note",
    });
    expect(t.events.some((e) => e.type === "card" && e.card.kind === "saved")).toBe(true);
    expect(toolMessages(t.provider, 1)).toEqual([`Saved the note as ${exec}.`]);
  });

  test("an unanswered confirmation expires", async () => {
    const t = await setup([SAVE, reply("It expired.")]);
    await t.loom.send(t.id, "Save a note: buy milk");
    const card = t.card()?.card as ConfirmationCard;
    t.clock.advance(31 * 60 * 1000);
    expect(await t.loom.status(t.id)).toBe("open");
    await expect(
      t.loom.answer(t.id, card.confirmationId, {
        decision: "confirm",
        payloadHash: card.payloadHash,
      }),
    ).rejects.toMatchObject({ kind: "not_pending" });
    expect(await t.loom.run(t.id)).toEqual({ status: "idle", reason: "end" });
    const [call] = await t.calls();
    expect([call?.execution.status, call?.confirmation?.state]).toEqual(["rejected", "expired"]);
    expect(toolMessages(t.provider, 1)).toEqual([RESULT_TEXT.expired]);
  });

  test("a new message instead of an answer closes the turn as superseded", async () => {
    const t = await setup([SAVE, reply("Sure, what instead?")]);
    await t.loom.send(t.id, "Save a note: buy milk");
    expect(await t.loom.send(t.id, "Actually, never mind")).toEqual({
      status: "idle",
      reason: "end",
    });
    expect(kinds(await t.entries())).toEqual([
      "1:user",
      "1:assistant",
      "1:turn_finish",
      "2:user",
      "2:assistant",
      "2:turn_finish",
    ]);
    const entries = await t.entries();
    expect(entries[2]?.reason).toBe("superseded");
    const [call] = await t.calls();
    expect([call?.execution.status, call?.confirmation?.state]).toEqual(["rejected", "superseded"]);
    // The model still sees the earlier turn, with the call's outcome.
    expect(toolMessages(t.provider, 1)).toEqual([RESULT_TEXT.supersededConfirmation]);
  });

  test("a prepare error is a rejection the model can fix", async () => {
    const t = await setup([callTools([["save_note", { text: "   " }]]), reply("It was empty.")]);
    expect(await t.loom.send(t.id, "Save an empty note")).toEqual({
      status: "idle",
      reason: "end",
    });
    const [call] = await t.calls();
    expect(call?.execution).toMatchObject({
      status: "rejected",
      result_text: "The note is empty.",
    });
    expect(call?.confirmation).toBeUndefined();
  });
});

describe("cancel", () => {
  test("during a model step: the cancel is stored first and nothing partial is kept", async () => {
    const t = await setup([{ hang: true }]);
    const running = t.loom.send(t.id, "Tell me everything");
    await until(() => t.provider.requests.length === 1);
    expect(await t.loom.status(t.id)).toBe("running");
    expect(await t.loom.cancel(t.id)).toBe(true);
    expect(await running).toEqual({ status: "idle", reason: "cancelled" });
    expect(kinds(await t.entries())).toEqual(["1:user", "1:cancel_requested", "1:turn_finish"]);
    expect(t.events.at(-1)).toMatchObject({ type: "turn_end", reason: "cancelled" });
  });

  test("during a tool: the running tool stops, later calls are cancelled", async () => {
    let entered = false;
    const t = await setup(
      [
        callTools([
          ["add_tag", { note: "n1", tag: "slow" }],
          ["read_notes", {}],
        ]),
      ],
      {
        notes: {
          beforeTag: (signal) =>
            new Promise((_, reject) => {
              entered = true;
              signal.addEventListener("abort", () => reject(signal.reason), { once: true });
            }),
        },
      },
    );
    const running = t.loom.send(t.id, "Tag n1 slowly");
    await until(() => entered);
    await t.loom.cancel(t.id);
    expect(await running).toEqual({ status: "idle", reason: "cancelled" });
    const entries = await t.entries();
    expect(kinds(entries)).toEqual([
      "1:user",
      "1:assistant",
      "1:cancel_requested",
      "1:turn_finish",
    ]);
    expect((await t.calls()).map((c) => c.execution.status)).toEqual(["failed", "cancelled"]);
    expect((await t.calls())[1]?.execution.result_text).toBe(RESULT_TEXT.cancelled);
    const tags = await t.store.read("MATCH (t:Tag) RETURN count(t) AS n");
    expect(tags.rows).toEqual([{ n: 0 }]);
  });

  test("while blocked: the turn closes at once and the confirmation is cancelled", async () => {
    const t = await setup([SAVE]);
    await t.loom.send(t.id, "Save a note: buy milk");
    expect(await t.loom.cancel(t.id)).toBe(true);
    expect(await t.loom.status(t.id)).toBe("idle");
    const [call] = await t.calls();
    expect([call?.execution.status, call?.confirmation?.state]).toEqual(["cancelled", "cancelled"]);
    expect(await t.loom.cancel(t.id)).toBe(false);
  });

  test("an outside abort without a cancel leaves the turn open for a later run", async () => {
    const t = await setup([{ hang: true }, reply("Back again.")]);
    const controller = new AbortController();
    const running = t.loom.send(t.id, "Hello", { signal: controller.signal });
    await until(() => t.provider.requests.length === 1);
    controller.abort();
    expect(await running).toEqual({ status: "open" });
    expect(await t.loom.status(t.id)).toBe("open");
    expect(await t.loom.run(t.id)).toEqual({ status: "idle", reason: "end" });
  });
});

describe("reload recovery", () => {
  test("a crash mid-tool reloads as interrupted and the tool never runs again", async () => {
    const dir = join(tempDir(), "store");
    const marker = join(tempDir(), "marker.txt");
    const child = spawnSync(
      process.execPath,
      [join(import.meta.dirname, "testing", "crash-child.ts"), dir, marker],
      { encoding: "utf8", timeout: 60_000 },
    );
    const report = {
      status: child.status,
      signal: child.signal,
      error: child.error?.message,
      stdout: child.stdout?.slice(-1500),
      stderr: child.stderr?.slice(-1500),
    };
    expect(child.signal, JSON.stringify(report)).toBe("SIGKILL");
    expect(readFileSync(marker, "utf8")).toBe("started\n");

    // A new process (here, this one) opens the store and runs the session again.
    const store = openStore(dir, { log: quietLog });
    const [row] = (await store.read("MATCH (s:Session) RETURN s.id AS id")).rows;
    const id = row?.id as string;
    const before = await entriesFrom(store, id, 1);
    expect(before.flatMap((e) => e.calls).map((c) => c.execution.status)).toEqual(["running"]);

    const provider = fakeProvider([reply("The tag was interrupted; please try again.")]);
    const loom = createLoom({ store, registry: notesRegistry(), provider, log: quietLog });
    expect(await loom.status(id)).toBe("open");
    expect(await loom.run(id)).toEqual({ status: "idle", reason: "end" });

    const after = await entriesFrom(store, id, 1);
    const [call] = after.flatMap((e) => e.calls);
    expect(call?.execution).toMatchObject({ status: "interrupted", is_error: true });
    expect(provider.requests[0]?.messages.at(-1)).toEqual({
      role: "tool",
      toolCallId: call?.call.provider_id,
      content: RESULT_TEXT.interrupted,
    });
    expect(readFileSync(marker, "utf8")).toBe("started\n");
  }, 90_000);
});

describe("refusals, limits and errors", () => {
  test("refused calls are rejected with reasons and the turn goes on", async () => {
    const t = await setup(
      [
        callTools([
          ["add_tag", { note: "n1", tag: "x" }],
          ["drop_everything", {}],
          ["read_notes", "{not json"],
        ]),
        reply("I can only read here."),
      ],
      { lane: "reader" },
    );
    expect(await t.loom.send(t.id, "Tag n1")).toEqual({ status: "idle", reason: "end" });
    const calls = await t.calls();
    expect(calls.map((c) => c.execution.status)).toEqual(["rejected", "rejected", "rejected"]);
    expect(toolMessages(t.provider, 1)).toEqual([
      expect.stringMatching(/isn't available in the reader lane/),
      expect.stringMatching(/no tool named drop_everything/),
      expect.stringMatching(/weren't valid JSON/),
    ]);
    expect(t.provider.requests[0]?.tools?.map((s) => s.name)).toEqual(["read_notes"]);
  });

  test("a turn stops at the step limit", async () => {
    const step = () => callTools([["read_notes", {}]]);
    const t = await setup([step(), step(), step()], { loom: { limits: { maxSteps: 2 } } });
    expect(await t.loom.send(t.id, "Keep reading")).toEqual({
      status: "idle",
      reason: "max_steps",
    });
    expect(t.provider.requests).toHaveLength(2);
  });

  test("a provider error ends the turn and is reported", async () => {
    const t = await setup([{ error: { kind: "auth", status: 401, retryable: false } }]);
    expect(await t.loom.send(t.id, "Hi")).toEqual({ status: "idle", reason: "error" });
    const entries = await t.entries();
    expect(kinds(entries)).toEqual(["1:user", "1:turn_finish"]);
    expect(entries[1]?.error).toMatch(/^auth: /);
    expect(t.events.slice(-2).map((e) => e.type)).toEqual(["error", "turn_end"]);
    expect(t.events.at(-2)).toMatchObject({ type: "error", kind: "auth" });
  });

  test("a model that doesn't answer in time ends the turn with a timeout", async () => {
    const t = await setup([{ hang: true }], { loom: { limits: { modelTimeoutMs: 50 } } });
    expect(await t.loom.send(t.id, "Hi")).toEqual({ status: "idle", reason: "error" });
    expect(t.events.find((e) => e.type === "error")).toMatchObject({ kind: "timeout" });
  });

  test("a tool that doesn't finish in time fails and the model is told", async () => {
    const t = await setup(
      [callTools([["add_tag", { note: "n1", tag: "x" }]]), reply("That timed out.")],
      {
        notes: { beforeTag: () => new Promise(() => {}) },
        loom: { limits: { toolTimeoutMs: 50 } },
      },
    );
    expect(await t.loom.send(t.id, "Tag n1")).toEqual({ status: "idle", reason: "end" });
    const [call] = await t.calls();
    expect(call?.execution).toMatchObject({ status: "failed", error: "it timed out after 50 ms" });
  });

  test("a second run of a busy session is refused", async () => {
    const t = await setup([{ hang: true }]);
    const running = t.loom.send(t.id, "Hi");
    await until(() => t.provider.requests.length === 1);
    await expect(t.loom.run(t.id)).rejects.toMatchObject({ kind: "busy" });
    await expect(t.loom.send(t.id, "Hello?")).rejects.toMatchObject({ kind: "busy" });
    await t.loom.cancel(t.id);
    await running;
  });

  test("unknown lanes and sessions are errors", async () => {
    const t = await setup([]);
    await expect(t.loom.createSession({ lane: "admin" })).rejects.toMatchObject({
      kind: "unknown_lane",
    });
    await expect(t.loom.run("no-such-session")).rejects.toMatchObject({ kind: "unknown_session" });
  });

  test("transformToolResult's text is what both the model and the UI get", async () => {
    const t = await setup([callTools([["read_notes", {}]]), reply("Done.")], {
      loom: { hooks: { transformToolResult: (out) => `[redacted ${typeof out.data}]` } },
    });
    const events: LoomEvent[] = [];
    await t.loom.send(t.id, "Read", { onEvent: (e) => events.push(e) });
    expect(events.find((e) => e.type === "tool_done")).toMatchObject({ text: "[redacted object]" });
    expect(toolMessages(t.provider, 1)).toEqual(["[redacted object]"]);
  });
});
