// P12.T03: counts from a public sample of LinkedIn profiles (Kaggle,
// manishkumar7432698/linkedinuserprofiles, "LinkedIn people profiles datasets.csv"), so generated
// careers have the shape of real ones. The file describes real people and its publisher states no
// license, so nothing about any one person is kept:
//
// - Only counts are written, and only counts that at least K different people share. A title held
//   by four people, a school, a company, a name, a photo, a URL, a sentence: none of it is kept.
// - Before writing, the output is checked against the raw file: no full name, no first and last
//   name together, no URL, no "@", no run of five digits, and no sentence from anyone's "about".
// - The raw file stays in data/sources/raw/ (gitignored). This module prints counts only.
import type { SkillMatcher } from "@pathfit/core";
import { readCsv } from "./csv.ts";

export const K = 5;

export type Seniority = "junior" | "mid" | "senior" | "staff" | "principal";
export type CareerTrack =
  | "frontend"
  | "backend"
  | "fullstack"
  | "data"
  | "mobile"
  | "devops"
  | "ml"
  | "software";

export interface CareersFile {
  source: string;
  k: number;
  people: { rows: number; tech: number };
  titles: { title: string; track: CareerTrack; seniority: Seniority; people: number }[];
  tenure_months: Partial<
    Record<Seniority, { people: number; p25: number; p50: number; p75: number }>
  >;
  roles_per_career: { roles: number; people: number }[];
  degrees: { level: string; field: string; people: number }[];
  certifications: { name: string; people: number }[];
  languages: { name: string; people: number }[];
  headline_shapes: { shape: string; people: number }[];
  skill_pairs: { a: string; b: string; people: number }[];
}

// ---------- reading one profile ----------

type Json = Record<string, unknown>;

function jsonArray(raw: string | undefined): Json[] {
  if (!raw?.trim().startsWith("[")) return [];
  try {
    const v = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is Json => typeof x === "object" && x !== null) : [];
  } catch {
    return [];
  }
}

const text = (v: unknown) => (typeof v === "string" ? v.replace(/\s+/g, " ").trim() : "");

const MONTHS = ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"];

/** "Jan 2019", "2019", "Present" to a month count since year 0; null when unreadable. */
export function monthOf(raw: string, now: number): number | null {
  const s = raw.toLowerCase().trim();
  if (!s) return null;
  if (/present|current|now/.test(s)) return now;
  const year = s.match(/(19|20)\d\d/);
  if (!year) return null;
  const m = MONTHS.findIndex((name) => s.includes(name));
  return Number(year[0]) * 12 + Math.max(m, 0);
}

interface RoleSeen {
  title: string;
  months: number | null;
}

/** Roles in an experience list, including the positions nested under one company. */
export function rolesOf(experience: Json[], now: number): RoleSeen[] {
  const out: RoleSeen[] = [];
  const add = (item: Json) => {
    const title = text(item.title);
    if (!title) return;
    const start = monthOf(text(item.start_date), now);
    const end = monthOf(text(item.end_date) || "present", now);
    const months = start !== null && end !== null && end >= start ? end - start + 1 : null;
    out.push({ title, months });
  };
  for (const item of experience) {
    const nested = Array.isArray(item.positions) ? (item.positions as Json[]) : [];
    if (nested.length > 0) nested.forEach(add);
    else add(item);
  }
  return out;
}

// ---------- normalizing ----------

const ACRONYMS = new Set([
  "ai",
  "api",
  "aws",
  "bi",
  "dba",
  "etl",
  "ios",
  "it",
  "ml",
  "nlp",
  "qa",
  "sde",
  "sre",
  "ui",
  "ux",
  "ii",
  "iii",
  "iv",
  "gcp",
  "sql",
]);

function titleCase(s: string): string {
  return s
    .split(" ")
    .map((w) => {
      if (ACRONYMS.has(w)) return w === "ios" ? "iOS" : w.toUpperCase();
      if (["of", "and", "for", "in", "the"].includes(w)) return w;
      return w.charAt(0).toUpperCase() + w.slice(1);
    })
    .join(" ");
}

