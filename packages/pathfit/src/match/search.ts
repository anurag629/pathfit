// P07.T02 and T06: search. Recall gathers candidates three ways (skills, vector, full text), the
// fact queries read what the graph knows about them, and the pure scorer ranks them. The same
// stages explain one builder, so a tier has one implementation.
import type { Store } from "@pathfit/relate-kit";
import { type Brief, dataAsOf, type Requirement } from "./brief.ts";
import { evidenceFor, factsFor, heldKeys, reachOf, skillNames } from "./evidence.ts";
import { numOrNull, Q, str } from "./queries.ts";
import {
  compareResults,
  failedDealBreakers,
  levelFit,
  type ScoreContext,
  scoreCandidate,
  tierCredit,
} from "./score.ts";
import type { FlagKind, Label, Leg, MatchResult, Reach } from "./types.ts";

/** Embeds a text with the pinned MiniLM model (the server passes @pathfit/embed's). */
export type Embed = (text: string) => Promise<number[]>;

export interface RecallCaps {
  /** Candidates kept from the skill leg, best prescore first. */
  skills: number;
  vector: number;
  text: number;
}

export const RECALL_CAPS: RecallCaps = { skills: 300, vector: 50, text: 30 };

export interface SearchOptions {
  /** Results returned (default 20). */
  limit?: number;
  embed?: Embed;
  caps?: Partial<RecallCaps>;
  /** Evidence items per requirement (default 3). */
  evidenceLimit?: number;
  /** Builders whose rank, label and score to report even when they fall past `limit` (P08). */
  ranksFor?: string[];
  /** Only results with this label; ranks stay their place in the full ranking (P08). */
  label?: Label;
  /** Results to skip before the page starts (default 0). */
  offset?: number;
}

export interface Position {
  rank: number;
  label: Label;
  score: number;
  /** A few words on what holds the builder back: a missing must-have, a near miss or the first flag. */
  why: string | null;
}

export interface SearchResult {
  asOf: string;
  tookMs: number;
  recall: Record<Leg, number> & { candidates: number };
  /** Candidates ranked after deal-breakers. */
  total: number;
  /** Candidates dropped by the brief's deal-breakers. */
  excluded: number;
  results: MatchResult[];
  /** How many ranked builders carry each label, whatever `label` filtered. */
  labels: Record<Label, number>;
  /** For `ranksFor`: each builder that was ranked, by id. A builder not recalled is absent. */
  positions?: Record<string, Position>;
}

const asOfCache = new WeakMap<Store, Promise<string>>();

/** The data's month, read once per store. */
export function storeAsOf(store: Store): Promise<string> {
  let asOf = asOfCache.get(store);
  if (!asOf) {
    asOf = dataAsOf(store);
    asOfCache.set(store, asOf);
  }
  return asOf;
}

/** The text a brief is embedded from: the same shape as a stored job's ("Title. Summary"). */
export function briefText(brief: Pick<Brief, "title" | "summary">): string {
  return [brief.title, brief.summary].filter(Boolean).join(". ");
}

async function briefVector(brief: Brief, embed?: Embed): Promise<number[] | undefined> {
  if (brief.vector) return brief.vector;
  const text = briefText(brief);
  return embed && text ? embed(text) : undefined;
}

/** Words for the full-text leg: the requirement names, must-haves first, then the title. */
export function textQuery(brief: Brief): string {
  const words = [...brief.requirements.map((r) => r.name), brief.title ?? ""]
    .join(" ")
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim()
    .split(" ")
    .filter((w) => w.length > 1);
  return [...new Set(words)].join(" ");
}

/**
 * The skill leg's cheap ranking: per must-have, the best tier the builder's claims reach,
 * weighted by level. It only decides who gets scored, never the final order.
 */
