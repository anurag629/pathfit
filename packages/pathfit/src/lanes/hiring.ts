// P06.T06 to T08: the hiring lane. One draft brief per session collects the role's requirements
// once (D-041): update_brief edits it, search_candidates ranks builders with it and stores the
// run, explain_candidate shows one result's paths, and propose_job posts the job from the same
// brief after the user confirms.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { defineLane, defineTool, type Lane, type Tool } from "@pathfit/loom";
import type { Store } from "@pathfit/relate-kit";
import { z } from "zod";
import {
  type Brief,
  type BriefInput,
  BriefInputSchema,
  type BriefProblem,
  briefFromJob,
  DEAL_BREAKERS,
  findCity,
  REMOTE,
  RequirementInputSchema,
  resolveBrief,
  type Seniority,
} from "../match/brief.ts";
import { loadJobParser, type ParsedJob } from "../match/parse-job.ts";
import { numOrNull, Q, str, strings, strOrNull } from "../match/queries.ts";
import { type Embed, explain, search } from "../match/search.ts";
import type { MatchResult, RequirementMatch } from "../match/types.ts";
import { seniorityFor } from "../profile/claims.ts";
import { skillKey } from "../schema.ts";
import { currentMonth } from "./profile-changes.ts";
import { LQ } from "./queries.ts";

const PROMPT = readFileSync(join(import.meta.dirname, "prompts", "hiring.md"), "utf8");

export const COMPANY_SIZES = ["11-50", "51-200", "201-1000", "1000+"] as const;

export interface HiringDeps {
  embed?: Embed;
  month?: () => string;
  /** Today as YYYY-MM-DD, for a new post's date; the clock when not given. */
  today?: () => string;
}

// The brief ------------------------------------------------------------------------------------

/** A resolved brief back to the names a person or model would type, for storing and editing. */
export function briefInputOf(brief: Brief): BriefInput {
  return {
    ...(brief.title ? { title: brief.title } : {}),
    ...(brief.summary ? { summary: brief.summary } : {}),
    requirements: brief.requirements.map((r) => ({
      skill: r.name,
      weight: r.weight,
      must: r.must,
      minLevel: r.minLevel,
    })),
    ...(brief.experience ? { experience: brief.experience } : {}),
    ...(brief.domains.length ? { domains: brief.domains } : {}),
    remote: brief.remote,
    ...(brief.location
      ? {
          location: {
            city: `${brief.location.city}, ${brief.location.country}`,
            ...(brief.location.radiusKm > 0 ? { radiusKm: brief.location.radiusKm } : {}),
          },
        }
      : {}),
    ...(brief.timezone
      ? {
          timezone: {
            tz: brief.timezone.tz,
            window: [brief.timezone.window[0], brief.timezone.window[1]],
            minOverlapHours: brief.timezone.minOverlapHours,
          },
        }
      : {}),
    ...(brief.engagement ? { engagement: brief.engagement } : {}),
    ...(brief.rate ? { rate: brief.rate } : {}),
    dealBreakers: brief.dealBreakers,
  };
}

/** One of the company's own posted jobs as brief input, or undefined if it isn't theirs. */
export async function ownedJobInput(
  store: Store,
  company: string,
  job: string,
): Promise<BriefInput | undefined> {
  const owned = await store.read(
    "MATCH (:Company {id: $company})-[:POSTED]->(j:Job {id: $job}) RETURN count(j) AS n",
    { company, job },
  );
  if (Number(owned.rows[0]?.n ?? 0) === 0) return undefined;
  const brief = await briefFromJob(store, job);
  return brief ? briefInputOf(brief) : undefined;
}

/** Stores a session's draft brief, linked to the job it started from when there is one. */
export async function saveBrief(
  store: Store,
  brief: { session: string; company: string | null; input: BriefInput; src: string; job?: string },
): Promise<void> {
  await store.write((tx) =>
    tx.run(
      `MERGE (b:Brief {id: $id})
       SET b.session = $id, b.company = $company, b.input_json = $json, b.src = $src,
         b.updated_at = $at
       WITH b
       OPTIONAL MATCH (j:Job {id: $job})
       FOREACH (_ IN CASE WHEN j IS NULL THEN [] ELSE [1] END |
         MERGE (b)-[f:FOR_JOB]->(j) ON CREATE SET f.src = $src)`,
      {
        id: brief.session,
        company: brief.company,
        json: JSON.stringify(brief.input),
        src: brief.src,
        at: new Date().toISOString(),
        job: brief.job ?? null,
      },
    ),
  );
}

