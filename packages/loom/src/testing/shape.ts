// P05.AC3: the structural shape of a session in the graph, without ids, texts or timings, so a
// fake-provider run and a real-provider run can be compared.
import type { Store } from "@pathfit/relate-kit";
import { entriesFrom } from "../entries.ts";
import { provenanceOf, srcFor } from "../provenance.ts";

export interface SessionShape {
  /** "turn:kind" for each entry, in order. */
  entries: string[];
  /** The tool names each model response called. */
  steps: string[][];
  executions: string[];
  confirmations: string[];
  /** Relationship types inside the session's own subgraph. */
  relationships: string[];
  /** Domain nodes and relationships whose src names one of this session's executions. */
  facts: { nodes: number; relationships: number };
  /** Every execution that wrote a fact leads back to a user message. */
  provenance: boolean;
}

const REL_QUERIES = [
  "MATCH (:Session {id: $id})-[r]->() RETURN DISTINCT type(r) AS t",
  "MATCH (:Entry {session: $id})-[r]->() RETURN DISTINCT type(r) AS t",
  "MATCH (:Entry {session: $id})-[:CALLED]->(:ToolCall)-[r]->() RETURN DISTINCT type(r) AS t",
  "MATCH (:ToolExecution {session: $id})-[r]->() RETURN DISTINCT type(r) AS t",
];

export async function shapeOf(store: Store, id: string): Promise<SessionShape> {
  const entries = await entriesFrom(store, id, 1);
  const calls = entries.flatMap((e) => e.calls);
  const relationships = new Set<string>();
  for (const q of REL_QUERIES) {
    for (const row of (await store.read(q, { id })).rows) relationships.add(String(row.t));
  }
  const srcs = calls.map((c) => srcFor(c.execution.id));
  const nodes = await store.read("MATCH (n) WHERE n.src IN $srcs RETURN n.src AS src", { srcs });
  const rels = await store.read("MATCH ()-[r]->() WHERE r.src IN $srcs RETURN r.src AS src", {
    srcs,
  });
  const writers = new Set([...nodes.rows, ...rels.rows].map((r) => String(r.src)));
  let provenance = true;
  for (const src of writers) {
    const found = await provenanceOf(store, src);
    if (!found?.user_text) provenance = false;
  }
  return {
    entries: entries.map((e) => `${e.turn}:${e.kind}`),
    steps: entries
      .filter((e) => e.kind === "assistant")
      .map((e) => e.calls.map((c) => c.call.name)),
    executions: calls.map((c) => c.execution.status),
    confirmations: calls.flatMap((c) => (c.confirmation ? [c.confirmation.state] : [])),
    relationships: [...relationships].sort(),
    facts: { nodes: nodes.rows.length, relationships: rels.rows.length },
    provenance,
  };
}
