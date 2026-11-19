// P05.T02, T08 (and the G1 slice): one fake-provider turn with two tool calls in one step, end to
// end through the graph. The rest of the AC1 suite is in runner-flows.test.ts.
import { describe, expect, test } from "vitest";
import { entriesFrom } from "./entries.ts";
import type { LoomEvent } from "./events.ts";
import { project } from "./project.ts";
import { provenanceOf } from "./provenance.ts";
import { createLoom } from "./runner.ts";
import {
  callTools,
  fakeProvider,
  NOTES_DDL,
  notesRegistry,
  reply,
  seedNotes,
  tempStore,
  testClock,
} from "./testing/index.ts";

async function setup() {
  const store = await tempStore(NOTES_DDL);
  await seedNotes(store);
  const clock = testClock();
  return { store, clock };
}

describe("a turn with two tool calls", () => {
  test("runs both in order, commits each step, and ends the turn", async () => {
    const { store, clock } = await setup();
    const provider = fakeProvider([
      callTools(
        [
          ["read_notes", {}],
          ["add_tag", { note: "n1", tag: "graph" }],
        ],
        { text: "Let me look." },
      ),
      reply("Tagged your first note as graph."),
    ]);
    const loom = createLoom({ store, registry: notesRegistry(), provider, ...clock });
    const id = await loom.createSession({ lane: "notes" });
    const events: LoomEvent[] = [];

    const result = await loom.send(id, "Tag my first note as graph", {
      onEvent: (e) => events.push(e),
    });
    expect(result).toEqual({ status: "idle", reason: "end" });
    expect(await loom.status(id)).toBe("idle");

    // What the graph holds: the turn's entries, both calls completed in order.
    const entries = await entriesFrom(store, id, 1);
    expect(entries.map((e) => e.kind)).toEqual(["user", "assistant", "assistant", "turn_finish"]);
    expect(entries.map((e) => e.seq)).toEqual([1, 2, 3, 4]);
    const calls = entries[1]?.calls ?? [];
    expect(calls.map((c) => [c.call.name, c.execution.status])).toEqual([
      ["read_notes", "completed"],
      ["add_tag", "completed"],
    ]);
    expect(entries[2]?.text).toBe("Tagged your first note as graph.");
    expect(entries[3]?.reason).toBe("end");

    // The fact the tool wrote carries its execution's id, and leads back to the user's words.
    const tagExec = calls[1]?.execution.id as string;
    const fact = await store.read(
      "MATCH (:Note {id: 'n1'})-[r:TAGGED]->(t:Tag {name: 'graph'}) RETURN r.src AS rel, t.src AS node",
    );
    expect(fact.rows).toEqual([{ rel: `exec:${tagExec}`, node: `exec:${tagExec}` }]);
    expect(await provenanceOf(store, `exec:${tagExec}`)).toMatchObject({
      user_text: "Tag my first note as graph",
      tool: "add_tag",
      status: "completed",
    });

    // The second request is exactly the projection of what was stored.
    expect(provider.requests).toHaveLength(2);
    const second = provider.requests[1]?.messages ?? [];
    expect(second[0]).toMatchObject({ role: "system" });
    expect(second[0]?.content).toContain("There are 2 notes.");
    expect(second.slice(1)).toEqual(project(entries.slice(0, 2), "fake"));
    expect(second.slice(1).map((m) => m.role)).toEqual(["user", "assistant", "tool", "tool"]);
    expect(provider.requests[0]?.tools?.map((t) => t.name)).toEqual([
      "read_notes",
      "add_tag",
      "save_note",
    ]);

    // Committed events arrive in commit order; text deltas are provisional and come first.
    const kinds = events.map((e) => e.type).filter((t, i, all) => t !== all[i - 1]);
    expect(kinds).toEqual([
      "conversation",
      "text_delta",
      "tool_call",
      "tool_done",
      "text_delta",
      "turn_end",
    ]);
    expect(events.filter((e) => e.type === "tool_done").map((e) => e.name)).toEqual([
      "read_notes",
      "add_tag",
    ]);
    expect(events.at(-1)).toMatchObject({
      type: "turn_end",
      reason: "end",
      usage: { input: 200, output: 40 },
    });
    const deltas = events.flatMap((e) => (e.type === "text_delta" ? [e.text] : []));
    expect(deltas.join("")).toBe("Let me look.Tagged your first note as graph.");
  });

  test("the session's title comes from the first message", async () => {
    const { store, clock } = await setup();
    const loom = createLoom({
      store,
      registry: notesRegistry(),
      provider: fakeProvider([reply("a"), reply("b")]),
      ...clock,
    });
    const id = await loom.createSession({ lane: "notes" });
    const events: LoomEvent[] = [];
    await loom.send(id, "What do my notes say?\nAll of them.", { onEvent: (e) => events.push(e) });
    await loom.send(id, "Thanks", { onEvent: (e) => events.push(e) });
    expect(events.filter((e) => e.type === "conversation")).toEqual([
      { type: "conversation", session: id, title: "What do my notes say?" },
    ]);
    const turns = (await entriesFrom(store, id, 1)).map((e) => [e.turn, e.kind]);
    expect(turns).toEqual([
      [1, "user"],
      [1, "assistant"],
      [1, "turn_finish"],
      [2, "user"],
      [2, "assistant"],
      [2, "turn_finish"],
    ]);
  });
});
