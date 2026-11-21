// P12: one job post as people read it, for the Jobs page (through the server) and for the
// find-work lane's read_job tool, so both say the same thing about a post.
import type { Store } from "@pathfit/relate-kit";

export interface JobPostRecord {
  id: string;
  title: string;
  summary: string;
  description: string | null;
  responsibilities: string[];
  benefits: string[];
  posted_at: string | null;
  seniority: string | null;
  engagement: string | null;
  remote: string | null;
  budget: { min: number | null; max: number | null; unit: string | null; currency: string | null };
  company: {
    id: string;
    name: string;
    summary: string | null;
    size: string | null;
    industry: string | null;
  };
  city: { id: number; name: string; country: string } | null;
  requirements: { key: string; name: string; must: boolean; weight: number; minLevel: number }[];
  src: string;
}

const textList = (value: unknown): string[] => (Array.isArray(value) ? value.map(String) : []);
const numberOrNull = (value: unknown) =>
  value === null || value === undefined ? null : Number(value);
const textOrNull = (value: unknown) =>
  value === null || value === undefined ? null : String(value);

/** One post, or undefined for an unknown id. */
export async function readJobPost(store: Store, id: string): Promise<JobPostRecord | undefined> {
  const result = await store.read(
    `MATCH (co:Company)-[:POSTED]->(j:Job {id: $id})
     OPTIONAL MATCH (j)-[:LOCATED_IN]->(c:City)-[:IN]->(k:Country)
     OPTIONAL MATCH (co)-[:IN_INDUSTRY]->(i:Industry)
     WITH co, j, c, k, collect(i.name)[0] AS industry
     RETURN j {.id, .title, .summary, .description, .responsibilities, .benefits, .posted_at,
         .seniority, .engagement, .remote, .budget_min, .budget_max, .budget_unit, .currency,
         .src} AS job,
       co {.id, .name, .summary, .size} AS company, industry,
       CASE WHEN c IS NULL THEN null ELSE {id: c.id, name: c.name, country: k.code} END AS city,
       [(j)-[r:REQUIRES]->(s:Skill) | {key: s.key, name: s.name, must: r.must_have,
         weight: r.weight, minLevel: r.min_level}] AS requirements`,
    { id },
  );
  const row = result.rows[0];
  if (!row) return undefined;
  const job = row.job as Record<string, unknown>;
  const company = row.company as Record<string, unknown>;
  const city = row.city as { id: unknown; name: string; country: string } | null;
  const requirements = (row.requirements as Record<string, unknown>[]).map((r) => ({
    key: String(r.key),
    name: String(r.name),
    must: Boolean(r.must),
    weight: Number(r.weight ?? 1),
    minLevel: Number(r.minLevel ?? 1),
  }));
  requirements.sort(
    (a, b) =>
      Number(b.must) - Number(a.must) || b.weight - a.weight || a.name.localeCompare(b.name),
  );
  return {
    id: String(job.id),
    title: String(job.title ?? ""),
    summary: String(job.summary ?? ""),
    description: textOrNull(job.description),
    responsibilities: textList(job.responsibilities),
    benefits: textList(job.benefits),
    posted_at: textOrNull(job.posted_at),
    seniority: textOrNull(job.seniority),
    engagement: textOrNull(job.engagement),
    remote: textOrNull(job.remote),
    budget: {
      min: numberOrNull(job.budget_min),
      max: numberOrNull(job.budget_max),
      unit: textOrNull(job.budget_unit),
      currency: textOrNull(job.currency),
    },
    company: {
      id: String(company.id),
      name: String(company.name),
      summary: textOrNull(company.summary),
      size: textOrNull(company.size),
      industry: textOrNull(row.industry),
    },
    city: city ? { id: Number(city.id), name: city.name, country: city.country } : null,
    requirements,
    src: String(job.src ?? ""),
  };
}

const money = (n: number) => (n >= 1000 ? `${Math.round(n / 1000)}k` : String(n));

/** The post in plain lines, for a model to read and quote. */
export function describeJobPost(post: JobPostRecord): string {
  const { budget } = post;
  const pay =
    budget.max !== null
      ? `Pay: ${budget.min !== null ? `${money(budget.min)} to ` : "up to "}${money(budget.max)} ${budget.currency ?? ""} per ${budget.unit ?? "year"}.`
      : "";
  const musts = post.requirements.filter((r) => r.must).map((r) => r.name);
  const others = post.requirements.filter((r) => !r.must).map((r) => r.name);
  return [
    `${post.title} at ${post.company.name} (${post.id}).`,
    [
      post.city
        ? `${post.remote ?? "onsite"}, ${post.city.name}, ${post.city.country}`
        : post.remote,
      post.engagement,
      post.seniority,
      post.posted_at ? `posted ${post.posted_at}` : null,
    ]
      .filter(Boolean)
      .join("; "),
    pay,
    post.company.summary ? `About the company: ${post.company.summary}` : "",
    post.description ? `The role: ${post.description}` : `The role: ${post.summary}`,
    post.responsibilities.length ? `Responsibilities: ${post.responsibilities.join(" ")}` : "",
    musts.length ? `Must-haves: ${musts.join(", ")}.` : "",
    others.length ? `Also useful: ${others.join(", ")}.` : "",
    post.benefits.length ? `Benefits: ${post.benefits.join(", ")}.` : "",
  ]
    .filter(Boolean)
    .join("\n");
}
