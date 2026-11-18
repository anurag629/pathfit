// P03.T07: what the server's /health shows: what's in the store, how big it is, which versions.
import { readdirSync, statSync } from "node:fs";
import { join } from "node:path";
import type { QueueStats } from "./queue.ts";
import type { Store } from "./store.ts";
import { num } from "./values.ts";

export interface Health {
  path: string;
  readOnly: boolean;
  uptimeMs: number;
  bytesOnDisk: number;
  labels: Record<string, number>;
  relationships: Record<string, number>;
  meta: Record<string, unknown> | null;
  queue: QueueStats | undefined;
}

function bytesOnDisk(path: string): number {
  const stat = statSync(path);
  if (!stat.isDirectory()) return stat.size;
  let total = 0;
  for (const entry of readdirSync(path)) total += bytesOnDisk(join(path, entry));
  return total;
}

export async function health(store: Store): Promise<Health> {
  const [labels, relationships, meta] = await Promise.all([
    store.read("MATCH (n) UNWIND labels(n) AS label RETURN label, count(*) AS n"),
    store.read("MATCH ()-[r]->() RETURN type(r) AS type, count(*) AS n"),
    store.read("MATCH (m:Meta {key: 'store'}) RETURN m"),
  ]);
  const metaNode = meta.rows[0]?.m as { properties?: Record<string, unknown> } | undefined;
  return {
    path: store.path,
    readOnly: store.readOnly,
    uptimeMs: Date.now() - store.openedAt,
    bytesOnDisk: bytesOnDisk(store.path),
    labels: Object.fromEntries(labels.rows.map((r) => [String(r.label), num(r.n)])),
    relationships: Object.fromEntries(relationships.rows.map((r) => [String(r.type), num(r.n)])),
    meta: metaNode?.properties ?? null,
    queue: store.queueStats,
  };
}
