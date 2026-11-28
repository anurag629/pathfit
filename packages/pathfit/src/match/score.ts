// P07.T03 to T07: the scorer. Pure functions from graph facts to a score, a label, flags and the
// paths behind them; no store, no model, no clock. plan/design/matching.md has the formula and
// the golden tests that fixed its numbers.
import { toMonths } from "../profile/claims.ts";
import type { Brief, DealBreaker, Requirement } from "./brief.ts";
import { hours, km, nearMissText } from "./explain.ts";
import { toUsd } from "./fx.ts";
import { overlapHours, WORKDAY } from "./time.ts";
import type {
  BuilderFacts,
  Claim,
  Flag,
  Label,
  MatchResult,
  NearMiss,
  Parts,
  PathStep,
  Reach,
  ReachPath,
  RequirementMatch,
  SkillRef,
} from "./types.ts";

/** Share of the score per dimension. */
export const WEIGHTS: Parts = {
  skills: 0.6,
  experience: 0.15,
  place: 0.15,
  domain: 0.05,
  logistics: 0.05,
};

/** Score at or above which a full match is a strong match. */
export const STRONG = 75;

/** For briefs with no must-haves, the score a match needs. */
export const MATCH = 55;

/** Months in a domain that count as full domain experience. */
export const DOMAIN_MONTHS = 24;

export interface ScoreContext {
  /** The data's month ("2026-11"): recency and time zone offsets use it, not the clock. */
  asOf: string;
  /** Evidence items kept per requirement. */
  evidenceLimit: number;
  /** Similarity from the vector leg, used for the skills part when the brief has no skills. */
  vectorScore?: number | null;
}

/** What reaching a requirement this way is worth before strength: implies loses a little per hop. */
export function tierCredit(path: ReachPath): number {
  switch (path.tier) {
    case "direct":
    case "alias":
      return 1;
    case "implies":
      return path.path.length <= 2 ? 0.9 : 0.8;
    case "near_miss":
      return 0.4 * path.weight;
  }
}

/** How well 0 to 3 levels below the asked level fit: at level 1, one below 0.5, lower 0. */
export function levelFit(level: number, minLevel: number): number {
  return level >= minLevel ? 1 : level === minLevel - 1 ? 0.5 : 0;
}

/**
 * Strength of a claim from its dated evidence: level against the asked level, how many projects
 * and roles back it (up to 3), and how recently it was used. Years count only through level,
 * which tops out at 4, so ten more years don't bury a good fit.
 */
export function strength(claim: Claim, minLevel: number, evidence: number, asOfYear: number) {
  const recency = claim.lastUsed >= asOfYear - 1 ? 1 : claim.lastUsed >= asOfYear - 3 ? 0.5 : 0;
  return (
    0.55 +
    0.25 * levelFit(claim.level, minLevel) +
    (0.1 * Math.min(evidence, 3)) / 3 +
    0.1 * recency
  );
}

/** Distinct months covered by spans, open-ended ones running to `asOf`. */
export function monthsCovered(spans: { from: string; to: string | null }[], asOf: string): number {
  const end = toMonths(asOf);
  const months = new Set<number>();
  for (const s of spans) {
    for (let m = toMonths(s.from); m < Math.min(s.to === null ? end : toMonths(s.to), end); m++) {
      months.add(m);
    }
  }
  return months.size;
}

/** Projects plus roles that used a skill. */
function countOf(facts: BuilderFacts, key: string): number {
  const count = facts.counts.get(key);
  return count ? count.projects + count.roles : 0;
}

function steps(facts: BuilderFacts, path: ReachPath, claim: Claim): PathStep[] {
  const out: PathStep[] = [
    { node: "Builder", id: facts.id, name: facts.name },
    {
      rel: "HAS_SKILL",
      level: claim.level,
      years: claim.years,
      lastUsed: claim.lastUsed,
      src: claim.src,
    },
  ];
  path.path.forEach((skill, i) => {
    if (i > 0) {
      out.push(
        path.tier === "alias"
          ? { rel: "ALIAS_OF" }
          : path.tier === "near_miss"
            ? { rel: "RELATED_TO", weight: path.weight }
            : { rel: "IMPLIES" },
      );
    }
    out.push({ node: "Skill", key: skill.key, name: skill.name });
  });
  return out;
}

