// P06.T11: the find-work lane. A builder sees the jobs that fit them (the reverse match), the
// skills that would open more, and can apply; the fit is frozen on the application when the
// user confirms (cut X1 keeps it), so later profile changes don't rewrite what a company saw.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { defineLane, defineTool, type Lane, type Tool } from "@pathfit/loom";
import type { Store } from "@pathfit/relate-kit";
import { z } from "zod";
import { briefFromJob } from "../match/brief.ts";
import { numOrNull, str } from "../match/queries.ts";
import { type JobMatch, reverse } from "../match/reverse.ts";
import { explain } from "../match/search.ts";
import { compact } from "./hiring.ts";
import { describeJobPost, readJobPost } from "./job-post.ts";
import { profileFacts, readProfile } from "./profile.ts";
import { currentMonth } from "./profile-changes.ts";
import { LQ } from "./queries.ts";

const PROMPT = readFileSync(join(import.meta.dirname, "prompts", "find_work.md"), "utf8");

export interface FindWorkDeps {
  month?: () => string;
}

export interface CompactJob {
  rank: number;
  job: {
    id: string;
    title: string;
    company: string;
    city: string;
    country: string;
    remote: string;
  };
  score: number;
  label: string;
  must: { name: string; tier: string; via: string | null }[];
  flags: string[];
  nearMisses: string[];
}

