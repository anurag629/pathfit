// P06.T10: what the key-free UI reads directly from the graph: a node's neighbourhood for the
// explorer, the facts a chat tool wrote and the sentence behind them, the hero personas and the
// job list. Labels can't be query parameters, so a label is checked against KEYS before it's put
// into a query's text.
import type {
  GraphEdge,
  GraphNode,
  JobList,
  JobListItem,
  JobPostView,
  Neighbourhood,
  NodeHit,
  ProvenanceView,
} from "@pathfit/contracts";
import { LABELS, RUNTIME_LABELS, readJobPost } from "@pathfit/core";
import { provenanceOf, SESSION_LABELS } from "@pathfit/loom";
import type { Store } from "@pathfit/relate-kit";
import { HttpError } from "./errors.ts";

/** Each label's key property. Cities use their GeoNames number. */
export const KEYS: Record<string, string> = {
  Builder: "id",
  Skill: "key",
  Category: "name",
  Project: "id",
  Role: "id",
  Company: "id",
  Industry: "name",
  City: "id",
  Country: "code",
  Job: "id",
  School: "id",
  Credential: "id",
  Issuer: "name",
  Language: "code",
  Source: "id",
  Brief: "id",
  SearchRun: "id",
  Application: "id",
  Session: "id",
  Entry: "id",
  ToolCall: "id",
  ToolExecution: "id",
  Confirmation: "id",
};

export const LAYERS = {
  domain: [...Object.values(LABELS), ...RUNTIME_LABELS],
  session: [...SESSION_LABELS],
} as const;
export type Layer = "domain" | "session" | "provenance";

/** Properties too big or too internal to send: embeddings, and long JSON blobs cut short. */
function cleanProps(props: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(props)) {
    if (k === "embedding") continue;
    if (typeof v === "bigint") out[k] = Number(v);
    else if (typeof v === "string" && k.endsWith("_json") && v.length > 4000) {
      out[k] = `${v.slice(0, 4000)}…`;
    } else out[k] = v;
  }
  return out;
}

function labelOf(labels: unknown): string {
  const list = Array.isArray(labels) ? labels.map(String) : [];
  return list.find((l) => l in KEYS) ?? list[0] ?? "Node";
}

function graphNode(labels: unknown, props: Record<string, unknown>): GraphNode {
  const label = labelOf(labels);
  const key = String(props[KEYS[label] ?? "id"] ?? "");
  return { id: `${label}:${key}`, label, key, props: cleanProps(props) };
}

/** "Builder:h-ines" to a label and a typed key, or a 400. */
export function parseNodeRef(ref: string): { label: string; prop: string; key: string | number } {
  const at = ref.indexOf(":");
  const label = at > 0 ? ref.slice(0, at) : "";
  const prop = KEYS[label];
  if (!prop) {
    throw new HttpError(
      400,
      "bad_node",
      `Name a node as Label:key, with one of ${Object.keys(KEYS).join(", ")}.`,
    );
  }
  const raw = ref.slice(at + 1);
  return { label, prop, key: label === "City" ? Number(raw) : raw };
}

function addEdge(edges: GraphEdge[], from: string, type: string, to: string): void {
  const id = `${from}-${type}-${to}`;
  if (!edges.some((e) => e.id === id)) edges.push({ id, type, from, to, props: {} });
}

/**
 * When a node has more neighbours than the limit, these come first: the skill taxonomy and the
 * session chain, then what jobs ask for and builders hold. A skill's hundreds of roles come last.
 */
const FIRST = ["IMPLIES", "RELATED_TO", "ALIAS_OF", "PART_OF", "IN_CATEGORY", "NEXT", "CALLED"];
const JOBS = ["REQUIRES", "POSTED"];
const HELD = ["HAS_SKILL", "LIVES_IN", "BUILT", "WORKED_AS"];

/** At most this many chat executions are drawn, so one busy builder doesn't flood the view. */
const MAX_EXECUTIONS = 4;

/**
 * Provenance is a property, not an edge (D-029); the explorer draws it as one. The centre's own
 * `src` is drawn, and so is every chat execution that wrote a node or relationship in view: an
 * edge's source joins its far end. With the session layer on, each execution also brings the
 * turn behind it: the user's entry, the assistant entry that called the tool, the call, and its
 * confirmation.
 */
