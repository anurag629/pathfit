// Q-031: Relate keeps a thread for every connection, so the Store reuses a few.
import { join } from "node:path";
import type { Connection } from "@relate/relate";
import { describe, expect, test } from "vitest";
import { ConnectionPool } from "./pool.ts";
import { openStore, READERS } from "./store.ts";
import { tempDir } from "./testing/helpers.ts";
import { threadCount } from "./testing/threads.ts";

const fake = () => ({}) as Connection;

describe("ConnectionPool", () => {
  test("opens up to max, then makes callers wait for a release", async () => {
    const pool = new ConnectionPool(fake, 2);
    const a = await pool.acquire();
    const b = await pool.acquire();
    let third: Connection | undefined;
    const waiting = pool.acquire().then((c) => {
      third = c;
    });
    await Promise.resolve();
    expect(third).toBeUndefined();
    pool.release(a);
    await waiting;
    expect(third).toBe(a);
    expect(pool.stats).toEqual({ opened: 2, live: 2, idle: 0 });
    pool.release(b);
    expect(pool.stats.idle).toBe(1);
  });

  test("a discarded connection is replaced for whoever waits", async () => {
    const pool = new ConnectionPool(fake, 1);
    await pool.acquire();
    const waiting = pool.acquire();
    pool.discard();
    expect(await waiting).toBeDefined();
    expect(pool.stats).toEqual({ opened: 2, live: 1, idle: 0 });
  });
});

describe("a Store's connections", () => {
  test("hundreds of reads and writes open a handful of connections and no new threads", async () => {
    const store = openStore(join(tempDir(), "s"));
    await store.write((tx) => tx.run("CREATE (:Skill {name: 'Rust'})"));
    const before = threadCount();
    for (let round = 0; round < 10; round++) {
      await Promise.all(
        Array.from({ length: 20 }, () => store.read("MATCH (s:Skill) RETURN s.name AS name")),
      );
      await Promise.all(
        Array.from({ length: 3 }, (_, i) =>
          store.write((tx) => tx.run("CREATE (:Skill {name: $n})", { n: `s${round}-${i}` })),
        ),
      );
    }
    expect(store.connections.readers.opened).toBeLessThanOrEqual(READERS);
    expect(store.connections.writer).toBe(1);
    // Before Q-031 this grew by one thread a read and one a write: 230 here.
    expect(threadCount() - before).toBeLessThan(READERS + 4);
  });

  test("a failed read gives its connection back", async () => {
    const store = openStore(join(tempDir(), "s"));
    for (let i = 0; i < 30; i++) {
      await store.read("RETURN 1/0").catch(() => undefined);
      await store.read("CREATE (:Sneaky)").catch(() => undefined);
    }
    expect(store.connections.readers.opened).toBe(1);
  });
});
