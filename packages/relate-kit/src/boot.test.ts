// P03.T03, T04 and AC1: boot clones the seed once and never changes it; DDL is idempotent.
import { existsSync, mkdirSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { bootStore, sha256File } from "./boot.ts";
import { applyDdl } from "./ddl.ts";
import { openStore } from "./store.ts";
import { CLI, makeSeed, NO_CLI_MESSAGE, tempDir } from "./testing/helpers.ts";
import { num } from "./values.ts";

const SEED_STATEMENTS = [
  "CREATE (:Skill {name: 'TypeScript'})<-[:IMPLIES]-(:Skill {name: 'React'})<-[:IMPLIES]-(:Skill {name: 'Next.js'})",
  "UNWIND range(1, 200) AS i CREATE (:Builder {handle: 'b' + toString(i)})",
];

const DDL = [
  "CREATE CONSTRAINT skill_name IF NOT EXISTS FOR (s:Skill) REQUIRE s.name IS UNIQUE",
  "CREATE INDEX builder_handle IF NOT EXISTS FOR (b:Builder) ON (b.handle)",
  "CREATE VECTOR INDEX note_vec IF NOT EXISTS FOR (n:Note) ON (n.embedding) WITH [n.kind] OPTIONS {indexConfig: {`vector.dimensions`: 3, `vector.similarity_function`: 'cosine'}}",
  "CREATE FULLTEXT INDEX note_text IF NOT EXISTS FOR (n:Note) ON EACH [n.text]",
  "CREATE POINT INDEX city_loc IF NOT EXISTS FOR (c:City) ON (c.loc)",
];

if (!CLI) console.warn(NO_CLI_MESSAGE);

describe.skipIf(!CLI)("boot from a seed", () => {
  test("AC1: first boot clones the seed, and the seed's bytes never change", async () => {
    const dir = tempDir();
    const seed = makeSeed(dir, SEED_STATEMENTS);
    const before = await sha256File(seed);

    const { store, report } = await bootStore({
      seed,
      store: join(dir, "live", "pathfit"),
      ddl: DDL,
    });
    expect(report.cloned).toBe(true);
    expect(report.seedSha256).toBe(before);
    await store.write((tx) => tx.run("CREATE (:Fact {text: 'written after boot'})"));

    const builders = await store.read("MATCH (b:Builder) RETURN count(b) AS n");
    const meta = await store.read(
      "MATCH (m:Meta {key: 'store'}) RETURN m.seed_sha256 AS seed, m.binding_version AS binding",
    );
    expect(num(builders.single().n)).toBe(200);
    expect(meta.single().seed).toBe(before);
    expect(meta.single().binding).toBe("1.1.0");
    expect(await sha256File(seed)).toBe(before);
    console.log(`[relate-kit] boot with clone: ${JSON.stringify(report)}`);
  });

  test("a second boot reuses the store and doesn't clone again", async () => {
    const dir = tempDir();
    const seed = makeSeed(dir, SEED_STATEMENTS);
    const path = join(dir, "pathfit");
    const first = await bootStore({ seed, store: path, ddl: DDL });
    await first.store.write((tx) => tx.run("CREATE (:Fact {text: 'kept'})"));
    // Same process: openStore returns the same handle, as the server would on a restart path.
    const second = await bootStore({ seed, store: path, ddl: DDL });
    expect(second.report.cloned).toBe(false);
    expect(second.report.ddl.indexesAdded + second.report.ddl.constraintsAdded).toBe(0);
    const facts = await second.store.read("MATCH (f:Fact) RETURN count(f) AS n");
    expect(num(facts.single().n)).toBe(1);
  });

  test("a temp directory left by a crash mid-clone is removed", async () => {
    const dir = tempDir();
    const seed = makeSeed(dir, SEED_STATEMENTS);
    const path = join(dir, "pathfit");
    mkdirSync(`${path}.tmp-12345-1`, { recursive: true });
    const { report } = await bootStore({ seed, store: path });
    expect(report.removedTempDirs).toEqual(["pathfit.tmp-12345-1"]);
    expect(existsSync(`${path}.tmp-12345-1`)).toBe(false);
    expect(report.cloned).toBe(true);
  });
});

describe("boot without a seed", () => {
  test("starts an empty store with the schema and :Meta", async () => {
    const dir = tempDir();
    const warnings: string[] = [];
    const { store, report } = await bootStore({
      seed: join(dir, "missing.rl"),
      store: join(dir, "pathfit"),
      ddl: DDL,
      schemaVersion: 1,
      log: { info() {}, warn: (m) => warnings.push(m) },
    });
    expect(report.cloned).toBe(false);
    expect(report.seedSha256).toBeNull();
    expect(warnings[0]).toMatch(/seed store not found/);
    const meta = await store.read("MATCH (m:Meta {key: 'store'}) RETURN m.schema_version AS v");
    expect(num(meta.single().v)).toBe(1);
  });
});

describe("DDL", () => {
  test("applying twice adds nothing the second time, and every index answers", async () => {
    const store = openStore(join(tempDir(), "s"));
    const first = await applyDdl(store, DDL);
    const second = await applyDdl(store, DDL);
    expect(first.indexesAdded + first.constraintsAdded).toBeGreaterThanOrEqual(DDL.length);
    expect(second.indexesAdded + second.constraintsAdded).toBe(0);

    await store.write(async (tx) => {
      await tx.run(
        "CREATE (:Note {kind: 'a', text: 'graph databases and Cypher', embedding: [1.0, 0.0, 0.0]})",
      );
      await tx.run(
        "CREATE (:Note {kind: 'b', text: 'gardening tips', embedding: [0.0, 1.0, 0.0]})",
      );
      await tx.run(
        "CREATE (:City {name: 'Lisbon', loc: point({latitude: 38.72, longitude: -9.14})}), (:City {name: 'Porto', loc: point({latitude: 41.15, longitude: -8.61})})",
      );
    });
    const vector = await store.read(
      "MATCH (n:Note) SEARCH n IN (VECTOR INDEX note_vec FOR [0.9, 0.1, 0.0] WHERE n.kind = 'a' LIMIT 1) RETURN n.text AS text",
    );
    expect(vector.rows.map((r) => r.text)).toEqual(["graph databases and Cypher"]);
    const fulltext = await store.read(
      "MATCH (n:Note) SEARCH n IN (FULLTEXT INDEX note_text FOR 'cypher' LIMIT 5) RETURN n.text AS text",
    );
    expect(fulltext.rows.map((r) => r.text)).toEqual(["graph databases and Cypher"]);
    const near = await store.read(
      "MATCH (c:City) WHERE point.distance(c.loc, point({latitude: 38.7, longitude: -9.1})) < 50000 RETURN c.name AS name",
    );
    expect(near.rows.map((r) => r.name)).toEqual(["Lisbon"]);
  });

  test("a statement without IF NOT EXISTS is refused before it runs", async () => {
    const store = openStore(join(tempDir(), "s"));
    await expect(applyDdl(store, ["CREATE INDEX x FOR (n:N) ON (n.x)"])).rejects.toThrow(
      /IF NOT EXISTS/,
    );
  });
});
