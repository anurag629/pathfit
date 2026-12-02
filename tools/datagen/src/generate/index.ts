// P04.T04: the whole seeded dataset as records. No store access here: build.ts writes it.
import { createHash } from "node:crypto";
import { allFakers } from "@faker-js/faker";
import { skillKey, USD_PER } from "@pathfit/core";
import { loadOnet, loadOntology, type Ontology, onetPopularity, onetRelated } from "../ontology.ts";
import { loadPersonas, PERSONAS_SRC, type Personas } from "../personas.ts";
import { type Career, generateCareer, pickStack } from "./careers.ts";
import {
  canGrant,
  type Degree,
  employerSummary,
  loadUniversities,
  pickSchool,
  type RealEmployer,
  realEmployers,
  schoolId,
  type Universities,
} from "./employers.ts";
import type { Dataset, NodeRec, Props, RelRec } from "./model.ts";
import { NAMES, WELL_KNOWN } from "./names.ts";
import { type City, loadPlaces, localeFor, type Places, rateFactor } from "./places.ts";
import {
  DEFAULT_ROLE,
  type JobRole,
  type JobRolesFile,
  jobPost,
  ladderTitle,
  loadJobRoles,
  ontologyMatcher,
  roleDescription,
  rolesFor,
  stackKeys,
} from "./posts.ts";
import { Rng } from "./random.ts";
import {
  companyName,
  companySummary,
  decoySummary,
  headline,
  INDUSTRIES,
  jobSummary,
  projectText,
  summary,
  thingFor,
  type Work,
} from "./text.ts";
import {
  GENERIC_SLOTS,
  SENIORITY,
  type Seniority,
  SIGNATURE,
  TRACKS,
  type Track,
  titleFor,
} from "./tracks.ts";

/** The currency a post pays in: the city's own, when fx.ts has a rate for it (I-08). */
/** The year a role or project ended, from "2019-08", or undefined while it goes on. */
function endYear(to: string | null | undefined): number | undefined {
  return to ? Number(to.slice(0, 4)) : undefined;
}

export function payCurrency(local: string | undefined): string {
  return local && USD_PER[local] !== undefined ? local : "USD";
}

/** The step a salary rounds to: 5,000 in US dollars as before; elsewhere two leading digits. */
export function salaryStep(x: number, currency: string): number {
  if (currency === "USD") return 5000;
  const magnitude = 10 ** Math.max(0, Math.floor(Math.log10(Math.max(1, x))) - 1);
  return x / magnitude >= 30 ? magnitude * 5 : magnitude;
}

export function roundSalary(x: number, currency: string): number {
  const step = salaryStep(x, currency);
  return Math.round(x / step) * step;
}

/** An hourly rate stays whole; above 100 in its own currency, it keeps two leading digits. */
export function roundRate(x: number, currency: string): number {
  if (currency === "USD" || x < 100) return Math.round(x);
  const magnitude = 10 ** (Math.floor(Math.log10(x)) - 1);
  return Math.round(x / magnitude) * magnitude;
}

export interface GenerateConfig {
  version: string;
  seed: number;
  asOf: string;
  builders: number;
  companies: number;
  jobs: number;
}

export const SIZES: Record<string, Omit<GenerateConfig, "version">> = {
  v0: { seed: 20261118, asOf: "2026-11", builders: 200, companies: 60, jobs: 120 },
  v1: { seed: 20261118, asOf: "2026-11", builders: 2000, companies: 300, jobs: 600 },
};

const CREDENTIALS = [
  {
    title: "AWS Certified Solutions Architect - Associate",
    issuer: "Amazon Web Services",
    needs: "AWS",
  },
  {
    title: "Certified Kubernetes Administrator",
    issuer: "Cloud Native Computing Foundation",
    needs: "Kubernetes",
  },
  {
    title: "Google Cloud Professional Data Engineer",
    issuer: "Google Cloud",
    needs: "Google Cloud",
  },
  {
    title: "Microsoft Certified: Azure Developer Associate",
    issuer: "Microsoft",
    needs: "Microsoft Azure",
  },
  { title: "HashiCorp Certified: Terraform Associate", issuer: "HashiCorp", needs: "Terraform" },
  { title: "Oracle Certified Professional: Java SE Developer", issuer: "Oracle", needs: "Java" },
  {
    title: "Databricks Certified Data Engineer Associate",
    issuer: "Databricks",
    needs: "Databricks",
  },
  { title: "SnowPro Core Certification", issuer: "Snowflake", needs: "Snowflake" },
];
const FIELDS = [
  "Computer Science",
  "Software Engineering",
  "Information Systems",
  "Mathematics",
  "Physics",
  "Electrical Engineering",
  "Data Science",
  "Statistics",
];
const SIZES_PEOPLE = ["11-50", "51-200", "201-1000", "1000+"] as const;

