// P03.T05: named queries load from .cypher files and check their parameters before running.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { loadQueries, parseQuery } from "./queries.ts";
import { openStore } from "./store.ts";
import { tempDir } from "./testing/helpers.ts";
import { num } from "./values.ts";

describe("named queries", () => {
  test("finds parameters, ignoring $ inside strings, backticks and comments", () => {
    const q = parseQuery(
      "x",
      `// mode: read
       // $notAParam in a comment
       MATCH (b:Builder) /* $alsoNot */
       WHERE b.city = $city AND b.note <> 'costs $5' AND b.\`$weird\` IS NULL
       AND b.years >= $minYears AND b.city <> $city
       RETURN b`,
    );
    expect(q.params).toEqual(["city", "minYears"]);
    expect(q.mode).toBe("read");
  });

  test("loads a directory, routes writes through the queue, and checks params", async () => {
    const dir = join(tempDir(), "queries");
    mkdirSync(dir);
    writeFileSync(join(dir, "add_skill.cypher"), "// mode: write\nCREATE (:Skill {name: $name})\n");
    writeFileSync(join(dir, "count_skills.cypher"), "MATCH (s:Skill) RETURN count(s) AS n\n");
    writeFileSync(join(dir, "notes.txt"), "not a query");
    const queries = loadQueries(dir);
    expect(Object.keys(queries)).toEqual(["add_skill", "count_skills"]);
    expect(queries.add_skill?.mode).toBe("write");

    const store = openStore(join(tempDir(), "s"));
    const add = queries.add_skill as NonNullable<typeof queries.add_skill>;
    const count = queries.count_skills as NonNullable<typeof queries.count_skills>;
    await store.run(add, { name: "Rust" });
    expect(num((await store.run(count)).single().n)).toBe(1);
    expect(store.queueStats?.committed).toBe(1);

    const missing = await store.run(add, {}).catch((e) => e);
    expect(missing.kind).toBe("bad_params");
    expect(missing.message).toMatch(/missing \$name/);
    const typo = await store.run(add, { name: "Go", nmae: "Go" }).catch((e) => e);
    expect(typo.message).toMatch(/not used by the query: nmae/);
    expect(num((await store.run(count)).single().n)).toBe(1);
  });
});
