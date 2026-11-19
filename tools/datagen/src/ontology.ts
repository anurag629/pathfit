// P04.T02: the curated skill ontology from data/sources/skills.yaml, validated, plus the
// O*NET-derived RELATED_TO weights and popularity.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { skillKey } from "@pathfit/core";
import { parse } from "yaml";
import { SOURCES } from "./paths.ts";

export interface SkillDef {
  name: string;
  key: string;
  category: string;
  since: number;
  weight: number;
  slots: string[];
  description: string;
  aliases: string[];
  implies: string[];
  partOf: string[];
  related: Record<string, number>;
  onet?: string;
  /** false: no O*NET-derived RELATED_TO edges (for complements like SQL). */
  onetRelated: boolean;
}

export interface Ontology {
  categories: string[];
  skills: SkillDef[];
  byName: Map<string, SkillDef>;
  /** Canonical skill for a name or alias, ignoring case. */
  resolve(name: string): SkillDef | undefined;
  /** Everything a skill implies, transitively, not including itself. */
  impliedBy(name: string): Set<string>;
}

interface RawSkill {
  name: string;
  category: string;
  since: number;
  weight: number;
  slots?: string[];
  description: string;
  aliases?: string[];
  implies?: string[];
  part_of?: string[];
  related?: Record<string, number>;
  onet?: string;
  onet_related?: boolean;
}

export function loadOntology(path = join(SOURCES, "skills.yaml")): Ontology {
  const raw = parse(readFileSync(path, "utf8")) as { categories: string[]; skills: RawSkill[] };
  const errors: string[] = [];
  const categories = raw.categories;
  const skills: SkillDef[] = raw.skills.map((s) => ({
    name: s.name,
    key: skillKey(s.name),
    category: s.category,
    since: s.since,
    weight: s.weight,
    slots: s.slots ?? [],
    description: s.description,
    aliases: s.aliases ?? [],
    implies: s.implies ?? [],
    partOf: s.part_of ?? [],
    related: s.related ?? {},
    ...(s.onet ? { onet: s.onet } : {}),
    onetRelated: s.onet_related ?? true,
  }));

  const byName = new Map<string, SkillDef>();
  const byKey = new Map<string, SkillDef>();
  for (const s of skills) {
    if (byKey.has(s.key)) errors.push(`duplicate skill ${s.name}`);
    byName.set(s.name, s);
    byKey.set(s.key, s);
  }
  const aliasKeys = new Map<string, SkillDef>();
  for (const s of skills) {
    for (const alias of s.aliases) {
      const key = skillKey(alias);
      if (byKey.has(key)) errors.push(`alias ${alias} of ${s.name} is also a skill name`);
      else if (aliasKeys.has(key))
        errors.push(`alias ${alias} used by ${aliasKeys.get(key)?.name} and ${s.name}`);
      else aliasKeys.set(key, s);
    }
  }

  const seenRelated = new Set<string>();
  for (const s of skills) {
    if (!categories.includes(s.category)) errors.push(`${s.name}: unknown category ${s.category}`);
    if (!Number.isInteger(s.since) || s.since < 1960 || s.since > 2026) {
      errors.push(`${s.name}: since ${s.since} out of range`);
    }
    if (!Number.isInteger(s.weight) || s.weight < 1 || s.weight > 5) {
      errors.push(`${s.name}: weight must be 1-5`);
    }
    if (!s.description || s.description.length < 10) errors.push(`${s.name}: description missing`);
    for (const [kind, refs] of [
      ["implies", s.implies],
      ["part_of", s.partOf],
    ] as const) {
      for (const ref of refs) {
        const target = byName.get(ref);
        if (!target) errors.push(`${s.name}: ${kind} unknown skill ${ref}`);
        else if (target === s) errors.push(`${s.name}: ${kind} itself`);
        else if (kind === "implies" && target.since > s.since) {
          errors.push(`${s.name} (${s.since}) implies ${ref}, released later (${target.since})`);
        }
      }
    }
    for (const [ref, weight] of Object.entries(s.related)) {
      if (!byName.has(ref)) errors.push(`${s.name}: related unknown skill ${ref}`);
      if (!(weight > 0 && weight <= 1)) errors.push(`${s.name}: related ${ref} weight ${weight}`);
      const pair = [s.name, ref].sort().join("|");
      if (seenRelated.has(pair)) errors.push(`related ${s.name} and ${ref} declared twice`);
      seenRelated.add(pair);
    }
  }

  for (const kind of ["implies", "partOf"] as const) {
    const state = new Map<string, "visiting" | "done">();
    const visit = (name: string, path: string[]): void => {
      if (state.get(name) === "done") return;
      if (state.get(name) === "visiting") {
        errors.push(`${kind} cycle: ${[...path, name].join(" -> ")}`);
        return;
      }
      state.set(name, "visiting");
      for (const next of byName.get(name)?.[kind] ?? []) visit(next, [...path, name]);
      state.set(name, "done");
    };
    for (const s of skills) visit(s.name, []);
  }

  if (errors.length > 0) throw new Error(`skills.yaml is invalid:\n  ${errors.join("\n  ")}`);

  const impliedCache = new Map<string, Set<string>>();
  const impliedBy = (name: string): Set<string> => {
    const cached = impliedCache.get(name);
    if (cached) return cached;
    const out = new Set<string>();
    for (const next of byName.get(name)?.implies ?? []) {
      out.add(next);
      for (const deeper of impliedBy(next)) out.add(deeper);
    }
    impliedCache.set(name, out);
    return out;
  };

  return {
    categories,
    skills,
    byName,
    resolve: (name) => byKey.get(skillKey(name)) ?? aliasKeys.get(skillKey(name)),
    impliedBy,
  };
}