/**
 * The best way this builder meets one requirement. Met tiers (direct, alias, implies) beat a
 * near miss; among met ones the highest credit wins, and ties go to the stronger tier.
 */
export function evaluate(
  req: Requirement,
  paths: ReachPath[],
  facts: BuilderFacts,
  ctx: ScoreContext,
): RequirementMatch {
  const asOfYear = Number(ctx.asOf.slice(0, 4));
  // Skills held that imply the requirement. A listed React with no project of its own is
  // backed by the Next.js projects that imply it.
  const implying = paths
    .filter((p) => p.tier === "implies")
    .map((p) => p.path[0] as SkillRef)
    .filter((s) => facts.claims.has(s.key));
  type Option = { path: ReachPath; claim: Claim; from: SkillRef; count: number; credit: number };
  let met: Option | undefined;
  let near: Option | undefined;
  for (const path of paths) {
    const held = path.path[0];
    const claim = held && facts.claims.get(held.key);
    if (!held || !claim) continue;
    let from = held;
    let count = countOf(facts, held.key);
    if (count === 0 && (path.tier === "direct" || path.tier === "alias")) {
      for (const s of implying) {
        const c = countOf(facts, s.key);
        if (c > count) [from, count] = [s, c];
      }
    }
    const minLevel = path.tier === "near_miss" ? 1 : req.minLevel;
    const credit = tierCredit(path) * strength(claim, minLevel, count, asOfYear);
    const option = { path, claim, from, count, credit };
    if (path.tier === "near_miss") {
      if (!near || credit > near.credit + 1e-9) near = option;
    } else if (!met || credit > met.credit + 1e-9) {
      met = option;
    }
  }
  const base = {
    key: req.key,
    name: req.name,
    must: req.must,
    weight: req.weight,
    minLevel: req.minLevel,
  };
  const chosen = met ?? near;
  if (!chosen) {
    return {
      ...base,
      tier: "missing",
      via: null,
      path: [],
      claim: null,
      evidenceFrom: null,
      evidence: [],
      evidenceCount: 0,
      credit: 0,
      note: null,
    };
  }
  const via = chosen.path.path[0] as SkillRef;
  return {
    ...base,
    tier: chosen.path.tier,
    via,
    path: steps(facts, chosen.path, chosen.claim),
    claim: chosen.claim,
    evidenceFrom: chosen.count > 0 ? chosen.from : null,
    evidence: (facts.evidence.get(chosen.from.key) ?? []).slice(0, ctx.evidenceLimit),
    evidenceCount: chosen.count,
    credit: Math.round(chosen.credit * 1000) / 1000,
    note:
      met && chosen.claim.level < req.minLevel
        ? `Level ${chosen.claim.level} in ${via.name}; the role asks for ${req.minLevel}.`
        : null,
  };
}

const MET = new Set(["direct", "alias", "implies"]);

