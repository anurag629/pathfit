// P12.T05: job post bodies and role descriptions that read like real ones, adapted from the role
// texts of the CC0 Job Description Dataset (data/sources/job-roles.json, D-056). The dataset
// describes a role in the third person ("A Backend Developer is tasked with..."), so its
// sentences are turned to the second person for a post, and its bullets to the past tense for a
// role someone held. A sentence or bullet that names a technology outside the stack it describes
// is dropped, so a Go post never asks for "Java, Python, or Node.js".
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { SkillMatcher, skillKey } from "@pathfit/core";
import type { Ontology } from "../ontology.ts";
import { SOURCES } from "../paths.ts";
import type { Rng } from "./random.ts";
import { list } from "./text.ts";
import type { Seniority, Track } from "./tracks.ts";

export interface JobRole {
  role: string;
  title: string;
  track: Track;
  description: string;
  responsibilities: string[];
  skills_text: string;
  skills: string[];
  unmatched: string[];
}

export interface Employer {
  name: string;
  sector: string;
  industry: string;
}

export interface JobRolesFile {
  source: string;
  roles: JobRole[];
  benefits: string[][];
  employers: Employer[];
}

export function loadJobRoles(path = join(SOURCES, "job-roles.json")): JobRolesFile {
  return JSON.parse(readFileSync(path, "utf8")) as JobRolesFile;
}

/** One matcher over the ontology's names and aliases, the same one the server reads posts with. */
export function ontologyMatcher(o: Ontology): SkillMatcher {
  return new SkillMatcher(o.skills.map((s) => ({ key: s.key, name: s.name, names: s.aliases })));
}

/** The skill keys a stack covers, with everything its skills imply (PostgreSQL brings SQL). */
export function stackKeys(o: Ontology, names: Iterable<string>): Set<string> {
  const out = new Set<string>();
  for (const name of names) {
    out.add(skillKey(name));
    for (const implied of o.impliedBy(name)) out.add(skillKey(implied));
  }
  return out;
}

/** Whether the text names a technology the stack doesn't have. */
export function offStack(text: string, keys: Set<string>, matcher: SkillMatcher): boolean {
  return matcher.find(text).some((m) => !keys.has(m.key));
}

// ---------- the dataset's role text in the second person ----------

/** Third-person verbs in the dataset's descriptions, to their base form. */
const VERB_BASE: Record<string, string> = {
  builds: "build",
  combines: "combine",
  creates: "create",
  designs: "design",
  develops: "develop",
  focuses: "focus",
  implements: "implement",
  maintains: "maintain",
  manages: "manage",
  specializes: "specialize",
  works: "work",
};

function fixTypos(text: string): string {
  return text
    .replace(/\bcompanys\b/g, "company's")
    .replace(/\borganizations IT\b/g, "organization's IT");
}

/** "creates and maintains APIs" to "create and maintain APIs". */
function baseVerbs(rest: string): string {
  const m = rest.match(/^[a-z]+(?:(?:, and | and |, )[a-z]+)*/);
  if (!m) return rest;
  const group = m[0].replace(/[a-z]+/g, (w) => VERB_BASE[w] ?? w);
  return group + rest.slice(m[0].length);
}

/**
 * One sentence of a dataset description in the second person, or null when its shape isn't one
 * the dataset uses. `role` is the dataset's role name; `title` is the post's own title.
 */
