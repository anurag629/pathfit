// P07.T08: reverse match, one builder to many jobs. Jobs are recalled through the skills the
// builder's skills reach (and by vector), each job becomes a brief, and the same scorer runs, so a
// job's fit for a builder reads exactly like the builder's fit for the job. Openers are skills
// that are the only gap to several jobs.
import type { Store } from "@pathfit/relate-kit";
import { briefsFromJobs } from "./brief.ts";
import { factsFor, heldKeys, reachOf, skillNames } from "./evidence.ts";
import { openerText } from "./explain.ts";
import { numOrNull, Q, str, strings } from "./queries.ts";
import { scoreCandidate } from "./score.ts";
import { storeAsOf } from "./search.ts";
import type { Label, Leg, MatchResult, SkillRef } from "./types.ts";

export interface JobRef {
  id: string;
  title: string;
  company: string;
  city: string;
  country: string;
  tz: string;
  remote: string;
  engagement: string | null;
  /** The post's pay as it states it, so a list can be compared without reading each post. */
  pay: { min?: number; max: number; unit: "hour" | "year"; currency: string } | null;
}

export interface JobMatch extends Omit<MatchResult, "builder"> {
  job: JobRef;
}

/** A skill that is the one missing must-have for several jobs. */
export interface Opener {
  skill: SkillRef;
  /** Jobs that learning it would make full matches, best first. */
  jobs: string[];
  /** Neighbouring skills the builder already has, if any. */
  have: SkillRef[];
  text: string;
}

export interface ReverseOptions {
  /** Results returned (default 20). Openers are counted over every scored job. */
  limit?: number;
  caps?: { skills?: number; vector?: number };
  evidenceLimit?: number;
}

export interface ReverseResult {
  asOf: string;
  tookMs: number;
  builder: { id: string; name: string; headline: string; city: string; country: string };
  recall: { skills: number; vector: number; candidates: number };
  total: number;
  results: JobMatch[];
  openers: Opener[];
}

const GROUP: Record<Label, number> = { "strong match": 0, match: 0, "near miss": 1, partial: 2 };

