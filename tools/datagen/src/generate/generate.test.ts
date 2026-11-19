// P04.T04, T05 and AC3 at the dataset level: the generator's output is deterministic, coherent
// in time, derived from evidence, and every record carries provenance.
import { skillKey } from "@pathfit/core";
import { describe, expect, test } from "vitest";
import { loadOntology } from "../ontology.ts";
import { generate, SIZES } from "./index.ts";
import { type Dataset, KEY_PROP, toMonths } from "./model.ts";
import { GENERIC_SLOTS, seniorityFor } from "./tracks.ts";

const config = { version: "test", ...SIZES.v0 } as Parameters<typeof generate>[0];
const data = generate(config);
const ontology = loadOntology();
const sinceByKey = new Map(ontology.skills.map((s) => [s.key, s.since]));

const nodes = (label: string) => data.nodes.filter((n) => n.label === label);
const rels = (type: string) => data.rels.filter((r) => r.type === type);
const yearOf = (ym: unknown) => Number(String(ym).slice(0, 4));

describe("generator", () => {
  test("AC1: the same seed gives the same dataset, byte for byte", () => {
    const again = generate(config);
    expect(JSON.stringify(again)).toBe(JSON.stringify(data));
    const other = generate({ ...config, seed: config.seed + 1 });
    expect(JSON.stringify(other)).not.toBe(JSON.stringify(data));
  });

  test("AC3: every node and relationship has provenance: the seed, or the hero personas", () => {
    const sources = new Set(["seed:test", "seed:personas"]);
    expect(data.nodes.filter((n) => !sources.has(String(n.props.src)))).toEqual([]);
    expect(data.rels.filter((r) => !sources.has(String(r.props.src)))).toEqual([]);
    // Hero records, and everything that hangs off them, are marked as hand-written.
    const hero = (key: string | number) => String(key).startsWith("h-");
    expect(data.nodes.filter((n) => hero(n.key) && n.props.src !== "seed:personas")).toEqual([]);
    expect(
      data.rels.filter(
        (r) => (hero(r.from.key) || hero(r.to.key)) && r.props.src !== "seed:personas",
      ),
    ).toEqual([]);
  });

  test("every relationship points at nodes that exist, and keys are unique per label", () => {
    const keys = new Set(data.nodes.map((n) => `${n.label}:${n.key}`));
    expect(keys.size).toBe(data.nodes.length);
    const dangling = data.rels.filter(
      (r) => !keys.has(`${r.from.label}:${r.from.key}`) || !keys.has(`${r.to.label}:${r.to.key}`),
    );
    expect(dangling.slice(0, 5)).toEqual([]);
    for (const n of data.nodes) expect(KEY_PROP[n.label], n.label).toBeDefined();
  });

  test("no skill is used before it existed", () => {
    const roleFrom = new Map(nodes("Role").map((r) => [r.key, r.props.from]));
    const projectFrom = new Map(nodes("Project").map((p) => [p.key, p.props.from]));
    const early = [
      ...rels("USED").filter(
        (r) => yearOf(roleFrom.get(r.from.key)) < (sinceByKey.get(String(r.to.key)) ?? 0),
      ),
      ...rels("USES").filter(
        (r) => yearOf(projectFrom.get(r.from.key)) < (sinceByKey.get(String(r.to.key)) ?? 0),
      ),
    ].map((r) => `${r.from.key} uses ${r.to.key}`);
    expect(early).toEqual([]);
  });

  test("a builder's roles are ordered and never overlap", () => {
    const roles = new Map(nodes("Role").map((r) => [r.key, r.props]));
    const byBuilder = new Map<string, { from: number; to: number }[]>();
    for (const r of rels("WORKED_AS")) {
      const role = roles.get(r.to.key);
      const list = byBuilder.get(String(r.from.key)) ?? [];
      list.push({
        from: toMonths(String(role?.from)),
        to: role?.to ? toMonths(String(role.to)) : toMonths(data.asOf),
      });
      byBuilder.set(String(r.from.key), list);
    }
    for (const [builder, list] of byBuilder) {
      for (let i = 1; i < list.length; i++) {
        expect((list[i] as { from: number }).from, builder).toBeGreaterThanOrEqual(
          (list[i - 1] as { to: number }).to,
        );
      }
    }
  });

  test("skill claims come from evidence: years match the months roles and projects used them", () => {
    const roles = new Map(nodes("Role").map((r) => [r.key, r.props]));
    const projects = new Map(nodes("Project").map((p) => [p.key, p.props]));
    const end = toMonths(data.asOf);
    const months = new Map<string, Set<number>>();
    const add = (builder: string, skill: string | number, from: unknown, to: unknown) => {
      const key = `${builder}|${skill}`;
      const set = months.get(key) ?? new Set<number>();
      for (let m = toMonths(String(from)); m < (to ? toMonths(String(to)) : end); m++) set.add(m);
      months.set(key, set);
    };
    const roleOwner = new Map(rels("WORKED_AS").map((r) => [r.to.key, String(r.from.key)]));
    const projectOwner = new Map(rels("BUILT").map((r) => [r.to.key, String(r.from.key)]));
    for (const r of rels("USED")) {
      const role = roles.get(r.from.key);
      add(roleOwner.get(r.from.key) as string, r.to.key, role?.from, role?.to);
    }
    for (const r of rels("USES")) {
      const project = projects.get(r.from.key);
      add(projectOwner.get(r.from.key) as string, r.to.key, project?.from, project?.to);
    }
    const evidence = rels("HAS_SKILL").filter((r) => r.props.basis === "evidence");
    expect(evidence.length).toBeGreaterThan(0);
    for (const claim of evidence) {
      const used = months.get(`${claim.from.key}|${claim.to.key}`);
      expect(used, `${claim.from.key} ${claim.to.key}`).toBeDefined();
      expect(claim.props.years).toBe(Math.round(((used?.size ?? 0) / 12) * 10) / 10);
    }
  });

  test("seniority follows years of experience", () => {
    for (const b of nodes("Builder")) {
      expect(b.props.seniority, String(b.key)).toBe(seniorityFor(Number(b.props.years)));
    }
  });

  test("jobs require real, canonical skills, never just Git", () => {
    const canonical = new Set(ontology.skills.map((s) => s.key));
    for (const r of rels("REQUIRES")) {
      expect(canonical.has(String(r.to.key)), String(r.to.key)).toBe(true);
      expect(r.to.key).not.toBe("git");
    }
    const mustHaves = rels("REQUIRES").filter((r) => r.props.must_have);
    expect(new Set(mustHaves.map((r) => r.from.key)).size).toBe(nodes("Job").length);
  });

  test("the ClickHouse case exists on purpose", () => {
    const clickhouse = skillKey("ClickHouse");
    const claims = (builder: string) => rels("HAS_SKILL").filter((r) => r.from.key === builder);
    for (const id of data.cohorts.clickhouse) {
      expect(
        claims(id).some((r) => r.to.key === clickhouse && r.props.basis === "evidence"),
        id,
      ).toBe(true);
    }
    const warehouses = new Set(
      ontology.skills.filter((s) => s.slots.includes("warehouse")).map((s) => s.key),
    );
    expect(data.cohorts.decoys.length).toBeGreaterThanOrEqual(12);
    for (const id of data.cohorts.decoys) {
      const skills = claims(id).map((r) => String(r.to.key));
      expect(skills, id).toContain("postgresql");
      expect(
        skills.filter((s) => warehouses.has(s)),
        id,
      ).toEqual([]);
      const builder = nodes("Builder").find((b) => b.key === id);
      expect(String(builder?.props.summary), id).toMatch(/analytic|OLAP|aggregation|metrics/);
    }
    for (const id of data.cohorts.clickhouseJobs) {
      expect(
        rels("REQUIRES").some(
          (r) => r.from.key === id && r.to.key === clickhouse && r.props.must_have,
        ),
      ).toBe(true);
    }
    expect(data.cohorts.clickhouseJobs.length).toBeGreaterThanOrEqual(3);
  });

  test("text reads naturally: articles, generic skills, variety (D-035)", () => {
    const texts = [
      ...nodes("Builder").map((n) => n.props.summary),
      ...nodes("Project").map((n) => n.props.description),
      ...nodes("Company").map((n) => n.props.summary),
      ...nodes("Job").map((n) => n.props.summary),
    ].map(String);
    expect(texts.filter((t) => /\ba (?:[aeio]|AI\b|11-)/.test(t))).toEqual([]);
    expect(texts.filter((t) => /\d-\d+-person|,,|\s,|\s\.|\s{2}/.test(t))).toEqual([]);
    // Git and practices are never the skills a project is described by.
    const generic = ontology.skills
      .filter((s) => s.slots.some((slot) => GENERIC_SLOTS.has(slot)))
      .map((s) => s.name);
    const onlyGeneric = new RegExp(`(using|on) (${generic.join("|")})(,| and|\\.)`);
    expect(nodes("Project").filter((p) => onlyGeneric.test(String(p.props.description)))).toEqual(
      [],
    );
    const summaries = nodes("Builder").map((b) => b.props.summary);
    expect(new Set(summaries).size / summaries.length).toBeGreaterThanOrEqual(0.95);
    // One UI framework per frontend headline.
    const ui = ontology.skills.filter((s) => s.slots.includes("ui")).map((s) => s.name);
    for (const b of nodes("Builder")) {
      const named = String(b.props.headline).split(" · ")[1]?.split(", ") ?? [];
      expect(named.filter((n) => ui.includes(n)).length, String(b.props.headline)).toBeLessThan(2);
    }
  });

  test("embedding texts are short enough for the model", () => {
    const sizes = (d: Dataset) => d.embed.map((e) => e.text.split(/\s+/).length);
    expect(Math.max(...sizes(data))).toBeLessThan(120);
  });
});
