// P04.T05: coherent careers. Roles and projects are dated, each uses a stack that existed at the
// time and fits together, and every skill claim (years, last used, level) is computed from that
// evidence rather than sampled.
import type { Ontology, SkillDef } from "../ontology.ts";
import { fromMonths, toMonths } from "./model.ts";
import type { Rng } from "./random.ts";
import { type Seniority, seniorityFor, TRACKS, type Track, titleFor } from "./tracks.ts";

export interface StackOptions {
  languages?: string[];
  /** Kept from the previous role; each is re-checked against the year. */
  keep?: string[];
  force?: string[];
  exclude?: Set<string>;
}

const isLanguage = (s: SkillDef | undefined) => s?.category === "Language";
/** Languages that come with the database that uses them, whatever the main language is. */
const QUERY_LANGUAGES = new Set(["SQL", "Cypher"]);

/** Picks a coherent stack for a track in a given year. Returns languages first. */
export function pickStack(
  o: Ontology,
  rng: Rng,
  track: Track,
  year: number,
  options: StackOptions = {},
): { languages: string[]; skills: string[] } {
  const spec = TRACKS[track];
  const exclude = options.exclude ?? new Set<string>();
  const available = (s: SkillDef) => s.since <= year && !exclude.has(s.name);
  const trackSlots = new Set([
    ...spec.slots.map((s) => s.slot),
    ...spec.languages.map((l) => l.slot),
  ]);

  let languages = (options.languages ?? []).filter((name) => {
    const s = o.byName.get(name);
    return s && available(s);
  });
  if (languages.length === 0) {
    for (const entry of spec.languages) {
      if (entry.p !== undefined && !rng.chance(entry.p)) continue;
      const candidates = o.skills.filter(
        (s) => s.slots.includes(entry.slot) && available(s) && !languages.includes(s.name),
      );
      if (candidates.length > 0) languages.push(rng.weighted(candidates, (s) => s.weight).name);
    }
  }
  if (track === "data" && !languages.includes("SQL")) languages = [...languages, "SQL"];

  const chosen = new Set<string>();
  // What the stack already knows: chosen skills and everything they imply (PostgreSQL brings SQL).
  const known = new Set<string>();
  const choose = (name: string) => {
    chosen.add(name);
    known.add(name);
    for (const implied of o.impliedBy(name)) known.add(implied);
  };
  for (const l of languages) choose(l);

  /**
   * Whether `s` fits the stack so far. Returns the unchosen skills it brings along, or null.
   * A skill it implies (or is part of) that the track places elsewhere must already be chosen
   * (Next.js needs React from the ui slot). One in the slot being filled comes along with it
   * (Debezium brings Kafka Connect, Helm brings Kubernetes). A main language it implies must be
   * known; a minor one with no slot of its own (Cypher) comes with the skill.
   */
  const fits = (s: SkillDef, slot?: string): string[] | null => {
    const pull: string[] = [];
    const need = (other: SkillDef | undefined): boolean => {
      if (!other || chosen.has(other.name)) return true;
      if (!other.slots.some((x) => trackSlots.has(x))) return true;
      if (slot && other.slots.includes(slot) && available(other)) {
        pull.push(other.name);
        return true;
      }
      return false;
    };
    for (const name of o.impliedBy(s.name)) {
      const implied = o.byName.get(name);
      if (isLanguage(implied)) {
        const minor = QUERY_LANGUAGES.has(name) || (implied?.slots.length ?? 0) === 0;
        if (!minor && !known.has(name)) return null;
      } else if (!need(implied)) return null;
    }
    for (const name of s.partOf) if (!need(o.byName.get(name))) return null;
    return pull;
  };

  for (const name of options.force ?? []) {
    const s = o.byName.get(name);
    if (s && s.since <= year) choose(name);
  }
  for (const name of options.keep ?? []) {
    const s = o.byName.get(name);
    if (s && available(s) && !isLanguage(s) && fits(s)?.length === 0 && rng.chance(0.75)) {
      choose(name);
    }
  }

  for (const slot of spec.slots) {
    const already = [...chosen].filter((n) => o.byName.get(n)?.slots.includes(slot.slot)).length;
    if (already >= slot.min && already > 0) continue;
    if (slot.p !== undefined && !rng.chance(slot.p)) continue;
    const wanted = rng.int(slot.min, slot.max) - already;
    if (slot.slot === "mobile-platform") {
      const platforms = mobilePlatforms(languages, rng);
      for (const p of platforms) choose(p);
      continue;
    }
    if (wanted <= 0) continue;
    const candidates: { skill: SkillDef; pull: string[] }[] = [];
    for (const s of o.skills) {
      if (!s.slots.includes(slot.slot) || !available(s) || chosen.has(s.name)) continue;
      const pull = fits(s, slot.slot);
      if (pull) candidates.push({ skill: s, pull });
    }
    for (const c of rng.sampleWeighted(candidates, wanted, (x) => x.skill.weight)) {
      for (const name of c.pull) choose(name);
      choose(c.skill.name);
    }
  }
  const skills = [...languages, ...[...chosen].filter((n) => !languages.includes(n))];
  return { languages, skills };
}

