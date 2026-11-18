// P03.T08 and AC3: SIGTERM drains queued writes, checkpoints, exits, and frees the lock.
import { join } from "node:path";
import { Database } from "@relate/relate";
import { describe, expect, test } from "vitest";
import { startChild, tempDir } from "./testing/helpers.ts";
import { num } from "./values.ts";

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Tries to open the store for writing until it works; returns the ms it took. */
async function reopenMs(
  path: string,
  from: number,
  limitMs: number,
): Promise<{ ms: number; db: Database }> {
  while (true) {
    try {
      const db = Database.open(path);
      return { ms: Math.round(performance.now() - from), db };
    } catch (error) {
      if (performance.now() - from > limitMs) throw error;
      await sleep(5);
    }
  }
}

describe("shutdown", () => {
  test("AC3: after SIGTERM the lock is free within 1 s and every acknowledged write is there", async () => {
    const path = join(tempDir(), "pathfit");
    const { child, lines, exited } = await startChild("serve-writes.ts", [path]);
    while (lines.filter((l) => l.startsWith("ack ")).length < 20) await sleep(5);

    const signalled = performance.now();
    child.kill("SIGTERM");
    const code = await exited;
    const exitMs = Math.round(performance.now() - signalled);
    const { ms, db } = await reopenMs(path, signalled, 1000);

    const acked = lines.filter((l) => l.startsWith("ack ")).map((l) => Number(l.slice(4)));
    const stored = db.connect().query("MATCH (w:W) RETURN collect(w.n) AS ns").single()
      .ns as unknown[];
    const storedSet = new Set(stored.map(num));
    const missing = acked.filter((n) => !storedSet.has(n));
    console.log(
      `[relate-kit] SIGTERM: ${JSON.stringify({ exitCode: code, exitMs, reopenMs: ms, acked: acked.length, stored: stored.length })}`,
    );
    expect(code).toBe(0);
    expect(ms).toBeLessThan(1000);
    expect(missing).toEqual([]);
  });

  test("a second signal exits at once, even when a closer hangs", async () => {
    const path = join(tempDir(), "pathfit");
    const { child, exited } = await startChild("serve-writes.ts", [path, "hang"]);
    child.kill("SIGTERM");
    await sleep(100);
    const second = performance.now();
    child.kill("SIGTERM");
    const code = await exited;
    expect(code).toBe(1);
    expect(performance.now() - second).toBeLessThan(2000);
  });
});
