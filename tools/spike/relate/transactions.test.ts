// P01.T03: transactions, write conflicts, and how long a heavy query blocks the event loop.
import { spawnSync } from "node:child_process";
import { join } from "node:path";
import { Database, type Result } from "@relate/relate";
import { describe, expect, it } from "vitest";
import { record, SCRIPTS, tempDir } from "./helpers.ts";

const HEAVY = "UNWIND range(1, 2000000) AS x RETURN sum(x % 7) AS total";

async function maxLagWhile(
  run: () => Promise<unknown> | unknown,
): Promise<{ lagMs: number; ms: number }> {
  let last = performance.now();
  let lag = 0;
  const timer = setInterval(() => {
    const now = performance.now();
    lag = Math.max(lag, now - last - 5);
    last = now;
  }, 5);
  const start = performance.now();
  await run();
  const ms = performance.now() - start;
  await new Promise((resolve) => setTimeout(resolve, 20));
  clearInterval(timer);
  return { lagMs: Math.round(lag), ms: Math.round(ms) };
}

describe("T03 transactions", { timeout: 120_000 }, () => {
  it("commits and rolls back several statements as one unit", () => {
    const conn = Database.open(join(tempDir(), "tx")).connect();
    conn.begin();
    conn.query("CREATE (:Item {id: 1}), (:Item {id: 2})");
    conn.query("MATCH (a:Item {id: 1}), (b:Item {id: 2}) CREATE (a)-[:NEXT]->(b)");
    const bookmark = conn.commit();
    expect(conn.query("MATCH (:Item)-[r:NEXT]->(:Item) RETURN count(r) AS n").single().n).toBe(1);
    record("T03 commit bookmark", bookmark);

    conn.begin();
    conn.query("MATCH (i:Item) DETACH DELETE i");
    expect(conn.query("MATCH (i:Item) RETURN count(i) AS n").single().n).toBe(0);
    conn.rollback();
    expect(conn.query("MATCH (i:Item) RETURN count(i) AS n").single().n).toBe(2);
  });

  it("reports overlapping writes to the same node as a retryable conflict", () => {
    const result = spawnSync(process.execPath, [join(SCRIPTS, "conflict.mjs")], {
      encoding: "utf8",
      env: { ...process.env, STORE: join(tempDir(), "conflict") },
      timeout: 30_000,
    });
    expect(
      result.error,
      "the conflict script hung: a write probably blocks on a lock",
    ).toBeUndefined();
    const outcome = JSON.parse(result.stdout.trim().split("\n").at(-1) ?? "{}");
    record("T03 overlapping write transactions", outcome);
    expect(outcome.error?.isRelateError).toBe(true);
    expect(outcome.error?.retryable).toBe(true);
    expect([1, 10]).toContain(outcome.finalN);
  });

  it("measures event-loop blocking for query() vs queryAsync()", async () => {
    const conn = Database.open(":memory:").connect();
    let syncTotal: unknown;
    let asyncTotal: unknown;
    const sync = await maxLagWhile(() => {
      syncTotal = conn.query(HEAVY).single().total;
    });
    const asyncRun = await maxLagWhile(async () => {
      asyncTotal = ((await conn.queryAsync(HEAVY)) as Result).single().total;
    });
    record("T03 event loop lag", { query: sync, queryAsync: asyncRun });
    expect(asyncTotal).toEqual(syncTotal);
    expect(asyncRun.lagMs).toBeLessThan(Math.max(50, sync.lagMs / 2));
  });
});
