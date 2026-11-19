// Career tracks: which stack slots a builder or job in that track fills, and how titles read.
// A slot is filled only with skills that fit what's already picked: a backend framework must
// imply one of the chosen languages, a meta-framework must imply the chosen UI framework, a cloud
// service must be part of the chosen cloud (see pickStack in careers.ts).

export type Track = "frontend" | "backend" | "fullstack" | "data" | "mobile" | "devops" | "ml";

export interface SlotSpec {
  slot: string;
  min: number;
  max: number;
  /** Chance the slot is used at all (default 1). */
  p?: number;
}

export interface TrackSpec {
  label: string;
  weight: number;
  /** How the track's languages are chosen: one draw per entry, from that slot. */
  languages: { slot: string; p?: number }[];
  slots: SlotSpec[];
}

export const TRACKS: Record<Track, TrackSpec> = {
  frontend: {
    label: "Frontend Engineer",
    weight: 3,
    languages: [{ slot: "lang-web" }],
    slots: [
      { slot: "ui", min: 1, max: 1 },
      { slot: "ui-legacy", min: 0, max: 1, p: 0.12 },
      { slot: "meta", min: 0, max: 1, p: 0.6 },
      { slot: "styling", min: 1, max: 2 },
      { slot: "state", min: 0, max: 1, p: 0.5 },
      { slot: "bundler", min: 0, max: 1, p: 0.6 },
      { slot: "monorepo", min: 0, max: 1, p: 0.15 },
      { slot: "lint-js", min: 0, max: 1, p: 0.3 },
      { slot: "fe-test", min: 1, max: 2 },
      { slot: "api", min: 0, max: 1, p: 0.5 },
      { slot: "cloud-svc", min: 0, max: 1, p: 0.25 },
      { slot: "viz", min: 0, max: 1, p: 0.15 },
      { slot: "desktop", min: 0, max: 1, p: 0.08 },
      { slot: "practice-fe", min: 0, max: 1, p: 0.3 },
      { slot: "vcs", min: 1, max: 1 },
    ],
  },
  backend: {
    label: "Backend Engineer",
    weight: 4,
    languages: [{ slot: "lang-backend" }],
    // The cloud comes first so services that are part of it (Aurora, SQS, CloudWatch) can fit.
    slots: [
      { slot: "cloud", min: 1, max: 1 },
      { slot: "be-framework", min: 1, max: 1 },
      { slot: "api", min: 1, max: 2 },
      { slot: "sql-db", min: 1, max: 1 },
      { slot: "nosql-db", min: 0, max: 1, p: 0.35 },
      { slot: "cache", min: 0, max: 1, p: 0.6 },
      { slot: "queue", min: 0, max: 1, p: 0.5 },
      { slot: "streaming", min: 0, max: 1, p: 0.1 },
      { slot: "search", min: 0, max: 1, p: 0.2 },
      { slot: "graph-db", min: 0, max: 1, p: 0.05 },
      { slot: "vector-db", min: 0, max: 1, p: 0.06 },
      { slot: "tsdb", min: 0, max: 1, p: 0.05 },
      { slot: "orm", min: 0, max: 1, p: 0.4 },
      { slot: "jobs", min: 0, max: 1, p: 0.25 },
      { slot: "realtime", min: 0, max: 1, p: 0.1 },
      { slot: "auth", min: 0, max: 1, p: 0.3 },
      { slot: "integrations", min: 0, max: 1, p: 0.12 },
      { slot: "cloud-svc", min: 0, max: 2, p: 0.6 },
      { slot: "container", min: 1, max: 2 },
      { slot: "ci", min: 0, max: 1, p: 0.6 },
      { slot: "observability", min: 0, max: 1, p: 0.4 },
      { slot: "security", min: 0, max: 1, p: 0.1 },
      { slot: "be-test-js", min: 0, max: 1, p: 0.6 },
      { slot: "be-test-py", min: 0, max: 1, p: 0.6 },
      { slot: "be-test-jvm", min: 0, max: 1, p: 0.6 },
      { slot: "be-test-ruby", min: 0, max: 1, p: 0.6 },
      { slot: "be-test-php", min: 0, max: 1, p: 0.6 },
      { slot: "be-test-go", min: 0, max: 1, p: 0.5 },
      { slot: "be-test-dotnet", min: 0, max: 1, p: 0.6 },
      { slot: "api-test", min: 0, max: 1, p: 0.25 },
      { slot: "practice-be", min: 0, max: 1, p: 0.35 },
      { slot: "vcs", min: 1, max: 1 },
    ],
  },
  fullstack: {
    label: "Full-Stack Engineer",
    weight: 4,
    languages: [{ slot: "lang-web" }, { slot: "lang-backend", p: 0.4 }],
    slots: [
      { slot: "cloud", min: 0, max: 1, p: 0.7 },
      { slot: "ui", min: 1, max: 1 },
      { slot: "ui-legacy", min: 0, max: 1, p: 0.08 },
      { slot: "meta", min: 0, max: 1, p: 0.6 },
      { slot: "styling", min: 1, max: 1 },
      { slot: "state", min: 0, max: 1, p: 0.25 },
      { slot: "be-framework", min: 1, max: 1 },
      { slot: "api", min: 1, max: 1 },
      { slot: "sql-db", min: 1, max: 1 },
      { slot: "nosql-db", min: 0, max: 1, p: 0.3 },
      { slot: "vector-db", min: 0, max: 1, p: 0.04 },
      { slot: "orm", min: 0, max: 1, p: 0.4 },
      { slot: "cache", min: 0, max: 1, p: 0.4 },
      { slot: "realtime", min: 0, max: 1, p: 0.1 },
      { slot: "auth", min: 0, max: 1, p: 0.3 },
      { slot: "integrations", min: 0, max: 1, p: 0.2 },
      { slot: "monorepo", min: 0, max: 1, p: 0.12 },
      { slot: "cloud-svc", min: 0, max: 1, p: 0.5 },
      { slot: "container", min: 0, max: 1, p: 0.6 },
      { slot: "fe-test", min: 0, max: 1, p: 0.6 },
      { slot: "practice-be", min: 0, max: 1, p: 0.2 },
      { slot: "vcs", min: 1, max: 1 },
    ],
  },
  data: {
    label: "Data Engineer",
    weight: 3,
    languages: [{ slot: "lang-data" }, { slot: "lang-data", p: 0.8 }],
    // The cloud first (BigQuery, Redshift and Glue are part of one); streaming before ingestion
    // (Kafka Connect needs Kafka).
    slots: [
      { slot: "cloud", min: 1, max: 1 },
      { slot: "warehouse", min: 1, max: 2 },
      { slot: "pipeline", min: 1, max: 2 },
      { slot: "streaming", min: 0, max: 1, p: 0.4 },
      { slot: "ingestion", min: 0, max: 1, p: 0.45 },
      { slot: "orchestration", min: 0, max: 1, p: 0.7 },
      { slot: "query-engine", min: 0, max: 1, p: 0.3 },
      { slot: "df", min: 1, max: 2 },
      { slot: "lake", min: 0, max: 1, p: 0.4 },
      { slot: "bi", min: 0, max: 1, p: 0.5 },
      { slot: "dq", min: 0, max: 1, p: 0.2 },
      { slot: "sql-db", min: 0, max: 1, p: 0.6 },
      { slot: "graph-db", min: 0, max: 1, p: 0.04 },
      { slot: "tsdb", min: 0, max: 1, p: 0.06 },
      { slot: "cloud-svc", min: 0, max: 1, p: 0.5 },
      { slot: "container", min: 0, max: 1, p: 0.4 },
      { slot: "vcs", min: 1, max: 1 },
    ],
  },
  mobile: {
    label: "Mobile Engineer",
    weight: 2,
    languages: [{ slot: "lang-mobile" }],
    slots: [
      { slot: "mobile-platform", min: 1, max: 2 },
      { slot: "mobile-ui", min: 1, max: 2 },
      { slot: "mobile-lib", min: 0, max: 2, p: 0.7 },
      { slot: "mobile-svc", min: 0, max: 1, p: 0.5 },
      { slot: "api", min: 0, max: 1, p: 0.6 },
      { slot: "mobile-test", min: 0, max: 1, p: 0.5 },
      { slot: "mobile-tool", min: 0, max: 1, p: 0.4 },
      { slot: "ci", min: 0, max: 1, p: 0.4 },
      { slot: "vcs", min: 1, max: 1 },
    ],
  },
  devops: {
    label: "DevOps Engineer",
    weight: 2,
    languages: [{ slot: "lang-devops" }, { slot: "lang-devops", p: 0.7 }],
    slots: [
      { slot: "cloud", min: 1, max: 2 },
      { slot: "container", min: 2, max: 3 },
      { slot: "iac", min: 1, max: 2 },
      { slot: "ci", min: 1, max: 2 },
      { slot: "observability", min: 1, max: 2 },
      { slot: "cloud-svc", min: 1, max: 2 },
      { slot: "infra", min: 1, max: 3 },
      { slot: "security", min: 0, max: 1, p: 0.35 },
      { slot: "practice-ops", min: 0, max: 1, p: 0.4 },
      { slot: "vcs", min: 1, max: 1 },
    ],
  },
  ml: {
    label: "Machine Learning Engineer",
    weight: 2,
    languages: [{ slot: "lang-ml" }],
    slots: [
      { slot: "cloud", min: 0, max: 1, p: 0.7 },
      { slot: "ml-framework", min: 1, max: 3 },
      { slot: "ml-tool", min: 1, max: 2 },
      { slot: "ml-lib", min: 0, max: 2, p: 0.7 },
      { slot: "df", min: 1, max: 2 },
      { slot: "llm", min: 0, max: 2, p: 0.5 },
      { slot: "ml-domain", min: 0, max: 1, p: 0.6 },
      { slot: "ml-app", min: 0, max: 1, p: 0.2 },
      { slot: "sql-db", min: 0, max: 1, p: 0.5 },
      { slot: "vector-db", min: 0, max: 1, p: 0.3 },
      { slot: "container", min: 0, max: 1, p: 0.4 },
      { slot: "vcs", min: 1, max: 1 },
    ],
  },
};

