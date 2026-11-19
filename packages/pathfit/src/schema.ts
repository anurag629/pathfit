// The Pathfit graph schema: names and DDL. plan/design/graph-schema.md explains each part.
// Every statement is idempotent (IF NOT EXISTS), so relate-kit's applyDdl runs it on every boot.

/** Bump when a statement here changes; stored on :Meta by bootStore. */
export const SCHEMA_VERSION = 1;

export const LABELS = {
  Builder: "Builder",
  Skill: "Skill",
  Category: "Category",
  Project: "Project",
  Role: "Role",
  Company: "Company",
  Industry: "Industry",
  City: "City",
  Country: "Country",
  Job: "Job",
  School: "School",
  Credential: "Credential",
  Issuer: "Issuer",
  Language: "Language",
  Source: "Source",
} as const;

export const RELS = {
  HAS_SKILL: "HAS_SKILL",
  BUILT: "BUILT",
  WORKED_AS: "WORKED_AS",
  AT: "AT",
  USED: "USED",
  USES: "USES",
  STUDIED: "STUDIED",
  HOLDS: "HOLDS",
  ISSUED_BY: "ISSUED_BY",
  SPEAKS: "SPEAKS",
  LIVES_IN: "LIVES_IN",
  IN: "IN",
  IN_INDUSTRY: "IN_INDUSTRY",
  BASED_IN: "BASED_IN",
  POSTED: "POSTED",
  REQUIRES: "REQUIRES",
  LOCATED_IN: "LOCATED_IN",
  ALIAS_OF: "ALIAS_OF",
  IMPLIES: "IMPLIES",
  PART_OF: "PART_OF",
  RELATED_TO: "RELATED_TO",
  IN_CATEGORY: "IN_CATEGORY",
} as const;

/** Embedding size of the pinned MiniLM model (D-024). */
export const EMBEDDING_DIMENSIONS = 384;

const vector = (name: string, label: string, filter?: string) =>
  `CREATE VECTOR INDEX ${name} IF NOT EXISTS FOR (n:${label}) ON (n.embedding)` +
  `${filter ? ` WITH [n.${filter}]` : ""} OPTIONS {indexConfig: {\`vector.dimensions\`: ${EMBEDDING_DIMENSIONS}, \`vector.similarity_function\`: 'cosine'}}`;

export const DDL: string[] = [
  // Identity. Generated nodes use stable string ids so a rebuild with the same seed matches.
  "CREATE CONSTRAINT builder_id IF NOT EXISTS FOR (n:Builder) REQUIRE n.id IS UNIQUE",
  "CREATE CONSTRAINT skill_key IF NOT EXISTS FOR (n:Skill) REQUIRE n.key IS UNIQUE",
  "CREATE CONSTRAINT category_name IF NOT EXISTS FOR (n:Category) REQUIRE n.name IS UNIQUE",
  "CREATE CONSTRAINT project_id IF NOT EXISTS FOR (n:Project) REQUIRE n.id IS UNIQUE",
  "CREATE CONSTRAINT role_id IF NOT EXISTS FOR (n:Role) REQUIRE n.id IS UNIQUE",
  "CREATE CONSTRAINT company_id IF NOT EXISTS FOR (n:Company) REQUIRE n.id IS UNIQUE",
  "CREATE CONSTRAINT industry_name IF NOT EXISTS FOR (n:Industry) REQUIRE n.name IS UNIQUE",
  "CREATE CONSTRAINT city_id IF NOT EXISTS FOR (n:City) REQUIRE n.id IS UNIQUE",
  "CREATE CONSTRAINT country_code IF NOT EXISTS FOR (n:Country) REQUIRE n.code IS UNIQUE",
  "CREATE CONSTRAINT job_id IF NOT EXISTS FOR (n:Job) REQUIRE n.id IS UNIQUE",
  "CREATE CONSTRAINT school_id IF NOT EXISTS FOR (n:School) REQUIRE n.id IS UNIQUE",
  "CREATE CONSTRAINT credential_id IF NOT EXISTS FOR (n:Credential) REQUIRE n.id IS UNIQUE",
  "CREATE CONSTRAINT issuer_name IF NOT EXISTS FOR (n:Issuer) REQUIRE n.name IS UNIQUE",
  "CREATE CONSTRAINT language_code IF NOT EXISTS FOR (n:Language) REQUIRE n.code IS UNIQUE",
  "CREATE CONSTRAINT source_id IF NOT EXISTS FOR (n:Source) REQUIRE n.id IS UNIQUE",
  // Lookups the ranker and the tools filter on.
  "CREATE INDEX builder_seniority IF NOT EXISTS FOR (n:Builder) ON (n.seniority)",
  "CREATE INDEX job_seniority IF NOT EXISTS FOR (n:Job) ON (n.seniority)",
  "CREATE INDEX skill_name IF NOT EXISTS FOR (n:Skill) ON (n.name)",
  // Search.
  vector("builder_vec", "Builder", "seniority"),
  vector("job_vec", "Job", "seniority"),
  vector("skill_vec", "Skill"),
  "CREATE FULLTEXT INDEX builder_text IF NOT EXISTS FOR (n:Builder) ON EACH [n.headline, n.summary]",
  "CREATE FULLTEXT INDEX job_text IF NOT EXISTS FOR (n:Job) ON EACH [n.title, n.summary]",
  "CREATE FULLTEXT INDEX skill_text IF NOT EXISTS FOR (n:Skill) ON EACH [n.name, n.description]",
  "CREATE POINT INDEX city_location IF NOT EXISTS FOR (n:City) ON (n.location)",
];

/**
 * Labels only the running app writes, never the committed store (P06): a hiring session's draft
 * brief, the search runs it made, and builders' applications. Kept apart from DDL so the committed
 * store and its build stay as they are.
 */
export const RUNTIME_LABELS = ["Brief", "SearchRun", "Application"] as const;

export const RUNTIME_DDL: string[] = [
  "CREATE CONSTRAINT brief_id IF NOT EXISTS FOR (n:Brief) REQUIRE n.id IS UNIQUE",
  "CREATE CONSTRAINT search_run_id IF NOT EXISTS FOR (n:SearchRun) REQUIRE n.id IS UNIQUE",
  "CREATE CONSTRAINT application_id IF NOT EXISTS FOR (n:Application) REQUIRE n.id IS UNIQUE",
  "CREATE INDEX search_run_session IF NOT EXISTS FOR (n:SearchRun) ON (n.session)",
];

/** A skill's lookup key: case and spacing don't matter ("Next.JS", "next.js" -> "next.js"). */
export function skillKey(name: string): string {
  return name.trim().toLowerCase().replace(/\s+/g, " ");
}
