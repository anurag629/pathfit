// P04.T08: runs the golden queries against a store and returns their rows, so a test can check
// thresholds and `pnpm data:check` can compare two builds (AC1).
import { forStore, loadEmbedder, modelsDir } from "@pathfit/embed";
import { loadQueries, type Store } from "@pathfit/relate-kit";

export const GOLDEN = loadQueries(import.meta.dirname);

/** The query text the ClickHouse vector trap embeds. */
export const CLICKHOUSE_QUERY = "ClickHouse analytics database";

export type GoldenResults = Record<string, Record<string, unknown>[]>;

export async function runGolden(store: Store): Promise<GoldenResults> {
  const out: GoldenResults = {};
  let vector: number[] | undefined;
  for (const [name, query] of Object.entries(GOLDEN)) {
    const params: Record<string, number[]> = {};
    if (query.params.includes("vector")) {
      if (!vector) {
        const dir = modelsDir();
        if (!dir) continue;
        const [v] = await (await loadEmbedder(dir)).embed([CLICKHOUSE_QUERY]);
        vector = forStore(v as Float32Array);
      }
      params.vector = vector;
    }
    const result = await store.run(query, params);
    out[name] = result.rows.map((row) =>
      Object.fromEntries(
        Object.entries(row).map(([k, v]) => [k, typeof v === "bigint" ? Number(v) : v]),
      ),
    );
  }
  return out;
}
