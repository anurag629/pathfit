// P04.T04, T05 and AC3 at the dataset level: the generator's output is deterministic, coherent
// in time, derived from evidence, and every record carries provenance.
import { skillKey } from "@pathfit/core";
import { describe, expect, test } from "vitest";
import { loadOntology } from "../ontology.ts";
import { canGrant, type Degree, schoolFits } from "./employers.ts";
import { generate, payCurrency, SIZES } from "./index.ts";
import { type Dataset, KEY_PROP, type RelRec, toMonths } from "./model.ts";
import { NAMES, WELL_KNOWN } from "./names.ts";
import { loadPlaces } from "./places.ts";
import { thingsFor } from "./text.ts";
import { GENERIC_SLOTS, seniorityFor, type Track } from "./tracks.ts";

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

describe("realism (I-08, I-09)", () => {
  const props = (label: string, key: unknown) =>
    data.nodes.find((n) => n.label === label && n.key === key)?.props ?? {};
  const countryOf = new Map(rels("IN").map((r) => [r.from.key, String(r.to.key)]));
  const industryOf = new Map(rels("IN_INDUSTRY").map((r) => [r.from.key, String(r.to.key)]));
  const generated = (label: string) => nodes(label).filter((n) => !String(n.key).startsWith("h-"));

  test("a post's team builds something its company's industry makes", () => {
    const companyOf = new Map(rels("POSTED").map((r) => [r.to.key, r.from.key]));
    for (const job of generated("Job")) {
      const industry = industryOf.get(companyOf.get(job.key) as string) as string;
      const track = job.props.track as Track;
      const named = thingsFor(track, industry).some((t) =>
        String(job.props.summary).includes(t.replace(/^(a|an) /, "")),
      );
      expect(named, `${job.key} (${industry}): ${job.props.summary}`).toBe(true);
    }
  });

  test("a post pays in its city's currency, by the hour when it isn't full-time", () => {
    const places = loadPlaces();
    const cityOf = new Map(rels("LOCATED_IN").map((r) => [r.from.key, r.to.key]));
    for (const job of generated("Job")) {
      const local = places.countries[countryOf.get(cityOf.get(job.key) as string) as string];
      expect(job.props.currency).toBe(payCurrency(local?.currency));
      expect(job.props.budget_unit).toBe(job.props.engagement === "full-time" ? "year" : "hour");
      expect(Number(job.props.budget_max)).toBeGreaterThan(Number(job.props.budget_min));
      expect(String(job.props.description).match(/\bAs an? /g)?.length ?? 0).toBeLessThan(2);
    }
  });

  test("a summary names work the builder's own roles did", () => {
    const roles = (b: string) =>
      rels("WORKED_AS")
        .filter((r) => r.from.key === b)
        .map((r) => String(props("Role", r.to.key).description ?? ""))
        .join(" ");
    const claim =
      /(?:Built|Shipped|Designed|Rebuilt|Scaled|Launched|working on|proudest of:) (an? [^,.]+?)(?: with| for|,|\.)/;
    let checked = 0;
    for (const b of generated("Builder")) {
      const m = String(b.props.summary).match(claim);
      if (!m || /analytic/.test(m[1] as string)) continue; // the decoys' lines are on purpose
      checked++;
      expect(roles(String(b.key)), `${b.key}: ${b.props.summary}`).toContain(m[1]);
    }
    expect(checked).toBeGreaterThan(100);
  });

  test("degrees come in order, take their usual time and end before the first job", () => {
    const firstRole = new Map<unknown, { from: string; title: string }>();
    for (const r of rels("WORKED_AS")) {
      const role = props("Role", r.to.key);
      const seen = firstRole.get(r.from.key);
      if (!seen || String(role.from) < seen.from) {
        firstRole.set(r.from.key, { from: String(role.from), title: String(role.title) });
      }
    }
    const byBuilder = new Map<unknown, RelRec[]>();
    for (const r of rels("STUDIED").filter((r) => !String(r.from.key).startsWith("h-"))) {
      byBuilder.set(r.from.key, [...(byBuilder.get(r.from.key) ?? []), r]);
    }
    expect(byBuilder.size).toBeGreaterThan(100);
    for (const [builder, studies] of byBuilder) {
      const degrees = studies.map((s) => s.props.degree);
      expect(["BSc", "BSc,MSc", "BSc,MSc,PhD"]).toContain(degrees.join(","));
      for (const s of studies) {
        const years = yearOf(s.props.to) - yearOf(s.props.from);
        const range = { BSc: [3, 4], MSc: [1, 2], PhD: [4, 5] }[s.props.degree as Degree];
        expect(years).toBeGreaterThanOrEqual(range[0] as number);
        expect(years).toBeLessThanOrEqual(range[1] as number);
        const school = String(props("School", s.to.key).name);
        expect(canGrant(school, s.props.degree as Degree), `${school} ${s.props.degree}`).toBe(
          true,
        );
      }
      const first = firstRole.get(builder);
      expect(String(studies.at(-1)?.props.to) <= String(first?.from)).toBe(true);
      if (degrees.includes("PhD")) expect(first?.title).not.toMatch(/^Junior /);
    }
  });

  test("a school a builder studied at could teach them computing (round 2, D-064)", () => {
    // Named from the round 2 walk, so the check doesn't lean on the rules it tests.
    const misfits: [string, string][] = [
      ["South Plains College", "US"],
      ["Moraine Park Technical College", "US"],
      ["Caldwell Community College and Technical Institute", "US"],
      ["Nevada System of Higher Education", "US"],
      ["Southwest Research Institute", "US"],
      ["Pädagogische Hochschule Schwäbisch Gmünd", "DE"],
      ["Kunsthochschule Berlin-Weißensee", "DE"],
      ["Freie Kunst-Studienstätte Ottersberg", "DE"],
      ["Evangelische Fachhochschule Hannover", "DE"],
      ["Taoist College Singapore", "SG"],
      ["Australian Lutheran College", "AU"],
      ["Stockholm Institute of Education", "SE"],
      ["Instituto Superior de Ciências Educativas", "PT"],
      ['Escuela de Policía "General Santander"', "CO"],
      ["Ecole Supérieure de Commerce de Paris", "FR"],
      ["Dublin Institute for Advanced Studies", "IE"],
      ["Adventist University of Africa", "KE"],
      ["Hungarian University of Physical Education", "HU"],
      ["Universidad Adventista de Chile", "CL"],
    ];
    for (const [name, country] of misfits) expect(schoolFits(name, country), name).toBe(false);
    const fits: [string, string][] = [
      ["Technische Universität München", "DE"],
      ["Massachusetts Institute of Technology", "US"],
      ["Imperial College London", "GB"],
      ["Islamic University of Technology", "BD"],
      ["University of the District of Columbia", "US"],
      ["National Technical University (Kharkiv Polytechnical Institute)", "UA"],
      ["Universidade de Lisboa", "PT"],
    ];
    for (const [name, country] of fits) expect(schoolFits(name, country), name).toBe(true);
    expect(canGrant("Caldwell Community College and Technical Institute", "MSc")).toBe(false);

    for (const r of rels("STUDIED").filter((r) => !String(r.from.key).startsWith("h-"))) {
      const country = String(r.to.key).split("-")[1]?.toUpperCase() as string;
      const school = String(props("School", r.to.key).name);
      expect(schoolFits(school, country), `${r.from.key}: ${school}`).toBe(true);
    }
  });

  test("a builder's name comes from their own country, and no well-known name is drawn", () => {
    const home = new Map(
      rels("LIVES_IN").map((r) => [r.from.key, countryOf.get(r.to.key as string)]),
    );
    let checked = 0;
    for (const b of generated("Builder")) {
      const name = String(b.props.name);
      expect(WELL_KNOWN.has(name), name).toBe(false);
      const own = NAMES[home.get(b.key) as string];
      if (!own) continue;
      checked++;
      expect(
        own.first.some((f) => name.startsWith(`${f} `)),
        `${b.key}: ${name}`,
      ).toBe(true);
      expect(
        own.last.some((l) => name.endsWith(` ${l}`)),
        `${b.key}: ${name}`,
      ).toBe(true);
    }
    expect(checked).toBeGreaterThan(0);
    const names = nodes("Builder").map((b) => String(b.props.name));
    expect(names.filter((n, i) => names.indexOf(n) !== i)).toEqual([]);
  });

  test("no work ended before the thing it built existed, and summaries name the work", () => {
    for (const label of ["Role", "Project"]) {
      for (const n of generated(label)) {
        if (!n.props.to || yearOf(n.props.to) >= 2022) continue;
        expect(String(n.props.description), `${n.key}`).not.toMatch(/retrieval-augmented/);
      }
    }
    const summaries = generated("Builder").map((b) => String(b.props.summary));
    expect(summaries.filter((s) => /of [\w -]*engineer work/i.test(s))).toEqual([]);
  });

  test("most builders have worked in their own country", () => {
    const home = new Map(
      rels("LIVES_IN").map((r) => [r.from.key, countryOf.get(r.to.key as string)]),
    );
    const based = new Map(
      rels("BASED_IN").map((r) => [r.from.key, countryOf.get(r.to.key as string)]),
    );
    const at = new Map(rels("AT").map((r) => [r.from.key, based.get(r.to.key)]));
    const hosts = new Set(based.values());
    let never = 0;
    let counted = 0;
    for (const b of generated("Builder")) {
      const country = home.get(b.key);
      if (!hosts.has(country)) continue;
      counted++;
      const where = rels("WORKED_AS")
        .filter((r) => r.from.key === b.key)
        .map((r) => at.get(r.to.key));
      if (!where.includes(country)) never++;
    }
    expect(never / counted).toBeLessThan(0.25);
  });
});
