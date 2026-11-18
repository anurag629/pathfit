// Template text for headlines, summaries, projects, companies and jobs. Deterministic and free;
// short enough to embed whole (MiniLM reads 256 tokens). The decoy summaries are written to sit
// near "ClickHouse analytics" in embedding space without having ClickHouse (P07.AC1).
import type { Rng } from "./random.ts";
import { type Seniority, TRACKS, type Track } from "./tracks.ts";

const THINGS: Record<Track, string[]> = {
  frontend: [
    "a design system",
    "a checkout flow",
    "an analytics dashboard UI",
    "a component library",
    "a customer portal",
    "an onboarding wizard",
    "a booking interface",
    "a content editor",
  ],
  backend: [
    "a payments API",
    "an order management service",
    "a notifications service",
    "a multi-tenant SaaS backend",
    "an inventory service",
    "a search API",
    "an authentication service",
    "a billing engine",
  ],
  fullstack: [
    "a marketplace web app",
    "an internal admin tool",
    "a scheduling app",
    "a CRM for small teams",
    "a learning platform",
    "a client portal",
    "a job board",
    "a subscription web app",
  ],
  data: [
    "an event pipeline",
    "a data warehouse model",
    "a reporting layer",
    "a feature store",
    "a change data capture pipeline",
    "a product analytics pipeline",
    "a data quality framework",
    "an ELT platform",
  ],
  mobile: [
    "a banking app",
    "a fitness tracker",
    "a delivery app",
    "a travel companion app",
    "an offline-first field app",
    "a chat app",
    "a ride booking app",
    "a habit tracker",
  ],
  devops: [
    "a Kubernetes platform",
    "a CI/CD pipeline",
    "an observability stack",
    "infrastructure as code for a cloud migration",
    "a disaster recovery setup",
    "an internal developer platform",
    "zero-downtime deploys",
    "a secrets management rollout",
  ],
  ml: [
    "a recommendation model",
    "a fraud detection model",
    "a document classification pipeline",
    "a forecasting model",
    "a retrieval-augmented assistant",
    "an image tagging service",
    "a churn prediction model",
    "a search ranking model",
  ],
};

const VERBS = [
  "Built",
  "Shipped",
  "Led",
  "Designed",
  "Rebuilt",
  "Scaled",
  "Maintained",
  "Launched",
];
const OUTCOMES = [
  "used by thousands of customers",
  "cutting costs by a third",
  "with a small team",
  "from zero to production",
  "that halved response times",
  "serving millions of requests a day",
  "that the whole company relies on",
  "in under six months",
];

const SENIORITY_WORD: Record<Seniority, string> = {
  junior: "Junior",
  mid: "",
  senior: "Senior",
  staff: "Staff",
  principal: "Principal",
};

export function headline(track: Track, seniority: Seniority, top: string[]): string {
  const title = `${SENIORITY_WORD[seniority]} ${TRACKS[track].label}`.trim();
  return `${title} · ${top.slice(0, 3).join(", ")}`;
}

export function summary(
  rng: Rng,
  track: Track,
  years: number,
  top: string[],
  industries: string[],
): string {
  const thing = rng.pick(THINGS[track]);
  const yearsText = yearsPhrase(years);
  const where =
    industries.length > 0 ? ` in ${industries.slice(0, 2).join(" and ").toLowerCase()}` : "";
  return `${yearsText} of ${TRACKS[track].label.toLowerCase()} work${where}. ${rng.pick(VERBS)} ${thing} with ${top.slice(0, 3).join(", ")}, ${rng.pick(OUTCOMES)}.`;
}

const DECOY_LINES = [
  "Built real-time analytics dashboards over billions of events on PostgreSQL",
  "Designed an analytical SQL layer with columnar-style rollup tables for fast aggregations",
  "Ran OLAP-style reporting queries for product analytics on large event tables",
  "Tuned analytical queries and materialized views for a high-volume metrics warehouse",
  "Owned the event analytics database behind the company's usage dashboards",
];

/** A summary that reads like analytical database work, for builders who only have PostgreSQL. */
export function decoySummary(rng: Rng, years: number, top: string[]): string {
  const skills = ["PostgreSQL", ...top.filter((s) => s !== "PostgreSQL")].slice(0, 3);
  return `${yearsPhrase(Math.max(1, years))} in data and analytics. ${rng.pick(DECOY_LINES)}, using ${skills.join(", ")}.`;
}

function yearsPhrase(years: number): string {
  if (years < 1) return "Less than a year";
  const n = Math.round(years);
  return n === 1 ? "1 year" : `${n} years`;
}

