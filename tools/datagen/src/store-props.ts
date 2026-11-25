// The text held in a store's properties, read-only, for the scans of the committed stores
// (cleanroom-scan.ts, keyscan.ts). A store is compressed, so a term inside one is invisible to
// grep, and a raw byte scan finds false hits in compressed pages.
import { openReadOnly } from "@pathfit/relate-kit";

export interface StoreProp {
  /** Where the property is: labels, id and key for a node, type and key for a relationship. */
  where: string;
  text: string;
}

const textOf = (value: unknown) =>
  typeof value === "string" ? value : Array.isArray(value) ? JSON.stringify(value) : "";

/** Every node and relationship property that holds text, except the embeddings. */
export async function storeProps(file: string) {
  const store = openReadOnly(file);
  try {
    const props: StoreProp[] = [];
    const nodes = await store.read(
      "MATCH (n) RETURN labels(n) AS labels, elementId(n) AS eid, properties(n) AS props",
      {},
    );
    for (const row of nodes.rows) {
      const all = (row.props ?? {}) as Record<string, unknown>;
      const id = all.id ?? all.key ?? row.eid;
      for (const [key, value] of Object.entries(all)) {
        const text = key === "embedding" ? "" : textOf(value);
        if (text) {
          props.push({
            where: `${(row.labels as string[]).join(":")} ${String(id).slice(0, 40)} .${key}`,
            text,
          });
        }
      }
    }
    const rels = await store.read(
      "MATCH ()-[r]->() RETURN type(r) AS type, properties(r) AS props",
      {},
    );
    for (const row of rels.rows) {
      for (const [key, value] of Object.entries((row.props ?? {}) as Record<string, unknown>)) {
        const text = textOf(value);
        if (text) props.push({ where: `relationship ${String(row.type)} .${key}`, text });
      }
    }
    return { props, nodes: nodes.rows.length, relationships: rels.rows.length };
  } finally {
    await store.close();
  }
}
