// P07.T01: the search brief. A company's role or a structured search becomes one Brief: what the
// ranker reads and nothing it can't use. Input comes from people and models, so names are
// resolved against the graph here: skill names and aliases to canonical skills, a city to its
// time zone and point, industries to the stored names. What can't be resolved comes back as a
// problem with suggestions, never as a silent drop.
import type { Store } from "@pathfit/relate-kit";
import { z } from "zod";
import { skillKey } from "../schema.ts";
import { numOrNull, Q, str, strOrNull } from "./queries.ts";
import { isTimeZone, type Window } from "./time.ts";
import type { SkillRef } from "./types.ts";

export const SENIORITY = ["junior", "mid", "senior", "staff", "principal"] as const;
export type Seniority = (typeof SENIORITY)[number];
export const ENGAGEMENTS = ["full-time", "contract", "part-time"] as const;
export type Engagement = (typeof ENGAGEMENTS)[number];
export const REMOTE = ["remote", "hybrid", "onsite"] as const;
export type Remote = (typeof REMOTE)[number];
/** Dimensions a brief can turn from a score into a filter. */
export const DEAL_BREAKERS = [
  "must_haves",
  "time_zone",
  "location",
  "budget",
  "engagement",
  "availability",
] as const;
export type DealBreaker = (typeof DEAL_BREAKERS)[number];

/** Years of experience per seniority: the generator's cut points (seniorityFor in datagen). */
export const SENIORITY_YEARS: Record<Seniority, readonly [number, number | undefined]> = {
  junior: [0, 2],
  mid: [2, 5],
  senior: [5, 9],
  staff: [9, 13],
  principal: [13, undefined],
};

/** How far from the city still counts as local, when the brief doesn't say. */
export const RADIUS_KM: Record<Exclude<Remote, "remote">, number> = { onsite: 50, hybrid: 100 };

const hour = z.number().int().min(0).max(24);

export const RequirementInputSchema = z.object({
  skill: z
    .string()
    .trim()
    .min(1)
    .max(80)
    .describe("A skill name or alias, for example ClickHouse or Postgres"),
  weight: z
    .number()
    .int()
    .min(1)
    .max(3)
    .default(2)
    .describe("1 is nice to have, 3 is central to the role"),
  must: z.boolean().default(false).describe("A must-have: without it nobody is a full match"),
  minLevel: z
    .number()
    .int()
    .min(1)
    .max(4)
    .default(1)
    .describe("1 beginner, 2 working knowledge, 3 strong, 4 expert"),
});

export const BriefInputSchema = z.object({
  title: z.string().trim().max(120).optional(),
  summary: z
    .string()
    .trim()
    .max(4000)
    .optional()
    .describe("The role in plain words, used to search by meaning"),
  requirements: z.array(RequirementInputSchema).max(15).default([]),
  experience: z
    .object({
      min: z.number().min(0).max(50).optional(),
      max: z.number().min(0).max(60).optional(),
    })
    .refine((e) => e.min === undefined || e.max === undefined || e.min <= e.max, {
      message: "experience.min is above experience.max",
    })
    .optional()
    .describe("Years of experience; defaults to the seniority's range"),
  seniority: z.array(z.enum(SENIORITY)).max(5).optional(),
  domains: z
    .array(z.string().trim().min(1))
    .max(5)
    .optional()
    .describe("Industries, for example Fintech"),
  remote: z.enum(REMOTE).default("remote"),
  location: z
    .object({
      city: z.string().trim().min(1).describe('A city: "Berlin, DE", "Berlin" or a GeoNames id'),
      radiusKm: z.number().min(1).max(20000).optional(),
    })
    .optional(),
  timezone: z
    .object({
      tz: z.string().optional().describe("IANA time zone; defaults to the location's"),
      window: z
        .tuple([hour, hour])
        .refine(([start, end]) => start < end, { message: "the window must start before it ends" })
        .default([9, 17]),
      minOverlapHours: z.number().min(0).max(12).default(4),
    })
    .optional(),
  engagement: z.enum(ENGAGEMENTS).optional(),
  rate: z
    .object({
      min: z.number().min(0).optional(),
      max: z.number().positive(),
      unit: z.enum(["hour", "year"]),
      currency: z
        .string()
        .regex(/^[A-Z]{3}$/)
        .optional()
        .describe("An ISO code like EUR, as the role states it; USD when left out"),
    })
    .optional(),
  dealBreakers: z.array(z.enum(DEAL_BREAKERS)).default([]),
});

