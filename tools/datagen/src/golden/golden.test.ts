// P04.AC2, AC3, AC5 (v0 part): the committed store answers the golden queries.
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { modelsDir } from "@pathfit/embed";
import { openReadOnly, sha256File } from "@pathfit/relate-kit";
import { beforeAll, describe, expect, test } from "vitest";
import { countStore, MAX_BYTES } from "../build.ts";
import { COMMITTED_STORE, DATA } from "../paths.ts";
import { type GoldenResults, runGolden } from "./golden.ts";

const present = existsSync(COMMITTED_STORE);
const manifest = present ? JSON.parse(readFileSync(join(DATA, "pathfit.json"), "utf8")) : undefined;

describe.skipIf(!present)("committed store data/pathfit.rl", () => {
  let golden: GoldenResults;
  const store = present ? openReadOnly(COMMITTED_STORE) : undefined;

  beforeAll(async () => {
    golden = await runGolden(store as NonNullable<typeof store>);
    console.log(`[datagen] golden: ${JSON.stringify(golden)}`);
  }, 120_000);

  test("AC2: under 25 MB, and it is the file the manifest describes", async () => {
    expect(statSync(COMMITTED_STORE).size).toBeLessThan(MAX_BYTES);
    expect(await sha256File(COMMITTED_STORE)).toBe(manifest.sha256);
    expect(await countStore(store as NonNullable<typeof store>)).toEqual(manifest.counts);
  });

  test("AC3: every node and relationship has provenance", () => {
    expect(golden.provenance_nodes).toEqual([{ missing: 0 }]);
    expect(golden.provenance_rels).toEqual([{ missing: 0 }]);
  });

  test("every builder has a city with a point and a time zone", () => {
    expect(golden.places).toEqual([{ missing: 0 }]);
  });

  test("ClickHouse: at least 8 builders with evidence", () => {
    expect(golden.clickhouse_evidence?.[0]?.builders).toBeGreaterThanOrEqual(8);
  });

  test.skipIf(!modelsDir())(
    "ClickHouse trap: vector top 20 holds at least 3 Postgres-only builders",
    () => {
      expect(golden.clickhouse_vector_trap?.[0]?.postgres_only).toBeGreaterThanOrEqual(3);
    },
  );

  test("IMPLIES paths and near misses exist for job must-haves", () => {
    expect(golden.implies_path?.[0]?.builders).toBeGreaterThan(0);
    expect(golden.near_miss?.[0]?.builders).toBeGreaterThan(0);
  });
});
