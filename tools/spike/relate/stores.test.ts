// P01.T02: store layouts, parameters, value types, read-only opens.
import { existsSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { Database, float, RelateError } from "@relate/relate";
import { describe, expect, it } from "vitest";
import { record, tempDir, writeInChild } from "./helpers.ts";

describe("T02 stores and values", () => {
  it("opens :memory:, a directory store and a .rl file", () => {
    const dir = tempDir();
    for (const uri of [":memory:", join(dir, "graph"), join(dir, "graph.rl")]) {
      const conn = Database.open(uri).connect();
      conn.query("CREATE (:Probe {uri: $uri})", { uri });
      expect(conn.query("MATCH (p:Probe) RETURN count(p) AS n").single().n).toBe(1);
    }
    expect(existsSync(join(dir, "graph.rl"))).toBe(true);
    record("T02 directory store contents after one write", readdirSync(join(dir, "graph")).sort());
  });

  it("keeps data written by one process for the next one", () => {
    const store = join(tempDir(), "durable.rl");
    writeInChild(store, "CREATE (:Seed {n: 1}), (:Seed {n: 2})");
    const conn = Database.open(store, { readOnly: true }).connect();
    expect(conn.query("MATCH (s:Seed) RETURN sum(s.n) AS total").single().total).toBe(3);
  });

  it("returns integers as number up to 2^53 - 1 and as bigint beyond", () => {
    const conn = Database.open(":memory:").connect();
    const row = conn
      .query("RETURN $small AS small, $big AS big, 9007199254740993 AS literal", {
        small: 42,
        big: 9007199254740993n,
      })
      .single();
    expect(row.small).toBe(42);
    expect(row.big).toBe(9007199254740993n);
    expect(row.literal).toBe(9007199254740993n);
  });

  it("binds float() as FLOAT and integer-valued numbers as INTEGER", () => {
    const conn = Database.open(":memory:").connect();
    const row = conn.query("RETURN $i / 4 AS i, $f / 4 AS f", { i: 2, f: float(2) }).single();
    expect(row.i).toBe(0);
    expect(row.f).toBe(0.5);
  });

  it("passes nested lists and maps as parameters", () => {
    const conn = Database.open(":memory:").connect();
    const row = conn
      .query("RETURN $m.name AS name, size($m.tags) AS tags, $m.nested.depth AS depth", {
        m: { name: "Pathfit", tags: ["a", "b", "c"], nested: { depth: 2 } },
      })
      .single();
    expect(row).toEqual({ name: "Pathfit", tags: 3, depth: 2 });
  });

  it("refuses writes on a read-only open with GQL status 42N18", () => {
    const store = join(tempDir(), "readonly.rl");
    writeInChild(store, "CREATE (:Seed)");
    const conn = Database.open(store, { readOnly: true }).connect();
    expect(conn.query("MATCH (s:Seed) RETURN count(s) AS n").single().n).toBe(1);
    let caught: unknown;
    try {
      conn.query("CREATE (:Nope)");
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(RelateError);
    expect((caught as RelateError).gqlStatus).toBe("42N18");
  });

  it("records what a second writable open of the same store does in one process", () => {
    for (const name of ["twice", "twice.rl"]) {
      const store = join(tempDir(), name);
      Database.open(store).connect().query("CREATE (:First)");
      let outcome: string;
      try {
        Database.open(store).connect().query("CREATE (:Second)");
        outcome = "allowed";
      } catch (error) {
        const e = error as RelateError;
        outcome = `refused: ${e.gqlStatus} ${e.stage} ${e.message}`;
      }
      record(
        `T02 second writable open in one process (${name.endsWith(".rl") ? ".rl" : "directory"})`,
        outcome,
      );
    }
  });
});