export function secondPerson(sentence: string, role: string, title: string): string | null {
  const s = fixTypos(sentence.trim());
  const article = /^[aeiou]/i.test(title) ? "an" : "a";
  const asA = s.match(/^As an? [^,]+, you will (.*)$/);
  if (asA) return `As ${article} ${title.toLowerCase()}, you'll ${asA[1]}`;
  if (/^You will /.test(s)) return s.replace(/^You will /, "You'll ");
  if (/^Your role /.test(s)) return s;
  let rest: string | undefined;
  for (const prefix of [`A ${role} `, `An ${role} `]) {
    if (s.startsWith(prefix)) {
      rest = s.slice(prefix.length);
      const be = rest.match(/^is (tasked with|responsible for) (.*)$/);
      if (be) return `You'll be ${be[1]} ${be[2]}`;
      return `You'll ${baseVerbs(rest)}`;
    }
  }
  for (const prefix of [`${role}s `, "They "]) {
    if (s.startsWith(prefix)) {
      rest = s.slice(prefix.length);
      if (rest.startsWith("are ")) return `You're ${rest.slice(4)}`;
      if (rest.startsWith("can ")) return `You can ${rest.slice(4)}`;
      return `You'll ${rest}`.replace(/\btheir expertise\b/, "your expertise");
    }
  }
  // An imperative ("Manage and maintain an organization's IT infrastructure.")
  if (/^[A-Z][a-z]+ and [a-z]+ /.test(s) || /^(Manage|Design|Build|Develop) /.test(s)) {
    return `You'll ${s.charAt(0).toLowerCase()}${s.slice(1)}`;
  }
  return null;
}

export function sentences(text: string): string[] {
  return text
    .split(/(?<=\.)\s+(?=[A-Z])/)
    .map((s) => s.trim())
    .filter(Boolean);
}

// ---------- the dataset's bullets in the past tense ----------

const PAST: Record<string, string> = {
  administer: "administered",
  apply: "applied",
  architect: "architected",
  automate: "automated",
  backup: "backed up",
  build: "built",
  clean: "cleaned",
  code: "coded",
  collaborate: "collaborated",
  conduct: "conducted",
  configure: "configured",
  create: "created",
  debug: "debugged",
  deploy: "deployed",
  design: "designed",
  develop: "developed",
  document: "documented",
  ensure: "ensured",
  evaluate: "evaluated",
  extract: "extracted",
  focus: "focused",
  implement: "implemented",
  install: "installed",
  integrate: "integrated",
  load: "loaded",
  maintain: "maintained",
  manage: "managed",
  monitor: "monitored",
  optimize: "optimized",
  perform: "performed",
  preprocess: "preprocessed",
  provide: "provided",
  resolve: "resolved",
  restore: "restored",
  streamline: "streamlined",
  test: "tested",
  transform: "transformed",
  troubleshoot: "troubleshot",
  work: "worked",
  write: "wrote",
};

/** Verbs that open a second clause later in a bullet ("...issues and optimize queries"). */
const LATER: Record<string, string> = {
  "fine-tune": "fine-tuned",
  integrate: "integrated",
  iterate: "iterated",
  optimize: "optimized",
};

/** "Design, build, and maintain pipelines." to "Designed, built, and maintained pipelines." */
export function pastTense(bullet: string): string | null {
  const m = bullet.match(/^[A-Z][a-z]+(?:(?:, and | and |, )[a-z]+)*/);
  if (!m) return null;
  const words = m[0].toLowerCase().split(/, and | and |, /);
  if (!words.every((w) => w in PAST)) return null;
  const past = m[0].replace(/[A-Za-z]+/g, (w) => PAST[w.toLowerCase()] ?? w);
  const rest = bullet
    .slice(m[0].length)
    .replace(/ and ([a-z-]+) /g, (all, w: string) => (LATER[w] ? ` and ${LATER[w]} ` : all));
  return past.charAt(0).toUpperCase() + past.slice(1) + rest;
}

/** "optimize" to "optimizes", "deploy" to "deploys", "fix" to "fixes", "apply" to "applies". */
function thirdPerson(verb: string): string {
  if (verb === "backup") return "backs up";
  if (/[^aeiou]y$/.test(verb)) return `${verb.slice(0, -1)}ies`;
  if (/(s|sh|ch|x|z|o)$/.test(verb)) return `${verb}es`;
  return `${verb}s`;
}

/**
 * "Design, build, and maintain pipelines." to "Designs, builds, and maintains pipelines.": how a
 * current role reads on a profile, rather than as a line from a job ad.
 */
export function presentTense(bullet: string): string | null {
  const m = bullet.match(/^[A-Z][a-z]+(?:(?:, and | and |, )[a-z]+)*/);
  if (!m) return null;
  const words = m[0].toLowerCase().split(/, and | and |, /);
  if (!words.every((w) => w in PAST)) return null;
  const present = m[0].replace(/[A-Za-z]+/g, (w) =>
    w.toLowerCase() === "and" ? w : thirdPerson(w.toLowerCase()),
  );
  const rest = bullet
    .slice(m[0].length)
    .replace(/ and ([a-z-]+) /g, (all, w: string) => (LATER[w] ? ` and ${thirdPerson(w)} ` : all));
  return present.charAt(0).toUpperCase() + present.slice(1) + rest;
}

