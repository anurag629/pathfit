// P06.T10: what the key-free UI reads directly from the graph: a node's neighbourhood for the
// explorer, the facts a chat tool wrote and the sentence behind them, the hero personas and the
// job list. Labels can't be query parameters, so a label is checked against KEYS before it's put
// into a query's text.
import type { GraphEdge, GraphNode, Neighbourhood } from "@pathfit/contracts";
import { LABELS, RUNTIME_LABELS } from "@pathfit/core";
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
           labels(m) AS labels, properties(m) AS props
         LIMIT $limit`,
        { key, labels, limit: options.limit + 1 },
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

  // Provenance is a property, not an edge (D-029); the explorer draws it as one.
  const src = center.props.src;
  if (options.layers.includes("provenance") && typeof src === "string") {
    const target = src.startsWith("exec:")
      ? { label: "ToolExecution", key: src.slice(5) }
      : { label: "Source", key: src };
    const hit = await store.read(
      `MATCH (s:${target.label} {id: $key}) RETURN labels(s) AS labels, properties(s) AS props`,
      { key: target.key },
    );
    const s = hit.rows[0];
    if (s) {
      const node = graphNode(s.labels, s.props as Record<string, unknown>);
      nodes.set(node.id, node);
      edges.push({
        id: `${center.id}-SOURCE-${node.id}`,
        type: "SOURCE",
        from: center.id,
        to: node.id,
        props: {},
      });
    }
  }
  return { center: center.id, nodes: [...nodes.values()], edges, truncated };
}

/** The user's sentence behind a chat-written fact, and every node and relationship it wrote. */
export async function provenance(store: Store, src: string) {
  const [origin, nodes, rels] = await Promise.all([
    provenanceOf(store, src),
    store.read(
      "MATCH (n) WHERE n.src = $src RETURN labels(n) AS labels, properties(n) AS props LIMIT 500",
      { src },
    ),
    store.read(
      `MATCH (a)-[r]->(b) WHERE r.src = $src
       RETURN type(r) AS type, properties(r) AS props, labels(a) AS al, a {.id, .key, .name, .code} AS a,
         labels(b) AS bl, b {.id, .key, .name, .code} AS b
       LIMIT 1000`,
      { src },
    ),
  ]);
  const ref = (labels: unknown, props: Record<string, unknown>) => {
    const label = labelOf(labels);
    return `${label}:${String(props[KEYS[label] ?? "id"] ?? "")}`;
  };
  return {
    src,
    origin: origin ?? null,
    nodes: nodes.rows.map((r) => graphNode(r.labels, r.props as Record<string, unknown>)),
    relationships: rels.rows.map((r) => ({
      type: String(r.type),
      from: ref(r.al, r.a as Record<string, unknown>),
      to: ref(r.bl, r.b as Record<string, unknown>),
      props: cleanProps(r.props as Record<string, unknown>),
    })),
  };
}

/** The hand-written personas the UI offers to act as (D-034). */
export async function personas(store: Store) {
  const [builders, companies] = await Promise.all([
    store.read(
      `MATCH (b:Builder)-[:LIVES_IN]->(c:City)-[:IN]->(k:Country)
       WHERE b.src = 'seed:personas'
       RETURN b.id AS id, b.name AS name, b.headline AS headline, c.name AS city, k.code AS country
       ORDER BY name`,
    ),
    store.read(
      `MATCH (co:Company)-[:POSTED]->(j:Job)
       WHERE co.src = 'seed:personas'
       OPTIONAL MATCH (co)-[:BASED_IN]->(c:City)
       WITH co, c, j ORDER BY j.id
       RETURN co.id AS id, co.name AS name, c.name AS city,
         collect({id: j.id, title: j.title}) AS jobs
       ORDER BY name`,
    ),
  ]);
  return { builders: builders.rows, companies: companies.rows };
}

export async function jobs(store: Store, options: { company?: string; limit: number }) {
  const rows = await store.read(
    `MATCH (co:Company)-[:POSTED]->(j:Job)
     WHERE $company IS NULL OR co.id = $company
     OPTIONAL MATCH (j)-[:LOCATED_IN]->(c:City)
     RETURN j.id AS id, j.title AS title, co.id AS company_id, co.name AS company,
       c.name AS city, j.seniority AS seniority, j.remote AS remote,
       [(j)-[r:REQUIRES]->(s:Skill) WHERE r.must_have | s.name] AS must
     ORDER BY id
     LIMIT $limit`,
    { company: options.company ?? null, limit: options.limit },
  );
  return rows.rows;
}
