// Skill claims, years and seniority from dated evidence. The generator, the hand-written personas
// and the builder lane's profile writes all use these, so a claim means the same wherever it came
// from (D-040). Dates are "YYYY-MM" strings; month arithmetic counts months since year 0.
import { SENIORITY, type Seniority } from "../match/brief.ts";

/** Months since year 0, for date arithmetic on "YYYY-MM" strings. */
export function toMonths(ym: string): number {
  const [y, m] = ym.split("-").map(Number);
  return (y as number) * 12 + ((m as number) - 1);
}

export function fromMonths(months: number): string {
  const y = Math.floor(months / 12);
  const m = (months % 12) + 1;
  return `${y}-${String(m).padStart(2, "0")}`;
}

/** Level 1 to 4 from years of dated use. */
export function levelFor(years: number): number {
  return years < 1 ? 1 : years < 3 ? 2 : years < 6 ? 3 : 4;
}

/** Seniority from years of experience. */
export function seniorityFor(years: number): Seniority {
  if (years < 2) return "junior";
  if (years < 5) return "mid";
  if (years < 9) return "senior";
  if (years < 13) return "staff";
  return "principal";
}

export { SENIORITY, type Seniority };

export interface EvidenceClaim {
  skill: string;
  months: number;
  years: number;
  lastUsed: number;
  level: number;
  basis: "evidence";
}

export interface DatedUse {
  from: string;
  to: string | null;
  skills: string[];
}

/**
 * Skill claims from dated evidence: for each skill, the union of months roles and projects used
 * it, giving years, the year last used and a level. `end` is the month an open-ended role or
 * project runs to (`toMonths` of the data's month).
 */
export function claimsFrom(roles: DatedUse[], projects: DatedUse[], end: number): EvidenceClaim[] {
  const used = new Map<string, Set<number>>();
  const add = (skill: string, from: string, to: string | null) => {
    const months = used.get(skill) ?? new Set<number>();
    for (let m = toMonths(from); m < (to === null ? end : toMonths(to)); m++) months.add(m);
    used.set(skill, months);
  };
  for (const r of roles) for (const s of r.skills) add(s, r.from, r.to);
  for (const p of projects) for (const s of p.skills) add(s, p.from, p.to);

  const claims: EvidenceClaim[] = [];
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

/** Years of experience: the months any role covers, so overlapping roles count once. */
export function careerYears(roles: { from: string; to: string | null }[], end: number): number {
  const months = new Set<number>();
  for (const r of roles) {
    for (let m = toMonths(r.from); m < (r.to === null ? end : toMonths(r.to)); m++) months.add(m);
  }
  return Math.round((months.size / 12) * 10) / 10;
}