async function addProvenance(
  store: Store,
  center: GraphNode,
  nodes: Map<string, GraphNode>,
  edges: GraphEdge[],
  withSession: boolean,
): Promise<void> {
  const carriers = new Map<string, Set<string>>();
  const carry = (src: unknown, node: string) => {
    if (typeof src !== "string" || !src) return;
    const set = carriers.get(src) ?? new Set<string>();
    set.add(node);
    carriers.set(src, set);
  };
  carry(center.props.src, center.id);
  for (const node of nodes.values()) {
    if (node.id !== center.id && String(node.props.src ?? "").startsWith("exec:")) {
      carry(node.props.src, node.id);
    }
  }
  for (const edge of edges) {
    if (String(edge.props.src ?? "").startsWith("exec:")) {
      carry(edge.props.src, edge.from === center.id ? edge.to : edge.from);
    }
  }

  const execIds = [...carriers.keys()].filter((s) => s.startsWith("exec:")).map((s) => s.slice(5));
  const executions = execIds.length
    ? (
        await store.read(
          `MATCH (x:ToolExecution) WHERE x.id IN $ids
           RETURN labels(x) AS labels, properties(x) AS props
           ORDER BY coalesce(x.finished_at, x.started_at, '') DESC
           LIMIT $limit`,
          { ids: execIds, limit: MAX_EXECUTIONS },
        )
      ).rows
    : [];
  for (const row of executions) {
    const node = graphNode(row.labels, row.props as Record<string, unknown>);
    nodes.set(node.id, node);
    for (const carrier of carriers.get(`exec:${node.key}`) ?? []) {
      addEdge(edges, carrier, "SOURCE", node.id);
    }
    if (withSession) await addTurn(store, node, nodes, edges);
  }

  const own = center.props.src;
  if (typeof own === "string" && !own.startsWith("exec:")) {
    const hit = await store.read(
      "MATCH (s:Source {id: $key}) RETURN labels(s) AS labels, properties(s) AS props",
      { key: own },
    );
    const s = hit.rows[0];
    if (s) {
      const node = graphNode(s.labels, s.props as Record<string, unknown>);
      nodes.set(node.id, node);
      addEdge(edges, center.id, "SOURCE", node.id);
    }
  }
}

/** The chat turn behind one execution, drawn with the session graph's own relationships. */
async function addTurn(
  store: Store,
  execution: GraphNode,
  nodes: Map<string, GraphNode>,
  edges: GraphEdge[],
): Promise<void> {
  const row = (
    await store.read(
      `MATCH (x:ToolExecution {id: $id})<-[:EXECUTED_AS]-(c:ToolCall)<-[:CALLED]-(a:Entry)
       MATCH p = (u:Entry)-[:NEXT*0..]->(a)
       WHERE u.kind = 'user' AND u.session = a.session AND u.turn = a.turn
       OPTIONAL MATCH (x)-[:AWAITS]->(f:Confirmation)
       RETURN [n IN nodes(p) | {labels: labels(n), props: properties(n)}] AS entries,
         labels(c) AS cl, properties(c) AS c, labels(f) AS fl, properties(f) AS f
       LIMIT 1`,
      { id: execution.key },
    )
  ).rows[0];
  if (!row) return;
  const entries = (row.entries as { labels: unknown; props: Record<string, unknown> }[]).map((e) =>
    graphNode(e.labels, e.props),
  );
  for (const [i, entry] of entries.entries()) {
    nodes.set(entry.id, entry);
    const prev = entries[i - 1];
    if (prev) addEdge(edges, prev.id, "NEXT", entry.id);
  }
  const call = graphNode(row.cl, row.c as Record<string, unknown>);
  nodes.set(call.id, call);
  const assistant = entries.at(-1);
  if (assistant) addEdge(edges, assistant.id, "CALLED", call.id);
  addEdge(edges, call.id, "EXECUTED_AS", execution.id);
  if (row.f) {
    const confirmation = graphNode(row.fl, row.f as Record<string, unknown>);
    nodes.set(confirmation.id, confirmation);
    addEdge(edges, execution.id, "AWAITS", confirmation.id);
  }
}