export interface OnetTech {
  occupations: string[];
  tech: Record<string, { occupations: string[]; all: number; hot: boolean; demand: boolean }>;
}

export function loadOnet(): OnetTech {
  return JSON.parse(readFileSync(join(SOURCES, "onet-tech.json"), "utf8"));
}

/** Skills whose `onet` name isn't in the O*NET extract (a typo, or O*NET renamed it). */
export function unmatchedOnet(ontology: Ontology, onet: OnetTech): string[] {
  return ontology.skills
    .filter((s) => s.onet && !onet.tech[s.onet])
    .map((s) => `${s.name} -> ${s.onet}`);
}

/**
 * RELATED_TO weights from O*NET: the Jaccard overlap of the computer occupations that list each
 * technology. O*NET's occupations are broad (36 of them list 1,541 technologies), so overlap alone
 * pairs things like Django and Cassandra. A pair is kept only when both skills share a stack slot,
 * so they're real alternatives (MongoDB and Cassandra), and its weight is scaled by `scale` so
 * curated near misses always rank above O*NET ones. Curated pairs are never overridden.
 */
export function onetRelated(
  ontology: Ontology,
  onet: OnetTech,
  minShared = 4,
  minWeight = 0.35,
  scale = 0.6,
): { a: string; b: string; weight: number }[] {
  const curated = new Set(
    ontology.skills.flatMap((s) => Object.keys(s.related).map((r) => [s.name, r].sort().join("|"))),
  );
  const mapped = ontology.skills.filter((s) => s.onet && s.onetRelated && onet.tech[s.onet]);
  const out: { a: string; b: string; weight: number }[] = [];
  for (let i = 0; i < mapped.length; i++) {
    for (let j = i + 1; j < mapped.length; j++) {
      const a = mapped[i] as SkillDef;
      const b = mapped[j] as SkillDef;
      const oa = new Set(onet.tech[a.onet as string]?.occupations);
      const ob = onet.tech[b.onet as string]?.occupations ?? [];
      const shared = ob.filter((o) => oa.has(o)).length;
      const union = oa.size + ob.length - shared;
      const weight = union === 0 ? 0 : shared / union;
      // A skill and one it implies (Ubuntu and Linux) aren't alternatives, so not a near miss.
      const nested =
        ontology.impliedBy(a.name).has(b.name) ||
        ontology.impliedBy(b.name).has(a.name) ||
        a.partOf.includes(b.name) ||
        b.partOf.includes(a.name);
      const substitutes = !nested && a.slots.some((slot) => b.slots.includes(slot));
      const pair = [a.name, b.name].sort().join("|");
      if (substitutes && !curated.has(pair) && shared >= minShared && weight >= minWeight) {
        out.push({ a: a.name, b: b.name, weight: Math.round(weight * scale * 100) / 100 });
      }
    }
  }
  return out;
}

/** 0-1 popularity from O*NET: how many occupations list it, boosted for hot and in-demand. */
export function onetPopularity(skill: SkillDef, onet: OnetTech): number | null {
  const t = skill.onet ? onet.tech[skill.onet] : undefined;
  if (!t) return null;
  const base = Math.min(1, t.all / 100);
  return Math.round(Math.min(1, base + (t.hot ? 0.15 : 0) + (t.demand ? 0.1 : 0)) * 100) / 100;
}