export type BriefInput = z.input<typeof BriefInputSchema>;

export interface Requirement {
  key: string;
  name: string;
  weight: number;
  must: boolean;
  minLevel: number;
}

/** A brief with every name resolved against the graph. */
export interface Brief {
  title?: string;
  summary?: string;
  requirements: Requirement[];
  experience?: { min: number; max?: number };
  domains: string[];
  remote: Remote;
  location?: {
    id: number;
    city: string;
    country: string;
    lat: number;
    lon: number;
    radiusKm: number;
  };
  timezone?: { tz: string; window: Window; minOverlapHours: number };
  engagement?: Engagement;
  rate?: { min?: number; max: number; unit: "hour" | "year"; currency?: string };
  dealBreakers: DealBreaker[];
  /** The text's embedding: a stored job's own, or one made by the caller's embedder. */
  vector?: number[];
  /** Set when the brief describes a stored job. */
  job?: string;
  /** The company that posted the job, for display. */
  company?: string;
}

export interface BriefProblem {
  field: "requirements" | "location" | "timezone" | "domains";
  value: string;
  message: string;
  suggestions: string[];
}

/** Experience range for a list of seniorities: the lowest floor to the highest ceiling. */
export function experienceFor(seniority: readonly Seniority[]): Brief["experience"] {
  if (seniority.length === 0) return undefined;
  const ranges = seniority.map((s) => SENIORITY_YEARS[s]);
  const min = Math.min(...ranges.map((r) => r[0]));
  const max = ranges.some((r) => r[1] === undefined)
    ? undefined
    : Math.max(...ranges.map((r) => r[1] as number));
  return max === undefined ? { min } : { min, max };
}

/** Requirements sorted for stable output: must-haves, then weight, then name. */
function sortRequirements(requirements: Requirement[]): Requirement[] {
  return requirements.sort(
    (a, b) =>
      Number(b.must) - Number(a.must) || b.weight - a.weight || a.name.localeCompare(b.name),
  );
}

/** Skills whose name or description is close to an unknown name, best first (fuzzy full text). */
export async function suggestSkills(store: Store, name: string, limit = 3): Promise<string[]> {
  const words = name
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter(Boolean);
  if (words.length === 0) return [];
  const q = words.map((w) => (w.length >= 3 ? `${w}~` : w)).join(" ");
  const rows = (await store.run(Q.suggest_skills, { q })).rows;
  const out: string[] = [];
  for (const row of rows) {
    const found = str(row.name);
    if (!out.includes(found)) out.push(found);
    if (out.length === limit) break;
  }
  return out;
}

/** A canonical skill, with the year it was first released when the ontology knows it. */
export interface ResolvedSkill extends SkillRef {
  since: number | null;
}

/** Canonical skills for names and aliases, keyed by skillKey(name); unknown names map to nothing. */
export async function resolveSkills(
  store: Store,
  names: string[],
): Promise<Map<string, ResolvedSkill>> {
  const keys = [...new Set(names.map(skillKey))];
  const out = new Map<string, ResolvedSkill>();
  if (keys.length === 0) return out;
  for (const row of (await store.run(Q.resolve_skills, { keys })).rows) {
    if (row.canonical !== null) {
      out.set(str(row.key), {
        key: str(row.canonical),
        name: str(row.name),
        since: numOrNull(row.since),
      });
    }
  }
  return out;
}