class Collector {
  readonly nodes: NodeRec[] = [];
  readonly rels: RelRec[] = [];
  readonly embed: Dataset["embed"] = [];
  private readonly seen = new Set<string>();
  /** The provenance written on every record from here on (`seed:<version>`, then heroes). */
  src: string;
  constructor(src: string) {
    this.src = src;
  }

  node(label: string, key: string | number, props: Props): void {
    const id = `${label}:${key}`;
    if (this.seen.has(id)) return;
    this.seen.add(id);
    this.nodes.push({ label, key, props: { ...props, src: this.src } });
  }

  rel(
    type: string,
    from: [string, string | number],
    to: [string, string | number],
    props: Props = {},
  ): void {
    this.rels.push({
      type,
      from: { label: from[0], key: from[1] },
      to: { label: to[0], key: to[1] },
      props: { ...props, src: this.src },
    });
  }
}

const languageNames = new Intl.DisplayNames(["en"], { type: "language" });

export function generate(config: GenerateConfig): Dataset {
  const root = new Rng(config.seed);
  const src = `seed:${config.version}`;
  const out = new Collector(src);
  const ontology = loadOntology();
  const onet = loadOnet();
  const places = loadPlaces();
  // Analytical warehouses a decoy must not have, so only its text sounds like ClickHouse.
  const warehouses = new Set(
    ontology.skills.filter((s) => s.slots.includes("warehouse")).map((s) => s.name),
  );

  out.node("Source", src, {
    id: src,
    generator: "tools/datagen",
    version: config.version,
    seed: config.seed,
    as_of: config.asOf,
    datasets: [
      "O*NET 31.0 Software Skills (CC BY 4.0)",
      "GeoNames cities15000 and countryInfo (CC BY 4.0)",
      "Job Description Dataset by Ravender Singh Rana, Kaggle (CC0 1.0)",
      "university-domains-list by Hipo (MIT)",
      "data/sources/skills.yaml",
      "certification names in tools/datagen/src/generate/index.ts",
    ],
  });

  writeOntology(out, ontology, onet);
  writePlaces(out, places);

  // P12: post bodies and role texts from the CC0 job dataset, real schools and past employers.
  // Each is drawn from its own forked stream, so careers, skills and every embedded text are the
  // same as before and the ranker's numbers don't move.
  const jobRoles = loadJobRoles();
  const matcher = ontologyMatcher(ontology);
  const universities = loadUniversities();
  const anchor = `${config.asOf}-20`;
  const employers = realEmployers(jobRoles.employers, new Set());
  const employersWritten = new Set<string>();
  const writeEmployer = (e: RealEmployer) => {
    if (employersWritten.has(e.id)) return;
    employersWritten.add(e.id);
    out.node("Company", e.id, {
      id: e.id,
      name: e.name,
      size: "1000+",
      sector: e.sector,
      real: true,
      summary: employerSummary(e),
    });
    out.rel("IN_INDUSTRY", ["Company", e.id], ["Industry", e.industry]);
  };

  // ---------- Companies ----------
  const companies: {
    id: string;
    name: string;
    city: City;
    industry: (typeof INDUSTRIES)[number];
    size: string;
  }[] = [];
  const usedNames = new Set<string>();
  for (let i = 0; i < config.companies; i++) {
    const rng = root.fork(`company:${i}`);
    const industry = rng.pick(INDUSTRIES);
    let name = companyName(rng, industry);
    while (usedNames.has(name)) name = companyName(rng, industry);
    usedNames.add(name);
    const city = places.pickHub(rng);
    const size = rng.weighted(SIZES_PEOPLE, (s) =>
      s === "11-50" ? 4 : s === "51-200" ? 3 : s === "201-1000" ? 2 : 1,
    );
    const id = `c-${String(i + 1).padStart(4, "0")}`;
    companies.push({ id, name, city, industry, size });
    out.node("Industry", industry.name, { name: industry.name });
    out.node("Company", id, {
      id,
      name,
      size,
      founded: rng.int(1998, 2023),
      summary: companySummary(name, industry, size, city.name, rng),
    });
    out.rel("IN_INDUSTRY", ["Company", id], ["Industry", industry.name]);
    out.rel("BASED_IN", ["Company", id], ["City", city.id]);
  }
  const companyById = new Map(companies.map((c) => [c.id, c]));

  // ---------- Builders ----------
  const cohorts: Dataset["cohorts"] = { clickhouse: [], decoys: [], clickhouseJobs: [] };
  const clickhouseCount = Math.max(8, Math.round(config.builders * 0.025));
  const decoyCount = Math.max(12, Math.round(config.builders * 0.075));
  const builderNames = new Set<string>();
  for (let i = 0; i < config.builders; i++) {
    const rng = root.fork(`builder:${i}`);
    const id = `b-${String(i + 1).padStart(4, "0")}`;
    const city = places.pickHub(rng);
    const region = places.region(city);
    const cohort =
      i < clickhouseCount ? "clickhouse" : i < clickhouseCount + decoyCount ? "decoy" : "general";
    if (cohort === "clickhouse") cohorts.clickhouse.push(id);
    if (cohort === "decoy") cohorts.decoys.push(id);

    const career = generateCareer(
      {
        ontology,
        asOf: config.asOf,
        pickCompany: (r, previous) => {
          const prev = previous ? companyById.get(previous) : undefined;
          return r.weighted(companies, (c) => {
            if (c.id === previous) return 0;
            let w = places.region(c.city) === region ? 4 : 1;
            // Most people work in their own country for part of a career (I-09): at 40, about one
            // in eight never has (they work remotely abroad) and three in five roles are at home.
            if (c.city.country === city.country) w *= 40;
            if (prev && c.industry.name === prev.industry.name) w *= 1.5;
            return w;
          }).id;
        },
      },
      rng.fork("career"),
      id,
      cohort === "clickhouse"
        ? {
            track: rng.chance(0.7) ? "data" : "backend",
            force: rng.chance(0.6) ? ["ClickHouse", "Apache Kafka"] : ["ClickHouse"],
            forceFrom: 2017,
            years: 3 + rng.next() * 9,
          }
        : cohort === "decoy"
          ? {
              track: rng.chance(0.6) ? "data" : "backend",
              force: ["PostgreSQL"],
              forceFrom: 0,
              exclude: warehouses,
              years: 2 + rng.next() * 10,
            }
          : {},
    );

    const name = personName(rng, city.country, builderNames);
    const top = topSkills(ontology, career);
    const industries = [
      ...new Set(career.roles.map((r) => companyById.get(r.companyId)?.industry.name ?? "")),
    ].filter(Boolean);
    const head = headline(career.track, career.seniority, top);
    // What each role worked on, the same draw dressCareer's role descriptions make (I-09).
    const industryOf = (role: Career["roles"][number]) =>
      companyById.get(role.companyId)?.industry.name ?? "";
    const work: Work[] = career.roles.map((role, i) => ({
      thing: thingFor(
        career.track,
        rng.fork(`role-text:${i}`).int(0, 1000),
        industryOf(role),
        endYear(role.to),
      ),
      industry: industryOf(role),
      current: role.to === null,
    }));
    const text =
      cohort === "decoy"
        ? decoySummary(rng, career.years, top)
        : summary(rng, career.track, career.years, top, industries, work);
    const factor = rateFactor(region, city.country);
    const baseRate = { junior: 35, mid: 55, senior: 80, staff: 100, principal: 120 }[
      career.seniority
    ];

    out.node("Builder", id, {
      id,
      name,
      headline: head,
      summary: text,
      track: career.track,
      seniority: career.seniority,
      years: career.years,
      availability: rng.weighted(["now", "2 weeks", "1 month", "3 months", "not looking"], (a) =>
        a === "not looking" ? 1 : 2,
      ),
      weekly_hours: rng.pick([20, 30, 40, 40, 40]),
      notice_weeks: rng.pick([0, 2, 4, 4, 8]),
      work_modes: rng.sampleWeighted(["remote", "hybrid", "onsite"], rng.int(1, 3), (m) =>
        m === "remote" ? 3 : 1,
      ),
      engagements: rng.sampleWeighted(
        ["full-time", "contract", "part-time", "freelance"],
        rng.int(1, 3),
        (e) => (e === "full-time" ? 3 : 1),
      ),
      rate: Math.round(baseRate * factor * (0.85 + rng.next() * 0.3)),
      currency: "USD",
      relocate: rng.chance(0.25),
    });
    out.embed.push({ label: "Builder", key: id, text: `${head}. ${text}` });
    out.rel("LIVES_IN", ["Builder", id], ["City", city.id]);
    dressCareer(rng, ontology, matcher, jobRoles, career, industryOf, (role) => {
      // One earlier role may move to a real company in the same industry (D-056).
      return employers.get(industryOf(role)) ?? [];
    }).forEach(writeEmployer);
    const studies = education(rng.fork("education"), city, places, career, universities);
    // Someone with a doctorate starts above junior (I-09).
    const first = career.roles[0];
    if (first && studies.some((s) => s.degree === "PhD")) {
      first.title = first.title.replace(/^Junior /, "");
    }
    writeCareer(out, ontology, id, career);
    writeBuilderExtras(out, rng, id, city, places, career, studies);
  }

  // ---------- Jobs ----------
  const clickhouseJobs = Math.max(3, Math.round(config.jobs * 0.025));
  for (let i = 0; i < config.jobs; i++) {
    const rng = root.fork(`job:${i}`);
    const id = `j-${String(i + 1).padStart(4, "0")}`;
    if (i < clickhouseJobs) cohorts.clickhouseJobs.push(id);
    const company = rng.weighted(
      companies,
      (c) => SIZES_PEOPLE.indexOf(c.size as (typeof SIZES_PEOPLE)[number]) + 1,
    );
    const track: Track =
      i < clickhouseJobs
        ? "data"
        : rng.weighted(Object.keys(TRACKS) as Track[], (t) => TRACKS[t].weight);
    const seniority: Seniority = rng.weighted(
      SENIORITY,
      (s) => ({ junior: 1, mid: 3, senior: 4, staff: 1.5, principal: 0.5 })[s],
    );
    const stack = pickStack(ontology, rng.fork("stack"), track, Number(config.asOf.slice(0, 4)), {
      ...(i < clickhouseJobs ? { force: ["ClickHouse"] } : {}),
    });
    const generic = (name: string) =>
      ontology.byName.get(name)?.slots.every((slot) => GENERIC_SLOTS.has(slot)) ?? true;
    const must = new Set<string>([...stack.languages.slice(0, 1)]);
    const lead = stack.skills.find((s) => !stack.languages.includes(s) && !generic(s));
    if (i < clickhouseJobs) must.add("ClickHouse");
    else if (lead) must.add(lead);
    const extra = rng.sampleWeighted(
      stack.skills.filter((s) => !must.has(s) && !generic(s)),
      rng.int(2, 5),
      () => 1,
    );
    const title = titleFor(track, seniority);
    const remote = rng.weighted(["remote", "hybrid", "onsite"] as const, (r) =>
      r === "remote" ? 5 : r === "hybrid" ? 3 : 1.5,
    );
    const engagement = rng.weighted(["full-time", "contract", "part-time"] as const, (e) =>
      e === "full-time" ? 7 : e === "contract" ? 2.5 : 0.5,
    );
    const annual =
      { junior: 50, mid: 75, senior: 110, staff: 140, principal: 170 }[seniority] *
      1000 *
      rateFactor(places.region(company.city), company.city.country) *
      (0.9 + rng.next() * 0.25);
    // Contract and part-time posts pay by the hour; a part-time post with a full salary misleads
    // (I-08). A part-time week's hours come from their own stream.
    const hourly = engagement !== "full-time";
    const partTimeHours = rng.fork("part-time").pick([16, 20, 24]);
    // A contractor charges more than the salary's hourly share: no paid leave, no benefits, gaps
    // between contracts. A part-time employee is paid the salary's share.
    const mid = engagement === "contract" ? (annual / 1800) * 1.4 : hourly ? annual / 1800 : annual;
    const overlap = remote === "remote" ? rng.pick([3, 4, 4, 5]) : 6;
    const { text, thing } = jobSummary(rng, track, {
      company: company.name,
      industry: company.industry.name,
      title,
      must: [...must],
      extra,
      remote,
      city: company.city.name,
      overlap,
    });
    const post = jobPost(rng.fork("post"), ontology, matcher, jobRoles, {
      track,
      title,
      company: company.name,
      thing,
      must: [...must],
      stack: stack.skills,
      remote,
      engagement,
      hours: partTimeHours,
      city: company.city.name,
      overlap,
      anchor,
    });
    // I-08: pay in the city's own currency, at fx.ts's rough rate, where it's one the table has;
    // elsewhere in US dollars, as posts in fast-moving currencies often are.
    const currency = payCurrency(places.countries[company.city.country]?.currency);
    const local = (usd: number) => usd / (USD_PER[currency] ?? 1);
    const round = (x: number) => (hourly ? roundRate(x, currency) : roundSalary(x, currency));
    const budgetMin = round(local(mid * 0.88));
    const budgetMax = hourly
      ? Math.max(round(local(mid * 1.12)), budgetMin + 1)
      : Math.max(round(local(mid * 1.12)), budgetMin + salaryStep(budgetMin, currency));
    out.node("Job", id, {
      id,
      title,
      summary: text,
      description: post.description,
      responsibilities: post.responsibilities,
      benefits: post.benefits,
      posted_at: post.posted_at,
      track,
      seniority,
      engagement,
      remote,
      tz: company.city.tz,
      tz_window: [9, 17],
      min_overlap_hours: overlap,
      budget_min: budgetMin,
      budget_max: budgetMax,
      budget_unit: hourly ? "hour" : "year",
      currency,
    });
    out.embed.push({ label: "Job", key: id, text: `${title}. ${text}` });
    out.rel("POSTED", ["Company", company.id], ["Job", id]);
    out.rel("LOCATED_IN", ["Job", id], ["City", company.city.id]);
    const minLevel = seniority === "junior" ? 1 : seniority === "mid" ? 2 : 3;
    for (const skill of must) {
      out.rel("REQUIRES", ["Job", id], ["Skill", skillKey(skill)], {
        weight: 3,
        must_have: true,
        min_level: minLevel,
      });
    }
    for (const skill of extra) {
      out.rel("REQUIRES", ["Job", id], ["Skill", skillKey(skill)], {
        weight: rng.chance(0.4) ? 2 : 1,
        must_have: false,
        min_level: 1,
      });
    }
  }

  // ---------- Hero personas (D-034), hand-written, with their own source ----------
  writePersonas(
    out,
    ontology,
    loadPersonas(ontology, places, config.asOf),
    config,
    usedNames,
    universities,
  );

  return {
    version: config.version,
    seed: config.seed,
    asOf: config.asOf,
    nodes: out.nodes,
    rels: out.rels,
    embed: out.embed,
    cohorts,
  };
}