function prescore(reach: Reach, anchor: Requirement[], rows: Record<string, unknown>[]) {
  const claims = new Map<string, Map<string, number>>();
  for (const row of rows) {
    const id = str(row.builder);
    const map = claims.get(id) ?? new Map<string, number>();
    map.set(str(row.skill), numOrNull(row.level) ?? 1);
    claims.set(id, map);
  }
  const scores = new Map<string, number>();
  for (const [id, levels] of claims) {
    let total = 0;
    for (const req of anchor) {
      let best = 0;
      for (const path of reach.get(req.key) ?? []) {
        const level = levels.get(path.path[0]?.key ?? "");
        if (level === undefined) continue;
        best = Math.max(best, tierCredit(path) * (0.5 + 0.5 * levelFit(level, req.minLevel)));
      }
      total += best;
    }
    scores.set(id, total);
  }
  return scores;
}

async function recall(
  store: Store,
  brief: Brief,
  reach: Reach,
  caps: RecallCaps,
  vector: number[] | undefined,
) {
  const musts = brief.requirements.filter((r) => r.must);
  const anchor = musts.length > 0 ? musts : brief.requirements;
  const anchorKeys = new Set(anchor.map((r) => r.key));
  const keys = heldKeys(reach, (req) => anchorKeys.has(req));
  const q = textQuery(brief);
  const [skillRows, vectorRows, textRows] = await Promise.all([
    keys.length > 0 && caps.skills > 0 ? store.run(Q.recall_skills, { keys }) : undefined,
    vector && caps.vector > 0 ? store.run(Q.recall_vector, { vector, k: caps.vector }) : undefined,
    q && caps.text > 0 ? store.run(Q.recall_text, { q, k: caps.text }) : undefined,
  ]);

  const foundBy = new Map<string, Leg[]>();
  const add = (id: string, leg: Leg) => {
    const legs = foundBy.get(id) ?? [];
    if (!legs.includes(leg)) legs.push(leg);
    foundBy.set(id, legs);
  };
  const scores = prescore(reach, anchor, skillRows?.rows ?? []);
  const bySkills = [...scores]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, caps.skills);
  for (const [id] of bySkills) add(id, "skills");
  const vectorScores = new Map<string, number>();
  for (const row of vectorRows?.rows ?? []) {
    add(str(row.builder), "vector");
    vectorScores.set(str(row.builder), numOrNull(row.score) ?? 0);
  }
  for (const row of textRows?.rows ?? []) add(str(row.builder), "text");

  return {
    foundBy,
    vectorScores,
    counts: {
      skills: bySkills.length,
      vector: vectorRows?.rows.length ?? 0,
      text: textRows?.rows.length ?? 0,
      candidates: foundBy.size,
    },
  };
}

/** A few words per flag, for places too small for the flag's sentence (P08's comparison chart). */
const FLAG_WORDS: Record<FlagKind, string> = {
  below_level: "below the level asked",
  underqualified: "fewer years than asked",
  overqualified: "more years than asked",
  short_overlap: "short on time-zone overlap",
  far: "too far from the office",
  would_relocate: "would need to move",
  over_budget: "over the budget",
  engagement: "wants a different engagement",
  work_mode: "wants a different work mode",
  not_looking: "not looking right now",
};

/** Where each of `ids` landed in the full ranking (1-based), and what holds them back. */
function positionsOf(ranked: MatchResult[], ids: string[]): Record<string, Position> {
  const wanted = new Set(ids);
  const out: Record<string, Position> = {};
  ranked.forEach((r, i) => {
    if (!wanted.has(r.builder.id)) return;
    const near = r.nearMisses.find((n) => n.must);
    const flag = r.flags[0];
    const why =
      r.missing.length > 0
        ? `no ${r.missing.map((m) => m.name).join(", no ")}`
        : near
          ? `one skill from ${near.missing.name}`
          : flag
            ? FLAG_WORDS[flag.kind]
            : null;
    out[r.builder.id] = { rank: i + 1, label: r.label, score: r.score, why };
  });
  return out;
}

