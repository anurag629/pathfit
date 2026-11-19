// P05.T01, T03: the entry chain and the execution state machine against a real store.
import { applyDdl } from "@pathfit/relate-kit";
import { describe, expect, test } from "vitest";
import { LOOM_DDL } from "./ddl.ts";
import { addCalls, appendEntry, entriesFrom, readSession } from "./entries.ts";
import { canMove, moveExecution, sourcesOf, TERMINAL, TRANSITIONS } from "./executions.ts";
import { tempStore } from "./testing/store.ts";

const AT = "2026-11-19T10:00:00.000Z";

async function sessionStore() {
  const store = await tempStore();
  await store.write((tx) =>
    tx.run("CREATE (:Session {id: 's1', lane: 'test', created_at: $at})", { at: AT }),
  );
  return store;
}

describe("entry chain", () => {
  test("the DDL applies twice with no changes the second time", async () => {
    const store = await tempStore();
    const again = await applyDdl(store, LOOM_DDL);
    expect(again.indexesAdded + again.constraintsAdded).toBe(0);
  });

  test("appends link with NEXT, number with seq, and keep exactly one HEAD", async () => {
    const store = await sessionStore();
    const seqs: number[] = [];
    for (const [i, kind] of (["user", "assistant", "turn_finish"] as const).entries()) {
      seqs.push(
        await store.write((tx) =>
          appendEntry(tx, "s1", { id: `e${i + 1}`, kind, turn: 1, at: AT, text: "hi" }),
        ),
      );
    }
    expect(seqs).toEqual([1, 2, 3]);

    const heads = await store.read("MATCH (:Session {id: 's1'})-[:HEAD]->(h) RETURN h.id AS id");
    expect(heads.rows).toEqual([{ id: "e3" }]);
    const chain = await store.read(
      "MATCH p = (a:Entry {id: 'e1'})-[:NEXT*]->(b:Entry {id: 'e3'}) RETURN length(p) AS hops",
    );
    expect(chain.rows).toEqual([{ hops: 2 }]);
    expect((await readSession(store, "s1")).turn).toBe(1);
  });

  test("concurrent appends never fork the chain", async () => {
    const store = await sessionStore();
    await Promise.all(
      Array.from({ length: 20 }, (_, i) =>
        store.write((tx) => appendEntry(tx, "s1", { id: `c${i}`, kind: "user", turn: i, at: AT })),
      ),
    );
    const seqs = await store.read(
      "MATCH (e:Entry {session: 's1'}) RETURN e.seq AS seq ORDER BY seq",
    );
    expect(seqs.rows.map((r) => r.seq)).toEqual(Array.from({ length: 20 }, (_, i) => i + 1));
    const links = await store.read("MATCH (:Entry)-[r:NEXT]->(:Entry) RETURN count(r) AS n");
    expect(links.rows).toEqual([{ n: 19 }]);
  });

  test("an append to an unknown session fails", async () => {
    const store = await sessionStore();
    await expect(
      store.write((tx) => appendEntry(tx, "nope", { id: "x", kind: "user", turn: 1, at: AT })),
    ).rejects.toMatchObject({ kind: "unknown_session" });
  });

  test("entriesFrom returns calls in order with their executions", async () => {
    const store = await sessionStore();
    await store.write(async (tx) => {
      await appendEntry(tx, "s1", { id: "u", kind: "user", turn: 1, at: AT, text: "go" });
      await appendEntry(tx, "s1", { id: "a", kind: "assistant", turn: 1, at: AT, text: "" });
      await addCalls(
        tx,
        "a",
        [1, 0].map((order) => ({
          order,
          call: { id: `c${order}`, provider_id: `p${order}`, name: `t${order}`, args_json: "{}" },
          execution: { id: `x${order}`, session: "s1", turn: 1, status: "pending" as const },
        })),
      );
    });
    const entries = await entriesFrom(store, "s1", 1);
    expect(entries.map((e) => e.kind)).toEqual(["user", "assistant"]);
    expect(entries[0]?.calls).toEqual([]);
    expect(entries[1]?.calls.map((c) => [c.order, c.call.name, c.execution.status])).toEqual([
      [0, "t0", "pending"],
      [1, "t1", "pending"],
    ]);
  });
});

describe("execution state machine", () => {
  test("terminal states have no way out, and only pending and running do", () => {
    expect([...TERMINAL].sort()).toEqual(
      ["cancelled", "completed", "failed", "interrupted", "rejected"].sort(),
    );
    expect(canMove("pending", "running")).toBe(true);
    expect(canMove("running", "interrupted")).toBe(true);
    expect(canMove("pending", "completed")).toBe(false);
    expect(canMove("completed", "failed")).toBe(false);
    expect(sourcesOf("cancelled")).toEqual(["pending"]);
    for (const to of Object.values(TRANSITIONS).flat())
      expect(sourcesOf(to).length).toBeGreaterThan(0);
  });

  test("a guarded move refuses an illegal transition and leaves the result alone", async () => {
    const store = await sessionStore();
    await store.write((tx) =>
      tx.run("CREATE (:ToolExecution {id: 'x', session: 's1', turn: 1, status: 'pending'})"),
    );
    await store.write((tx) => moveExecution(tx, "x", "running", { started_at: AT }));
    await store.write((tx) => moveExecution(tx, "x", "completed", { result_text: "ok" }));
    await expect(
      store.write((tx) => moveExecution(tx, "x", "interrupted", { result_text: "lost" })),
    ).rejects.toMatchObject({ kind: "bad_state" });
    const row = await store.read(
      "MATCH (x:ToolExecution {id: 'x'}) RETURN x.status AS status, x.result_text AS text",
    );
    expect(row.rows).toEqual([{ status: "completed", text: "ok" }]);
  });
});