export async function reverse(
  store: Store,
  builderId: string,
  options: ReverseOptions = {},
): Promise<ReverseResult | undefined> {
  const started = performance.now();
  const caps = { skills: 150, vector: 30, ...options.caps };
  const profile = (await store.run(Q.builder_profile, { id: builderId })).rows[0];
  if (!profile) return undefined;
  const skills = strings(profile.skills);
  const embedding = Array.isArray(profile.embedding) ? profile.embedding.map(Number) : undefined;

  // Recall: jobs whose must-haves the builder's skills reach, best coverage first, plus vector.
  const reached =
    skills.length > 0
      ? (await store.run(Q.reach_out, { keys: skills })).rows.map((r) => str(r.key))
      : [];
  const [skillRows, vectorRows] = await Promise.all([
    reached.length > 0 && caps.skills > 0 ? store.run(Q.recall_jobs, { keys: reached }) : undefined,
    embedding && caps.vector > 0
      ? store.run(Q.recall_jobs_vector, { vector: embedding, k: caps.vector })
      : undefined,
  ]);
  const foundBy = new Map<string, Leg[]>();
  const add = (id: string, leg: Leg) => foundBy.set(id, [...(foundBy.get(id) ?? []), leg]);
  const bySkills = (skillRows?.rows ?? [])
    .map((r) => ({
      id: str(r.job),
      cover: (numOrNull(r.reached) ?? 0) / Math.max(1, numOrNull(r.musts) ?? 1),
    }))
    .sort((a, b) => b.cover - a.cover || a.id.localeCompare(b.id))
    .slice(0, caps.skills);
  for (const { id } of bySkills) add(id, "skills");
  const vectorScores = new Map<string, number>();
  for (const row of vectorRows?.rows ?? []) {
    add(str(row.job), "vector");
    vectorScores.set(str(row.job), numOrNull(row.score) ?? 0);
  }
  const ids = [...foundBy.keys()].sort();

  // Facts: every candidate job's requirements, and the builder's facts over all of them.
  const [asOf, briefs, distanceRows] = await Promise.all([
    storeAsOf(store),
    briefsFromJobs(store, ids),
    ids.length > 0 ? store.run(Q.job_distances, { id: builderId, ids }) : undefined,
  ]);
  const distances = new Map(
    (distanceRows?.rows ?? []).map((r) => [str(r.job), Math.round(numOrNull(r.km) ?? 0)]),
  );
  const reach = await reachOf(store, [
    ...new Set(briefs.flatMap((b) => b.requirements.map((r) => r.key))),
  ]);
  const industries = [...new Set(briefs.flatMap((b) => b.domains))].sort();
  const facts = (
    await factsFor(
      store,
      [builderId],
      heldKeys(reach),
      { domains: industries },
      skillNames(reach),
      { details: true },
    )
  ).get(builderId);
  if (!facts) return undefined;

  const scored: JobMatch[] = briefs.map((brief) => {
    const id = brief.job as string;
    const result = scoreCandidate(
      brief,
      reach,
      {
        ...facts,
        distanceKm: distances.get(id) ?? null,
        domain: facts.domain.filter((d) => brief.domains.includes(d.industry)),
      },
      {
        asOf,
        evidenceLimit: options.evidenceLimit ?? 3,
        vectorScore: vectorScores.get(id) ?? null,
      },
    );
    const { builder: _, ...rest } = result;
    return {
      ...rest,
      rank: 0,
      job: {
        id,
        title: brief.title ?? "",
        company: brief.company ?? "",
        city: brief.location?.city ?? "",
        country: brief.location?.country ?? "",
        tz: brief.timezone?.tz ?? "",
        remote: brief.remote,
        engagement: brief.engagement ?? null,
        pay: brief.rate ? { ...brief.rate, currency: brief.rate.currency ?? "USD" } : null,
      },
      foundBy: foundBy.get(id) ?? [],
      vectorScore: vectorScores.get(id) ?? null,
    };
  });
  scored.sort(
    (a, b) =>
      GROUP[a.label] - GROUP[b.label] || b.score - a.score || a.job.id.localeCompare(b.job.id),
  );

  return {
    asOf,
    tookMs: Math.round(performance.now() - started),
    builder: {
      id: facts.id,
      name: facts.name,
      headline: facts.headline,
      city: facts.city,
      country: facts.country,
    },
    recall: {
      skills: bySkills.length,
      vector: vectorRows?.rows.length ?? 0,
      candidates: ids.length,
    },
    total: scored.length,
    results: scored.slice(0, options.limit ?? 20).map((r, i) => ({ ...r, rank: i + 1 })),
    openers: openers(scored),
  };
}

/** Skills that are the only unmet must-have of a job, most jobs first. */
export function openers(results: Pick<JobMatch, "job" | "requirements" | "nearMisses">[]) {
  const bySkill = new Map<
    string,
    { skill: SkillRef; jobs: string[]; have: Map<string, SkillRef> }
  >();
  for (const r of results) {
    const unmet = r.requirements.filter(
      (q) => q.must && (q.tier === "missing" || q.tier === "near_miss"),
    );
    if (unmet.length !== 1) continue;
    const gap = unmet[0] as (typeof unmet)[number];
    const entry = bySkill.get(gap.key) ?? {
      skill: { key: gap.key, name: gap.name },
      jobs: [],
      have: new Map<string, SkillRef>(),
    };
    entry.jobs.push(r.job.id);
    if (gap.tier === "near_miss" && gap.via) entry.have.set(gap.via.key, gap.via);
    bySkill.set(gap.key, entry);
  }
  return [...bySkill.values()]
    .map((e): Opener => {
      const have = [...e.have.values()].sort((a, b) => a.name.localeCompare(b.name));
      return {
        skill: e.skill,
        jobs: e.jobs,
        have,
        text: openerText(
          e.skill.name,
          e.jobs.length,
          have.map((h) => h.name),
        ),
      };
    })
    .sort((a, b) => b.jobs.length - a.jobs.length || a.skill.name.localeCompare(b.skill.name));
}
