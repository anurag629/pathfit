// P07.T03 to T05: the graph facts a score is made of. Each query starts from the selective side
// (skills, industries, an index) and narrows builders with `b.id IN $ids`; starting from the
// builders was 10 to 100 times slower on v1 (D-037). The queries run in parallel: every read
// has its own connection.
import { num, type Store } from "@pathfit/relate-kit";
import type { Brief } from "./brief.ts";
import { numOrNull, Q, str, strings, strOrNull } from "./queries.ts";
import type {
  BuilderFacts,
  Claim,
  DomainRole,
  EvidenceItem,
  Reach,
  ReachPath,
  SkillRef,
} from "./types.ts";

const TIER_ORDER = { direct: 0, alias: 1, implies: 2, near_miss: 3 } as const;

/** Every way to reach each requirement key, strongest tier and shortest path first. */
export async function reachOf(store: Store, keys: string[]): Promise<Reach> {
  const all = new Map<string, ReachPath[]>(keys.map((k) => [k, []]));
  if (keys.length === 0) return all;
  for (const row of (await store.run(Q.reach, { keys })).rows) {
    const path = strings(row.path);
    const names = strings(row.names);
    all.get(str(row.req))?.push({
      req: str(row.req),
      tier: str(row.tier) as ReachPath["tier"],
      path: path.map((key, i) => ({ key, name: names[i] ?? key })),
      weight: Number(numOrNull(row.weight) ?? 1),
    });
  }
  const reach: Reach = new Map();
  for (const [req, paths] of all) {
    paths.sort(
      (a, b) =>
        TIER_ORDER[a.tier] - TIER_ORDER[b.tier] ||
        a.path.length - b.path.length ||
        b.weight - a.weight ||
        a.path
          .map((s) => s.key)
          .join(">")
          .localeCompare(b.path.map((s) => s.key).join(">")),
    );
    // One path per tier and skill held: the shortest. Debezium reaches Kafka in two hops through
    // Kafka Connect; a longer path through the same skill adds nothing.
    const seen = new Set<string>();
    reach.set(
      req,
      paths.filter((p) => {
        const holder = `${p.tier}|${p.path[0]?.key}`;
        if (seen.has(holder)) return false;
        seen.add(holder);
        return true;
      }),
    );
  }
  return reach;
}

/** The skills a builder would hold to reach these requirements (the first step of each path). */
export function heldKeys(reach: Reach, only?: (req: string) => boolean): string[] {
  const out = new Set<string>();
  for (const [req, paths] of reach) {
    if (only && !only(req)) continue;
    for (const p of paths) if (p.path[0]) out.add(p.path[0].key);
  }
  return [...out].sort();
}

/** Skill key to name, from every path in the reach. */
export function skillNames(reach: Reach): Map<string, string> {
  const out = new Map<string, string>();
  for (const paths of reach.values()) {
    for (const p of paths) for (const s of p.path) out.set(s.key, s.name);
  }
  return out;
}

/**
 * Claims, evidence counts, place and domain roles for each builder, over the given skill keys.
 * `details` also reads each project and role (titles, dates, sources); a search asks for those
 * only for the page it returns. Builders without a home city are left out (every stored
 * builder has one, P04).
 */