/**
 * A hiring session that starts from a posted job (P12): the brief is the job's before the first
 * turn, so the panel shows the role and the first search uses it. `src` is "start:<session>".
 */
export async function seedBriefFromJob(
  store: Store,
  session: { id: string; company: string },
  job: string,
): Promise<boolean> {
  const input = await ownedJobInput(store, session.company, job);
  if (!input) return false;
  await saveBrief(store, {
    session: session.id,
    company: session.company,
    input,
    src: `start:${session.id}`,
    job,
  });
  return true;
}

interface StoredBrief {
  input: BriefInput | undefined;
  jobs: string[];
  run: { id: string; total: number; at: string; top: CompactResult[] } | null;
}

async function readBrief(store: Store, session: string): Promise<StoredBrief> {
  const row = (await store.run(LQ.brief, { id: session })).rows[0];
  const json = strOrNull(row?.input_json);
  const run = row?.run as Record<string, unknown> | null | undefined;
  return {
    input: json ? (JSON.parse(json) as BriefInput) : undefined,
    jobs: strings(row?.jobs),
    run: run
      ? {
          id: str(run.id),
          total: numOrNull(run.total) ?? 0,
          at: str(run.at),
          top: JSON.parse(str(run.top_json) || "[]") as CompactResult[],
        }
      : null,
  };
}

/**
 * The brief a hiring session holds, resolved like the brief card, or null before there is one
 * (P12): a chat started from a posted job holds its brief before any update_brief call.
 */
export async function sessionBrief(
  store: Store,
  session: string,
): Promise<{ brief: Omit<Brief, "vector">; problems: BriefProblem[] } | null> {
  const { input } = await readBrief(store, session);
  if (!input) return null;
  const { brief, problems } = await resolveBrief(store, input);
  const { vector: _, ...rest } = brief;
  return { brief: rest, problems };
}

const levelWord = (level: number) => (level > 1 ? ` level ${level}+` : "");

/** The brief in a few plain lines, for the model and the card. */
export function describeBrief(brief: Brief): string {
  const musts = brief.requirements.filter((r) => r.must);
  const nice = brief.requirements.filter((r) => !r.must);
  const parts = [
    brief.title ? `Role: ${brief.title}.` : "",
    musts.length
      ? `Must have: ${musts.map((r) => `${r.name}${levelWord(r.minLevel)}`).join(", ")}.`
      : "No must-haves yet.",
    nice.length
      ? `Nice to have: ${nice.map((r) => `${r.name} (weight ${r.weight})`).join(", ")}.`
      : "",
    brief.experience
      ? `Experience: ${brief.experience.min}${brief.experience.max !== undefined ? ` to ${brief.experience.max}` : "+"} years.`
      : "",
    brief.domains.length ? `Industries: ${brief.domains.join(", ")}.` : "",
    `Work: ${brief.remote}${brief.location ? ` from ${brief.location.city}, ${brief.location.country}` : ""}${brief.engagement ? `, ${brief.engagement}` : ""}.`,
    brief.timezone
      ? `Overlap: ${brief.timezone.minOverlapHours} h with ${brief.timezone.window[0]}:00 to ${brief.timezone.window[1]}:00 ${brief.timezone.tz}.`
      : "",
    brief.rate
      ? `Budget: up to ${brief.rate.max} ${brief.rate.currency ?? "USD"} a${brief.rate.unit === "hour" ? "n hour" : " year"}.`
      : "",
    brief.dealBreakers.length ? `Deal-breakers: ${brief.dealBreakers.join(", ")}.` : "",
  ];
  return parts.filter(Boolean).join(" ");
}

// Results, compact for cards and the model ---------------------------------------------------------

export interface CompactResult {
  rank: number;
  builder: { id: string; name: string; headline: string; city: string; country: string };
  score: number;
  label: string;
  must: { name: string; tier: string; via: string | null }[];
  flags: string[];
  nearMisses: string[];
}

export function compact(r: MatchResult): CompactResult {
  return {
    rank: r.rank,
    builder: {
      id: r.builder.id,
      name: r.builder.name,
      headline: r.builder.headline,
      city: r.builder.city,
      country: r.builder.country,
    },
    score: r.score,
    label: r.label,
    must: r.requirements
      .filter((q) => q.must)
      .map((q) => ({
        name: q.name,
        tier: q.tier,
        via: q.via && q.via.key !== q.key ? q.via.name : null,
      })),
    flags: r.flags.map((f) => f.text),
    nearMisses: r.nearMisses.filter((n) => n.must).map((n) => n.text),
  };
}

