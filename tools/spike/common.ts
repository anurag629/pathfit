// Helpers shared by the Relate spike (P01) and the provider and embedding spike (P02).
import { appendFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

export const SPIKE_ROOT = import.meta.dirname;
export const REPO_ROOT = join(SPIKE_ROOT, "..", "..");
export const PLATFORM = `${process.platform}-${process.arch}`;
const RESULTS_DIR = join(SPIKE_ROOT, ".results");

/** Appends one measurement to tools/spike/.results/<platform>.jsonl and prints it, for plan/spikes/. */
export function record(check: string, value: unknown): void {
  mkdirSync(RESULTS_DIR, { recursive: true });
  const line = JSON.stringify(
    { at: new Date().toISOString(), platform: PLATFORM, check, value },
    (_key, v) => (typeof v === "bigint" ? `${v}n` : v),
  );
  appendFileSync(join(RESULTS_DIR, `${PLATFORM}.jsonl`), `${line}\n`);
  console.log(`[spike] ${check}: ${line}`);
}

export function percentile(values: number[], p: number): number {
  const sorted = [...values].sort((a, b) => a - b);
  const index = Math.min(sorted.length - 1, Math.max(0, Math.ceil((p / 100) * sorted.length) - 1));
  return sorted[index] ?? Number.NaN;
}

/** mulberry32: a small seeded generator so every platform builds the same data. */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