// ---------- which dataset role a post or a career follows ----------

/** Roles that only fit later in a career; earlier roles keep the track's own title. */
const SENIOR_ONLY = /Architect/;
/** Narrow roles: fine for some people, not the usual title. */
const NICHE = /Accessibility|UI\/UX|NoSQL|Server Developer|Administrator|Architect|API Developer/;
/** Each track's usual role, for role descriptions when a builder keeps the track's titles. */
export const DEFAULT_ROLE: Record<Track, string> = {
  frontend: "Frontend Developer",
  backend: "Backend Developer",
  fullstack: "Full-Stack Developer",
  data: "Data Engineer",
  mobile: "Mobile App Developer",
  devops: "DevOps Engineer",
  ml: "Machine Learning Engineer",
};

/**
 * The track's roles that fit a stack: every language a role names is in the stack (no "Java
 * Backend Developer" for a Go engineer), weighted towards the usual titles.
 */
export function rolesFor(
  o: Ontology,
  roles: JobRole[],
  track: Track,
  keys: Set<string>,
): { role: JobRole; weight: number }[] {
  return roles
    .filter((r) => r.track === track)
    .filter((r) => r.skills.every((k) => o.resolve(k)?.category !== "Language" || keys.has(k)))
    .filter((r) => !/NoSQL/.test(r.role) || r.skills.some((k) => keys.has(k)))
    .map((r) => ({
      role: r,
      weight: (NICHE.test(r.role) ? 1 : 3) + r.skills.filter((k) => keys.has(k)).length,
    }));
}

const SENIORITY_WORD: Record<Seniority, string> = {
  junior: "Junior ",
  mid: "",
  senior: "Senior ",
  staff: "Staff ",
  principal: "Principal ",
};

/** A role's title on a ladder from the dataset, or null to keep the track's own title. */
export function ladderTitle(family: JobRole, seniority: Seniority): string | null {
  if (SENIOR_ONLY.test(family.role) && (seniority === "junior" || seniority === "mid")) return null;
  return `${SENIORITY_WORD[seniority]}${family.role}`;
}

// ---------- the parts of a post ----------

/** Our own bullets per track, so posts from the same dataset role don't all read alike. */
const TRACK_BULLETS: Record<Track, string[]> = {
  frontend: [
    "Work with design on new screens, from the first sketch to the release.",
    "Keep the UI fast and accessible in every browser we support.",
    "Write tests for the flows customers depend on.",
    "Review pull requests and help keep the component library tidy.",
  ],
  backend: [
    "Review designs and pull requests with the rest of the team.",
    "Share the on-call rotation for the services you own.",
    "Keep the services observable, with dashboards and alerts people act on.",
    "Plan schema changes and migrations so releases don't need downtime.",
  ],
  fullstack: [
    "Ship features end to end, from the database to the screen.",
    "Work with product and design on what to build next.",
    "Keep the app fast, tested and easy to change.",
    "Review pull requests and pair with other engineers.",
  ],
  data: [
    "Keep pipelines observable, with alerts on freshness and volume.",
    "Work with analysts on the models they report from.",
    "Write tests for the transformations the business relies on.",
    "Document the tables and pipelines you own.",
  ],
  mobile: [
    "Release to the app stores on a regular schedule.",
    "Keep the app fast and stable on older devices.",
    "Work with design on new screens and flows.",
    "Track crashes and fix the ones that matter most.",
  ],
  devops: [
    "Keep deploys automated, repeatable and easy to roll back.",
    "Share the on-call rotation and run the incident reviews.",
    "Keep cloud costs visible and under control.",
    "Help product teams ship without waiting on infrastructure.",
  ],
  ml: [
    "Take models from a notebook to production and keep them there.",
    "Track model quality after release and retrain when it drifts.",
    "Work with product teams on what a model should and shouldn't do.",
    "Keep training data versioned and reproducible.",
  ],
};