const tierText = (m: { tier: string; via: string | null }) =>
  m.tier === "direct"
    ? "has it"
    : m.tier === "missing"
      ? "missing"
      : `${m.tier.replace("_", " ")} through ${m.via}`;

export function resultLine(r: CompactResult): string {
  const must = r.must.map((m) => `${m.name}: ${tierText(m)}`).join("; ");
  const extra = [...r.nearMisses, ...r.flags].join(" ");
  return `${r.rank}. ${r.builder.name} (${r.builder.id}), ${r.builder.city}: ${r.label}, ${r.score}. ${must}.${extra ? ` ${extra}` : ""}`;
}

function requirementText(q: RequirementMatch): string {
  const head = `${q.name} (${q.must ? "must" : `nice, weight ${q.weight}`}${q.minLevel > 1 ? `, level ${q.minLevel}+` : ""})`;
  if (q.tier === "missing") return `${head}: missing.`;
  const claim = q.claim
    ? `level ${q.claim.level}, ${q.claim.years} y, last used ${q.claim.lastUsed}, ${q.claim.src.startsWith("exec:") ? `from their chat (${q.claim.src})` : "seed data"}`
    : "";
  const via =
    q.via && q.via.key !== q.key ? ` through ${q.via.name} (${q.tier.replace("_", " ")})` : "";
  const evidence = q.evidence.length
    ? ` Evidence: ${q.evidence.map((e) => `${e.kind} "${e.title}" ${e.from} to ${e.to ?? "now"}${e.src.startsWith("exec:") ? " (from chat)" : ""}`).join("; ")}.`
    : "";
  return `${head}:${via} ${claim}.${q.note ? ` ${q.note}` : ""}${evidence}`;
}

/** One result explained in plain lines: what the model reads from explain_candidate. */
/** What a label means, said next to it so the model reports the label it was given. */
const LABEL_MEANS: Record<string, string> = {
  "strong match": "Every must-have is reached at the level asked.",
  match:
    "Every must-have is reached. A level below the one asked is a flag on a match, not a near miss.",
  "near miss": "One must-have is missing, with a closely related skill in its place. Not a match.",
  partial: "Must-haves are missing.",
};

export function describeMatch(r: MatchResult): string {
  return [
    `${r.builder.name} (${r.builder.id}), ${r.builder.city}, ${r.builder.country}. Label: ${r.label}, score ${r.score}. ${LABEL_MEANS[r.label] ?? ""}`.trim(),
    ...r.requirements.map((q) => `- ${requirementText(q)}`),
    ...r.nearMisses.map((n) => `Near miss: ${n.text}`),
    ...r.flags.map((f) => `Flag: ${f.text}`),
    r.place.overlapHours !== null
      ? `Overlap: ${r.place.overlapHours} h with the role's working hours.`
      : "",
  ]
    .filter(Boolean)
    .join("\n");
}

const publicBrief = ({ vector: _, ...brief }: Brief) => brief;

// Tools -------------------------------------------------------------------------------------------

const S = BriefInputSchema.shape;
export const UpdateBriefInput = z.object({
  fromJob: z
    .string()
    .optional()
    .describe("Start over from one of this company's posted jobs, by id"),
  title: S.title,
  summary: S.summary,
  requirements: z
    .array(RequirementInputSchema)
    .max(15)
    .optional()
    .describe("Requirements to add or change, matched by skill"),
  removeRequirements: z
    .array(z.string())
    .max(15)
    .optional()
    .describe("Skills to drop from the brief"),
  experience: S.experience,
  seniority: S.seniority,
  domains: S.domains,
  remote: z.enum(REMOTE).optional(),
  location: S.location,
  timezone: S.timezone,
  engagement: S.engagement,
  rate: S.rate,
  dealBreakers: z.array(z.enum(DEAL_BREAKERS)).optional(),
  clear: z
    .array(
      z.enum(["location", "timezone", "rate", "experience", "seniority", "domains", "engagement"]),
    )
    .optional()
    .describe("Fields to empty"),
});