function writeOntology(out: Collector, o: Ontology, onet: ReturnType<typeof loadOnet>): void {
  for (const category of o.categories) out.node("Category", category, { name: category });
  for (const s of o.skills) {
    out.node("Skill", s.key, {
      key: s.key,
      name: s.name,
      category: s.category,
      description: s.description,
      since: s.since,
      popularity: onetPopularity(s, onet) ?? s.weight / 5,
      alias: false,
    });
    out.embed.push({ label: "Skill", key: s.key, text: `${s.name}: ${s.description}` });
    out.rel("IN_CATEGORY", ["Skill", s.key], ["Category", s.category]);
  }
  for (const s of o.skills) {
    for (const alias of s.aliases) {
      const key = skillKey(alias);
      out.node("Skill", key, { key, name: alias, alias: true, canonical: s.name });
      out.rel("ALIAS_OF", ["Skill", key], ["Skill", s.key]);
    }
    for (const target of s.implies)
      out.rel("IMPLIES", ["Skill", s.key], ["Skill", skillKey(target)]);
    for (const target of s.partOf)
      out.rel("PART_OF", ["Skill", s.key], ["Skill", skillKey(target)]);
    for (const [target, weight] of Object.entries(s.related)) {
      out.rel("RELATED_TO", ["Skill", s.key], ["Skill", skillKey(target)], {
        weight,
        basis: "curated",
      });
    }
  }
  for (const pair of onetRelated(o, onet)) {
    out.rel("RELATED_TO", ["Skill", skillKey(pair.a)], ["Skill", skillKey(pair.b)], {
      weight: pair.weight,
      basis: "onet",
    });
  }
}