export function compactJob(r: JobMatch): CompactJob {
  return {
    rank: r.rank,
    job: {
      id: r.job.id,
      title: r.job.title,
      company: r.job.company,
      city: r.job.city,
      country: r.job.country,
      remote: r.job.remote,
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

export function jobLine(r: CompactJob): string {
  const must = r.must.map((m) => `${m.name}: ${tierText(m)}`).join("; ");
  const extra = [...r.nearMisses, ...r.flags].join(" ");
  return `${r.rank}. ${r.job.title} at ${r.job.company} (${r.job.id}), ${r.job.city}, ${r.job.remote}: ${r.label}, ${r.score}. ${must}.${extra ? ` ${extra}` : ""}`;
}

export const ApplyInput = z.object({
  job: z.string().min(1).describe("The job's id"),
  note: z
    .string()
    .trim()
    .max(1000)
    .optional()
    .describe("A short note to the company, in the builder's words"),
});

export interface Application {
  builder: string;
  job: string;
  title: string;
  company: string;
  note: string | null;
  /** The fit when the card was shown: what the company will see, whatever changes later. */
  fit: ReturnType<typeof compact>;
}

export function findWorkTools(_deps: FindWorkDeps): Tool[] {
  const findJobs = defineTool({
    name: "find_jobs",
    description:
      "The jobs that fit this builder, best first, with how each must-have is met, near misses and flags, plus the skills that would make them a match for more jobs.",
    kind: "read",
    input: z.object({ limit: z.number().int().min(1).max(20).default(10) }),
    async execute({ limit }, ctx) {
      const id = ctx.session.subject ?? "";
      const result = await reverse(ctx.store, id, { limit: 20 });
      if (!result) {
        return {
          text: "There's no profile yet. Build one in the builder lane first.",
          isError: true,
        };
      }
      const top = result.results.slice(0, limit).map(compactJob);
      const openers = result.openers.slice(0, 5);
      ctx.card({ kind: "jobs", builder: id, total: result.total, results: top, openers });
      return {
        text: [
          `${result.total} jobs ranked for ${result.builder.name}.`,
          ...top.map(jobLine),
          ...openers.map((o) => `Opener: ${o.text}`),
        ].join("\n"),
      };
    },
  });

  const applyToJob = defineTool<typeof ApplyInput, Application>({
    name: "apply_to_job",
    description:
      "Apply to a job for the builder. The card shows the fit as it stands now, and that fit is saved with the application. The user confirms.",
    kind: "confirm",
    input: ApplyInput,
    async prepare({ job, note }, ctx) {
      const id = ctx.session.subject ?? "";
      const profile = await readProfile(ctx.store, id);
      if (!profile)
        return { error: "There's no profile yet. Build one in the builder lane first." };
      const brief = await briefFromJob(ctx.store, job);
      if (!brief) return { error: `There is no job ${job}.` };
      const already = (await ctx.store.run(LQ.applications, { id })).rows.some(
        (r) => str(r.job) === job,
      );
      if (already) return { error: `${profile.name} has already applied to ${job}.` };
      const result = await explain(ctx.store, brief, id);
      if (!result) return { error: `There is no builder ${id}.` };
      const fit = compact({ ...result, rank: 1 });
      const payload: Application = {
        builder: id,
        job,
        title: brief.title ?? job,
        company: brief.company ?? "",
        note: note ?? null,
        fit,
      };
      return {
        payload,
        preview: {
          title: `Apply to ${payload.title} at ${payload.company}?`,
          changes: [
            `Fit now: ${fit.label}, ${fit.score}. ${fit.must.map((m) => `${m.name}: ${tierText(m)}`).join("; ")}.`,
            ...fit.nearMisses,
            ...fit.flags,
            note ? `Note: ${note}` : "",
            "The company sees this fit as it stands now, even if your profile changes later.",
          ].filter(Boolean),
        },
      };
    },
    async apply(application, ctx) {
      await ctx.tx.run(
        `MATCH (b:Builder {id: $builder}), (j:Job {id: $job})
         CREATE (a:Application {id: $id, at: $at, score: $score, label: $label, fit_json: $fit, src: $src})
         SET a.note = $note
         CREATE (b)-[:SUBMITTED {src: $src}]->(a)
         CREATE (a)-[:FOR {src: $src}]->(j)`,
        {
          builder: application.builder,
          job: application.job,
          id: ctx.execId,
          at: new Date().toISOString(),
          score: application.fit.score,
          label: application.fit.label,
          fit: JSON.stringify(application.fit),
          note: application.note,
          src: ctx.src,
        },
      );
      ctx.card({
        kind: "application",
        application: ctx.execId,
        job: application.job,
        label: application.fit.label,
      });
      return {
        text: `Applied to ${application.title} at ${application.company} as ${application.fit.label} (${application.fit.score}).`,
      };
    },
  });

  const readJob = defineTool({
    name: "read_job",
    description:
      "One job post in full: the company, place, pay, when it was posted, the role, its responsibilities, must-haves and benefits. Use it to answer questions about a post.",
    kind: "read",
    input: z.object({
      job: z.string().trim().min(1).max(80).describe("The job's id, like j-0123"),
    }),
    async execute({ job }, ctx) {
      const post = await readJobPost(ctx.store, job);
      if (!post) return { text: `There's no job ${job}.`, isError: true };
      return { text: describeJobPost(post) };
    },
  });

  return [findJobs, readJob, applyToJob];
}

async function findWorkFacts(store: Store, subject: string): Promise<string> {
  const profile = subject ? await readProfile(store, subject) : undefined;
  const lines = [profileFacts(profile, subject)];
  const applications = (await store.run(LQ.applications, { id: subject })).rows;
  lines.push(
    applications.length
      ? `Applications: ${applications
          .map(
            (a) =>
              `${str(a.title)} at ${str(a.company)} (${str(a.job)}) as ${str(a.label)}, ${numOrNull(a.score)}, ${str(a.at).slice(0, 10)}`,
          )
          .join("; ")}.`
      : "No applications yet.",
  );
  return lines.join("\n");
}

export function findWorkLane(deps: FindWorkDeps): Lane {
  return defineLane({
    id: "find_work",
    system: () => PROMPT.replace("{month}", deps.month?.() ?? currentMonth()),
    tools: ["read_profile", "find_jobs", "read_job", "apply_to_job"],
    facts: (store, session) => findWorkFacts(store, session.subject ?? ""),
  });
}