export interface PostInput {
  track: Track;
  title: string;
  company: string;
  /** What the post's summary says the team builds ("a payments API"). */
  thing: string;
  must: string[];
  /** Every skill the post's stack has, for the off-stack check. */
  stack: string[];
  remote: "remote" | "hybrid" | "onsite";
  engagement: "full-time" | "contract" | "part-time";
  /** A part-time week's hours (I-08). */
  hours: number;
  city: string;
  overlap: number;
  /** The last day a seeded post can carry (YYYY-MM-DD). */
  anchor: string;
}

export interface Post {
  description: string;
  responsibilities: string[];
  benefits: string[];
  posted_at: string;
}

/** A YYYY-MM-DD date `days` before `anchor`. */
export function daysBefore(anchor: string, days: number): string {
  const d = new Date(`${anchor}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() - days);
  return d.toISOString().slice(0, 10);
}

export function jobPost(
  rng: Rng,
  o: Ontology,
  matcher: SkillMatcher,
  file: JobRolesFile,
  job: PostInput,
): Post {
  const keys = stackKeys(o, job.stack);
  const candidates = rolesFor(o, file.roles, job.track, keys);
  const role = candidates.length
    ? rng.weighted(candidates, (c) => c.weight).role
    : (file.roles.find((r) => r.role === DEFAULT_ROLE[job.track]) as JobRole);
  const lowerTitle = job.title.toLowerCase().replace("devops", "DevOps");
  const article = /^[aeiou]/i.test(lowerTitle) ? "an" : "a";

  const fromRole = sentences(role.description)
    .map((s) => secondPerson(s, role.role, job.title))
    .filter((s): s is string => s !== null && !offStack(s, keys, matcher))
    // The post already opens with "As a ..." (I-08).
    .filter((s) => !/^As an? /.test(s))
    .slice(0, 2);
  const where =
    job.remote === "remote"
      ? `The team is remote, with at least ${job.overlap} hours of overlap with ${job.city} working hours.`
      : job.remote === "hybrid"
        ? `The team works from the ${job.city} office two or three days a week.`
        : `The team works together in the ${job.city} office.`;
  const terms =
    job.engagement === "contract"
      ? " This is a contract role."
      : job.engagement === "part-time"
        ? ` This is a part-time role, about ${job.hours} hours a week.`
        : "";
  const description = [
    `As ${article} ${lowerTitle} at ${job.company}, you'll work on ${job.thing}.`,
    ...fromRole,
    `${where}${terms}`,
  ].join(" ");

  const own = `Build and run ${job.thing} with ${list(job.must)}.`;
  const dataset = role.responsibilities.filter((b) => !offStack(b, keys, matcher));
  const extra = rng.sampleWeighted(TRACK_BULLETS[job.track], rng.int(1, 2), () => 1);
  const responsibilities = [own, ...dataset.slice(0, 3), ...extra].slice(0, 6);

  const bundle = rng.pick(file.benefits);
  return {
    description,
    responsibilities,
    benefits: [...bundle],
    posted_at: daysBefore(job.anchor, rng.int(0, 45)),
  };
}

/**
 * What someone does or did in a role: one bullet from the dataset role (present tense while the
 * role goes on, past tense once it ended)
 * and one sentence of our own about the thing they worked on, or null when nothing fits.
 */
export function roleDescription(
  rng: Rng,
  matcher: SkillMatcher,
  family: JobRole,
  keys: Set<string>,
  ongoing: boolean,
  thing: string,
  skills: string[],
): string | null {
  const bullets = family.responsibilities
    .filter((b) => !offStack(b, keys, matcher))
    .map((b) => (ongoing ? presentTense(b) : pastTense(b)))
    .filter((b): b is string => b !== null);
  const parts: string[] = [];
  if (bullets.length > 0) parts.push(rng.pick(bullets));
  if (skills.length > 0) {
    parts.push(
      ongoing
        ? `Working on ${thing} with ${list(skills)}.`
        : `Worked on ${thing} with ${list(skills)}.`,
    );
  }
  return parts.length > 0 ? parts.join(" ") : null;
}