/** A job title without its company, team or extras: "Sr. Software Engineer @ X | Go" to "senior software engineer". */
export function normalizeTitle(raw: string): string {
  let s = raw.toLowerCase();
  s = s.split(/\s+(?:at|@)\s+|\s+[|–—]\s+|\s+-\s+|,|\(|\//)[0] ?? "";
  s = s
    .replace(/\bsr\.?(?=\s|$)/g, "senior")
    .replace(/\bjr\.?(?=\s|$)/g, "junior")
    .replace(/\bengg?\.?(?=\s|$)/g, "engineer")
    .replace(/\bdev\.?(?=\s|$)/g, "developer")
    .replace(/[^a-z0-9.+# ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
  return s;
}

const TRACK_RULES: [CareerTrack, RegExp][] = [
  ["fullstack", /full ?stack/],
  ["ml", /machine learning|\bml\b|\bai\b|data scien|deep learning|\bnlp\b|computer vision/],
  [
    "data",
    /data engineer|\betl\b|big data|analytics engineer|data architect|database|\bdba\b|data platform/,
  ],
  ["mobile", /mobile|android|\bios\b|flutter|react native/],
  [
    "devops",
    /devops|dev ops|\bsre\b|site reliability|platform engineer|cloud engineer|cloud architect|infrastructure engineer|system(s)? administrator|sysadmin/,
  ],
  ["frontend", /front ?end|\bui (developer|engineer)|web developer|javascript|react|angular/],
  [
    "backend",
    /back ?end|server side|\bapi\b|java developer|python developer|golang|\.net developer|php developer/,
  ],
  [
    "software",
    /software|developer|programmer|\bsde\b|member of technical staff|tech(nical)? lead|engineering manager/,
  ],
];

export function trackOf(title: string): CareerTrack | null {
  for (const [track, re] of TRACK_RULES) if (re.test(title)) return track;
  return null;
}

export function seniorityOf(title: string): Seniority {
  if (/principal|distinguished|fellow/.test(title)) return "principal";
  if (/\bstaff\b|head of|director|engineering manager|architect/.test(title)) return "staff";
  if (/senior|\blead\b|\biii\b/.test(title)) return "senior";
  if (/intern|trainee|apprentice|junior|associate|graduate|entry/.test(title)) return "junior";
  return "mid";
}

export function degreeLevel(raw: string): string | null {
  const s = raw.toLowerCase();
  if (/ph\.? ?d|doctor/.test(s)) return "PhD";
  if (/\bmba\b/.test(s)) return "MBA";
  if (/master|\bm\.? ?s\.? ?c?\b|m\.? ?tech|\bm\.? ?e\.?\b|m\.? ?eng|\bmca\b/.test(s))
    return "Master's";
  if (
    /bachelor|\bb\.? ?s\.? ?c?\b|b\.? ?tech|\bb\.? ?e\.?\b|b\.? ?eng|\bbca\b|\bb\.? ?a\.?\b/.test(s)
  ) {
    return "Bachelor's";
  }
  if (/associate/.test(s)) return "Associate degree";
  if (/diploma/.test(s)) return "Diploma";
  return null;
}

const FIELDS: [string, RegExp][] = [
  ["Computer Science", /computer science|\bcse\b|\bcs\b|computer engineering/],
  ["Information Technology", /information technology|\bit\b/],
  ["Software Engineering", /software engineering/],
  ["Electronics and Communication", /electronic|\bece\b|communication engineering/],
  ["Electrical Engineering", /electrical/],
  ["Mathematics", /math/],
  ["Data Science", /data science|analytics/],
  ["Physics", /physics/],
  ["Business Administration", /business/],
  ["Mechanical Engineering", /mechanical/],
];

export function fieldOf(raw: string): string | null {
  const s = raw.toLowerCase();
  for (const [name, re] of FIELDS) if (re.test(s)) return name;
  return null;
}

/** The layout of a headline, with every word that could identify someone replaced. */
export function headlineShape(position: string): string | null {
  const s = position.trim();
  if (!s) return null;
  const hasCompany = /\s(at|@)\s/i.test(s);
  const hasBar = /\s[|•·]\s/.test(s);
  if (hasCompany && hasBar) return "{title} at {company} | {skills}";
  if (hasCompany) return "{title} at {company}";
  if (hasBar) return "{title} | {skills}";
  return "{title}";
}

// ---------- counting ----------

class PeopleCounter<T> {
  private readonly people = new Map<string, Set<number>>();
  private readonly values = new Map<string, T>();
  add(key: string, value: T, person: number) {
    if (!this.people.has(key)) {
      this.people.set(key, new Set());
      this.values.set(key, value);
    }
    this.people.get(key)?.add(person);
  }
  /** Entries at least K people share, most shared first. */
  kept(): (T & { people: number })[] {
    return [...this.people]
      .filter(([, who]) => who.size >= K)
      .sort(([a, x], [b, y]) => y.size - x.size || a.localeCompare(b))
      .map(([key, who]) => ({ ...(this.values.get(key) as T), people: who.size }));
  }
}

function quantile(sorted: number[], q: number): number {
  const i = Math.min(sorted.length - 1, Math.max(0, Math.round(q * (sorted.length - 1))));
  return sorted[i] as number;
}

export interface Identifying {
  fullNames: Set<string>;
  lastNames: Set<string>;
  sentences: Set<string>;
}

/** Throws when anything written could point back to a person in the raw file. */
export function assertNoLeak(out: CareersFile, raw: Identifying): void {
  const strings: string[] = [];
  const walk = (v: unknown) => {
    if (typeof v === "string") strings.push(v);
    else if (Array.isArray(v)) v.forEach(walk);
    else if (v && typeof v === "object") Object.values(v).forEach(walk);
  };
  walk({ ...out, source: "" });
  const problems: string[] = [];
  for (const s of strings) {
    const lower = s.toLowerCase();
    if (/https?:|www\.|@|\d{5}/.test(lower)) problems.push("a URL, @ or long number");
    for (const name of raw.fullNames)
      if (name.length > 4 && lower.includes(name)) problems.push("a full name");
    for (const last of raw.lastNames) {
      if (
        new RegExp(`(?<![a-z])${last.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}(?![a-z])`).test(lower)
      ) {
        problems.push("a surname");
      }
    }
    for (const sentence of raw.sentences)
      if (lower.includes(sentence)) problems.push("a sentence from a profile");
  }
  if (problems.length > 0) {
    throw new Error(
      `careers.json would leak: ${[...new Set(problems)].join(", ")} (${problems.length} hits)`,
    );
  }
}

/** Reads the profiles file once and returns only the shared counts. */
export async function deriveCareers(csvPath: string, matcher: SkillMatcher): Promise<CareersFile> {
  const titles = new PeopleCounter<{ title: string; track: CareerTrack; seniority: Seniority }>();
  const degrees = new PeopleCounter<{ level: string; field: string }>();
  const certs = new PeopleCounter<{ name: string }>();
  const langs = new PeopleCounter<{ name: string }>();
  const shapes = new PeopleCounter<{ shape: string }>();
  const pairs = new PeopleCounter<{ a: string; b: string }>();
  const careerLength = new PeopleCounter<{ roles: number }>();
  const tenure: Record<Seniority, number[]> = {
    junior: [],
    mid: [],
    senior: [],
    staff: [],
    principal: [],
  };
  const tenurePeople: Record<Seniority, Set<number>> = {
    junior: new Set(),
    mid: new Set(),
    senior: new Set(),
    staff: new Set(),
    principal: new Set(),
  };
  const identifying: Identifying = {
    fullNames: new Set(),
    lastNames: new Set(),
    sentences: new Set(),
  };
  // Profiles say "Present" as of when they were collected; the dataset is from September 2023.
  const now = 2023 * 12 + 8;
  let rows = 0;
  let tech = 0;

  for await (const r of readCsv(csvPath)) {
    rows++;
    const name = text(r.name).toLowerCase();
    if (name) {
      identifying.fullNames.add(name);
      const parts = name.split(" ").filter((p) => p.length >= 4);
      const last = parts.at(-1);
      if (last && parts.length > 1) identifying.lastNames.add(last);
    }
    for (const s of text(r.about)
      .toLowerCase()
      .split(/(?<=[.!?])\s+/)) {
      if (s.split(" ").length >= 6) identifying.sentences.add(s);
    }

    const roles = rolesOf(jsonArray(r.experience), now);
    const techRoles = roles
      .map((role) => ({ ...role, norm: normalizeTitle(role.title) }))
      .map((role) => ({ ...role, track: trackOf(role.norm) }))
      .filter((role) => role.track !== null);
    const headTitle = normalizeTitle(text(r.position));
    if (techRoles.length === 0 && !trackOf(headTitle)) continue;
    tech++;
    const person = rows;

    for (const role of techRoles) {
      const seniority = seniorityOf(role.norm);
      titles.add(
        role.norm,
        { title: titleCase(role.norm), track: role.track as CareerTrack, seniority },
        person,
      );
      if (role.months !== null && role.months <= 240) {
        tenure[seniority].push(role.months);
        tenurePeople[seniority].add(person);
      }
    }
    careerLength.add(
      String(Math.min(roles.length, 8)),
      { roles: Math.min(roles.length, 8) },
      person,
    );

    for (const ed of jsonArray(r.education)) {
      const level = degreeLevel(text(ed.degree));
      const field = fieldOf(text(ed.field) || text(ed.degree));
      if (level && field) degrees.add(`${level}|${field}`, { level, field }, person);
    }
    for (const c of jsonArray(r.certifications)) {
      const certName = text(c.title)
        .replace(/\s*\(.*?\)\s*/g, " ")
        .trim();
      if (certName.length >= 4 && certName.length <= 80)
        certs.add(certName.toLowerCase(), { name: certName }, person);
    }
    for (const l of jsonArray(r.languages)) {
      const lang = text(l.title);
      if (/^[A-Za-z][A-Za-z ]{2,20}$/.test(lang))
        langs.add(lang.toLowerCase(), { name: lang }, person);
    }
    const shape = headlineShape(text(r.position));
    if (shape) shapes.add(shape, { shape }, person);
    const found = matcher.find(text(r.position)).map((m) => m.key);
    for (let i = 0; i < found.length; i++) {
      for (let j = i + 1; j < found.length; j++) {
        const [a, b] = [found[i] as string, found[j] as string].sort();
        pairs.add(`${a}|${b}`, { a: a as string, b: b as string }, person);
      }
    }
  }

  const tenureOut: CareersFile["tenure_months"] = {};
  for (const level of Object.keys(tenure) as Seniority[]) {
    const months = tenure[level].sort((a, b) => a - b);
    if (tenurePeople[level].size >= K) {
      tenureOut[level] = {
        people: tenurePeople[level].size,
        p25: quantile(months, 0.25),
        p50: quantile(months, 0.5),
        p75: quantile(months, 0.75),
      };
    }
  }
  const out: CareersFile = {
    source: `Counts from "LinkedIn people profiles datasets.csv" (Kaggle, manishkumar7432698/linkedinuserprofiles, a public-web sample). No record, name, text or image is kept; every count is shared by at least ${K} people.`,
    k: K,
    people: { rows, tech },
    titles: titles.kept(),
    tenure_months: tenureOut,
    roles_per_career: careerLength.kept().sort((a, b) => a.roles - b.roles),
    degrees: degrees.kept(),
    certifications: certs.kept(),
    languages: langs.kept(),
    headline_shapes: shapes.kept(),
    skill_pairs: pairs.kept(),
  };
  assertNoLeak(out, identifying);
  return out;
}

/** Checks a careers file on its own, without the raw file (CI runs this). */
export function checkCareersFile(file: CareersFile): string[] {
  const problems: string[] = [];
  const allowed = [
    "source",
    "k",
    "people",
    "titles",
    "tenure_months",
    "roles_per_career",
    "degrees",
    "certifications",
    "languages",
    "headline_shapes",
    "skill_pairs",
  ];
  for (const key of Object.keys(file))
    if (!allowed.includes(key)) problems.push(`unexpected key ${key}`);
  if (file.k < K) problems.push(`k is ${file.k}, below ${K}`);
  const lists = [
    file.titles,
    file.roles_per_career,
    file.degrees,
    file.certifications,
    file.languages,
    file.headline_shapes,
    file.skill_pairs,
  ];
  for (const list of lists) {
    for (const entry of list)
      if (entry.people < K) problems.push(`a count below ${K}: ${JSON.stringify(entry)}`);
  }
  for (const t of Object.values(file.tenure_months))
    if (t && t.people < K) problems.push("tenure from too few people");
  const body = JSON.stringify({ ...file, source: "" });
  if (/https?:|www\.|@/.test(body)) problems.push("a URL or @");
  return problems;
}
