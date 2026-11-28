// P04.T08: the hand-written hero personas from data/sources/personas.yaml (D-034), validated
// against the ontology and the city subset. Careers are scored with the generator's own
// claimsFrom(), so a hero's years and levels mean the same as anyone else's.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { parse } from "yaml";
import { type Career, claimsFrom, type ProjectRec, type RoleRec } from "./generate/careers.ts";
import { toMonths } from "./generate/model.ts";
import type { City, Places } from "./generate/places.ts";
import { INDUSTRIES } from "./generate/text.ts";
import { SENIORITY, type Seniority, seniorityFor, TRACKS, type Track } from "./generate/tracks.ts";
import type { Ontology } from "./ontology.ts";
import { SOURCES } from "./paths.ts";

export const PERSONAS_SRC = "seed:personas";

export type Tier = "direct" | "implies" | "near_miss";

export interface ExpectRow {
  builder: string;
  skill: string;
  tier: Tier;
  via?: string;
  projects?: number;
}

export interface HeroCompany {
  id: string;
  name: string;
  industry: string;
  size: string;
  city: City;
  founded: number;
  summary: string;
}

export interface HeroBuilder {
  id: string;
  name: string;
  city: City;
  track: Track;
  headline: string;
  summary: string;
  availability: string;
  weeklyHours: number;
  noticeWeeks: number;
  workModes: string[];
  engagements: string[];
  rate: number;
  relocate: boolean;
  languages: Record<string, string>;
  education?: { school: string; degree: string; field: string; from: string; to: string };
  career: Career;
}

export interface HeroJob {
  id: string;
  company: string;
  title: string;
  track: Track;
  seniority: Seniority;
  engagement: string;
  remote: "remote" | "hybrid" | "onsite";
  tzWindow: [number, number];
  minOverlapHours: number;
  /** Pay in the post's own currency, USD when the persona file doesn't say (I-08). */
  budget: { min: number; max: number; unit: "year" | "hour"; currency?: string };
  summary: string;
  /** The post as people read it (P12): "The role", "What you'll do" and the benefits. */
  description: string;
  responsibilities: string[];
  benefits: string[];
  /** YYYY-MM-DD */
  postedAt: string;
  requires: { skill: string; must: boolean; weight: number; minLevel: number }[];
  expect: ExpectRow[];
  absent: { builder: string; skill: string; tier?: Tier }[];
  outliers: string[];
}

export interface Personas {
  companies: HeroCompany[];
  builders: HeroBuilder[];
  jobs: HeroJob[];
  reverse: { builder: string; expect: { job: string; must: number; met: number; near: number }[] };
}

const SIZES = ["11-50", "51-200", "201-1000", "1000+"];
const TIERS: Tier[] = ["direct", "implies", "near_miss"];
const YM = /^\d{4}-(0[1-9]|1[0-2])$/;

// biome-ignore lint/suspicious/noExplicitAny: raw YAML, checked field by field below
type Raw = any;