function writePlaces(out: Collector, places: Places): void {
  for (const [code, c] of Object.entries(places.countries)) {
    out.node("Country", code, { code, name: c.name, currency: c.currency });
  }
  for (const city of places.cities) {
    out.node("City", city.id, {
      id: city.id,
      name: city.name,
      tz: city.tz,
      population: city.population,
      lat: city.lat,
      lon: city.lon,
      hub: city.hub ?? 0,
    });
    out.rel("IN", ["City", city.id], ["Country", city.country]);
  }
}

/**
 * P12: about half the builders take their titles from one dataset role that fits their stack
 * ("Senior ETL Developer"), every role gets a description, and in about a third of the careers
 * with an earlier role, that role moves to a real company in the same industry. All of it is
 * drawn from forks of the builder's stream, after the career, so nothing the ranker reads moves.
 * Returns the real companies used, for the caller to write once.
 */
function dressCareer(
  rng: Rng,
  o: Ontology,
  matcher: ReturnType<typeof ontologyMatcher>,
  file: JobRolesFile,
  career: Career,
  industryOf: (role: Career["roles"][number]) => string,
  realFor: (role: Career["roles"][number]) => RealEmployer[],
): RealEmployer[] {
  const ladder = rng.fork("ladder");
  const fits = rolesFor(
    o,
    file.roles,
    career.track,
    stackKeys(
      o,
      career.claims.map((c) => c.skill),
    ),
  );
  const family =
    fits.length > 0 && ladder.chance(0.5) ? ladder.weighted(fits, (f) => f.weight).role : undefined;
  const describedAs =
    family ?? (file.roles.find((r) => r.role === DEFAULT_ROLE[career.track]) as JobRole);
  const generic = (name: string) =>
    (o.byName.get(name)?.slots ?? []).some((slot) => GENERIC_SLOTS.has(slot));
  career.roles.forEach((role, i) => {
    if (family) role.title = ladderTitle(family, role.seniority) ?? role.title;
    const text = rng.fork(`role-text:${i}`);
    const named = role.skills.filter((s) => !generic(s)).slice(0, 3);
    const description = roleDescription(
      text,
      matcher,
      describedAs,
      stackKeys(o, role.skills),
      role.to === null,
      thingFor(career.track, text.int(0, 1000), industryOf(role), endYear(role.to)),
      named,
    );
    if (description) role.description = description;
  });
  const pick = rng.fork("employer");
  const earlier = career.roles.slice(0, -1).filter((r) => realFor(r).length > 0);
  if (earlier.length === 0 || !pick.chance(0.35)) return [];
  const role = pick.pick(earlier);
  const employer = pick.pick(realFor(role));
  role.companyId = employer.id;
  return [employer];
}

