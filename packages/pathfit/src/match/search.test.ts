// P07.T02, T06, T07: search, explain and deal-breakers end to end on the tiny fixture graph.
// The scores were worked out by hand from the formula in score.ts.
import type { Store } from "@pathfit/relate-kit";
import { beforeAll, describe, expect, test } from "vitest";
import { type Brief, briefFromJob } from "./brief.ts";
import { fixtureStore } from "./fixture.ts";
import { reverse } from "./reverse.ts";
import { explain, search, textQuery } from "./search.ts";

let store: Store;
let job: Brief;
beforeAll(async () => {
  store = await fixtureStore();
  job = (await briefFromJob(store, "j1")) as Brief;
}, 60_000);

describe("search on the fixture", () => {
  test("every tier ranks, matches before the near miss", async () => {
    const result = await search(store, job);
    expect(result.recall).toMatchObject({ skills: 4, vector: 0 });
    expect(result.excluded).toBe(0);
    expect(
      result.results.map((r) => [r.rank, r.builder.id, r.label, r.score, r.requirements[0]?.tier]),
    ).toEqual([
      [1, "b-direct", "strong match", 84, "direct"],
      [2, "b-alias", "match", 68, "alias"],
      [3, "b-implies", "match", 52, "implies"],
      [4, "b-near", "near miss", 44, "near_miss"],
    ]);
  });

  test("paths run from the builder to the requirement; the near miss names both skills", async () => {
    const result = await search(store, job);
    const byId = new Map(result.results.map((r) => [r.builder.id, r]));
    expect(byId.get("b-implies")?.requirements[0]?.path).toEqual([
      { node: "Builder", id: "b-implies", name: "Im Plies" },
      { rel: "HAS_SKILL", level: 4, years: 7, lastUsed: 2026, src: "seed:test" },
      { node: "Skill", key: "ksqldb", name: "ksqlDB" },
      { rel: "IMPLIES" },
      { node: "Skill", key: "kafka streams", name: "Kafka Streams" },
      { rel: "IMPLIES" },
      { node: "Skill", key: "apache kafka", name: "Apache Kafka" },
    ]);
    expect(byId.get("b-alias")?.requirements[0]?.path.at(-2)).toEqual({ rel: "ALIAS_OF" });

    const near = byId.get("b-near");
    expect(near?.nearMisses).toEqual([
      expect.objectContaining({
        missing: { key: "apache kafka", name: "Apache Kafka" },
        have: { key: "rabbitmq", name: "RabbitMQ" },
        text: "No Apache Kafka, but RabbitMQ in 1 project. One skill away.",
      }),
    ]);
    // The chat-written claim and project lead back to their tool execution.
    const kafka = near?.requirements[0];
    expect(kafka?.path[1]).toMatchObject({ rel: "HAS_SKILL", src: "exec:x1" });
    expect(kafka?.path.at(-2)).toEqual({ rel: "RELATED_TO", weight: 0.6 });
    expect(kafka?.evidence).toEqual([
      expect.objectContaining({ kind: "project", title: "Order queue", src: "exec:x1" }),
    ]);
    expect(near?.flags.map((f) => f.kind)).toEqual(["not_looking"]);
    expect(byId.get("b-implies")?.flags.map((f) => f.kind)).toEqual(["short_overlap"]);
    expect(byId.get("b-direct")?.domainMonths).toBe(56);
  });

  test("deal-breakers drop what they name", async () => {
    const strict = await search(store, { ...job, dealBreakers: ["time_zone", "must_haves"] });
    expect(strict.results.map((r) => r.builder.id)).toEqual(["b-direct", "b-alias"]);
    expect(strict.excluded).toBe(2);
  });

  test("explain gives the same answer as search, with all the evidence", async () => {
    const result = await search(store, job, { evidenceLimit: 1 });
    const ranked = result.results.find((r) => r.builder.id === "b-direct");
    const one = await explain(store, job, "b-direct");
    expect(ranked?.requirements[0]?.evidence).toHaveLength(1);
    expect(one?.requirements[0]?.evidence).toHaveLength(2);
    expect(one).toMatchObject({ rank: 0, score: ranked?.score, label: ranked?.label });
    expect(await explain(store, job, "nobody")).toBeUndefined();
  });

  test("the full-text leg searches the requirement names and title", () => {
    expect(textQuery(job)).toBe("Apache Kafka ClickHouse Streaming Engineer");
  });
});

describe("reverse match on the fixture", () => {
  test("a builder sees the job as a near miss, and the skill that would open it", async () => {
    const result = await reverse(store, "b-near");
    expect(result?.results.map((r) => [r.job.id, r.job.company, r.label, r.score])).toEqual([
      ["j1", "Ledgerline", "near miss", 44],
    ]);
    expect(result?.results[0]?.nearMisses[0]?.text).toBe(
      "No Apache Kafka, but RabbitMQ in 1 project. One skill away.",
    );
    expect(result?.openers).toEqual([
      expect.objectContaining({
        skill: { key: "apache kafka", name: "Apache Kafka" },
        jobs: ["j1"],
        text: "Learning Apache Kafka would make you a match for 1 more job. You have RabbitMQ.",
      }),
    ]);
  });

  test("the same score from either side", async () => {
    const forward = await search(store, job);
    const back = await reverse(store, "b-direct");
    const there = forward.results.find((r) => r.builder.id === "b-direct");
    expect(back?.results[0]).toMatchObject({ label: there?.label, score: there?.score });
    expect(back?.openers).toEqual([]);
    expect(await reverse(store, "nobody")).toBeUndefined();
  });
});
