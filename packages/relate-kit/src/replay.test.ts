// P03.T06 and T07: the read-only replay store, and health stats.
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { bootStore, sha256File } from "./boot.ts";
import { health } from "./health.ts";
import { openReadOnly } from "./replay.ts";
import { CLI, makeSeed, NO_CLI_MESSAGE, tempDir } from "./testing/helpers.ts";
import { num } from "./values.ts";

if (!CLI) console.warn(NO_CLI_MESSAGE);

describe.skipIf(!CLI)("read-only replay store", () => {
  test("reads work, writes fail as read_only, the file is unchanged", async () => {
    const dir = tempDir();
    const file = makeSeed(dir, ["UNWIND range(1, 5) AS i CREATE (:Turn {n: i})"]);
    const before = await sha256File(file);
    const replay = openReadOnly(file);
    const turns = await replay.read("MATCH (t:Turn) RETURN count(t) AS n");
    expect(num(turns.single().n)).toBe(5);
    const caught = await replay.write((tx) => tx.run("CREATE (:Turn {n: 6})")).catch((e) => e);
    expect(caught.kind).toBe("read_only");
    expect(await sha256File(file)).toBe(before);
  });

  test("a missing replay file is a clear error, not a new empty store", () => {
    expect(() => openReadOnly(join(tempDir(), "nope.rl"))).toThrow(/no store at/);
  });
});

describe("health", () => {
  test("counts, size on disk, versions and queue stats", async () => {
    const { store } = await bootStore({ store: join(tempDir(), "pathfit"), schemaVersion: 2 });
    await store.write((tx) =>
      tx.run(
        "CREATE (:Builder {handle: 'ana'})-[:KNOWS]->(:Skill {name: 'Rust'}), (:Skill {name: 'Go'})",
      ),
    );
    const h = await health(store);
    expect(h.labels).toEqual({ Builder: 1, Skill: 2, Meta: 1 });
    expect(h.relationships).toEqual({ KNOWS: 1 });
    expect(h.bytesOnDisk).toBeGreaterThan(0);
    expect(h.meta?.schema_version).toBe(2);
    expect(h.meta?.binding_version).toBe("1.1.0");
    expect(h.queue?.committed).toBeGreaterThanOrEqual(2);
    expect(h.readOnly).toBe(false);
  });
});