export function loadPersonas(
  ontology: Ontology,
  places: Places,
  asOf: string,
  path = join(SOURCES, "personas.yaml"),
): Personas {
  const raw = parse(readFileSync(path, "utf8")) as Raw;
  const errors: string[] = [];
  const end = toMonths(asOf);
  const ids = new Set<string>();

  const unique = (id: string) => {
    if (!/^h-/.test(id)) errors.push(`${id}: hero ids start with h-`);
    if (ids.has(id)) errors.push(`${id}: duplicate id`);
    ids.add(id);
  };
  const city = (where: string, owner: string): City => {
    const [name, country] = String(where).split(", ");
    const found = places.cities.find((c) => c.name === name && c.country === country);
    if (!found) errors.push(`${owner}: no city ${where} in the GeoNames subset`);
    return found as City;
  };
  const skill = (name: string, owner: string, from?: string): string => {
    const def = ontology.resolve(String(name));
    if (!def) {
      errors.push(`${owner}: unknown skill ${name}`);
      return String(name);
    }
    if (def.name !== name) errors.push(`${owner}: use the canonical name ${def.name}, not ${name}`);
    if (from && Number(from.slice(0, 4)) < def.since) {
      errors.push(`${owner}: ${def.name} used in ${from}, before its release in ${def.since}`);
    }
    return def.name;
  };
  const dates = (owner: string, from: string, to: string | null) => {
    if (!YM.test(String(from))) errors.push(`${owner}: from ${from} isn't YYYY-MM`);
    if (to !== null && !YM.test(String(to))) errors.push(`${owner}: to ${to} isn't YYYY-MM`);
    const last = to === null ? end : toMonths(String(to));
    if (toMonths(String(from)) >= last) errors.push(`${owner}: ends before it starts`);
    if (last > end) errors.push(`${owner}: runs past ${asOf}`);
  };

  const companies: HeroCompany[] = (raw.companies ?? []).map((c: Raw) => {
    unique(c.id);
    if (!INDUSTRIES.some((i) => i.name === c.industry)) {
      errors.push(`${c.id}: unknown industry ${c.industry}`);
    }
    if (!SIZES.includes(c.size)) errors.push(`${c.id}: unknown size ${c.size}`);
    return {
      id: c.id,
      name: c.name,
      industry: c.industry,
      size: c.size,
      city: city(c.city, c.id),
      founded: c.founded,
      summary: c.summary,
    };
  });
  const companyIds = new Set(companies.map((c) => c.id));

  const builders: HeroBuilder[] = (raw.builders ?? []).map((b: Raw) => {
    unique(b.id);
    if (!(b.track in TRACKS)) errors.push(`${b.id}: unknown track ${b.track}`);
    const roles: RoleRec[] = (b.roles ?? []).map((r: Raw, i: number) => {
      const owner = `${b.id} role ${i + 1}`;
      dates(owner, r.from, r.to);
      if (!companyIds.has(r.company)) errors.push(`${owner}: unknown company ${r.company}`);
      return {
        id: `${b.id}-r${i + 1}`,
        title: r.title,
        type: r.type,
        from: r.from,
        to: r.to,
        companyId: r.company,
        seniority: "mid",
        skills: (r.skills ?? []).map((s: string) => skill(s, owner, r.from)),
        ...(r.description ? { description: String(r.description) } : {}),
      };
    });
    const projects: ProjectRec[] = (b.projects ?? []).map((p: Raw, i: number) => {
      const owner = `${b.id} project ${i + 1}`;
      dates(owner, p.from, p.to);
      if (!p.title || !p.description) errors.push(`${owner}: needs a title and a description`);
      return {
        id: `${b.id}-p${i + 1}`,
        from: p.from,
        to: p.to,
        role: p.role,
        skills: (p.skills ?? []).map((s: string) => skill(s, owner, p.from)),
        kind: 0,
        text: { title: p.title, description: p.description },
      };
    });
    if (roles.length === 0) errors.push(`${b.id}: needs at least one role`);

    // Years of experience: the months covered by any role, like the generator's career length.
    const months = new Set<number>();
    for (const r of roles) {
      for (let m = toMonths(r.from); m < (r.to === null ? end : toMonths(r.to)); m++) months.add(m);
    }
    const years = Math.round((months.size / 12) * 10) / 10;
    const first = Math.min(...roles.map((r) => toMonths(r.from)));
    for (const r of roles) r.seniority = seniorityFor((toMonths(r.from) - first) / 12);
    const claims = claimsFrom(roles, projects, end).sort(
      (x, y) => y.months - x.months || x.skill.localeCompare(y.skill),
    );
    const career: Career = {
      track: b.track,
      start: roles[0]?.from ?? asOf,
      languages: claims
        .map((c) => c.skill)
        .filter((s) => ontology.byName.get(s)?.category === "Language"),
      roles,
      projects,
      claims,
      years,
      seniority: seniorityFor(years),
    };
    if (b.education) {
      dates(`${b.id} education`, b.education.from, b.education.to);
      if (!b.education.school) errors.push(`${b.id}: education needs a school`);
    }
    return {
      id: b.id,
      name: b.name,
      city: city(b.city, b.id),
      track: b.track,
      headline: b.headline,
      summary: b.summary,
      availability: b.availability,
      weeklyHours: b.weekly_hours,
      noticeWeeks: b.notice_weeks,
      workModes: b.work_modes,
      engagements: b.engagements,
      rate: b.rate,
      relocate: b.relocate,
      languages: b.languages ?? { en: "professional" },
      ...(b.education ? { education: b.education } : {}),
      career,
    };
  });
  const builderIds = new Set(builders.map((b) => b.id));

  const jobs: HeroJob[] = (raw.jobs ?? []).map((j: Raw) => {
    unique(j.id);
    if (!companyIds.has(j.company)) errors.push(`${j.id}: unknown company ${j.company}`);
    if (!(j.track in TRACKS)) errors.push(`${j.id}: unknown track ${j.track}`);
    if (!SENIORITY.includes(j.seniority)) errors.push(`${j.id}: unknown seniority ${j.seniority}`);
    const requires = (j.requires ?? []).map((r: Raw) => ({
      skill: skill(r.skill, j.id),
      must: r.must === true,
      weight: r.weight ?? 1,
      minLevel: r.min_level ?? 1,
    }));
    const must = new Set(
      requires.filter((r: { must: boolean }) => r.must).map((r: Raw) => r.skill),
    );
    if (must.size === 0) errors.push(`${j.id}: needs a must-have`);
    const ref = (owner: string, row: Raw) => {
      if (!builderIds.has(row.builder)) errors.push(`${owner}: unknown builder ${row.builder}`);
      if (!must.has(row.skill)) errors.push(`${owner}: ${row.skill} isn't a must-have`);
      if (row.tier !== undefined && !TIERS.includes(row.tier)) {
        errors.push(`${owner}: unknown tier ${row.tier}`);
      }
      if (row.via !== undefined) skill(row.via, owner);
    };
    for (const row of j.expect ?? []) ref(`${j.id} expect`, row);
    for (const row of j.absent ?? []) ref(`${j.id} absent`, row);
    for (const id of j.outliers ?? []) {
      if (!builderIds.has(id)) errors.push(`${j.id}: unknown outlier ${id}`);
    }
    const texts = (value: Raw) => (Array.isArray(value) ? value.map(String) : []);
    const post = {
      description: String(j.description ?? ""),
      responsibilities: texts(j.responsibilities),
      benefits: texts(j.benefits),
      postedAt: String(j.posted ?? ""),
    };
    if (!post.description) errors.push(`${j.id}: needs a description`);
    if (post.responsibilities.length < 3) errors.push(`${j.id}: needs 3 or more responsibilities`);
    if (post.benefits.length === 0) errors.push(`${j.id}: needs benefits`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(post.postedAt)) errors.push(`${j.id}: posted isn't YYYY-MM-DD`);
    return {
      id: j.id,
      company: j.company,
      title: j.title,
      track: j.track,
      seniority: j.seniority,
      engagement: j.engagement,
      remote: j.remote,
      tzWindow: j.tz_window,
      minOverlapHours: j.min_overlap_hours,
      budget: j.budget,
      summary: j.summary,
      description: post.description,
      responsibilities: post.responsibilities,
      benefits: post.benefits,
      postedAt: post.postedAt,
      requires,
      expect: j.expect ?? [],
      absent: j.absent ?? [],
      outliers: j.outliers ?? [],
    };
  });

  const reverse = raw.reverse ?? { builder: "", expect: [] };
  if (!builderIds.has(reverse.builder)) errors.push(`reverse: unknown builder ${reverse.builder}`);
  for (const row of reverse.expect ?? []) {
    if (!jobs.some((j) => j.id === row.job)) errors.push(`reverse: unknown job ${row.job}`);
  }

  if (errors.length > 0) throw new Error(`personas.yaml is invalid:\n  ${errors.join("\n  ")}`);
  return { companies, builders, jobs, reverse };
}