function mobilePlatforms(languages: string[], rng: Rng): string[] {
  const out = new Set<string>();
  if (languages.includes("Swift") || languages.includes("Objective-C")) out.add("iOS");
  if (languages.includes("Kotlin")) out.add("Android");
  if (languages.includes("Dart") || languages.includes("JavaScript")) {
    out.add("iOS");
    if (rng.chance(0.8)) out.add("Android");
  }
  if (out.size === 0) out.add(rng.pick(["iOS", "Android"]));
  return [...out];
}

export interface RoleRec {
  id: string;
  title: string;
  type: "full-time" | "contract" | "freelance";
  from: string;
  to: string | null;
  companyId: string;
  seniority: Seniority;
  skills: string[];
}

export interface ProjectRec {
  id: string;
  from: string;
  to: string | null;
  role: "author" | "maintainer" | "contributor" | "lead";
  skills: string[];
  /** Index into the project templates, filled in by text.ts. */
  kind: number;
  /** Hand-written title and description (hero personas); templates are used when missing. */
  text?: { title: string; description: string };
}

export interface Claim {
  skill: string;
  months: number;
  years: number;
  lastUsed: number;
  level: number;
  /** "evidence" when roles or projects used it; "implied" when added from a skill that implies it. */
  basis: "evidence" | "implied";
}

export interface Career {
  track: Track;
  start: string;
  languages: string[];
  roles: RoleRec[];
  projects: ProjectRec[];
  claims: Claim[];
  years: number;
  seniority: Seniority;
}

export interface CareerOptions {
  track?: Track;
  /** Skills every role from `forceFrom` onwards must use (the ClickHouse cohort). */
  force?: string[];
  forceFrom?: number;
  exclude?: Set<string>;
  /** Career length in years; sampled when missing. */
  years?: number;
}

export interface CareerContext {
  ontology: Ontology;
  asOf: string;
  pickCompany(rng: Rng, previous: string | undefined): string;
}

const levelFor = (years: number) => (years < 1 ? 1 : years < 3 ? 2 : years < 6 ? 3 : 4);

/**
 * Skill claims from dated evidence: for each skill, the union of months roles and projects used
 * it, giving years, the year last used and a level. Shared by the generator and the hand-written
 * hero personas, so both are scored the same way.
 */
export function claimsFrom(
  roles: { from: string; to: string | null; skills: string[] }[],
  projects: { from: string; to: string | null; skills: string[] }[],
  end: number,
): Claim[] {
  const used = new Map<string, Set<number>>();
  const add = (skill: string, from: string, to: string | null) => {
    const months = used.get(skill) ?? new Set<number>();
    for (let m = toMonths(from); m < (to === null ? end : toMonths(to)); m++) months.add(m);
    used.set(skill, months);
  };
  for (const r of roles) for (const s of r.skills) add(s, r.from, r.to);
  for (const p of projects) for (const s of p.skills) add(s, p.from, p.to);

  const claims: Claim[] = [];
  for (const [skill, months] of used) {
    if (months.size === 0) continue;
    const yearsUsed = Math.round((months.size / 12) * 10) / 10;
    claims.push({
      skill,
      months: months.size,
      years: yearsUsed,
      lastUsed: Math.floor(Math.max(...months) / 12),
      level: levelFor(yearsUsed),
      basis: "evidence",
    });
  }
  return claims;
}