function writeCareer(out: Collector, o: Ontology, builderId: string, career: Career): void {
  for (const role of career.roles) {
    out.node("Role", role.id, {
      id: role.id,
      title: role.title,
      type: role.type,
      from: role.from,
      to: role.to,
      ...(role.description ? { description: role.description } : {}),
    });
    out.rel("WORKED_AS", ["Builder", builderId], ["Role", role.id]);
    out.rel("AT", ["Role", role.id], ["Company", role.companyId]);
    for (const skill of role.skills) out.rel("USED", ["Role", role.id], ["Skill", skillKey(skill)]);
  }
  // Titles are unique per builder; Git and practices aren't worth naming in a description.
  const titles = new Set<string>();
  const things = 8;
  for (const project of career.projects) {
    let kind = project.kind;
    const named = project.skills.filter(
      (s) => !(o.byName.get(s)?.slots ?? []).some((slot) => GENERIC_SLOTS.has(slot)),
    );
    let text =
      project.text ??
      projectText(
        career.track,
        kind,
        project.role,
        project.to === null,
        named,
        endYear(project.to),
      );
    for (let tries = 0; !project.text && titles.has(text.title) && tries < things; tries++) {
      kind += 1;
      text = projectText(
        career.track,
        kind,
        project.role,
        project.to === null,
        named,
        endYear(project.to),
      );
    }
    titles.add(text.title);
    out.node("Project", project.id, {
      id: project.id,
      title: text.title,
      description: text.description,
      from: project.from,
      to: project.to,
    });
    out.rel("BUILT", ["Builder", builderId], ["Project", project.id], {
      role: project.role,
      from: project.from,
      to: project.to,
    });
    for (const skill of project.skills)
      out.rel("USES", ["Project", project.id], ["Skill", skillKey(skill)]);
  }
  for (const claim of career.claims) {
    out.rel("HAS_SKILL", ["Builder", builderId], ["Skill", skillKey(claim.skill)], {
      level: claim.level,
      years: claim.years,
      last_used: claim.lastUsed,
      basis: claim.basis,
    });
  }
}