export async function neighbourhood(
  store: Store,
  ref: string,
  options: { layers: Layer[]; limit: number },
): Promise<Neighbourhood> {
  const { label, prop, key } = parseNodeRef(ref);
  const found = await store.read(
    `MATCH (n:${label} {${prop}: $key}) RETURN labels(n) AS labels, properties(n) AS props`,
    { key },
  );
  const row = found.rows[0];
  if (!row) throw new HttpError(404, "not_found", `No ${label} ${key}.`);
  const center = graphNode(row.labels, row.props as Record<string, unknown>);
  const nodes = new Map<string, GraphNode>([[center.id, center]]);
  const edges: GraphEdge[] = [];

  const labels = [
    ...(options.layers.includes("domain") ? LAYERS.domain : []),
    ...(options.layers.includes("session") ? LAYERS.session : []),
  ];
  let truncated = false;
  if (labels.length > 0) {
    const rows = (
      await store.read(
        `MATCH (n:${label} {${prop}: $key})-[r]-(m)
         WHERE any(l IN labels(m) WHERE l IN $labels)
         RETURN type(r) AS type, properties(r) AS rprops, startNode(r) = n AS out,
           labels(m) AS labels, properties(m) AS props,
           CASE WHEN type(r) IN $first THEN 0 WHEN type(r) IN $jobs THEN 1
             WHEN type(r) IN $held THEN 2 ELSE 3 END AS rank
         ORDER BY rank
         LIMIT $limit`,
        { key, labels, limit: options.limit + 1, first: FIRST, jobs: JOBS, held: HELD },
      )
    ).rows;
    truncated = rows.length > options.limit;
    for (const r of rows.slice(0, options.limit)) {
      const other = graphNode(r.labels, r.props as Record<string, unknown>);
      nodes.set(other.id, other);
      const [from, to] = r.out ? [center.id, other.id] : [other.id, center.id];
      edges.push({
        id: `${from}-${r.type}-${to}`,
        type: String(r.type),
        from,
        to,
        props: cleanProps(r.rprops as Record<string, unknown>),
      });
    }
  }

  if (options.layers.includes("provenance")) {
    await addProvenance(store, center, nodes, edges, options.layers.includes("session"));
  }
  return { center: center.id, nodes: [...nodes.values()], edges, truncated };
}

/** What to call the nodes chat writes that have no name or title of their own. */
const UNNAMED: Record<string, string> = {
  Brief: "Brief",
  SearchRun: "Search run",
  Application: "Application",
};

/**
 * Where a `src` came from, and everything it wrote. A chat execution ("exec:<id>") names the
 * user's sentence behind it; any other `src` is a seed Source node, returned with its datasets.
 */
export async function provenance(store: Store, src: string): Promise<ProvenanceView> {
  const [origin, source, nodes, rels] = await Promise.all([
    provenanceOf(store, src),
    src.startsWith("exec:")
      ? Promise.resolve(undefined)
      : store.read(
          "MATCH (s:Source {id: $src}) RETURN labels(s) AS labels, properties(s) AS props",
          {
            src,
          },
        ),
    store.read(
      "MATCH (n) WHERE n.src = $src RETURN labels(n) AS labels, properties(n) AS props LIMIT 500",
      { src },
    ),
    store.read(
      `MATCH (a)-[r]->(b) WHERE r.src = $src
       RETURN type(r) AS type, properties(r) AS props,
         labels(a) AS al, a {.id, .key, .name, .code, .title} AS a,
         labels(b) AS bl, b {.id, .key, .name, .code, .title} AS b
       LIMIT 1000`,
      { src },
    ),
  ]);
  const end = (labels: unknown, props: Record<string, unknown>) => {
    const label = labelOf(labels);
    const key = String(props[KEYS[label] ?? "id"] ?? "");
    return {
      ref: `${label}:${key}`,
      name: String(props.name ?? props.title ?? UNNAMED[label] ?? key),
    };
  };
  const seed = source?.rows[0];
  return {
    src,
    origin: origin ?? null,
    source: seed ? graphNode(seed.labels, seed.props as Record<string, unknown>) : null,
    nodes: nodes.rows.map((r) => graphNode(r.labels, r.props as Record<string, unknown>)),
    relationships: rels.rows.map((r) => {
      const a = end(r.al, r.a as Record<string, unknown>);
      const b = end(r.bl, r.b as Record<string, unknown>);
      return {
        type: String(r.type),
        from: a.ref,
        fromName: a.name,
        to: b.ref,
        toName: b.name,
        props: cleanProps(r.props as Record<string, unknown>),
      };
    }),
  };
}

// Finding a node by name ----------------------------------------------------------------------