export async function factsFor(
  store: Store,
  ids: string[],
  keys: string[],
  brief: Pick<Brief, "domains" | "location">,
  names: Map<string, string>,
  options: { details?: boolean } = {},
): Promise<Map<string, BuilderFacts>> {
  const out = new Map<string, BuilderFacts>();
  if (ids.length === 0) return out;
  const point = brief.location ?? null;
  const [claims, counts, details, places, domain] = await Promise.all([
    keys.length > 0 ? store.run(Q.claims, { ids, keys }) : undefined,
    keys.length > 0 ? store.run(Q.evidence_counts, { ids, keys }) : undefined,
    keys.length > 0 && options.details ? evidenceFor(store, ids, keys, names) : undefined,
    store.run(Q.places, { ids, lat: point?.lat ?? null, lon: point?.lon ?? null }),
    brief.domains.length > 0 ? store.run(Q.domain, { ids, industries: brief.domains }) : undefined,
  ]);

  for (const row of places.rows) {
    const id = str(row.builder);
    out.set(id, {
      id,
      name: str(row.name),
      headline: str(row.headline),
      years: numOrNull(row.years) ?? 0,
      seniority: str(row.seniority),
      rate: numOrNull(row.rate),
      availability: strOrNull(row.availability),
      engagements: strings(row.engagements),
      workModes: strings(row.work_modes),
      relocate: row.relocate === true,
      src: str(row.src),
      city: str(row.city),
      country: str(row.country),
      tz: str(row.tz),
      distanceKm: row.km === null || row.km === undefined ? null : Math.round(num(row.km)),
      claims: new Map(),
      counts: new Map(),
      evidence: details?.get(id) ?? new Map(),
      domain: [],
    });
  }

  for (const row of claims?.rows ?? []) {
    const facts = out.get(str(row.builder));
    if (!facts) continue;
    const claim: Claim = {
      skill: str(row.skill),
      level: numOrNull(row.level) ?? 1,
      years: numOrNull(row.years) ?? 0,
      lastUsed: numOrNull(row.last_used) ?? 0,
      basis: str(row.basis),
      src: str(row.src),
    };
    facts.claims.set(claim.skill, claim);
  }

  for (const row of counts?.rows ?? []) {
    const facts = out.get(str(row.builder));
    if (!facts) continue;
    const skill = str(row.skill);
    const count = facts.counts.get(skill) ?? { projects: 0, roles: 0 };
    if (str(row.kind) === "role") count.roles += numOrNull(row.n) ?? 0;
    else count.projects += numOrNull(row.n) ?? 0;
    facts.counts.set(skill, count);
  }

  for (const row of domain?.rows ?? []) {
    const facts = out.get(str(row.builder));
    if (!facts) continue;
    const role: DomainRole = {
      industry: str(row.industry),
      company: str(row.company),
      role: str(row.role),
      from: str(row.from),
      to: strOrNull(row.to),
      src: str(row.src),
    };
    facts.domain.push(role);
  }
  for (const facts of out.values()) facts.domain.sort(newestFirst);
  return out;
}

/** The projects and roles behind each builder's skills, newest first. */
export async function evidenceFor(
  store: Store,
  ids: string[],
  keys: string[],
  names: Map<string, string>,
): Promise<Map<string, Map<string, EvidenceItem[]>>> {
  const out = new Map<string, Map<string, EvidenceItem[]>>();
  if (ids.length === 0 || keys.length === 0) return out;
  for (const row of (await store.run(Q.evidence, { ids, keys })).rows) {
    const builder = str(row.builder);
    const skill: SkillRef = {
      key: str(row.skill),
      name: names.get(str(row.skill)) ?? str(row.skill),
    };
    const bySkill = out.get(builder) ?? new Map<string, EvidenceItem[]>();
    const list = bySkill.get(skill.key) ?? [];
    list.push({
      kind: str(row.kind) === "role" ? "role" : "project",
      id: str(row.id),
      title: str(row.title),
      from: str(row.from),
      to: strOrNull(row.to),
      src: str(row.src),
      skill,
    });
    bySkill.set(skill.key, list);
    out.set(builder, bySkill);
  }
  for (const bySkill of out.values()) for (const list of bySkill.values()) list.sort(newestFirst);
  return out;
}

/** Open-ended first, then the latest end, then the latest start, then id: a stable order. */
export function newestFirst(
  a: { from: string; to: string | null; id?: string; role?: string },
  b: { from: string; to: string | null; id?: string; role?: string },
): number {
  const end = (x: { to: string | null }) => x.to ?? "9999-99";
  return (
    end(b).localeCompare(end(a)) ||
    b.from.localeCompare(a.from) ||
    (a.id ?? a.role ?? "").localeCompare(b.id ?? b.role ?? "")
  );
}
