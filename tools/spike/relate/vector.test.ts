// P01.T04: a 384-dimension cosine vector index over 5k nodes, filtered SEARCH, exactness, latency.
import { Database } from "@relate/relate";
import { describe, expect, it } from "vitest";
import { percentile, record, seededRandom } from "./helpers.ts";

const COUNT = 5000;
const DIMS = 384;
const KINDS = ["builder", "job", "project"];

function unitVector(random: () => number): number[] {
  const v = Array.from({ length: DIMS }, () => random() * 2 - 1);
  const norm = Math.hypot(...v);
  return v.map((x) => x / norm);
}

function cosine(a: number[], b: number[]): number {
  let dot = 0;
  for (let i = 0; i < a.length; i++) dot += (a[i] ?? 0) * (b[i] ?? 0);
  return dot;
}

describe("T04 vector search", { timeout: 300_000 }, () => {
  it("finds the same top 10 as brute force, with a property filter", () => {
    const random = seededRandom(384);
    const docs = Array.from({ length: COUNT }, (_, id) => ({
      id,
      kind: KINDS[id % KINDS.length] as string,
      embedding: unitVector(random),
    }));
    const conn = Database.open(":memory:").connect();

    let start = performance.now();
    for (let i = 0; i < docs.length; i += 500) {
      conn.query(
        "UNWIND $rows AS r CREATE (:Doc {id: r.id, kind: r.kind, embedding: r.embedding})",
        {
          rows: docs.slice(i, i + 500),
        },
      );
    }
    const insertMs = performance.now() - start;

    start = performance.now();
    conn.query(
      "CREATE VECTOR INDEX doc_vec IF NOT EXISTS FOR (d:Doc) ON (d.embedding) WITH [d.kind] " +
        "OPTIONS {indexConfig: {`vector.dimensions`: 384, `vector.similarity_function`: 'cosine'}}",
    );
    const indexMs = performance.now() - start;

    const search =
      "MATCH (d:Doc) SEARCH d IN (VECTOR INDEX doc_vec FOR $q WHERE d.kind = $kind LIMIT 10) " +
      "SCORE AS score RETURN d.id AS id, score ORDER BY score DESC";

    const latencies: number[] = [];
    let mismatches = 0;
    for (let q = 0; q < 50; q++) {
      const query = unitVector(random);
      const kind = KINDS[q % KINDS.length] as string;
      const t = performance.now();
      const rows = conn.query(search, { q: query, kind }).rows;
      latencies.push(performance.now() - t);

      const expected = docs
        .filter((d) => d.kind === kind)
        .map((d) => ({ id: d.id, score: cosine(query, d.embedding) }))
        .sort((a, b) => b.score - a.score)
        .slice(0, 10)
        .map((d) => d.id);
      const got = rows.map((r) => r.id);
      if (JSON.stringify(got) !== JSON.stringify(expected)) mismatches++;
    }

    record("T04 vector search, 5k x 384", {
      insertMs: Math.round(insertMs),
      indexMs: Math.round(indexMs),
      p50Ms: Number(percentile(latencies, 50).toFixed(2)),
      p95Ms: Number(percentile(latencies, 95).toFixed(2)),
      mismatchedQueries: mismatches,
    });
    expect(mismatches).toBe(0);
  });
});
