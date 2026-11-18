// Test texts for the embedding spike. The golden texts are short fields of the kind Pathfit will
// embed (skills, roles, project summaries, job asks). The corpus is generated from a seed, so every
// platform embeds exactly the same 3,000 strings.
import { seededRandom } from "../common.ts";

export const GOLDEN_TEXTS = [
  "TypeScript",
  "React and Next.js",
  "Senior backend engineer, Go and PostgreSQL",
  "Built a real time bidding service handling 40k requests per second",
  "Looking for a staff engineer to own our payments platform",
  "Rust systems programmer interested in embedded databases",
  "Migrated a monolith to event driven services on Kafka",
  "Data engineer: Airflow, dbt, Snowflake",
  "Mobile developer shipping Swift and Kotlin apps",
  "Machine learning engineer working on recommendation ranking",
  "Remote friendly, Berlin or Lisbon time zones",
  "Kubernetes operator written in Go for stateful workloads",
  "Frontend lead who cares about accessibility and design systems",
  "Graph databases, Cypher, knowledge graphs",
  "Python, FastAPI, Celery, Redis",
  "Wrote the search ranking for a marketplace with 2 million listings",
  "Junior developer, bootcamp graduate, strong JavaScript basics",
  "Security engineer with threat modeling and SOC 2 experience",
  "Open source maintainer of a popular CLI tool",
  "We need someone who can ship a mobile MVP in eight weeks",
];

const SKILLS = [
  "TypeScript",
  "JavaScript",
  "React",
  "Next.js",
  "Vue",
  "Svelte",
  "Node.js",
  "Go",
  "Rust",
  "Python",
  "Django",
  "FastAPI",
  "Java",
  "Kotlin",
  "Swift",
  "PostgreSQL",
  "MySQL",
  "Redis",
  "Kafka",
  "Kubernetes",
  "Docker",
  "Terraform",
  "AWS",
  "GCP",
  "GraphQL",
  "gRPC",
  "Elasticsearch",
  "Cypher",
  "PyTorch",
  "dbt",
];
const ROLES = [
  "backend engineer",
  "frontend engineer",
  "full stack developer",
  "data engineer",
  "platform engineer",
  "mobile developer",
  "machine learning engineer",
  "site reliability engineer",
  "engineering manager",
  "security engineer",
];
const VERBS = [
  "built",
  "shipped",
  "led",
  "migrated",
  "scaled",
  "designed",
  "maintained",
  "rewrote",
];
const THINGS = [
  "a payments API",
  "an internal developer platform",
  "a search service",
  "a recommendation pipeline",
  "a design system",
  "a mobile checkout flow",
  "a streaming data platform",
  "an observability stack",
  "a multi tenant SaaS backend",
  "a realtime chat feature",
];
const LEVELS = ["junior", "mid level", "senior", "staff", "principal"];

function pick<T>(items: readonly T[], random: () => number): T {
  return items[Math.floor(random() * items.length)] as T;
}

/** 3,000 short hiring-style texts, 6 to 25 words each, the same on every platform. */
export function corpus(count = 3000, seed = 20261118): string[] {
  const random = seededRandom(seed);
  const texts: string[] = [];
  for (let i = 0; i < count; i++) {
    const kind = i % 3;
    if (kind === 0) {
      texts.push(
        `${pick(LEVELS, random)} ${pick(ROLES, random)} with ${pick(SKILLS, random)}, ${pick(SKILLS, random)} and ${pick(SKILLS, random)}`,
      );
    } else if (kind === 1) {
      texts.push(
        `${pick(VERBS, random)} ${pick(THINGS, random)} using ${pick(SKILLS, random)} and ${pick(SKILLS, random)}, then ${pick(VERBS, random)} ${pick(THINGS, random)}`,
      );
    } else {
      texts.push(
        `Hiring a ${pick(LEVELS, random)} ${pick(ROLES, random)} to own ${pick(THINGS, random)}; must know ${pick(SKILLS, random)}`,
      );
    }
  }
  return texts;
}

/** A text far longer than 256 tokens, for the truncation check. */
export function longText(): string {
  const sentence =
    "Led a team of six engineers rebuilding the order pipeline in TypeScript and PostgreSQL. ";
  return sentence.repeat(30);
}
