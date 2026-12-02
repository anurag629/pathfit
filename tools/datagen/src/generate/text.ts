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

/**
 * I-08: the industries a thing fits, for the things that don't fit every company. A classroom
 * tools company doesn't hire for a fitness tracker. Anything not listed here fits any industry.
 * "A job board" fits none: it stays a side project.
 */
const FITS: Record<string, string[]> = {
  "a checkout flow": [
    "E-commerce",
    "Fintech",
    "Travel",
    "Media",
    "Gaming",
    "Education",
    "Mobility",
  ],
  "a booking interface": ["Travel", "Healthtech", "Mobility", "Education", "Logistics"],
  "a content editor": ["Media", "Education", "Marketing tech", "E-commerce", "Developer tools"],
  "a payments API": ["Fintech", "E-commerce", "Travel", "Mobility", "Gaming"],
  "an order management service": ["E-commerce", "Logistics"],
  "an inventory service": ["E-commerce", "Logistics", "Travel"],
  "a search API": ["E-commerce", "Media", "Travel", "Education", "Developer tools", "AI"],
  "a billing engine": [
    "Fintech",
    "Developer tools",
    "Energy",
    "Media",
    "Marketing tech",
    "AI",
    "Security",
    "Healthtech",
  ],
  "a multi-tenant SaaS backend": [
    "Developer tools",
    "Security",
    "Marketing tech",
    "Healthtech",
    "Education",
    "Logistics",
    "AI",
    "Fintech",
    "Energy",
  ],
  "a marketplace web app": ["E-commerce", "Travel", "Mobility"],
  "a scheduling app": ["Healthtech", "Education", "Logistics", "Mobility"],
  "a CRM for small teams": ["Marketing tech", "Fintech"],
  "a learning platform": ["Education"],
  "a job board": [],
  "a subscription web app": ["Media", "Gaming", "Education", "Developer tools", "AI", "Healthtech"],
  "a banking app": ["Fintech"],
  "a fitness tracker": ["Healthtech"],
  "a delivery app": ["E-commerce", "Logistics"],
  "a travel companion app": ["Travel", "Mobility"],
  "an offline-first field app": ["Logistics", "Energy", "Healthtech"],
  "a chat app": ["Gaming", "Media", "Healthtech", "Education"],
  "a ride booking app": ["Mobility", "Travel"],
  "a habit tracker": ["Healthtech", "Education"],
  "a recommendation model": [
    "E-commerce",
    "Media",
    "Gaming",
    "Travel",
    "Education",
    "Marketing tech",
  ],
  "a fraud detection model": ["Fintech", "E-commerce", "Security", "Travel", "Gaming"],
  "a forecasting model": ["Logistics", "Energy", "E-commerce", "Fintech", "Mobility", "Travel"],
  "an image tagging service": ["Media", "E-commerce", "AI", "Security"],
  "a search ranking model": ["E-commerce", "Travel", "Media", "Education", "AI", "Developer tools"],
};

/** For a mobile team at a company none of the mobile things fit. */
const MOBILE_ANY = ["a customer mobile app", "a mobile companion app"];

/**
 * Things nobody built before a year (round 2 of QA, D-064). A role or project that ended earlier
 * draws from the rest of its track's list.
 */
const SINCE: Record<string, number> = { "a retrieval-augmented assistant": 2022 };

/** The things still possible for work that ended in `until` (undefined: work still going). */
function inTime(things: string[], until?: number): string[] {
  if (until === undefined) return things;
  const fit = things.filter((t) => (SINCE[t] ?? 0) <= until);
  return fit.length > 0 ? fit : things;
}

/** The things a team in this track could build at a company in this industry. */
export function thingsFor(track: Track, industry: string): string[] {
  const fit = THINGS[track].filter((t) => FITS[t]?.includes(industry) ?? true);
  return fit.length > 0 ? fit : track === "mobile" ? MOBILE_ANY : THINGS[track];
}

const VERBS = ["Built", "Shipped", "Designed", "Rebuilt", "Scaled", "Launched"];
/** Each reads after a noun or a clause: "a payments API, shipped in under six months". */
const OUTCOMES = [
  "used by thousands of customers",
  "which cut infrastructure costs by a third",
  "built with a team of four",
  "taken from the first commit to production",
  "which halved response times",
  "serving millions of requests a day",
  "which the whole company relies on",
  "shipped in under six months",
  "replacing a fragile legacy system",
  "moved over with zero downtime",
];

