// P04.AC5: runs the golden queries against a store and returns their rows, so a test can check
// them and `pnpm data:check` can compare two builds (AC1).
import { loadQueries, type Store } from "@pathfit/relate-kit";

export const GOLDEN = loadQueries(import.meta.dirname);

export type GoldenResults = Record<string, Record<string, unknown>[]>;

export async function runGolden(store: Store): Promise<GoldenResults> {
  const out: GoldenResults = {};
  for (const [name, query] of Object.entries(GOLDEN)) {
    const result = await store.run(query, {});
    // Rows are sorted so UNION queries compare equal across builds (AC1).
    out[name] = result.rows
      .map((row) =>
        Object.fromEntries(
          Object.entries(row).map(([k, v]) => [k, typeof v === "bigint" ? Number(v) : v]),
        ),
      )
      .sort((a, b) => JSON.stringify(a).localeCompare(JSON.stringify(b)));
  }
  return out;
}
