// P06.T04 and T08: a builder's profile as the graph holds it, with the source of every fact, and
// the short text the builder lane puts in the model's context each step.
import type { Store } from "@pathfit/relate-kit";
import { numOrNull, str, strings, strOrNull } from "../match/queries.ts";
import { LQ } from "./queries.ts";

export interface ProfileSkill {
  key: string;
  name: string;
  level: number;
  years: number;
  lastUsed: number;
  basis: string;
  src: string;
}

export interface ProfileItem {
  id: string;
  title: string;
  from: string;
  to: string | null;
  src: string;
  skills: string[];
}

export interface Profile {
  id: string;
  name: string;
  headline: string;
  summary: string;
  years: number | null;
  seniority: string | null;
  city: { id: number; name: string; country: string; tz: string } | null;
  availability: string | null;
  weeklyHours: number | null;
  noticeWeeks: number | null;
  workModes: string[];
  engagements: string[];
  rate: number | null;
  relocate: boolean | null;
  src: string;
  /** The tool execution that last changed the profile's own fields, for seeded builders. */
  lastSrc: string | null;
  skills: ProfileSkill[];
  roles: (ProfileItem & { type: string; company: string; description: string | null })[];
  projects: (ProfileItem & { description: string | null; role: string | null })[];
  education: {
    school: string;
    degree: string | null;
    field: string | null;
    from: string | null;
    to: string | null;
    src: string;
  }[];
  languages: { code: string; name: string; fluency: string; src: string }[];
  /** Certifications, newest first. */
  credentials: { title: string; issuer: string | null; year: number | null }[];
}

type Row = Record<string, unknown>;
const rows = (value: unknown): Row[] => (Array.isArray(value) ? (value as Row[]) : []);
const newestFirst = (
  a: { from: string; to: string | null },
  b: { from: string; to: string | null },
) => (b.to ?? "9999-99").localeCompare(a.to ?? "9999-99") || b.from.localeCompare(a.from);

export async function readProfile(store: Store, id: string): Promise<Profile | undefined> {
  const row = (await store.run(LQ.profile, { id })).rows[0];
  if (!row) return undefined;
  const b = row.builder as Row;
  const city = row.city as Row | null;
  const item = (r: Row): ProfileItem => ({
    id: str(r.id),
    title: str(r.title),
    from: str(r.from),
    to: strOrNull(r.to),
    src: str(r.src),
    skills: strings(r.skills).sort(),
  });
  return {
    id: str(b.id),
    name: str(b.name),
    headline: str(b.headline),
    summary: str(b.summary),
    years: numOrNull(b.years),
    seniority: strOrNull(b.seniority),
    city: city
      ? {
          id: Number(numOrNull(city.id)),
          name: str(city.name),
          country: str(city.country),
          tz: str(city.tz),
        }
      : null,
    availability: strOrNull(b.availability),
    weeklyHours: numOrNull(b.weekly_hours),
    noticeWeeks: numOrNull(b.notice_weeks),
    workModes: strings(b.work_modes),
    engagements: strings(b.engagements),
    rate: numOrNull(b.rate),
    relocate: typeof b.relocate === "boolean" ? b.relocate : null,
    src: str(b.src),
    lastSrc: strOrNull(b.last_src),
    skills: rows(row.skills)
      .map((s) => ({
        key: str(s.key),
        name: str(s.name),
        level: numOrNull(s.level) ?? 1,
        years: numOrNull(s.years) ?? 0,
        lastUsed: numOrNull(s.lastUsed) ?? 0,
        basis: str(s.basis),
        src: str(s.src),
      }))
      .sort((x, y) => y.level - x.level || y.years - x.years || x.name.localeCompare(y.name)),
    roles: rows(row.roles)
      .map((r) => ({
        ...item(r),
        type: str(r.type),
        company: str(r.company),
        description: strOrNull(r.description),
      }))
      .sort(newestFirst),
    projects: rows(row.projects)
      .map((p) => ({ ...item(p), description: strOrNull(p.description), role: strOrNull(p.role) }))
      .sort(newestFirst),
    // Newest first, like roles: a master's above the bachelor's before it (I-09).
    education: rows(row.education)
      .map((e) => ({
        school: str(e.school),
        degree: strOrNull(e.degree),
        field: strOrNull(e.field),
        from: strOrNull(e.from),
        to: strOrNull(e.to),
        src: str(e.src),
      }))
      .sort((a, b) => (b.to ?? b.from ?? "").localeCompare(a.to ?? a.from ?? "")),
    languages: rows(row.languages).map((l) => ({
      code: str(l.code),
      name: str(l.name),
      fluency: str(l.fluency),
      src: str(l.src),
    })),
    credentials: rows(row.credentials)
      .map((c) => ({
        title: str(c.title),
        issuer: strOrNull(Array.isArray(c.issuers) ? c.issuers[0] : null),
        year: numOrNull(c.year),
      }))
      .sort((a, b) => (b.year ?? 0) - (a.year ?? 0) || a.title.localeCompare(b.title)),
  };
}

const source = (src: string) => (src.startsWith("exec:") ? "chat" : "seed");
const span = (x: { from: string; to: string | null }) => `${x.from} to ${x.to ?? "now"}`;

/** The profile as the model sees it in "What the graph says now". */
export function profileFacts(profile: Profile | undefined, subject: string): string {
  if (!profile) {
    return `A new builder (${subject}) with no profile yet. Their first card must include their name and city.`;
  }
  const p = profile;
  const lines = [
    `${p.name} (${p.id}), ${p.city ? `${p.city.name}, ${p.city.country}` : "no city yet"}. ${p.headline}`,
    `Experience: ${p.years ?? 0} years from dated roles, ${p.seniority ?? "no seniority yet"}.`,
    `Preferences: available ${p.availability ?? "unknown"}; ${p.workModes.join(", ") || "work mode unknown"}; ${p.engagements.join(", ") || "engagement unknown"}; ${p.rate !== null ? `$${p.rate}/h` : "rate unknown"}; ${p.weeklyHours ?? "?"} h a week; ${p.relocate ? "open to relocating" : "not relocating"}.`,
    "Skills (level 1 to 4, years, last used, basis, source):",
    ...p.skills.map(
      (s) =>
        `- ${s.name}: level ${s.level}, ${s.years} y, ${s.lastUsed}, ${s.basis}, ${source(s.src)}`,
    ),
    "Roles:",
    ...p.roles.map(
      (r) =>
        `- ${span(r)} ${r.title} at ${r.company} (${r.skills.join(", ")}) [${r.id}, ${source(r.src)}]`,
    ),
    "Projects:",
    ...p.projects.map(
      (x) => `- ${span(x)} ${x.title} (${x.skills.join(", ")}) [${x.id}, ${source(x.src)}]`,
    ),
  ];
  if (p.languages.length > 0) {
    lines.push(`Languages: ${p.languages.map((l) => `${l.name} (${l.fluency})`).join(", ")}.`);
  }
  if (p.credentials.length > 0) {
    lines.push(
      `Certifications: ${p.credentials.map((c) => `${c.title}${c.year ? ` (${c.year})` : ""}`).join(", ")}.`,
    );
  }
  return lines.join("\n");
}
