// P03.T02 and AC2: the write queue serializes writes and retries retryable conflicts.
import { join } from "node:path";
import { Database } from "@relate/relate";
import { describe, expect, test } from "vitest";
import { StoreError } from "./errors.ts";
import { WriteQueue } from "./queue.ts";
import { openStore } from "./store.ts";
import { tempDir } from "./testing/helpers.ts";
import { num } from "./values.ts";

const INCREMENT = "MATCH (c:Counter {id: 1}) SET c.n = c.n + 1";

describe("write queue", () => {
  test("AC2: 50 concurrent writes all commit, with no lock error", async () => {
    const store = openStore(join(tempDir(), "s"));
    await store.write((tx) => tx.run("CREATE (:Counter {id: 1, n: 0})"));
    const started = performance.now();
    const outcomes = await Promise.allSettled(
      Array.from({ length: 50 }, () => store.write((tx) => tx.run(INCREMENT))),
    );
    const ms = Math.round(performance.now() - started);
    const failed = outcomes.filter((o) => o.status === "rejected");
    const counter = await store.read("MATCH (c:Counter {id: 1}) RETURN c.n AS n");
    console.log(`[relate-kit] 50 queued writes: ${JSON.stringify({ ms, ...store.queueStats })}`);
    expect(failed).toEqual([]);
    expect(num(counter.single().n)).toBe(50);
  });

  test("control: the same 50 writes on separate connections, without the queue", async () => {
    const db = Database.open(join(tempDir(), "raw"));
    db.connect().query("CREATE (:Counter {id: 1, n: 0})");
    const outcomes = await Promise.allSettled(
      Array.from({ length: 50 }, async () => {
        const conn = db.connect();
        conn.begin();
        await conn.queryAsync(INCREMENT);
        conn.commit();
      }),
    );
    const conflicts = outcomes.filter((o) => o.status === "rejected").length;
    const n = num(db.connect().query("MATCH (c:Counter {id: 1}) RETURN c.n AS n").single().n);
    console.log(`[relate-kit] 50 unqueued writes: ${JSON.stringify({ conflicts, counter: n })}`);
    expect(n + conflicts).toBe(50);
  });

  test("a real conflict from outside the queue is retried and succeeds", async () => {
    const db = Database.open(join(tempDir(), "q"));
    db.connect().query("CREATE (:Counter {id: 1, n: 0})");
    const queue = new WriteQueue(() => db.connect(), { baseDelayMs: 1 });
    let attempts = 0;
    await queue.enqueue(async (tx) => {
      attempts++;
      await tx.run(INCREMENT);
      if (attempts === 1) {
        // Another connection commits a change to the same node before this job commits.
        const other = db.connect();
        other.begin();
        await other.queryAsync("MATCH (c:Counter {id: 1}) SET c.n = c.n + 100");
        other.commit();
      }
    });
    const n = num(db.connect().query("MATCH (c:Counter {id: 1}) RETURN c.n AS n").single().n);
    expect(attempts).toBe(2);
    expect(queue.stats.retried).toBe(1);
    expect(n).toBe(101);
  });

  test("retryable errors are retried, others are not, and the job's own errors pass through", async () => {
    const db = Database.open(join(tempDir(), "q"));
    const queue = new WriteQueue(() => db.connect(), { baseDelayMs: 1, maxAttempts: 3 });

    let tries = 0;
    const value = await queue.enqueue(async () => {
      tries++;
      if (tries < 3) throw new StoreError("conflict", "synthetic", { retryable: true });
      return "done";
    });
    expect(value).toBe("done");
    expect(tries).toBe(3);

    let once = 0;
    const constraint = await queue
      .enqueue(async () => {
        once++;
        throw new StoreError("constraint", "synthetic");
      })
      .catch((e) => e);
    expect(constraint.kind).toBe("constraint");
    expect(once).toBe(1);

    class AppError extends Error {}
    const own = await queue
      .enqueue(async (tx) => {
        await tx.run("CREATE (:ShouldRollBack)");
        throw new AppError("validation failed");
      })
      .catch((e) => e);
    expect(own).toBeInstanceOf(AppError);
    const n = num(db.connect().query("MATCH (x:ShouldRollBack) RETURN count(x) AS n").single().n);
    expect(n).toBe(0);
  });

  test("a job that runs too long is rolled back with kind timeout", async () => {
    const db = Database.open(join(tempDir(), "q"));
    const queue = new WriteQueue(() => db.connect(), { timeoutMs: 50 });
    const caught = await queue
      .enqueue(async (tx) => {
        await tx.run("CREATE (:Slow)");
        await new Promise((resolve) => setTimeout(resolve, 200));
      })
      .catch((e) => e);
    expect(caught.kind).toBe("timeout");
    const n = num(db.connect().query("MATCH (x:Slow) RETURN count(x) AS n").single().n);
    expect(n).toBe(0);
    // The queue keeps working after a timeout.
    await queue.enqueue((tx) => tx.run("CREATE (:After)"));
  });

  test("after drain, new writes are refused with shutting_down", async () => {
    const db = Database.open(join(tempDir(), "q"));
    const queue = new WriteQueue(() => db.connect());
    const pending = queue.enqueue((tx) => tx.run("CREATE (:Last)"));
    expect(await queue.drain(1000)).toBe(true);
    await pending;
    const caught = await queue.enqueue((tx) => tx.run("CREATE (:TooLate)")).catch((e) => e);
    expect(caught.kind).toBe("shutting_down");
  });
});