/** The labels a name finds, in the order a tie is broken. */
const NAMED = [
  "Builder",
  "Skill",
  "Job",
  "Company",
  "Project",
  "City",
  "Country",
  "School",
  "Category",
  "Language",
  "Industry",
] as const;

interface NameRow {
  id: string;
  label: string;
  key: string;
  name: string;
  folded: string;
  alias: string | null;
  detail: string | null;
}

/** Lower case with accents removed, so "ines" finds "Inês". */
export function fold(text: string): string {
  return text.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().trim();
}

const INDEX_MS = 15_000;
const indexes = new WeakMap<Store, { at: number; rows: Promise<NameRow[]> }>();

/**
 * Every named node's name, read once per store and kept for 15 seconds. Three plain reads joined
 * here: a pattern comprehension for each job's company made the one-query version take 4 s.
 */
function nameIndex(store: Store): Promise<NameRow[]> {
  const cached = indexes.get(store);
  if (cached && Date.now() - cached.at < INDEX_MS) return cached.rows;
  const rows = Promise.all([
    store.read(
      `MATCH (n) WHERE ${NAMED.map((l) => `n:${l}`).join(" OR ")}
       RETURN labels(n) AS labels, n {.id, .key, .code, .name, .title, .headline} AS n`,
    ),
    store.read(
      "MATCH (a:Skill)-[:ALIAS_OF]->(c:Skill) RETURN a.key AS alias, c.key AS key, c.name AS name",
    ),
    store.read("MATCH (co:Company)-[:POSTED]->(j:Job) RETURN j.id AS id, co.name AS company"),
  ]).then(([named, aliases, posted]) => {
    const canon = new Map(aliases.rows.map((r) => [String(r.alias), r]));
    const company = new Map(posted.rows.map((r) => [String(r.id), String(r.company)]));
    return named.rows.flatMap((r): NameRow[] => {
      const label = labelOf(r.labels);
      const n = r.n as Record<string, unknown>;
      const name = String(n.name ?? n.title ?? "");
      if (!name) return [];
      const own = String(n[KEYS[label] ?? "id"] ?? "");
      const alias = label === "Skill" ? canon.get(own) : undefined;
      const key = alias ? String(alias.key) : own;
      const detail =
        label === "Job"
          ? (company.get(own) ?? null)
          : label === "Builder"
            ? ((n.headline as string | undefined) ?? null)
            : null;
      return [
        {
          id: `${label}:${key}`,
          label,
          key,
          name: alias ? String(alias.name) : name,
          folded: fold(name),
          alias: alias ? name : null,
          detail,
        },
      ];
    });
  });
  indexes.set(store, { at: Date.now(), rows });
  rows.catch(() => indexes.delete(store));
  return rows;
}