/** A city by GeoNames id, "Name, CC" or "Name" (the largest of that name), or undefined. */
export async function findCity(store: Store, where: string) {
  const id = /^\d+$/.test(where) ? Number(where) : null;
  const [name, country] = where.split(",").map((part) => part.trim());
  const rows = (
    await store.run(Q.find_city, {
      id,
      name: id === null ? (name ?? "").toLowerCase() : null,
      country: id === null && country ? country.toUpperCase() : null,
    })
  ).rows;
  const row = rows[0];
  if (!row) return undefined;
  return {
    id: Number(numOrNull(row.id)),
    city: str(row.name),
    country: str(row.country),
    tz: str(row.tz),
    lat: Number(numOrNull(row.lat)),
    lon: Number(numOrNull(row.lon)),
  };
}

/**
 * Validates a brief and resolves its names against the graph. Throws a ZodError for input that
 * doesn't fit the schema; returns problems for names the graph doesn't know.
 */
export async function resolveBrief(
  store: Store,
  input: BriefInput,
): Promise<{ brief: Brief; problems: BriefProblem[] }> {
  const parsed = BriefInputSchema.parse(input);
  const problems: BriefProblem[] = [];

  const skills = await resolveSkills(
    store,
    parsed.requirements.map((r) => r.skill),
  );
  const merged = new Map<string, Requirement>();
  for (const r of parsed.requirements) {
    const ref = skills.get(skillKey(r.skill));
    if (!ref) {
      problems.push({
        field: "requirements",
        value: r.skill,
        message: `There is no skill called ${r.skill}.`,
        suggestions: await suggestSkills(store, r.skill),
      });
      continue;
    }
    const prev = merged.get(ref.key);
    merged.set(ref.key, {
      key: ref.key,
      name: ref.name,
      weight: Math.max(prev?.weight ?? 0, r.weight),
      must: (prev?.must ?? false) || r.must,
      minLevel: Math.max(prev?.minLevel ?? 0, r.minLevel),
    });
  }

  const brief: Brief = {
    requirements: sortRequirements([...merged.values()]),
    domains: [],
    remote: parsed.remote,
    dealBreakers: [...new Set(parsed.dealBreakers)],
  };
  if (parsed.title) brief.title = parsed.title;
  if (parsed.summary) brief.summary = parsed.summary;
  if (parsed.engagement) brief.engagement = parsed.engagement;
  if (parsed.rate) {
    brief.rate = { max: parsed.rate.max, unit: parsed.rate.unit };
    if (parsed.rate.min !== undefined) brief.rate.min = parsed.rate.min;
    if (parsed.rate.currency) brief.rate.currency = parsed.rate.currency;
  }

  const experience = parsed.experience
    ? {
        min: parsed.experience.min ?? 0,
        ...(parsed.experience.max !== undefined ? { max: parsed.experience.max } : {}),
      }
    : experienceFor(parsed.seniority ?? []);
  if (experience) brief.experience = experience;

  let cityTz: string | undefined;
  if (parsed.location) {
    const city = await findCity(store, parsed.location.city);
    if (!city) {
      problems.push({
        field: "location",
        value: parsed.location.city,
        message: `No city called ${parsed.location.city} in the graph. Try "Name, CC" with a country code.`,
        suggestions: [],
      });
    } else {
      const { tz, ...place } = city;
      cityTz = tz;
      brief.location = {
        ...place,
        radiusKm:
          parsed.location.radiusKm ?? (parsed.remote === "remote" ? 0 : RADIUS_KM[parsed.remote]),
      };
    }
  }

  const tz = parsed.timezone?.tz ?? cityTz;
  if (tz !== undefined && !isTimeZone(tz)) {
    problems.push({
      field: "timezone",
      value: tz,
      message: `${tz} isn't a time zone name like Europe/Berlin.`,
      suggestions: [],
    });
  } else if (tz !== undefined) {
    brief.timezone = {
      tz,
      window: parsed.timezone?.window ?? [9, 17],
      minOverlapHours: parsed.timezone?.minOverlapHours ?? 4,
    };
  }

  if (parsed.domains?.length) {
    const known = (await store.run(Q.industries, {})).rows.map((r) => str(r.name));
    for (const domain of parsed.domains) {
      const match = known.find((k) => k.toLowerCase() === domain.toLowerCase());
      if (match) {
        if (!brief.domains.includes(match)) brief.domains.push(match);
      } else {
        problems.push({
          field: "domains",
          value: domain,
          message: `${domain} isn't one of the industries in the graph.`,
          suggestions: known,
        });
      }
    }
  }

  return { brief, problems };
}