interface Study {
  degree: Degree;
  field: string;
  school: string;
  name: string;
  from: string;
  to: string;
}

/**
 * I-09: a builder's degrees, about three in four have one. A master's follows a bachelor's and a
 * doctorate a master's, each the length it takes in that country, at a school that grants it, and
 * the last one ends the June before the first job starts. Drawn from its own stream: nothing the
 * ranker reads comes from here.
 */
function education(
  rng: Rng,
  city: City,
  places: Places,
  career: Career,
  universities: Universities,
): Study[] {
  if (!rng.chance(0.75)) return [];
  const country = city.country;
  const phd = career.track === "ml" ? 1.5 : career.track === "data" ? 0.6 : 0.2;
  const top = rng.weighted(["BSc", "MSc", "PhD"] as const, (d) =>
    d === "BSc" ? 6 : d === "MSc" ? 3 : phd,
  );
  const path: Degree[] =
    top === "BSc" ? ["BSc"] : top === "MSc" ? ["BSc", "MSc"] : ["BSc", "MSc", "PhD"];
  const threeYear = places.region(city) === "Europe" || ["GB", "AU", "NZ"].includes(country);
  const years: Record<Degree, number> = {
    BSc: threeYear ? 3 : 4,
    MSc: ["GB", "IE", "AU", "NZ"].includes(country) ? 1 : 2,
    PhD: ["US", "CA"].includes(country) ? 5 : 4,
  };
  const [startYear = 2020, startMonth = 1] = career.start.split("-").map(Number);
  let end = startMonth >= 7 ? startYear : startYear - 1;
  const dates = new Map<Degree, { from: number; to: number }>();
  for (const degree of [...path].reverse()) {
    dates.set(degree, { from: end - years[degree], to: end });
    end -= years[degree];
  }
  const studies: Study[] = [];
  let field = "";
  for (const degree of path) {
    const { from, to } = dates.get(degree) as { from: number; to: number };
    // Data science degrees only began in the mid-2010s.
    const fields = FIELDS.filter((f) => f !== "Data Science" || from >= 2014);
    field = degree === "BSc" || (degree === "MSc" && !rng.chance(0.6)) ? rng.pick(fields) : field;
    if (!fields.includes(field)) field = rng.pick(fields);
    const previous = studies.at(-1)?.name;
    const stay = previous !== undefined && rng.chance(0.5) && canGrant(previous, degree);
    const name = stay
      ? (previous as string)
      : (pickSchool(rng.fork(`school:${degree}`), universities, country, city.name, degree) ??
        `University of ${city.name}`);
    studies.push({
      degree,
      field,
      school: schoolId(country, name),
      name,
      from: `${from}-09`,
      to: `${to}-06`,
    });
  }
  return studies;
}