/** Scores one builder against a brief. The rank and recall fields are the caller's. */
export function scoreCandidate(
  brief: Brief,
  reach: Reach,
  facts: BuilderFacts,
  ctx: ScoreContext,
): Omit<MatchResult, "rank" | "foundBy" | "vectorScore"> {
  const flags: Flag[] = [];
  const requirements = brief.requirements.map((req) =>
    evaluate(req, reach.get(req.key) ?? [], facts, ctx),
  );

  // Skills.
  const totalWeight = requirements.reduce((sum, r) => sum + r.weight, 0);
  const skills =
    totalWeight > 0
      ? requirements.reduce((sum, r) => sum + r.weight * r.credit, 0) / totalWeight
      : Math.max(0, ctx.vectorScore ?? 0);
  for (const r of requirements) {
    if (MET.has(r.tier) && r.claim && r.claim.level < r.minLevel) {
      flags.push({
        kind: "below_level",
        text: `${r.name} at level ${r.claim.level}; the role asks for ${r.minLevel}.`,
      });
    }
  }

  // Experience, from the years the builder's dated roles cover.
  let experience = 1;
  const range = brief.experience;
  if (range && facts.years < range.min) {
    experience = Math.max(0, 1 - (range.min - facts.years) / Math.max(range.min, 1));
    if (range.min - facts.years >= 1) {
      flags.push({
        kind: "underqualified",
        text: `${facts.years} years of experience; the role asks for ${range.min} or more.`,
      });
    }
  } else if (range?.max !== undefined && facts.years > range.max) {
    experience = 0.9;
    if (facts.years - range.max > 3) {
      flags.push({
        kind: "overqualified",
        text: `${facts.years} years of experience, well above the ${range.min} to ${range.max} the role is for.`,
      });
    }
  }

  // Place: hours of overlap, and distance when the role isn't remote.
  let overlap: number | null = null;
  let tzPart = 1;
  if (brief.timezone) {
    overlap = overlapHours(facts.tz, brief.timezone.tz, ctx.asOf, WORKDAY, brief.timezone.window);
    const need = brief.timezone.minOverlapHours;
    tzPart = need <= 0 ? 1 : Math.min(1, overlap / need);
    if (overlap < need) {
      flags.push({
        kind: "short_overlap",
        text: `${hours(overlap)} h of overlap with the role's working hours; it needs ${hours(need)}.`,
      });
    }
  }
  let distancePart = 1;
  if (brief.remote !== "remote" && brief.location && facts.distanceKm !== null) {
    if (facts.distanceKm > brief.location.radiusKm) {
      if (facts.relocate) {
        distancePart = 0.6;
        flags.push({
          kind: "would_relocate",
          text: `${km(facts.distanceKm)} km from ${brief.location.city}, open to relocating.`,
        });
      } else {
        distancePart = 0.1;
        flags.push({
          kind: "far",
          text: `${km(facts.distanceKm)} km from ${brief.location.city}, not open to relocating.`,
        });
      }
    }
  }
  const place = tzPart * distancePart;

  // Domain: months in roles at companies in the brief's industries.
  const domainMonths = monthsCovered(facts.domain, ctx.asOf);
  const domain = brief.domains.length === 0 ? 1 : Math.min(1, domainMonths / DOMAIN_MONTHS);

  // Logistics: budget, engagement, availability, work mode. Unknowns don't count against anyone.
  const logistics: number[] = [];
  // A builder's rate is hourly contract pay. A yearly budget is a salary, a different price for
  // the same person, and the graph holds no salary expectation, so only hourly budgets compare.
  // Builders' rates are in USD (Q-030); a budget in another currency compares at the rough rate
  // in fx.ts (I-08), and one in a currency it doesn't have isn't compared.
  const currency = brief.rate?.currency ?? "USD";
  const maxUsd = brief.rate?.unit === "hour" ? toUsd(brief.rate.max, currency) : null;
  if (brief.rate && maxUsd !== null && facts.rate !== null) {
    if (facts.rate <= maxUsd) logistics.push(1);
    else {
      const little = facts.rate <= maxUsd * 1.15;
      logistics.push(little ? 0.6 : 0.2);
      const budget =
        currency === "USD"
          ? `$${Math.round(maxUsd)}/h`
          : `${Math.round(brief.rate.max)} ${currency}/h (about $${Math.round(maxUsd)})`;
      flags.push({
        kind: "over_budget",
        text: `Rate $${facts.rate}/h, ${little ? "a little " : ""}over the budget's ${budget}.`,
      });
    }
  }
  if (brief.engagement && facts.engagements.length > 0) {
    const ok =
      facts.engagements.includes(brief.engagement) ||
      (brief.engagement === "contract" && facts.engagements.includes("freelance"));
    logistics.push(ok ? 1 : 0.3);
    if (!ok) {
      flags.push({
        kind: "engagement",
        text: `Looking for ${orList(facts.engagements)} work; the role is ${brief.engagement}.`,
      });
    }
  }
  if (facts.availability === "not looking") {
    logistics.push(0.3);
    flags.push({ kind: "not_looking", text: "Not looking for work right now." });
  }
  if (facts.workModes.length > 0) {
    const ok = facts.workModes.includes(brief.remote);
    logistics.push(ok ? 1 : 0.5);
    if (!ok) {
      flags.push({
        kind: "work_mode",
        text: `Prefers ${orList(facts.workModes)} work; the role is ${brief.remote}.`,
      });
    }
  }
  const logisticsPart =
    logistics.length === 0 ? 1 : logistics.reduce((a, b) => a + b, 0) / logistics.length;

  const parts: Parts = {
    skills: round(skills),
    experience: round(experience),
    place: round(place),
    domain: round(domain),
    logistics: round(logisticsPart),
  };
  const score = Math.round(
    100 *
      (WEIGHTS.skills * skills +
        WEIGHTS.experience * experience +
        WEIGHTS.place * place +
        WEIGHTS.domain * domain +
        WEIGHTS.logistics * logisticsPart),
  );

  // Label: a missing must-have caps it.
  const musts = requirements.filter((r) => r.must);
  const unmet = musts.filter((r) => !MET.has(r.tier));
  let label: Label;
  if (musts.length === 0)
    label = score >= STRONG ? "strong match" : score >= MATCH ? "match" : "partial";
  else if (unmet.length === 0) {
    const atLevel = musts.every((r) => (r.claim?.level ?? 0) >= r.minLevel);
    label = atLevel && score >= STRONG ? "strong match" : "match";
  } else if (unmet.length === 1 && unmet[0]?.tier === "near_miss") label = "near miss";
  else label = "partial";
  // A hybrid or on-site role can't be done from far away by someone who won't move: whatever the
  // skills, that is a match with a flag, never a strong one (and it sorts after the others).
  if (label === "strong match" && flags.some((f) => f.kind === "far")) label = "match";

  const nearMisses: NearMiss[] = requirements
    .filter((r) => r.tier === "near_miss" && r.via)
    .map((r) => {
      const have = r.via as SkillRef;
      const { projects, roles } = facts.counts.get(have.key) ?? { projects: 0, roles: 0 };
      const oneAway = r.must && label === "near miss";
      return {
        missing: { key: r.key, name: r.name },
        have,
        must: r.must,
        weight: r.weight,
        projects,
        roles,
        text: nearMissText(r.name, have.name, projects, roles, oneAway),
      };
    });

  return {
    builder: {
      id: facts.id,
      name: facts.name,
      headline: facts.headline,
      city: facts.city,
      country: facts.country,
      tz: facts.tz,
      seniority: facts.seniority,
      years: facts.years,
      rate: facts.rate,
      availability: facts.availability,
      src: facts.src,
    },
    score,
    label,
    flags,
    parts,
    requirements,
    nearMisses,
    missing: musts.filter((r) => r.tier === "missing").map((r) => ({ key: r.key, name: r.name })),
    place: { tz: facts.tz, overlapHours: overlap, distanceKm: facts.distanceKm },
    domainMonths,
  };
}

