// P07: the shapes the ranker reads and returns. Graph properties stay snake_case in Cypher;
// everything a caller sees (briefs, results) is camelCase.

/** How a builder meets a requirement, strongest first. A near miss never counts as met. */
export type Tier = "direct" | "alias" | "implies" | "near_miss" | "missing";

export type Label = "strong match" | "match" | "near miss" | "partial";

/** Which recall leg found a candidate. */
export type Leg = "skills" | "vector" | "text";

export interface SkillRef {
  key: string;
  name: string;
}

/** One way to reach a requirement: the skills from the builder's skill to the requirement. */
export interface ReachPath {
  req: string;
  tier: Exclude<Tier, "missing">;
  /** From the skill a builder holds to the requirement; one skill for `direct`. */
  path: SkillRef[];
  /** RELATED_TO weight for a near miss, 1 otherwise. */
  weight: number;
}

/** Requirement key to every way of reaching it. */
export type Reach = Map<string, ReachPath[]>;

export interface Claim {
  skill: string;
  level: number;
  years: number;
  lastUsed: number;
  /** `evidence` (from dated roles and projects), `implied`, or what a chat tool wrote. */
  basis: string;
  src: string;
}

export interface EvidenceItem {
  kind: "project" | "role";
  id: string;
  title: string;
  from: string;
  to: string | null;
  src: string;
  /** The skill the project or role used. */
  skill: SkillRef;
}

export interface DomainRole {
  industry: string;
  company: string;
  role: string;
  from: string;
  to: string | null;
  src: string;
}

/** What the ranker knows about one builder for one search. */
export interface BuilderFacts {
  id: string;
  name: string;
  headline: string;
  years: number;
  seniority: string;
  rate: number | null;
  availability: string | null;
  engagements: string[];
  workModes: string[];
  relocate: boolean;
  src: string;
  city: string;
  country: string;
  tz: string;
  /** Km to the brief's city, when the brief has one. */
  distanceKm: number | null;
  claims: Map<string, Claim>;
  /** Skill key to how many projects and roles used it. Scores read these. */
  counts: Map<string, { projects: number; roles: number }>;
  /** Skill key to the projects and roles themselves; read only for results that are shown. */
  evidence: Map<string, EvidenceItem[]>;
  domain: DomainRole[];
}

export type PathStep =
  | { node: "Builder"; id: string; name: string }
  | { node: "Skill"; key: string; name: string }
  | { rel: "HAS_SKILL"; level: number; years: number; lastUsed: number; src: string }
  | { rel: "ALIAS_OF" }
  | { rel: "IMPLIES" }
  | { rel: "RELATED_TO"; weight: number };

export interface RequirementMatch {
  key: string;
  name: string;
  must: boolean;
  weight: number;
  minLevel: number;
  tier: Tier;
  /** The builder's skill that meets or nearly meets the requirement. */
  via: SkillRef | null;
  /** Steps from the builder to the requirement; empty when missing. */
  path: PathStep[];
  claim: Claim | null;
  /**
   * The skill whose projects and roles back the claim: the skill held, or for a listed skill
   * with no evidence of its own, the skill that implies it (React backed by Next.js projects).
   */
  evidenceFrom: SkillRef | null;
  /** Projects and roles behind the claim, newest first (at most `evidenceLimit`). */
  evidence: EvidenceItem[];
  evidenceCount: number;
  /** Tier credit times strength, 0 to 1. */
  credit: number;
  /** Plain words, for example "Level 2, the role asks for 3". */
  note: string | null;
}

export interface NearMiss {
  missing: SkillRef;
  have: SkillRef;
  must: boolean;
  weight: number;
  projects: number;
  roles: number;
  text: string;
}

export type FlagKind =
  | "below_level"
  | "underqualified"
  | "overqualified"
  | "short_overlap"
  | "far"
  | "would_relocate"
  | "over_budget"
  | "engagement"
  | "work_mode"
  | "not_looking";

export interface Flag {
  kind: FlagKind;
  text: string;
}

export interface Parts {
  skills: number;
  experience: number;
  place: number;
  domain: number;
  logistics: number;
}

export interface MatchResult {
  rank: number;
  builder: {
    id: string;
    name: string;
    headline: string;
    city: string;
    country: string;
    tz: string;
    seniority: string;
    years: number;
    rate: number | null;
    availability: string | null;
    src: string;
  };
  /** 0 to 100. */
  score: number;
  label: Label;
  flags: Flag[];
  parts: Parts;
  requirements: RequirementMatch[];
  nearMisses: NearMiss[];
  /** Must-haves with no match and no near miss. */
  missing: SkillRef[];
  place: { tz: string; overlapHours: number | null; distanceKm: number | null };
  domainMonths: number;
  foundBy: Leg[];
  vectorScore: number | null;
}