/** Briefs for stored jobs, in the order of `ids`. Missing ids are left out. */
export async function briefsFromJobs(
  store: Store,
  ids: string[],
  options: { vectors?: boolean } = {},
): Promise<Brief[]> {
  if (ids.length === 0) return [];
  const rows = (await store.run(Q.job_briefs, { ids, vectors: options.vectors ?? false })).rows;
  const byId = new Map<string, Brief>();
  for (const row of rows) {
    const id = str(row.id);
    const remote = (REMOTE as readonly string[]).includes(str(row.remote))
      ? (str(row.remote) as Remote)
      : "remote";
    const requires = (Array.isArray(row.requires) ? row.requires : []) as Record<string, unknown>[];
    const brief: Brief = {
      job: id,
      title: str(row.title),
      requirements: sortRequirements(
        requires.map((r) => ({
          key: str(r.key),
          name: str(r.name),
          weight: numOrNull(r.weight) ?? 1,
          must: r.must === true,
          minLevel: numOrNull(r.minLevel) ?? 1,
        })),
      ),
      domains: row.industry ? [str(row.industry)] : [],
      remote,
      dealBreakers: [],
    };
    const summary = strOrNull(row.summary);
    if (summary) brief.summary = summary;
    const company = strOrNull(row.company);
    if (company) brief.company = company;
    // A post made in chat keeps the years its brief asked for (Q-044); generated posts have only a
    // seniority, which gives its range.
    const minYears = numOrNull(row.min_years);
    const maxYears = numOrNull(row.max_years);
    const experience =
      minYears !== null
        ? { min: minYears, ...(maxYears !== null ? { max: maxYears } : {}) }
        : (SENIORITY as readonly string[]).includes(str(row.seniority))
          ? experienceFor([str(row.seniority) as Seniority])
          : undefined;
    if (experience) brief.experience = experience;
    if ((ENGAGEMENTS as readonly string[]).includes(str(row.engagement))) {
      brief.engagement = str(row.engagement) as Engagement;
    }
    const budgetMax = numOrNull(row.budget_max);
    if (budgetMax !== null) {
      brief.rate = { max: budgetMax, unit: str(row.budget_unit) === "hour" ? "hour" : "year" };
      const budgetMin = numOrNull(row.budget_min);
      if (budgetMin !== null) brief.rate.min = budgetMin;
      const currency = strOrNull(row.currency);
      if (currency) brief.rate.currency = currency;
    }
    if (row.city_id !== null && row.city_id !== undefined) {
      brief.location = {
        id: Number(numOrNull(row.city_id)),
        city: str(row.city),
        country: str(row.country),
        lat: Number(numOrNull(row.lat)),
        lon: Number(numOrNull(row.lon)),
        radiusKm: remote === "remote" ? 0 : RADIUS_KM[remote],
      };
    }
    if (row.tz) {
      const window = Array.isArray(row.tz_window) ? row.tz_window.map(Number) : [9, 17];
      brief.timezone = {
        tz: str(row.tz),
        window: [window[0] ?? 9, window[1] ?? 17],
        minOverlapHours: numOrNull(row.min_overlap_hours) ?? 4,
      };
    }
    if (Array.isArray(row.embedding)) brief.vector = row.embedding.map(Number);
    byId.set(id, brief);
  }
  return ids.flatMap((id) => byId.get(id) ?? []);
}

/** The brief for one stored job, with its stored embedding for vector recall. */
export async function briefFromJob(store: Store, id: string): Promise<Brief | undefined> {
  return (await briefsFromJobs(store, [id], { vectors: true }))[0];
}

/** The month the data describes, from its :Source nodes. */
export async function dataAsOf(store: Store): Promise<string> {
  const row = (await store.run(Q.as_of, {})).rows[0];
  const asOf = strOrNull(row?.as_of);
  if (!asOf) throw new Error("the store has no :Source with as_of; is it a Pathfit store?");
  return asOf;
}