function writeBuilderExtras(
  out: Collector,
  rng: Rng,
  id: string,
  city: City,
  places: Places,
  career: Career,
  studies: Study[],
): void {
  const country = places.countries[city.country];
  const local = country?.languages[0];
  const anglophone = ["US", "GB", "IE", "AU", "NZ", "CA"].includes(city.country);
  out.node("Language", "en", { code: "en", name: "English" });
  out.rel("SPEAKS", ["Builder", id], ["Language", "en"], {
    fluency: anglophone ? "native" : rng.pick(["professional", "professional", "basic"]),
  });
  if (local && local !== "en") {
    out.node("Language", local, { code: local, name: languageNames.of(local) ?? local });
    out.rel("SPEAKS", ["Builder", id], ["Language", local], { fluency: "native" });
  }
  for (const study of studies) {
    out.node("School", study.school, { id: study.school, name: study.name, country: city.country });
    out.rel("STUDIED", ["Builder", id], ["School", study.school], {
      degree: study.degree,
      field: study.field,
      from: study.from,
      to: study.to,
    });
  }
  const has = new Set(career.claims.map((c) => c.skill));
  for (const credential of CREDENTIALS) {
    if (!has.has(credential.needs) || !rng.chance(0.3)) continue;
    const credId = `${id}-cert-${skillKey(credential.needs).replace(/[^a-z0-9]+/g, "-")}`;
    out.node("Credential", credId, {
      id: credId,
      title: credential.title,
      kind: "certification",
      year: rng.int(Math.max(2015, Number(career.start.slice(0, 4))), 2026),
    });
    out.node("Issuer", credential.issuer, { name: credential.issuer });
    out.rel("HOLDS", ["Builder", id], ["Credential", credId]);
    out.rel("ISSUED_BY", ["Credential", credId], ["Issuer", credential.issuer]);
  }
}

// Name tokens no builder may carry: clean-room terms (D-002) that faker's name lists happen to
// hold. They're kept as the SHA-256 of the lowercased token so the words stay out of the repo,
// and the build gives the same store with or without the local denylist. CI's clean-room job
// scans the stores' bytes for anything new.
const BLOCKED_NAME_TOKENS = new Set([
  "d70f47790f689414789eeff231703429c7f88a10210775906460edbf38589d90",
]);
const blockedToken = (token: string) =>
  BLOCKED_NAME_TOKENS.has(createHash("sha256").update(token.toLowerCase()).digest("hex"));

function personName(rng: Rng, country: string, taken: Set<string>): string {
  // One draw from the builder's stream seeds faker, so the names drawn here never move anything
  // else in the build.
  const own = NAMES[country];
  const faker = own
    ? allFakers.en
    : (allFakers[localeFor(country) as keyof typeof allFakers] ?? allFakers.en);
  faker.seed(rng.seedFor());
  const first = own ? () => faker.helpers.arrayElement(own.first) : () => faker.person.firstName();
  const last = own ? () => faker.helpers.arrayElement(own.last) : () => faker.person.lastName();
  const pick = (draw: () => string) => {
    let name = draw();
    for (let i = 0; i < 20 && name.split(/\s+/).some(blockedToken); i++) name = draw();
    return name;
  };
  // A full name is used once, and never one that belongs to someone well known (round 2, D-064).
  let name = `${pick(first)} ${pick(last)}`;
  for (let i = 0; i < 50 && (taken.has(name) || WELL_KNOWN.has(name)); i++) {
    name = `${pick(first)} ${pick(last)}`;
  }
  taken.add(name);
  return name;
}

/** The skills that say what this builder does: the track's signature slots first, then by time. */
/**
 * The skills that say most about a builder, for the headline and summary: the most recent
 * skill from each signature slot in order (so a frontend headline names one UI framework), then
 * the rest by recency and time used. Generic skills (Git, practices) come last.
 */