export function projectText(
  track: Track,
  kind: number,
  skills: string[],
): { title: string; description: string } {
  const things = THINGS[track];
  const thing = things[kind % things.length] as string;
  const title = thing.replace(/^(a|an) /, "").replace(/^\w/, (c) => c.toUpperCase());
  return {
    title,
    description: `${VERBS[kind % VERBS.length]} ${thing} using ${skills.join(", ")}.`,
  };
}

export const INDUSTRIES: { name: string; suffix: string[]; product: string[] }[] = [
  {
    name: "Fintech",
    suffix: ["Pay", "Ledger", "Capital"],
    product: ["payment infrastructure", "a business banking app", "lending software"],
  },
  {
    name: "Healthtech",
    suffix: ["Health", "Care", "Clinic"],
    product: ["patient scheduling software", "remote care tools", "clinical data tools"],
  },
  {
    name: "E-commerce",
    suffix: ["Commerce", "Shop", "Market"],
    product: ["an online marketplace", "checkout software", "a retail platform"],
  },
  {
    name: "Logistics",
    suffix: ["Logistics", "Freight", "Routes"],
    product: ["fleet tracking", "warehouse software", "delivery routing"],
  },
  {
    name: "Media",
    suffix: ["Media", "Studio", "Stream"],
    product: ["a streaming service", "a publishing platform", "video tools"],
  },
  {
    name: "Gaming",
    suffix: ["Games", "Play", "Arcade"],
    product: ["multiplayer games", "a game backend platform", "mobile games"],
  },
  {
    name: "Education",
    suffix: ["Learning", "Academy", "Campus"],
    product: ["an online learning platform", "classroom tools", "tutoring software"],
  },
  {
    name: "Travel",
    suffix: ["Travel", "Trips", "Stays"],
    product: ["booking software", "a travel planner", "hotel software"],
  },
  {
    name: "Energy",
    suffix: ["Energy", "Grid", "Power"],
    product: ["grid analytics", "home energy software", "EV charging software"],
  },
  {
    name: "Developer tools",
    suffix: ["Labs", "Dev", "Works"],
    product: ["developer tooling", "an API platform", "observability tools"],
  },
  {
    name: "Security",
    suffix: ["Security", "Shield", "Guard"],
    product: ["identity software", "threat detection", "security tooling"],
  },
  {
    name: "Marketing tech",
    suffix: ["Analytics", "Insights", "Signals"],
    product: ["product analytics", "a customer data platform", "campaign tools"],
  },
  {
    name: "Mobility",
    suffix: ["Mobility", "Ride", "Transit"],
    product: ["ride sharing", "transit apps", "micromobility software"],
  },
  {
    name: "AI",
    suffix: ["AI", "Intelligence", "Models"],
    product: ["AI assistants", "model serving", "document AI"],
  },
];

const NAME_HEADS = [
  "Quill",
  "Brigh",
  "Salt",
  "Ember",
  "Kest",
  "Lark",
  "Fern",
  "Tamar",
  "Ondo",
  "Vire",
  "Halc",
  "Myrr",
  "Torva",
  "Zell",
  "Penn",
  "Corv",
  "Sorr",
  "Iven",
  "Brae",
  "Nim",
  "Olv",
  "Pell",
  "Rund",
  "Skell",
  "Thal",
  "Wend",
];
const NAME_TAILS = [
  "fold",
  "wick",
  "line",
  "mere",
  "vale",
  "stone",
  "loft",
  "weave",
  "crest",
  "haven",
  "spire",
  "field",
  "gate",
  "ridge",
  "brook",
  "forge",
];

/** An invented company name: two made-up parts plus an industry word ("Quillfold Pay"). */
export function companyName(rng: Rng, industry: (typeof INDUSTRIES)[number]): string {
  return `${rng.pick(NAME_HEADS)}${rng.pick(NAME_TAILS)} ${rng.pick(industry.suffix)}`;
}

export function companySummary(
  name: string,
  industry: (typeof INDUSTRIES)[number],
  size: string,
  city: string,
  rng: Rng,
): string {
  return `${name} is a ${size}-person ${industry.name.toLowerCase()} company in ${city} building ${rng.pick(industry.product)}.`;
}

export function jobSummary(rng: Rng, track: Track, company: string, skills: string[]): string {
  const thing = rng.pick(THINGS[track]);
  return `${company} is hiring to build and run ${thing}. You'll work mostly with ${skills.slice(0, 4).join(", ")}.`;
}
