// P04.T02: the curated ontology loads, resolves names and aliases, and refuses broken input.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import { GENERIC_SLOTS, TRACKS } from "./generate/tracks.ts";
import { loadOnet, loadOntology, onetRelated, unmatchedOnet } from "./ontology.ts";

const TRACK_SLOTS = new Set(
  Object.values(TRACKS).flatMap((t) => [
    ...t.slots.map((s) => s.slot),
    ...t.languages.map((l) => l.slot),
  ]),
);

const dir = mkdtempSync(join(tmpdir(), "ontology-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

function yamlWith(skills: string): string {
  const path = join(dir, `${Math.random().toString(36).slice(2)}.yaml`);
  writeFileSync(path, `categories: [Language, Frontend]\nskills:\n${skills}`);
  return path;
}

describe("skills.yaml", () => {
  const ontology = loadOntology();

  test("loads at v1 size: about 400 skills", () => {
    expect(ontology.skills.length).toBeGreaterThanOrEqual(380);
  });

  test("every skill with a slot can be placed by some track", () => {
    const unreachable = ontology.skills
      .filter((s) => s.slots.length > 0 && !s.slots.some((slot) => TRACK_SLOTS.has(slot)))
      .map((s) => s.name);
    expect(unreachable).toEqual([]);
  });

  test("at least 90% of the skills a job can require have a near miss (P04 open question 1)", () => {
    const neighbours = new Set<string>();
    for (const s of ontology.skills) {
      for (const r of Object.keys(s.related)) neighbours.add(s.name).add(r);
    }
    for (const p of onetRelated(ontology, loadOnet())) neighbours.add(p.a).add(p.b);
    const requirable = ontology.skills.filter((s) =>
      s.slots.some((slot) => TRACK_SLOTS.has(slot) && !GENERIC_SLOTS.has(slot)),
    );
    const covered = requirable.filter((s) => neighbours.has(s.name)).length;
    expect(covered / requirable.length).toBeGreaterThanOrEqual(0.9);
  });

  test("resolves names and aliases without caring about case", () => {
    expect(ontology.resolve("postgres")?.name).toBe("PostgreSQL");
    expect(ontology.resolve("K8S")?.name).toBe("Kubernetes");
    expect(ontology.resolve("golang")?.name).toBe("Go");
    expect(ontology.resolve("next.js")?.name).toBe("Next.js");
    expect(ontology.resolve("Kafka")?.name).toBe("Apache Kafka");
    expect(ontology.resolve("not a skill")).toBeUndefined();
  });

  test("IMPLIES chains: Next.js -> React -> JavaScript, Expo three hops", () => {
    expect([...ontology.impliedBy("Next.js")].sort()).toEqual(["JavaScript", "React"]);
    expect(ontology.impliedBy("Expo")).toEqual(new Set(["React Native", "React", "JavaScript"]));
  });

  test("the ClickHouse case has near misses but no link to PostgreSQL", () => {
    const clickhouse = ontology.byName.get("ClickHouse");
    expect(Object.keys(clickhouse?.related ?? {})).toEqual(
      expect.arrayContaining(["Snowflake", "BigQuery", "DuckDB"]),
    );
    expect(clickhouse?.related.PostgreSQL).toBeUndefined();
    const onet = onetRelated(ontology, loadOnet());
    expect(onet.some((p) => [p.a, p.b].includes("ClickHouse"))).toBe(false);
  });

  test("every O*NET mapping exists, and O*NET pairs are substitutes weighted below curated ones", () => {
    const onet = loadOnet();
    expect(unmatchedOnet(ontology, onet)).toEqual([]);
    const pairs = onetRelated(ontology, onet);
    for (const p of pairs) {
      const a = ontology.byName.get(p.a);
      const b = ontology.byName.get(p.b);
      expect(
        a?.slots.some((s) => b?.slots.includes(s)),
        `${p.a}~${p.b}`,
      ).toBe(true);
      expect(p.weight).toBeLessThanOrEqual(0.6);
    }
    expect(pairs.some((p) => [p.a, p.b].includes("SQL"))).toBe(false);
    // A skill and one it implies aren't alternatives (Ubuntu implies Linux).
    for (const p of pairs) {
      expect(
        ontology.impliedBy(p.a).has(p.b) || ontology.impliedBy(p.b).has(p.a),
        `${p.a}~${p.b}`,
      ).toBe(false);
    }
  });
});

describe("validation", () => {
  test("unknown references, alias clashes, cycles and anachronisms are refused", () => {
    const path = yamlWith(`
  - { name: A, category: Language, since: 2010, weight: 3, description: "first test skill", implies: [B] }
  - { name: B, category: Language, since: 2012, weight: 3, description: "second test skill", implies: [A], aliases: [a] }
  - { name: C, category: Nope, since: 2010, weight: 9, description: "third test skill", related: { Z: 0.5 } }
`);
    let message = "";
    try {
      loadOntology(path);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/A \(2010\) implies B, released later/);
    expect(message).toMatch(/alias a of B is also a skill name/);
    expect(message).toMatch(/implies cycle/);
    expect(message).toMatch(/unknown category Nope/);
    expect(message).toMatch(/weight must be 1-5/);
    expect(message).toMatch(/related unknown skill Z/);
  });
});
