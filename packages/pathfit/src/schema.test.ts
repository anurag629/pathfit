// P04.T01: the DDL applies cleanly through relate-kit and is a no-op the second time.
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyDdl, openStore } from "@pathfit/relate-kit";
import { afterAll, describe, expect, test } from "vitest";
import { DDL, skillKey } from "./schema.ts";

const dir = mkdtempSync(join(tmpdir(), "pathfit-schema-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("schema", () => {
  test("DDL applies, and a second run adds nothing", async () => {
    const store = openStore(join(dir, "s"));
    const first = await applyDdl(store, DDL);
    const second = await applyDdl(store, DDL);
    expect(first.indexesAdded + first.constraintsAdded).toBeGreaterThanOrEqual(DDL.length);
    expect(second.indexesAdded + second.constraintsAdded).toBe(0);
    const indexes = await store.read("SHOW INDEXES");
    const names = indexes.rows.map((r) => r.name);
    for (const name of ["builder_vec", "job_vec", "skill_vec", "builder_text", "city_location"]) {
      expect(names).toContain(name);
    }
  });

  test("skill keys ignore case and spacing", () => {
    expect(skillKey("  Next.JS ")).toBe("next.js");
    expect(skillKey("Google  Cloud")).toBe("google cloud");
  });
});