/** Nodes whose name or title matches: exact first, then prefix, then a word's prefix, then anywhere. */
export async function findNodes(store: Store, query: string, limit = 8): Promise<NodeHit[]> {
  const needle = fold(query);
  if (!needle) return [];
  const order = (label: string) => NAMED.indexOf(label as (typeof NAMED)[number]);
  const scored: { row: NameRow; score: number }[] = [];
  for (const row of await nameIndex(store)) {
    const at = row.folded.indexOf(needle);
    if (at < 0) continue;
    const score =
      row.folded === needle
        ? 0
        : at === 0
          ? 1
          : /[\s\-_./(]/.test(row.folded[at - 1] ?? "")
            ? 2
            : 3;
    scored.push({ row, score });
  }
  scored.sort(
    (a, b) =>
      a.score - b.score ||
      order(a.row.label) - order(b.row.label) ||
      a.row.name.length - b.row.name.length ||
      a.row.name.localeCompare(b.row.name),
  );
  const seen = new Set<string>();
  const hits: NodeHit[] = [];
  for (const { row } of scored) {
    if (seen.has(row.id)) continue;
    seen.add(row.id);
    hits.push({
      id: row.id,
      label: row.label,
      key: row.key,
      name: row.name,
      alias: row.alias,
      detail: row.detail,
    });
    if (hits.length >= limit) break;
  }
  return hits;
}

/**
 * Who the UI offers to act as: the hand-written personas (D-034), then people and companies made in
 * chat on this store (P12), newest first, so someone new can come back to their own profile or
 * jobs. Seeded companies without a posted job are left out; a new company shows once it exists.
 */
export async function personas(store: Store) {
  const [builders, companies] = await Promise.all([
    store.read(
      `MATCH (b:Builder)
       WHERE b.src = 'seed:personas' OR b.src STARTS WITH 'exec:'
       OPTIONAL MATCH (b)-[:LIVES_IN]->(c:City)-[:IN]->(k:Country)
       RETURN b.id AS id, b.name AS name, b.headline AS headline, c.name AS city, k.code AS country,
         b.src STARTS WITH 'exec:' AS added
       ORDER BY added, name`,
    ),
    store.read(
      `MATCH (co:Company)
       WHERE co.src = 'seed:personas' OR co.src STARTS WITH 'exec:'
       OPTIONAL MATCH (co)-[:BASED_IN]->(c:City)
       OPTIONAL MATCH (co)-[:POSTED]->(j:Job)
       WITH co, c, j ORDER BY coalesce(j.posted_at, '') DESC, j.id
       WITH co, c, [x IN collect({id: j.id, title: j.title}) WHERE x.id IS NOT NULL] AS jobs
       WHERE size(jobs) > 0 OR co.src STARTS WITH 'exec:'
       RETURN co.id AS id, co.name AS name, c.name AS city, jobs, co.src STARTS WITH 'exec:' AS added
       ORDER BY added, name`,
    ),
  ]);
  return { builders: builders.rows, companies: companies.rows };
}

export interface JobFilters {
  company?: string;
  /** Words that must all appear in the title, the company or the summary. */
  q?: string;
  /** A canonical skill key the job requires. */
  skill?: string;
  /** A GeoNames id or a city name. */
  city?: string;
  remote?: string;
  seniority?: string;
  limit: number;
  offset?: number;
}

/** Posts on Pathfit, newest first (P12): every filter narrows, and `total` counts all matches. */
export async function jobs(store: Store, filters: JobFilters): Promise<JobList> {
  const words = (filters.q ?? "")
    .toLowerCase()
    .split(/\s+/)
    .map((w) => w.trim())
    .filter(Boolean)
    .slice(0, 8);
  const city = filters.city?.trim() ?? "";
  const result = await store.read(
    `MATCH (co:Company)-[:POSTED]->(j:Job)
     WHERE ($company IS NULL OR co.id = $company)
       AND ($seniority IS NULL OR j.seniority = $seniority)
       AND ($remote IS NULL OR j.remote = $remote)
       AND ($skill IS NULL OR size([(j)-[:REQUIRES]->(s:Skill) WHERE s.key = $skill | 1]) > 0)
     WITH co, j, toLower(j.title + ' ' + co.name + ' ' + coalesce(j.summary, '')) AS hay
     WHERE all(w IN $words WHERE hay CONTAINS w)
     OPTIONAL MATCH (j)-[:LOCATED_IN]->(c:City)-[:IN]->(k:Country)
     WITH co, j, c, k
     WHERE $city IS NULL OR c.id = $cityId OR toLower(c.name) = $city
     WITH co, j, c, k ORDER BY coalesce(j.posted_at, '') DESC, j.id
     WITH collect({
       id: j.id, title: j.title, company_id: co.id, company: co.name, city: c.name,
       country: k.code, seniority: j.seniority, remote: j.remote, engagement: j.engagement,
       posted_at: j.posted_at, budget_min: j.budget_min, budget_max: j.budget_max,
       budget_unit: j.budget_unit, currency: j.currency, src: j.src,
       must: [(j)-[r:REQUIRES]->(s:Skill) WHERE r.must_have | s.name]
     }) AS rows
     RETURN size(rows) AS total, rows[$offset..$end] AS page`,
    {
      company: filters.company ?? null,
      seniority: filters.seniority ?? null,
      remote: filters.remote ?? null,
      skill: filters.skill ?? null,
      words,
      city: city ? city.toLowerCase() : null,
      cityId: /^\d+$/.test(city) ? Number(city) : -1,
      offset: filters.offset ?? 0,
      end: (filters.offset ?? 0) + filters.limit,
    },
  );
  const row = result.rows[0];
  return {
    total: Number(row?.total ?? 0),
    jobs: ((row?.page as JobListItem[] | undefined) ?? []).map((j) => ({
      ...j,
      must: [...(j.must ?? [])].sort(),
    })),
  };
}

/** One post with everything a reader needs, or undefined for an unknown id. */
export async function jobPost(store: Store, id: string): Promise<JobPostView | undefined> {
  return readJobPost(store, id);
}