export function generateCareer(
  ctx: CareerContext,
  rng: Rng,
  builderId: string,
  options: CareerOptions = {},
): Career {
  const o = ctx.ontology;
  const end = toMonths(ctx.asOf);
  const track =
    options.track ?? rng.weighted(Object.keys(TRACKS) as Track[], (t) => TRACKS[t].weight);
  // Career length: mostly 1 to 12 years, a long tail to 20.
  const years = options.years ?? Math.min(20, Math.max(0.6, -Math.log(1 - rng.next() * 0.95) * 6));
  const start = end - Math.round(years * 12) - rng.int(0, 5);

  // The builder's main languages, chosen for today; early roles fall back to what existed then.
  const today = pickStack(o, rng.fork("languages"), track, Number(ctx.asOf.slice(0, 4)), {
    ...(options.exclude ? { exclude: options.exclude } : {}),
  });
  const languages = today.languages;

  const roles: RoleRec[] = [];
  let cursor = start;
  let previousSkills: string[] = [];
  let previousCompany: string | undefined;
  let gaps = 0;
  while (cursor < end - 2) {
    const sinceStart = (cursor - start) / 12;
    const seniority = seniorityFor(sinceStart);
    const length = seniority === "junior" ? rng.int(10, 30) : rng.int(14, 48);
    const roleEnd = Math.min(cursor + length, end);
    const ongoing = roleEnd >= end && rng.chance(0.85);
    const year = Math.floor(cursor / 12);
    const forcing = options.force && year >= (options.forceFrom ?? 0) ? options.force : undefined;
    const stack = pickStack(o, rng.fork(`role:${roles.length}`), track, year, {
      languages,
      keep: previousSkills,
      ...(forcing ? { force: forcing } : {}),
      ...(options.exclude ? { exclude: options.exclude } : {}),
    });
    const companyId = ctx.pickCompany(rng, previousCompany);
    roles.push({
      id: `${builderId}-r${roles.length + 1}`,
      title: titleFor(track, seniority),
      type: rng.weighted(["full-time", "contract", "freelance"] as const, (t) =>
        t === "full-time" ? 8 : t === "contract" ? 1.5 : 0.7,
      ),
      from: fromMonths(cursor),
      to: ongoing ? null : fromMonths(roleEnd),
      companyId,
      seniority,
      skills: stack.skills.slice(0, 9),
    });
    previousSkills = stack.skills;
    previousCompany = companyId;
    const gap = rng.chance(0.3) ? rng.int(1, 4) : 0;
    gaps += roleEnd >= end ? 0 : gap;
    cursor = roleEnd + gap;
  }

  // Projects: dated, mostly using skills from the stack of the time, sometimes a new one.
  const projects: ProjectRec[] = [];
  const projectCount = rng.int(1, 3) + (years > 6 ? 1 : 0);
  for (let i = 0; i < projectCount; i++) {
    const pStart = rng.int(start, Math.max(start, end - 3));
    const pEnd = Math.min(end, pStart + rng.int(2, 10));
    const year = Math.floor(pStart / 12);
    const nearRole =
      roles.find(
        (r) => toMonths(r.from) <= pStart && (r.to === null || toMonths(r.to) >= pStart),
      ) ?? roles[roles.length - 1];
    const fromRole = (nearRole?.skills ?? []).filter(
      (n) => (o.byName.get(n)?.since ?? 9999) <= year,
    );
    const picked = rng.sampleWeighted(fromRole, Math.min(fromRole.length, rng.int(2, 4)), () => 1);
    if (rng.chance(0.35)) {
      const fresh = pickStack(o, rng.fork(`project:${i}`), track, year, {
        languages,
        ...(options.exclude ? { exclude: options.exclude } : {}),
      }).skills.filter((n) => !picked.includes(n));
      if (fresh.length > 0) picked.push(rng.pick(fresh));
    }
    if (picked.length === 0) continue;
    projects.push({
      id: `${builderId}-p${projects.length + 1}`,
      from: fromMonths(pStart),
      to: pEnd >= end && rng.chance(0.5) ? null : fromMonths(pEnd),
      role: rng.pick(["author", "maintainer", "contributor", "lead"] as const),
      skills: picked,
      kind: rng.int(0, 1_000_000),
    });
  }

  const claims = claimsFrom(roles, projects, end);
  // Some builders also list the skill their tools imply (Express -> Node.js); some don't, which
  // is exactly when the ranker's IMPLIES paths matter.
  const claimed = new Set(claims.map((c) => c.skill));
  for (const c of [...claims]) {
    for (const parent of o.byName.get(c.skill)?.implies ?? []) {
      if (claimed.has(parent) || !rng.chance(0.6)) continue;
      claimed.add(parent);
      claims.push({ ...c, skill: parent, basis: "implied" });
    }
  }
  claims.sort((a, b) => b.months - a.months || a.skill.localeCompare(b.skill));

  const careerYears = Math.round(((end - start - gaps) / 12) * 10) / 10;
  return {
    track,
    start: fromMonths(start),
    languages,
    roles,
    projects,
    claims,
    years: careerYears,
    seniority: seniorityFor(careerYears),
  };
}