const SENIORITY_WORD: Record<Seniority, string> = {
  junior: "Junior",
  mid: "",
  senior: "Senior",
  staff: "Staff",
  principal: "Principal",
};

/** "A", "A and B", "A, B and C". */
export function list(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

/** "a" or "an" for the word that follows (by its first letter, which is enough for our text). */
export function article(word: string): string {
  return /^[aeiou]/i.test(word) ? "an" : "a";
}

/** Industry names read in lower case, except acronyms ("AI"). */
export function industryWord(name: string): string {
  return name === name.toUpperCase() ? name : name.toLowerCase();
}

const label = (track: Track) => TRACKS[track].label;
/** "6 years of data engineering work", not "of data engineer work" (round 2 of QA). */
const WORK: Record<Track, string> = {
  frontend: "frontend",
  backend: "backend",
  fullstack: "full-stack",
  data: "data engineering",
  mobile: "mobile",
  devops: "DevOps",
  ml: "machine learning",
};
const lower = (track: Track) => label(track).toLowerCase().replace("devops", "DevOps");
const noArticle = (thing: string) => thing.replace(/^(a|an) /, "");

export function headline(track: Track, seniority: Seniority, top: string[]): string {
  const title = `${SENIORITY_WORD[seniority]} ${label(track)}`.trim();
  return `${title} · ${top.slice(0, 3).join(", ")}`;
}

/** Something a builder worked on in one of their roles, and the industry of that company. */
export interface Work {
  thing: string;
  industry: string;
  current: boolean;
}

/**
 * A builder's summary. What it says they built is one of the things their own roles worked on
 * (I-09), and "lately" is their current role's.
 */
export function summary(
  rng: Rng,
  track: Track,
  years: number,
  top: string[],
  industries: string[],
  work: Work[],
): string {
  const done = rng.pick(work);
  const now = work.find((w) => w.current) ?? (work.at(-1) as Work);
  const thing = done.thing;
  const span = yearsPhrase(years);
  const inds = list(industries.slice(0, 2).map(industryWord));
  const where = inds ? ` in ${inds}` : "";
  const skills = list(top.slice(0, 3));
  const outcome = rng.pick(OUTCOMES);
  switch (rng.int(0, 3)) {
    case 0:
      return `${span} of ${WORK[track]} work${where}. ${rng.pick(VERBS)} ${thing} with ${skills}, ${outcome}.`;
    case 1:
      return `I'm a ${lower(track)} with ${span.toLowerCase()} of experience${where}. Lately I've been working on ${now.thing} with ${skills}.`;
    case 2:
      return `${label(track)} focused on ${list(top.slice(0, 2))}. ${rng.pick(VERBS)} ${thing}${done.industry ? ` for ${article(industryWord(done.industry))} ${industryWord(done.industry)} company` : ""}, ${outcome}.`;
    default:
      return `I've spent ${span.toLowerCase()} building software${inds ? ` for ${inds}` : ""}, mostly with ${skills}. The work I'm proudest of: ${thing}, ${outcome}.`;
  }
}

const DECOY_LINES = [
  "Built real-time analytics dashboards over billions of events",
  "Designed an analytical SQL layer with columnar-style rollup tables for fast aggregations",
  "Ran OLAP-style reporting queries for product analytics on large event tables",
  "Tuned analytical queries and materialized views for a high-volume metrics warehouse",
  "Owned the event analytics database behind the company's usage dashboards",
  "Scaled an analytics database for sub-second aggregations over product events",
  "Built the reporting backend for customer-facing analytics, from ingestion to fast dashboards",
];

/** A summary that reads like analytical database work, for builders who only have PostgreSQL. */
export function decoySummary(rng: Rng, years: number, top: string[]): string {
  const skills = list(["PostgreSQL", ...top.filter((s) => s !== "PostgreSQL")].slice(0, 3));
  const span = yearsPhrase(Math.max(1, years));
  return rng.chance(0.5)
    ? `${span} in data and analytics. ${rng.pick(DECOY_LINES)}, using ${skills}.`
    : `Analytics engineer with ${span.toLowerCase()} of experience. ${rng.pick(DECOY_LINES)}. Day to day I work with ${skills}.`;
}

function yearsPhrase(years: number): string {
  if (years < 1) return "Less than a year";
  const n = Math.round(years);
  return n === 1 ? "1 year" : `${n} years`;
}

const ROLE_VERB: Record<string, [ongoing: string, done: string]> = {
  author: ["Building", "Built"],
  lead: ["Leading the work on", "Led the work on"],
  maintainer: ["Maintains", "Maintained"],
  contributor: ["Contributes to", "Contributed to"],
};

/**
 * A project's title and description. `kind` picks the thing built and the sentence shape; the
 * caller passes only the skills worth naming (no Git or practices).
 */
export function projectText(
  track: Track,
  kind: number,
  role: string,
  ongoing: boolean,
  skills: string[],
  until?: number,
): { title: string; description: string } {
  const things = inTime(THINGS[track], until);
  const thing = things[kind % things.length] as string;
  const title = noArticle(thing).replace(/^\w/, (c) => c.toUpperCase());
  const verbs = ROLE_VERB[role] ?? ROLE_VERB.author;
  const verb = (verbs as [string, string])[ongoing ? 0 : 1];
  const outcome = OUTCOMES[Math.floor(kind / things.length) % OUTCOMES.length] as string;
  const named = list(skills);
  if (!named) return { title, description: `${verb} ${thing}, ${outcome}.` };
  switch (Math.floor(kind / 7) % 3) {
    case 0:
      return { title, description: `${verb} ${thing} using ${named}.` };
    case 1:
      return { title, description: `${verb} ${thing} on ${named}, ${outcome}.` };
    default:
      return { title, description: `${verb} ${thing}, ${outcome}. Stack: ${skills.join(", ")}.` };
  }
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

const SIZE_WORDS: Record<string, string[]> = {
  "11-50": ["a small", "an early-stage", "a 30-person"],
  "51-200": ["a mid-sized", "a 120-person", "a fast-growing"],
  "201-1000": ["a growing", "a 400-person", "a well-funded"],
  "1000+": ["a large", "a well-established", "an international"],
};

export function companySummary(
  name: string,
  industry: (typeof INDUSTRIES)[number],
  size: string,
  city: string,
  rng: Rng,
): string {
  const kind = `${rng.pick(SIZE_WORDS[size] ?? ["a"])} ${industryWord(industry.name)} company`;
  const product = rng.pick(industry.product);
  switch (rng.int(0, 2)) {
    case 0:
      return `${name} is ${kind} in ${city} building ${product}.`;
    case 1:
      return `${name} builds ${product}. It's ${kind} based in ${city}.`;
    default:
      return `Based in ${city}, ${name} is ${kind} working on ${product}.`;
  }
}

export interface JobText {
  company: string;
  /** The company's industry: what the team builds has to fit it (I-08). */
  industry: string;
  title: string;
  must: string[];
  extra: string[];
  remote: "remote" | "hybrid" | "onsite";
  city: string;
  overlap: number;
}

/** The post's summary, and the thing it says the team builds (the post body names the same one). */
export function jobSummary(rng: Rng, track: Track, job: JobText): { text: string; thing: string } {
  const thing = rng.pick(thingsFor(track, job.industry));
  const opener = [
    `${job.company} is hiring to build and run ${thing}.`,
    `Join ${job.company} to work on ${thing}.`,
    `${job.company} needs a ${job.title.toLowerCase().replace("devops", "DevOps")} for its ${noArticle(thing)}.`,
  ][rng.int(0, 2)];
  const need = ` You'll need ${list(job.must)}.`;
  const plus =
    job.extra.length === 0
      ? ""
      : ` ${list(job.extra)} ${job.extra.length === 1 ? "is" : "are"} a plus.`;
  const where =
    job.remote === "remote"
      ? ` Remote, with at least ${job.overlap} hours of overlap with ${job.city} working hours.`
      : job.remote === "hybrid"
        ? ` Hybrid, from our ${job.city} office.`
        : ` On site in ${job.city}.`;
  return { text: `${opener}${need}${plus}${where}`, thing };
}

/**
 * A thing someone in this track builds, for a role description (drawn by kind, not at random),
 * one that fits the company's industry when there is one.
 */
export function thingFor(track: Track, kind: number, industry?: string, until?: number): string {
  const things = inTime(industry ? thingsFor(track, industry) : THINGS[track], until);
  return things[kind % things.length] as string;
}
