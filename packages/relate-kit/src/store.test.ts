// P03.T01: the Store registry, reads and writes, and error mapping.
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { StoreError } from "./errors.ts";
import { openStore } from "./store.ts";
import { startChild, tempDir } from "./testing/helpers.ts";
import { num } from "./values.ts";

describe("Store", () => {
  test("one handle per path per process", () => {
    const path = join(tempDir(), "s");
    const a = openStore(path);
    const b = openStore(`${path}/../s`);
    expect(b).toBe(a);
  });

  test("write then read", async () => {
    const store = openStore(join(tempDir(), "s"));
    await store.write((tx) => tx.run("CREATE (:Skill {name: $name})", { name: "Rust" }));
    const result = await store.read("MATCH (s:Skill) RETURN s.name AS name");
    expect(result.rows).toEqual([{ name: "Rust" }]);
  });

  test("read() refuses a statement that writes, and nothing is committed", async () => {
    const store = openStore(join(tempDir(), "s"));
    const caught = await store.read("CREATE (:Sneaky)").catch((e) => e);
    expect(caught).toBeInstanceOf(StoreError);
    expect(caught.kind).toBe("write_in_read");
    const count = await store.read("MATCH (n:Sneaky) RETURN count(n) AS n");
    expect(num(count.single().n)).toBe(0);
  });

  test("a read-only view of a writable store can't write", async () => {
    const path = join(tempDir(), "s");
    openStore(path);
    const view = openStore(path, { readOnly: true });
    expect(view.readOnly).toBe(true);
    const caught = await view.write((tx) => tx.run("CREATE (:X)")).catch((e) => e);
    expect(caught.kind).toBe("read_only");
  });

  test("errors are mapped by code: constraint, syntax", async () => {
    const store = openStore(join(tempDir(), "s"));
    await store.write((tx) =>
      tx.run("CREATE CONSTRAINT skill_name IF NOT EXISTS FOR (s:Skill) REQUIRE s.name IS UNIQUE"),
    );
    await store.write((tx) => tx.run("CREATE (:Skill {name: 'Go'})"));
    const duplicate = await store
      .write((tx) => tx.run("CREATE (:Skill {name: 'Go'})"))
      .catch((e) => e);
    expect(duplicate.kind).toBe("constraint");
    const syntax = await store.read("MATCH (n RETURN n").catch((e) => e);
    expect(syntax.kind).toBe("syntax");
  });

  test("a store held by another process is reported as locked", async () => {
    const path = join(tempDir(), "held");
    const { child, exited } = await startChild("hold.ts", [path]);
    try {
      const caught = (() => {
        try {
          openStore(path);
          return undefined;
        } catch (error) {
          return error as StoreError;
        }
      })();
      console.log(
        `[relate-kit] locked open: ${JSON.stringify({ kind: caught?.kind, code: caught?.code, gqlStatus: caught?.gqlStatus })}`,
      );
      expect(caught?.kind).toBe("locked");
    } finally {
      child.kill("SIGTERM");
      await exited;
    }
  });
});