function topSkills(o: Ontology, career: Career): string[] {
  const signature = SIGNATURE[career.track];
  const slotIndex = (name: string) =>
    Math.min(
      ...(o.byName.get(name)?.slots ?? [])
        .map((slot) => signature.indexOf(slot))
        .filter((x) => x >= 0),
    );
  const generic = (name: string) =>
    (o.byName.get(name)?.slots ?? []).some((slot) => GENERIC_SLOTS.has(slot));
  const evidence = career.claims
    .filter((c) => c.basis === "evidence")
    .sort(
      (a, b) => b.lastUsed - a.lastUsed || b.months - a.months || a.skill.localeCompare(b.skill),
    );
  const out: string[] = [];
  for (let i = 0; i < signature.length; i++) {
    const pick = evidence.find((c) => slotIndex(c.skill) === i && !out.includes(c.skill));
    if (pick) out.push(pick.skill);
  }
  for (const c of evidence) if (!out.includes(c.skill) && !generic(c.skill)) out.push(c.skill);
  for (const c of evidence) if (!out.includes(c.skill)) out.push(c.skill);
  return out;
}

function writePersonas(
  out: Collector,
  o: Ontology,
  personas: Personas,
  config: GenerateConfig,
  generatedNames: Set<string>,
  universities: Universities,
): void {
  out.src = PERSONAS_SRC;
  out.node("Source", PERSONAS_SRC, {
    id: PERSONAS_SRC,
    generator: "data/sources/personas.yaml, written by hand",
    version: config.version,
    as_of: config.asOf,
    datasets: [
      "data/sources/personas.yaml",
      "GeoNames cities15000 and countryInfo (CC BY 4.0)",
      "university-domains-list by Hipo (MIT)",
    ],
  });
  const companyCity = new Map<string, City>();
  for (const c of personas.companies) {
    if (generatedNames.has(c.name))
      throw new Error(`hero company ${c.name} clashes with a generated one`);
    companyCity.set(c.id, c.city);
    out.node("Industry", c.industry, { name: c.industry });
    out.node("Company", c.id, {
      id: c.id,
      name: c.name,
      size: c.size,
      founded: c.founded,
      summary: c.summary,
    });
    out.rel("IN_INDUSTRY", ["Company", c.id], ["Industry", c.industry]);
    out.rel("BASED_IN", ["Company", c.id], ["City", c.city.id]);
  }
  for (const b of personas.builders) {
    out.node("Builder", b.id, {
      id: b.id,
      name: b.name,
      headline: b.headline,
      summary: b.summary,
      track: b.track,
      seniority: b.career.seniority,
      years: b.career.years,
      availability: b.availability,
      weekly_hours: b.weeklyHours,
      notice_weeks: b.noticeWeeks,
      work_modes: b.workModes,
      engagements: b.engagements,
      rate: b.rate,
      currency: "USD",
      relocate: b.relocate,
    });
    out.embed.push({ label: "Builder", key: b.id, text: `${b.headline}. ${b.summary}` });
    out.rel("LIVES_IN", ["Builder", b.id], ["City", b.city.id]);
    writeCareer(out, o, b.id, b.career);
    for (const [code, fluency] of Object.entries(b.languages)) {
      out.node("Language", code, { code, name: languageNames.of(code) ?? code });
      out.rel("SPEAKS", ["Builder", b.id], ["Language", code], { fluency });
    }
    if (b.education) {
      const { school: name, ...studied } = b.education;
      const country = b.city.country;
      if (!universities.byCountry[country]?.includes(name)) {
        throw new Error(`${b.id}: ${name} isn't a university in ${country} (universities.json)`);
      }
      const school = schoolId(country, name);
      out.node("School", school, { id: school, name, country });
      out.rel("STUDIED", ["Builder", b.id], ["School", school], studied);
    }
  }
  for (const j of personas.jobs) {
    const city = companyCity.get(j.company) as City;
    out.node("Job", j.id, {
      id: j.id,
      title: j.title,
      summary: j.summary,
      description: j.description,
      responsibilities: j.responsibilities,
      benefits: j.benefits,
      posted_at: j.postedAt,
      track: j.track,
      seniority: j.seniority,
      engagement: j.engagement,
      remote: j.remote,
      tz: city.tz,
      tz_window: j.tzWindow,
      min_overlap_hours: j.minOverlapHours,
      budget_min: j.budget.min,
      budget_max: j.budget.max,
      budget_unit: j.budget.unit,
      currency: j.budget.currency ?? "USD",
    });
    out.embed.push({ label: "Job", key: j.id, text: `${j.title}. ${j.summary}` });
    out.rel("POSTED", ["Company", j.company], ["Job", j.id]);
    out.rel("LOCATED_IN", ["Job", j.id], ["City", city.id]);
    for (const r of j.requires) {
      out.rel("REQUIRES", ["Job", j.id], ["Skill", skillKey(r.skill)], {
        weight: r.weight,
        must_have: r.must,
        min_level: r.minLevel,
      });
    }
  }
}
