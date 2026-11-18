// P03.T01 probes: binding behaviour the P01 spike didn't cover, which shapes relate-kit's design.
// Kept as tests, so a Relate upgrade that changes any of it shows up here first.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { Database } from "@relate/relate";
import { afterAll, describe, expect, test } from "vitest";

const dirs: string[] = [];
afterAll(() => {
  for (const d of dirs) rmSync(d, { recursive: true, force: true });
});
function temp(): string {
  const d = mkdtempSync(join(tmpdir(), "relate-kit-probe-"));
  dirs.push(d);
  return d;
}
function log(name: string, value: unknown): void {
  console.log(`[probe] ${name}: ${JSON.stringify(value)}`);
}

describe("probes", () => {
  test("1. two different stores in one process: the runtime store writable, a replay store read-only", async () => {
    const dir = temp();
    const replayPath = join(dir, "replay");
    const builder = Database.open(replayPath);
    builder.connect().query("CREATE (:Turn {n: 1}), (:Turn {n: 2})");
    builder.checkpoint();

    const runtime = Database.open(join(dir, "runtime"));
    await runtime.connect().queryAsync("CREATE (:Fact {text: 'hello'})");
    // A read-only open of a directory store this process already holds writable is allowed
    // (only a second writable open is refused, P01), so the server can serve replay itself.
    const replay = Database.open(replayPath, { readOnly: true });
    const turns = await replay.connect().queryAsync("MATCH (t:Turn) RETURN count(t) AS n");
    const facts = await runtime.connect().queryAsync("MATCH (f:Fact) RETURN count(f) AS n");
    log("two stores in one process", {
      turns: Number(turns.single().n),
      facts: Number(facts.single().n),
    });
    expect(Number(turns.single().n)).toBe(2);
    expect(Number(facts.single().n)).toBe(1);
  });

  test("2. queryAsync inside begin/commit on one connection", async () => {
    const db = Database.open(join(temp(), "tx"));
    const conn = db.connect();
    conn.begin();
    await conn.queryAsync("CREATE (:A {n: 1})");
    await conn.queryAsync("MATCH (a:A) CREATE (a)-[:R]->(:B)");
    const inside = await conn.queryAsync("MATCH (:A)-[:R]->(b:B) RETURN count(b) AS n");
    const other = await db.connect().queryAsync("MATCH (b:B) RETURN count(b) AS n");
    const bookmark = conn.commit();
    const after = await db.connect().queryAsync("MATCH (b:B) RETURN count(b) AS n");
    log("queryAsync in a transaction", {
      insideTx: Number(inside.single().n),
      otherConnectionBeforeCommit: Number(other.single().n),
      afterCommit: Number(after.single().n),
      bookmark,
    });
    expect(Number(inside.single().n)).toBe(1);
    expect(Number(other.single().n)).toBe(0);
    expect(Number(after.single().n)).toBe(1);

    conn.begin();
    await conn.queryAsync("CREATE (:A {n: 2})");
    conn.rollback();
    const count = await db.connect().queryAsync("MATCH (a:A) RETURN count(a) AS n");
    expect(Number(count.single().n)).toBe(1);
  });

  test("3. connect() cost, and concurrent queryAsync on one connection", async () => {
    const db = Database.open(join(temp(), "conn"));
    await db.connect().queryAsync("UNWIND range(1, 2000) AS i CREATE (:N {i: i})");

    const t0 = performance.now();
    for (let i = 0; i < 1000; i++) db.connect();
    const connectUs = ((performance.now() - t0) / 1000) * 1000;

    const shared = db.connect();
    const q = "MATCH (n:N) WHERE n.i % $m = 0 RETURN count(n) AS n";
    let sharedOutcome = "ok";
    let sharedCounts: number[] = [];
    try {
      const results = await Promise.all(
        [2, 3, 5, 7, 11, 13, 17, 19].map((m) => shared.queryAsync(q, { m })),
      );
      sharedCounts = results.map((r) => Number(r.single().n));
    } catch (error) {
      sharedOutcome = `failed: ${(error as Error).message}`;
    }
    const separate = await Promise.all(
      [2, 3, 5, 7, 11, 13, 17, 19].map((m) => db.connect().queryAsync(q, { m })),
    );
    const separateCounts = separate.map((r) => Number(r.single().n));
    log("connections", {
      connectMicroseconds: Math.round(connectUs * 10) / 10,
      sharedOutcome,
      sharedCounts,
      separateCounts,
    });
    expect(separateCounts).toEqual([1000, 666, 400, 285, 181, 153, 117, 105]);
  });
});