function round(x: number): number {
  return Math.round(x * 1000) / 1000;
}

/** The deal-breakers a result fails. A brief drops results that fail any of its own. */
export function failedDealBreakers(
  brief: Pick<Brief, "dealBreakers">,
  result: Pick<MatchResult, "requirements" | "flags">,
): DealBreaker[] {
  const has = (kind: Flag["kind"]) => result.flags.some((f) => f.kind === kind);
  const failed: Record<DealBreaker, boolean> = {
    must_haves: result.requirements.some((r) => r.must && !MET.has(r.tier)),
    time_zone: has("short_overlap"),
    location: has("far"),
    budget: has("over_budget"),
    engagement: has("engagement"),
    availability: has("not_looking"),
  };
  return brief.dealBreakers.filter((d) => failed[d]);
}

const GROUP: Record<Label, number> = { "strong match": 0, match: 0, "near miss": 1, partial: 2 };

type Sortable = Pick<MatchResult, "label" | "score" | "builder"> & { flags?: Flag[] };

/** A match that is far from a hybrid or on-site role and won't move sorts after the other matches. */
function group(r: Sortable): number {
  const far = r.flags?.some((f) => f.kind === "far") ?? false;
  return GROUP[r.label] + (far && GROUP[r.label] === 0 ? 0.5 : 0);
}

/**
 * Matches first (those who can't work from the role's place last among them), then near misses,
 * then partial; by score within each; then by id.
 */
export function compareResults(a: Sortable, b: Sortable): number {
  return group(a) - group(b) || b.score - a.score || a.builder.id.localeCompare(b.builder.id);
}

/** "full-time", "contract or part-time", "freelance, contract or part-time". */
function orList(items: string[]): string {
  return items.length <= 2
    ? items.join(" or ")
    : `${items.slice(0, -1).join(", ")} or ${items.at(-1)}`;
}