/** Ranks builders for a brief. Every result carries the paths behind its score. */
export async function search(
  store: Store,
  brief: Brief,
  options: SearchOptions = {},
): Promise<SearchResult> {
  const started = performance.now();
  const caps = { ...RECALL_CAPS, ...options.caps };
  const [asOf, reach, vector] = await Promise.all([
    storeAsOf(store),
    reachOf(
      store,
      brief.requirements.map((r) => r.key),
    ),
    briefVector(brief, options.embed),
  ]);
  const found = await recall(store, brief, reach, caps, vector);
  const ids = [...found.foundBy.keys()].sort();
  const keys = heldKeys(reach);
  const names = skillNames(reach);
  const facts = await factsFor(store, ids, keys, brief, names);

  const ranked: MatchResult[] = [];
  let excluded = 0;
  for (const id of ids) {
    const f = facts.get(id);
    if (!f) continue;
    const vectorScore = found.vectorScores.get(id) ?? null;
    const ctx: ScoreContext = {
      asOf,
      evidenceLimit: options.evidenceLimit ?? 3,
      vectorScore,
    };
    const scored = scoreCandidate(brief, reach, f, ctx);
    if (failedDealBreakers(brief, scored).length > 0) {
      excluded++;
      continue;
    }
    ranked.push({ ...scored, rank: 0, foundBy: found.foundBy.get(id) ?? [], vectorScore });
  }
  ranked.sort(compareResults);
  const labels: Record<Label, number> = { "strong match": 0, match: 0, "near miss": 0, partial: 0 };
  for (const r of ranked) labels[r.label]++;
  const offset = options.offset ?? 0;
  const pageItems = ranked
    .map((r, i) => ({ r, rank: i + 1 }))
    .filter(({ r }) => !options.label || r.label === options.label)
    .slice(offset, offset + (options.limit ?? 20));
  const page = pageItems.map(({ r }) => r);
  const positions = options.ranksFor ? positionsOf(ranked, options.ranksFor) : undefined;
  // Titles, dates and sources of the evidence, for the page only (D-037).
  const details = await evidenceFor(
    store,
    page.map((r) => r.builder.id),
    keys,
    names,
  );
  const results = pageItems.map(({ r, rank }) => ({
    ...r,
    rank,
    requirements: r.requirements.map((q) => ({
      ...q,
      evidence: q.evidenceFrom
        ? (details.get(r.builder.id)?.get(q.evidenceFrom.key) ?? []).slice(
            0,
            options.evidenceLimit ?? 3,
          )
        : [],
    })),
  }));
  return {
    asOf,
    tookMs: Math.round(performance.now() - started),
    recall: found.counts,
    total: ranked.length,
    excluded,
    results,
    labels,
    ...(positions ? { positions } : {}),
  };
}

/**
 * The full evidence for one builder against a brief (every project and role, not just three),
 * whether or not a search would recall them. `rank` is 0: nothing was ranked.
 */
export async function explain(
  store: Store,
  brief: Brief,
  builderId: string,
): Promise<MatchResult | undefined> {
  const [asOf, reach] = await Promise.all([
    storeAsOf(store),
    reachOf(
      store,
      brief.requirements.map((r) => r.key),
    ),
  ]);
  const facts = await factsFor(store, [builderId], heldKeys(reach), brief, skillNames(reach), {
    details: true,
  });
  const f = facts.get(builderId);
  if (!f) return undefined;
  const scored = scoreCandidate(brief, reach, f, {
    asOf,
    evidenceLimit: Number.POSITIVE_INFINITY,
  });
  return { ...scored, rank: 0, foundBy: [], vectorScore: null };
}

export interface VectorHit {
  rank: number;
  id: string;
  name: string;
  headline: string;
  score: number;
}

/** What a vector search alone returns for the brief's text: the comparison P07.AC1 is about. */
export async function vectorOnly(
  store: Store,
  brief: Brief,
  k = 10,
  embed?: Embed,
): Promise<VectorHit[]> {
  const vector = await briefVector(brief, embed);
  if (!vector) return [];
  const rows = (await store.run(Q.recall_vector, { vector, k })).rows;
  const ids = rows.map((r) => str(r.builder));
  const facts = await factsFor(store, ids, [], { domains: [] }, new Map());
  return rows.map((row, i) => {
    const id = str(row.builder);
    return {
      rank: i + 1,
      id,
      name: facts.get(id)?.name ?? id,
      headline: facts.get(id)?.headline ?? "",
      score: Math.round((numOrNull(row.score) ?? 0) * 10_000) / 10_000,
    };
  });
}
