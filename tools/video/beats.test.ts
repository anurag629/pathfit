// P11.T02: the numbers the video's voice says, checked on the committed store before any chat
// (plan/video/script.md, "Numbers the voiceover says"). A data or ranker change that breaks the
// story fails here, named by the script line to fix, before anything is captured or rendered.
// The numbers that exist only after Inês's chat (match at 66, her jobs, AWS opening 25) are
// asserted by the live capture, apps/web/e2e/capture/capture.spec.ts. Who matches through which tier
// is held by packages/pathfit/src/match/golden.test.ts.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { beforeAll, describe, expect, test } from "vitest";
import { type Brief, briefFromJob } from "../../packages/pathfit/src/match/brief.ts";
import { Q } from "../../packages/pathfit/src/match/queries.ts";
import {
  explain,
  type SearchResult,
  search,
  type VectorHit,
  vectorOnly,
} from "../../packages/pathfit/src/match/search.ts";
import { type NamedQuery, openReadOnly, parseQuery } from "../../packages/relate-kit/src/index.ts";

const ROOT = join(import.meta.dirname, "..", "..");
const JOB = "h-j-analytics";
const silent = { info() {}, warn() {} };

describe("the video's numbers on data/pathfit.rl", () => {
  const store = openReadOnly(join(ROOT, "data", "pathfit.rl"), { log: silent });
  let brief: Brief;
  let vector: VectorHit[];
  let ranked: SearchResult;

  beforeAll(async () => {
    const found = await briefFromJob(store, JOB);
    if (!found) throw new Error(`no job ${JOB} in the store`);
    brief = found;
    // What the landing page and /results?view=vector show (GET /api/jobs/:id/compare).
    vector = await vectorOnly(store, brief, 10);
    ranked = await search(store, brief, { limit: 500, ranksFor: vector.map((v) => v.id) });
  }, 120_000);

  const at = (id: string) => ranked.results.find((r) => r.builder.id === id);

  test("cut 0:00: vector search puts Lena first, and Pathfit ranks her 103rd", () => {
    expect(vector[0]?.id, "cut 0:00 'Lena comes first'").toBe("h-lena");
    expect(ranked.positions?.["h-lena"]?.rank, "cut 0:00 'Pathfit ranks her 103rd'").toBe(103);
    expect(
      at("h-lena")?.missing.map((m) => m.key),
      "cut 0:00 'no ClickHouse'",
    ).toEqual(["clickhouse"]);
  });

  test("cut 0:25: Inês starts as a partial fit at 40", async () => {
    // Not recalled for this job before her chat, so scored the way her routes panel scores her
    // (GET /api/explain).
    const ines = await explain(store, brief, "h-ines");
    expect(ines?.label, "cut 0:25 'Partial becomes Match'").toBe("partial");
    expect(ines?.score, "script: Inês 'partial (40)'").toBe(40);
  });

  test("cut 0:55: 316 builders ranked, and Joris leads with both must-haves met directly", () => {
    expect(ranked.total, "cut 0:55 'ranks 316 builders by route'").toBe(316);
    const joris = ranked.results[0];
    expect(joris?.builder.id, "cut 0:55 'Joris leads'").toBe("h-joris");
    expect(joris?.score, "walkthrough 1:45 'Joris at 95'").toBe(95);
    const musts = joris?.requirements.filter((r) => r.must).map((r) => [r.key, r.tier]);
    expect(musts, "cut 0:55 'both must-haves met directly'").toEqual([
      ["apache kafka", "direct"],
      ["clickhouse", "direct"],
    ]);
  });

  test("walkthrough 0:45: Lena's 0.877 is the top of 2,012, and 3 of the vector top 10 make Pathfit's", async () => {
    expect(vector[0]?.score.toFixed(3), "walkthrough 0:45 '0.877'").toBe("0.877");
    const count = parseQuery("builder_count", "MATCH (b:Builder) RETURN count(b) AS n");
    const builders = await store.run(count);
    expect(Number(builders.rows[0]?.n), "walkthrough 0:45 'the top of 2,012'").toBe(2012);
    const top = new Set(ranked.results.slice(0, 10).map((r) => r.builder.id));
    const both = vector.filter((v) => top.has(v.id)).length;
    expect(both, "walkthrough 0:45 'only 3 of the vector top 10'").toBe(3);
  });

  test("walkthrough 1:45: the reach query returns 82 rows", async () => {
    const keys = brief.requirements.map((r) => r.key);
    const reach = await store.run(Q.reach as NamedQuery, { keys });
    expect(reach.rows.length, "walkthrough 1:45 '82 rows'").toBe(82);
  });
});

// P11.T11: the store's numbers above are what the lines must say. The cut's first line said
// "102nd" for a week after the store moved Lena to 103rd, and only a reading of the script caught it.
describe("the narration says the numbers above", () => {
  type Line = { id: string; caption: string; say: string };
  const lines = (project: string): Record<string, Line> =>
    Object.fromEntries(
      (
        JSON.parse(readFileSync(join(ROOT, project, "narration.json"), "utf8")) as { lines: Line[] }
      ).lines.map((l) => [l.id, l]),
    );
  const cut = lines("video/devpost-cut");
  const walk = lines("video/walkthrough");

  test.each([
    ["b1-similarity", cut, "Pathfit ranks her 103rd", "ranks her a hundred and third"],
    ["b4-hiring", cut, "ranks 316 builders", "three hundred and sixteen builders"],
    ["w08-hiring", walk, "ranks 316 builders", "three hundred and sixteen builders"],
  ])("%s says what beats.test holds", (id, project, caption, say) => {
    expect(project[id]?.caption, `${id} caption`).toContain(caption);
    expect(project[id]?.say, `${id} voice`).toContain(say);
  });
});