export const SENIORITY = ["junior", "mid", "senior", "staff", "principal"] as const;
export type Seniority = (typeof SENIORITY)[number];

/** Seniority from years of experience. */
export function seniorityFor(years: number): Seniority {
  if (years < 2) return "junior";
  if (years < 5) return "mid";
  if (years < 9) return "senior";
  if (years < 13) return "staff";
  return "principal";
}

export function titleFor(track: Track, seniority: Seniority): string {
  const base = TRACKS[track].label;
  switch (seniority) {
    case "junior":
      return `Junior ${base}`;
    case "mid":
      return base;
    case "senior":
      return `Senior ${base}`;
    case "staff":
      return `Staff ${base}`;
    case "principal":
      return `Principal ${base}`;
  }
}

/** The slots that say what a builder in this track does, most telling first (for headlines). */
export const SIGNATURE: Record<Track, string[]> = {
  frontend: ["ui", "meta", "lang-web", "styling"],
  backend: ["lang-backend", "be-framework", "sql-db", "queue", "nosql-db"],
  fullstack: ["ui", "be-framework", "lang-web", "meta", "sql-db"],
  data: ["warehouse", "pipeline", "streaming", "lang-data", "orchestration"],
  mobile: ["mobile-ui", "lang-mobile", "mobile-platform"],
  devops: ["container", "iac", "cloud", "observability", "ci"],
  ml: ["ml-framework", "llm", "ml-tool", "lang-ml"],
};

/** Slots that never make a job requirement or a headline on their own. */
export const GENERIC_SLOTS = new Set([
  "vcs",
  "practice-fe",
  "practice-be",
  "practice-ops",
  "lint-js",
]);
