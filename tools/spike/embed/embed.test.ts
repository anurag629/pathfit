// P02.T06: MiniLM loads with no network, gives the same vectors on every platform, truncates at
// 256 tokens, and embeds 3k short texts in under 60 s.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  cosineDistance,
  DIMENSIONS,
  DTYPE,
  type Embedder,
  loadEmbedder,
  MAX_TOKENS,
  MODEL_REVISION,
  modelsDir,
} from "@pathfit/embed";
import { beforeAll, describe, expect, test } from "vitest";
import { percentile, record } from "../common.ts";
import { corpus, GOLDEN_TEXTS, longText } from "./texts.ts";

const dir = modelsDir();
const golden = JSON.parse(readFileSync(join(import.meta.dirname, "golden.json"), "utf8"));
const DRIFT_BUDGET = 1e-3;
const BATCH = 32;
const emulated = process.env.SPIKE_EMULATED === "1";

if (!dir) {
  console.warn("[spike] embedding tests skipped: run `node tools/models/fetch.mjs` first");
}

function mean(values: number[]): number {
  return values.reduce((sum, v) => sum + v, 0) / values.length;
}

describe.skipIf(!dir)("MiniLM embeddings", () => {
  let embedder: Embedder;

  beforeAll(async () => {
    // Any network call while loading fails the run, on top of allowRemoteModels = false.
    const realFetch = globalThis.fetch;
    globalThis.fetch = (() => {
      throw new Error("network used while loading the model");
    }) as typeof fetch;
    try {
      const started = performance.now();
      embedder = await loadEmbedder(dir as string);
      record("embed load ms", Math.round(performance.now() - started));
    } finally {
      globalThis.fetch = realFetch;
    }
  }, 120_000);

  test("golden file matches the pinned model", () => {
    expect(golden.revision).toBe(MODEL_REVISION);
    expect(golden.dtype).toBe(DTYPE);
    expect(golden.texts).toEqual(GOLDEN_TEXTS);
  });

  test(`vectors match the darwin golden within ${DRIFT_BUDGET}`, async () => {
    const vectors = await embedder.embed(GOLDEN_TEXTS);
    const drifts = vectors.map((v, i) => cosineDistance(v, golden.vectors[i]));
    for (const v of vectors) {
      expect(v.length).toBe(DIMENSIONS);
      expect(Math.hypot(...v)).toBeCloseTo(1, 5);
    }
    const max = Math.max(...drifts);
    record(`embed drift vs ${golden.platform}`, { max, mean: mean(drifts) });
    expect(max).toBeLessThan(DRIFT_BUDGET);
  });

  test("a text embeds the same alone and inside a padded batch", async () => {
    const [alone] = await embedder.embed([GOLDEN_TEXTS[0] as string]);
    const batch = await embedder.embed(GOLDEN_TEXTS);
    const distance = cosineDistance(alone as Float32Array, batch[0] as Float32Array);
    record("embed alone vs batch", distance);
    expect(distance).toBeLessThan(1e-5);
  });

  test(`input is cut at ${MAX_TOKENS} tokens`, async () => {
    const long = longText();
    const tokens = embedder.tokenCount(long);
    expect(tokens).toBeGreaterThan(MAX_TOKENS);
    // Anything after token 256 can't change the vector.
    const [a, b] = await embedder.embed([
      long,
      `${long} Also wrote Haskell compilers on weekends.`,
    ]);
    const distance = cosineDistance(a as Float32Array, b as Float32Array);
    record("embed truncation", { tokens, distanceWithExtraTail: distance });
    expect(distance).toBeLessThan(1e-6);
  });

  test("related texts are closer than unrelated ones", async () => {
    const [query, near, far] = await embedder.embed([
      "frontend developer who knows React",
      "React and Next.js",
      "Data engineer: Airflow, dbt, Snowflake",
    ]);
    expect(cosineDistance(query as Float32Array, near as Float32Array)).toBeLessThan(
      cosineDistance(query as Float32Array, far as Float32Array),
    );
  });

  test(`3,000 short texts${emulated ? " (timed only, emulated)" : " in under 60 s"}`, async () => {
    const texts = corpus();
    const batchTimes: number[] = [];
    const started = performance.now();
    let count = 0;
    for (let i = 0; i < texts.length; i += BATCH) {
      const t0 = performance.now();
      count += (await embedder.embed(texts.slice(i, i + BATCH))).length;
      batchTimes.push(performance.now() - t0);
    }
    const seconds = (performance.now() - started) / 1000;
    record("embed 3k texts", {
      seconds: Math.round(seconds * 100) / 100,
      batch: BATCH,
      batchMsP50: Math.round(percentile(batchTimes, 50)),
      batchMsP95: Math.round(percentile(batchTimes, 95)),
      emulated,
    });
    expect(count).toBe(3000);
    if (!emulated) expect(seconds).toBeLessThan(60);
  }, 600_000);
});