export const ProposeJobInput = z.object({
  title: z.string().trim().min(3).max(120),
  summary: z
    .string()
    .trim()
    .min(20)
    .max(4000)
    .describe("The role in plain words, as the post will read"),
  budget: z
    .object({
      min: z.number().positive().optional(),
      max: z.number().positive(),
      unit: z.enum(["hour", "year"]),
      currency: z
        .string()
        .regex(/^[A-Z]{3}$/)
        .optional(),
    })
    .optional()
    .describe("Defaults to the brief's rate, in its currency"),
  company: z
    .object({
      name: z.string().trim().min(1).max(120),
      industry: z.string().trim().min(1).max(60),
      city: z.string().trim().min(1).max(120).describe('"Berlin, DE"'),
      size: z.enum(COMPANY_SIZES).default("11-50"),
    })
    .optional()
    .describe("Only for a company that isn't in Pathfit yet"),
  description: z
    .string()
    .trim()
    .max(8000)
    .optional()
    .describe("The full post: the job description the user pasted, or the role written out"),
  responsibilities: z
    .array(z.string().trim().min(3).max(300))
    .max(10)
    .optional()
    .describe("What the person will do, one line each"),
  benefits: z.array(z.string().trim().min(2).max(80)).max(12).optional(),
});

export interface JobPost {
  session: string;
  company: {
    id: string;
    isNew: boolean;
    name: string;
    industry: string | null;
    city: number | null;
    size: string | null;
  };
  job: {
    id: string;
    title: string;
    summary: string;
    description: string | null;
    responsibilities: string[];
    benefits: string[];
    posted_at: string;
    seniority: Seniority;
    /** The years the brief asked for; without them a post reads its seniority's range (Q-044). */
    experience: { min: number; max?: number } | null;
    engagement: string;
    remote: string;
    city: number;
    tz: string;
    window: [number, number];
    minOverlapHours: number;
    budget: { min: number | null; max: number; unit: string; currency: string } | null;
    requirements: { key: string; weight: number; must: boolean; minLevel: number }[];
  };
}

/** Lower case without accents: "Inês" and "ines" compare equal. */
function plain(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

/**
 * A builder by id or by name. The model often passes the name the user typed, so an id that
 * isn't one is read as a name: a full name first, then a unique part of one. Several matches
 * come back as a question with each one's id.
 */
export async function builderNamed(
  store: Store,
  ref: string,
): Promise<{ id: string } | { error: string }> {
  const rows = (await store.run(LQ.builder_names, {})).rows.map((r) => ({
    id: str(r.id),
    name: str(r.name),
    city: strOrNull(r.city),
  }));
  if (rows.some((r) => r.id === ref)) return { id: ref };
  const wanted = plain(ref);
  const exact = rows.filter((r) => plain(r.name) === wanted);
  const found =
    exact.length > 0 ? exact : rows.filter((r) => wanted && plain(r.name).includes(wanted));
  if (found.length === 1) return { id: (found[0] as { id: string }).id };
  if (found.length === 0) return { error: `There is no builder with the id or name ${ref}.` };
  const list = found
    .slice(0, 5)
    .map((r) => `${r.name} (${r.id}${r.city ? `, ${r.city}` : ""})`)
    .join("; ");
  return {
    error: `${found.length} builders match ${ref}: ${list}${found.length > 5 ? "; and more" : ""}. Ask which one, or use an id.`,
  };
}

export function hiringTools(deps: HiringDeps): Tool[] {
  const updateBrief = defineTool({
    name: "update_brief",
    description:
      "Change this conversation's draft brief: add or change requirements, set seniority, years of experience, place, overlap, engagement or budget, or start from one of the company's jobs. The next search shows the effect; there is no card to confirm.",
    kind: "write",
    input: UpdateBriefInput,
    async execute(args, ctx) {
      const { store, session } = ctx;
      const stored = await readBrief(store, session.id);
      let base: BriefInput = stored.input ?? { requirements: [] };
      if (args.fromJob) {
        const job = await ownedJobInput(store, session.subject ?? "", args.fromJob);
        if (!job)
          return { text: `${args.fromJob} isn't one of this company's jobs.`, isError: true };
        base = job;
      }
      const merged: Record<string, unknown> = { ...base };
      const { fromJob: _, requirements, removeRequirements, clear, ...fields } = args;
      for (const [field, value] of Object.entries(fields))
        if (value !== undefined) merged[field] = value;
      const byKey = new Map((base.requirements ?? []).map((r) => [skillKey(r.skill), r]));
      for (const r of requirements ?? []) byKey.set(skillKey(r.skill), r);
      for (const name of removeRequirements ?? []) byKey.delete(skillKey(name));
      merged.requirements = [...byKey.values()];
      for (const field of clear ?? []) delete merged[field];
      const parsed = BriefInputSchema.safeParse(merged);
      if (!parsed.success) {
        return {
          text: `That doesn't fit a brief: ${z.prettifyError(parsed.error)}`,
          isError: true,
        };
      }
      const input = merged as BriefInput;
      const { brief, problems } = await resolveBrief(store, input);
      await saveBrief(ctx.store, {
        session: session.id,
        company: session.subject ?? null,
        input,
        src: ctx.src,
        ...(args.fromJob ? { job: args.fromJob } : {}),
      });
      ctx.card({ kind: "brief", brief: publicBrief(brief), problems });
      return {
        text: [
          `Brief saved. ${describeBrief(brief)}`,
          ...problems.map(
            (p) =>
              `Problem: ${p.message}${p.suggestions.length ? ` Suggestions: ${p.suggestions.slice(0, 5).join(", ")}.` : ""}`,
          ),
        ].join("\n"),
      };
    },
  });

  const searchCandidates = defineTool({
    name: "search_candidates",
    description:
      "Rank builders for the draft brief. Stores the run and shows the user a results card; returns the top results with their labels, how each must-have is met, near misses and flags.",
    kind: "write",
    input: z.object({
      limit: z.number().int().min(1).max(20).default(10).describe("Results to read back"),
    }),
    async execute({ limit }, ctx) {
      const { store, session } = ctx;
      const stored = await readBrief(store, session.id);
      if (!stored.input?.requirements?.length && !stored.input?.summary) {
        return { text: "There's no brief yet. Use update_brief first.", isError: true };
      }
      const { brief, problems } = await resolveBrief(store, stored.input);
      const result = await search(store, brief, {
        limit: 20,
        ...(deps.embed ? { embed: deps.embed } : {}),
      });
      const top = result.results.slice(0, limit).map(compact);
      await store.write(async (tx) => {
        await tx.run(
          `CREATE (r:SearchRun {id: $id, session: $session, brief_json: $brief, results_json: $results,
             top_json: $top, total: $total, took_ms: $took, as_of: $asOf, at: $at, src: $src})
           WITH r OPTIONAL MATCH (b:Brief {id: $session})
           FOREACH (_ IN CASE WHEN b IS NULL THEN [] ELSE [1] END |
             CREATE (r)-[:FROM_BRIEF {src: $src}]->(b))`,
          {
            id: ctx.execId,
            session: session.id,
            brief: JSON.stringify(stored.input),
            results: JSON.stringify(result.results),
            top: JSON.stringify(top),
            total: result.total,
            took: result.tookMs,
            asOf: result.asOf,
            at: new Date().toISOString(),
            src: ctx.src,
          },
        );
        await tx.run(
          `MATCH (r:SearchRun {id: $id}) UNWIND $ranked AS x
           MATCH (b:Builder {id: x.builder})
           CREATE (r)-[:RANKED {rank: x.rank, score: x.score, label: x.label, src: $src}]->(b)`,
          {
            id: ctx.execId,
            ranked: result.results.map((r) => ({
              builder: r.builder.id,
              rank: r.rank,
              score: r.score,
              label: r.label,
            })),
            src: ctx.src,
          },
        );
      });
      ctx.card({
        kind: "results",
        run: ctx.execId,
        total: result.total,
        recall: result.recall,
        results: top,
        // The brief as searched, so the UI can open the full ranking on the results page.
        brief: { title: brief.title ?? null, input: stored.input },
      });
      return {
        text: [
          `Search ${ctx.execId}: ${result.total} builders ranked. ${describeBrief(brief)}`,
          ...top.map(resultLine),
          ...problems.map((p) => `Problem with the brief: ${p.message}`),
        ].join("\n"),
      };
    },
  });

  const explainCandidate = defineTool({
    name: "explain_candidate",
    description:
      "The full evidence for one builder against the brief: how each requirement is met (with the project or role and whether it came from their chat), near misses, flags, time zone overlap. Name a builder by id or full name, or by a search run and rank.",
    kind: "read",
    input: z.object({
      builder: z.string().optional(),
      run: z.string().optional(),
      rank: z.number().int().min(1).optional(),
    }),
    async execute(args, ctx) {
      const { store, session } = ctx;
      let builder = args.builder;
      let input: BriefInput | undefined;
      if (args.run && args.rank) {
        const row = (await store.run(LQ.run_rank, { run: args.run, rank: args.rank })).rows[0];
        if (!row) return { text: `There is no search run ${args.run}.`, isError: true };
        if (!row.builder)
          return { text: `Run ${args.run} has no rank ${args.rank}.`, isError: true };
        builder = str(row.builder);
        input = JSON.parse(str(row.brief_json)) as BriefInput;
      }
      if (!builder) return { text: "Name a builder id, or a run and a rank.", isError: true };
      if (!args.run) {
        const found = await builderNamed(store, builder);
        if ("error" in found) return { text: found.error, isError: true };
        builder = found.id;
      }
      input ??= (await readBrief(store, session.id)).input;
      if (!input) return { text: "There's no brief yet. Use update_brief first.", isError: true };
      const { brief } = await resolveBrief(store, input);
      const result = await explain(store, brief, builder);
      if (!result) return { text: `There is no builder ${builder}.`, isError: true };
      ctx.card({ kind: "explanation", builder, ...(args.run ? { run: args.run } : {}), result });
      return { text: describeMatch(result) };
    },
  });

  const proposeJob = defineTool<typeof ProposeJobInput, JobPost>({
    name: "propose_job",
    description:
      "Post the role as a job built from the draft brief, with a title, a summary and the budget. For a company new to Pathfit, include its name, industry, city and size. The user confirms the card.",
    kind: "confirm",
    input: ProposeJobInput,
    async prepare(args, ctx) {
      const { store, session } = ctx;
      const stored = await readBrief(store, session.id);
      if (!stored.input) return { error: "There's no brief yet. Use update_brief first." };
      const { brief, problems } = await resolveBrief(store, stored.input);
      const errors = problems.map((p) => p.message);
      if (!brief.requirements.some((r) => r.must))
        errors.push("The brief needs at least one must-have.");
      const subject = session.subject ?? "";
      const existing = (await store.run(LQ.company, { id: subject })).rows[0];
      let company: JobPost["company"];
      let companyCity: { id: number; tz: string; city: string; country: string } | undefined;
      if (existing) {
        company = {
          id: subject,
          isNew: false,
          name: str(existing.name),
          industry: null,
          city: null,
          size: null,
        };
        if (existing.city) {
          const found = await findCity(store, `${str(existing.city)}, ${str(existing.country)}`);
          if (found)
            companyCity = { id: found.id, tz: found.tz, city: found.city, country: found.country };
        }
      } else if (!args.company) {
        return {
          error: "This company isn't in Pathfit yet: give its name, industry, city and size.",
        };
      } else {
        const industries = (await store.run(Q.industries, {})).rows.map((r) => str(r.name));
        const industry = industries.find(
          (i) => i.toLowerCase() === args.company?.industry.toLowerCase(),
        );
        if (!industry)
          errors.push(`Industry ${args.company.industry} isn't one of ${industries.join(", ")}.`);
        const found = await findCity(store, args.company.city);
        if (!found) errors.push(`No city called ${args.company.city} in the graph.`);
        else companyCity = { id: found.id, tz: found.tz, city: found.city, country: found.country };
        company = {
          id: subject,
          isNew: true,
          name: args.company.name,
          industry: industry ?? null,
          city: found?.id ?? null,
          size: args.company.size,
        };
      }
      const place = brief.location
        ? { id: brief.location.id, city: brief.location.city, country: brief.location.country }
        : companyCity;
      if (!place) errors.push("The job needs a city: set the brief's location.");
      if (errors.length > 0 || !place) return { error: errors.join("\n") };
      const tz =
        brief.timezone?.tz ??
        companyCity?.tz ??
        (await findCity(store, String(place.id)))?.tz ??
        "UTC";
      const rate = args.budget ?? brief.rate;
      const input = stored.input;
      const seniority: Seniority = input.seniority?.[0] ?? seniorityFor(brief.experience?.min ?? 5);
      const payload: JobPost = {
        session: session.id,
        company,
        job: {
          id: `j-x-${randomUUID().slice(0, 8)}`,
          title: args.title,
          summary: args.summary,
          description: args.description ?? null,
          responsibilities: args.responsibilities ?? [],
          benefits: args.benefits ?? [],
          posted_at: deps.today?.() ?? new Date().toISOString().slice(0, 10),
          seniority,
          experience: brief.experience ?? null,
          engagement: brief.engagement ?? "full-time",
          remote: brief.remote,
          city: place.id,
          tz,
          window: [brief.timezone?.window[0] ?? 9, brief.timezone?.window[1] ?? 17],
          minOverlapHours: brief.timezone?.minOverlapHours ?? 4,
          budget: rate
            ? {
                min: rate.min ?? null,
                max: rate.max,
                unit: rate.unit,
                currency: rate.currency ?? "USD",
              }
            : null,
          requirements: brief.requirements.map((r) => ({
            key: r.key,
            weight: r.weight,
            must: r.must,
            minLevel: r.minLevel,
          })),
        },
      };
      return {
        payload,
        preview: {
          title: `Post "${args.title}" for ${company.name}?`,
          changes: [
            company.isNew
              ? `New company: ${company.name} (${company.industry}, ${company.size})`
              : "",
            `Where: ${brief.remote}, ${place.city}, ${place.country}`,
            describeBrief(brief),
            `Summary: ${args.summary}`,
            args.responsibilities?.length
              ? `Responsibilities: ${args.responsibilities.length} listed`
              : "",
            args.benefits?.length ? `Benefits: ${args.benefits.join(", ")}` : "",
          ].filter(Boolean),
        },
      };
    },
    async apply(post, ctx) {
      const { tx, src } = ctx;
      const { company, job } = post;
      if (company.isNew) {
        await tx.run(
          `CREATE (co:Company {id: $id, name: $name, size: $size, src: $src})
           WITH co OPTIONAL MATCH (i:Industry {name: $industry})
           FOREACH (_ IN CASE WHEN i IS NULL THEN [] ELSE [1] END | CREATE (co)-[:IN_INDUSTRY {src: $src}]->(i))
           WITH co OPTIONAL MATCH (c:City {id: $city})
           FOREACH (_ IN CASE WHEN c IS NULL THEN [] ELSE [1] END | CREATE (co)-[:BASED_IN {src: $src}]->(c))`,
          {
            id: company.id,
            name: company.name,
            size: company.size,
            industry: company.industry,
            city: company.city,
            src,
          },
        );
      }
      await tx.run(
        `MATCH (co:Company {id: $company}), (c:City {id: $city})
         CREATE (j:Job {id: $id, title: $title, summary: $summary, seniority: $seniority,
           engagement: $engagement, remote: $remote, tz: $tz, tz_window: $window,
           min_overlap_hours: $overlap, currency: $currency, posted_at: $postedAt,
           responsibilities: $responsibilities, benefits: $benefits, src: $src})
         SET j.budget_min = $budgetMin, j.budget_max = $budgetMax, j.budget_unit = $budgetUnit,
           j.description = $description, j.min_years = $minYears, j.max_years = $maxYears
         CREATE (co)-[:POSTED {src: $src}]->(j)
         CREATE (j)-[:LOCATED_IN {src: $src}]->(c)
         WITH j UNWIND $requirements AS r
         MATCH (s:Skill {key: r.key})
         CREATE (j)-[:REQUIRES {weight: r.weight, must_have: r.must, min_level: r.minLevel, src: $src}]->(s)`,
        {
          company: company.id,
          city: job.city,
          id: job.id,
          title: job.title,
          summary: job.summary,
          description: job.description,
          responsibilities: job.responsibilities,
          benefits: job.benefits,
          postedAt: job.posted_at,
          seniority: job.seniority,
          engagement: job.engagement,
          remote: job.remote,
          tz: job.tz,
          window: job.window,
          overlap: job.minOverlapHours,
          budgetMin: job.budget?.min ?? null,
          budgetMax: job.budget?.max ?? null,
          budgetUnit: job.budget?.unit ?? null,
          minYears: job.experience?.min ?? null,
          maxYears: job.experience?.max ?? null,
          currency: job.budget?.currency ?? "USD",
          requirements: job.requirements,
          src,
        },
      );
      if (deps.embed) {
        const vector = await deps.embed(`${job.title}. ${job.summary}`);
        await tx.run("MATCH (j:Job {id: $id}) SET j.embedding = $vector", {
          id: job.id,
          vector: vector.map((x) => Math.round(x * 10_000) / 10_000),
        });
      }
      await tx.run(
        `MATCH (b:Brief {id: $session}), (j:Job {id: $job})
         MERGE (b)-[f:FOR_JOB]->(j) ON CREATE SET f.src = $src`,
        { session: post.session, job: job.id, src },
      );
      ctx.card({ kind: "job_posted", job: job.id, title: job.title, company: company.name });
      return { text: `Posted ${job.id}: ${job.title} at ${company.name}.` };
    },
  });

  let parser: Promise<(text: string) => ParsedJob> | undefined;
  const parseJobDescription = defineTool({
    name: "parse_job_description",
    description:
      "Call this first whenever the user pastes a job description. Reads it in the graph's own names: the skills it names (and whether each sits under requirements or nice to have), the title, level, years, remote or office, city, engagement and pay, and a draft brief. Changes nothing; put what you keep into the brief with update_brief.",
    kind: "read",
    input: z.object({ text: z.string().trim().min(20).max(20_000) }),
    async execute({ text }, ctx) {
      parser ??= loadJobParser(ctx.store);
      return { text: describeParsedJob((await parser)(text)) };
    },
  });

  return [updateBrief, searchCandidates, explainCandidate, proposeJob, parseJobDescription];
}

/** What the parser read, in lines a model can act on. */
export function describeParsedJob(p: ParsedJob): string {
  const group = (section: string) =>
    p.skills
      .filter((s) => s.section === section)
      .map((s) => s.name)
      .join(", ") || "none";
  const pay = p.pay
    ? `${p.pay.min !== undefined ? `${p.pay.min} to` : "up to"} ${p.pay.max}${p.pay.currency ? ` ${p.pay.currency}` : ""} per ${p.pay.unit}`
    : "not stated";
  const years = p.experience
    ? `${p.experience.min ?? 0}${p.experience.max !== undefined ? ` to ${p.experience.max}` : "+"} years`
    : "not stated";
  return [
    `Title: ${p.title ?? "not stated"}. Level: ${p.seniority ?? "not stated"}. Experience: ${years}.`,
    `Place: ${p.remote ?? "not stated"}${p.city ? `, ${p.city.name}, ${p.city.country}` : ""}. Engagement: ${p.engagement ?? "not stated"}. Pay: ${pay}.`,
    `Skills under requirements: ${group("required")}.`,
    `Skills under nice to have: ${group("nice")}.`,
    `Other skills it names: ${group("unknown")}.`,
    `Draft brief (the summary is the pasted text; write a short one instead): ${JSON.stringify({ ...p.brief, summary: undefined })}`,
  ].join("\n");
}

async function hiringFacts(
  store: Store,
  session: { id: string; subject?: string },
): Promise<string> {
  const subject = session.subject ?? "";
  const company = (await store.run(LQ.company, { id: subject })).rows[0];
  const lines: string[] = [];
  if (!company) {
    lines.push(
      `A new company (${subject}) with no record yet. Posting a job will need its name, industry, city and size.`,
    );
  } else {
    lines.push(
      `Company: ${str(company.name)} (${subject}), ${strOrNull(company.industry) ?? "industry unknown"}, ${strOrNull(company.city) ?? "?"}, ${strOrNull(company.country) ?? ""}.`,
    );
    const jobs = Array.isArray(company.jobs) ? (company.jobs as Record<string, unknown>[]) : [];
    lines.push(
      jobs.length
        ? `Posted jobs: ${jobs.map((j) => `${str(j.id)} ${str(j.title)} (must: ${strings(j.must).join(", ")})`).join("; ")}.`
        : "No posted jobs.",
    );
  }
  const stored = await readBrief(store, session.id);
  if (!stored.input) lines.push("Draft brief: none yet.");
  else {
    const { brief, problems } = await resolveBrief(store, stored.input);
    lines.push(`Draft brief: ${describeBrief(brief)}`);
    for (const p of problems) lines.push(`Problem: ${p.message}`);
    if (stored.jobs.length) lines.push(`The brief is for job ${stored.jobs.join(", ")}.`);
  }
  if (stored.run) {
    lines.push(`Last search ${stored.run.id}: ${stored.run.total} ranked. Top:`);
    lines.push(...stored.run.top.slice(0, 5).map(resultLine));
  }
  return lines.join("\n");
}

export function hiringLane(deps: HiringDeps): Lane {
  return defineLane({
    id: "hiring",
    system: () => PROMPT.replace("{month}", deps.month?.() ?? currentMonth()),
    tools: [
      "parse_job_description",
      "update_brief",
      "search_candidates",
      "explain_candidate",
      "propose_job",
    ],
    facts: (store, session) => hiringFacts(store, session),
  });
}
