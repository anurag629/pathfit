// P07.T01, T03 to T05: the brief resolves names against the graph, every tier comes back with its
// path, and a chat-written claim and project keep their exec: source (on the tiny fixture graph).
import type { Store } from "@pathfit/relate-kit";
import { beforeAll, describe, expect, test } from "vitest";
import { briefFromJob, dataAsOf, resolveBrief } from "./brief.ts";
import { factsFor, heldKeys, reachOf, skillNames } from "./evidence.ts";
import { fixtureStore } from "./fixture.ts";
import type { Reach } from "./types.ts";

let store: Store;
beforeAll(async () => {
  store = await fixtureStore();
}, 60_000);

const pathOf = (reach: Reach, req: string, tier: string) =>
  (reach.get(req) ?? []).filter((p) => p.tier === tier).map((p) => p.path.map((s) => s.name));

describe("brief", () => {
  test("resolves aliases, merges duplicates and reports unknown names with suggestions", async () => {
    const { brief, problems } = await resolveBrief(store, {
      requirements: [
        { skill: "Kafka", must: true, minLevel: 2 },
        { skill: "apache kafka", weight: 3 },
        { skill: "Clickhose" },
      ],
      seniority: ["senior"],
      location: { city: "Berlin, DE" },
      domains: ["fintech", "Space"],
    });
    expect(brief.requirements).toEqual([
      { key: "apache kafka", name: "Apache Kafka", weight: 3, must: true, minLevel: 2 },
    ]);
    expect(brief.experience).toEqual({ min: 5, max: 9 });
    expect(brief.location).toMatchObject({ id: 2950159, city: "Berlin", country: "DE" });
    expect(brief.timezone).toEqual({ tz: "Europe/Berlin", window: [9, 17], minOverlapHours: 4 });
    expect(brief.domains).toEqual(["Fintech"]);
    expect(problems.map((p) => [p.field, p.value])).toEqual([
      ["requirements", "Clickhose"],
      ["domains", "Space"],
    ]);
    expect(problems[0]?.suggestions).toContain("ClickHouse");
  });

  test("an unknown city or time zone is a problem, not a guess", async () => {
    const { brief, problems } = await resolveBrief(store, {
      location: { city: "Atlantis" },
      timezone: { tz: "Mars/Olympus" },
    });
    expect(brief.location).toBeUndefined();
    expect(brief.timezone).toBeUndefined();
    expect(problems.map((p) => p.field)).toEqual(["location", "timezone"]);
  });

  test("schema errors throw", async () => {
    await expect(
      resolveBrief(store, { requirements: [{ skill: "Go", weight: 7 }] }),
    ).rejects.toThrow();
    await expect(resolveBrief(store, { timezone: { window: [17, 9] } })).rejects.toThrow(
      /start before it ends/,
    );
  });

  test("a stored job becomes a brief", async () => {
    const brief = await briefFromJob(store, "j1");
    expect(brief).toMatchObject({
      job: "j1",
      title: "Streaming Engineer",
      requirements: [
        { key: "apache kafka", must: true, weight: 3, minLevel: 2 },
        { key: "clickhouse", must: false, weight: 1, minLevel: 1 },
      ],
      experience: { min: 5, max: 9 },
      domains: ["Fintech"],
      remote: "remote",
      engagement: "full-time",
      rate: { min: 90000, max: 110000, unit: "year" },
      timezone: { tz: "Europe/Berlin", window: [9, 17], minOverlapHours: 4 },
      location: { city: "Berlin", country: "DE" },
    });
    expect(await briefFromJob(store, "nope")).toBeUndefined();
    expect(await dataAsOf(store)).toBe("2026-11");
  });
});

describe("reach and facts", () => {
  test("each tier reaches the requirement with its path", async () => {
    const reach = await reachOf(store, ["apache kafka"]);
    expect(pathOf(reach, "apache kafka", "direct")).toEqual([["Apache Kafka"]]);
    expect(pathOf(reach, "apache kafka", "alias")).toEqual([["Kafka", "Apache Kafka"]]);
    expect(pathOf(reach, "apache kafka", "implies")).toEqual([
      ["Kafka Streams", "Apache Kafka"],
      ["ksqlDB", "Kafka Streams", "Apache Kafka"],
    ]);
    expect(pathOf(reach, "apache kafka", "near_miss")).toEqual([["RabbitMQ", "Apache Kafka"]]);
    expect(reach.get("apache kafka")?.find((p) => p.tier === "near_miss")?.weight).toBe(0.6);
    expect(heldKeys(reach)).toEqual([
      "apache kafka",
      "kafka",
      "kafka streams",
      "ksqldb",
      "rabbitmq",
    ]);
  });

  test("claims, evidence, place and domain keep their sources", async () => {
    const reach = await reachOf(store, ["apache kafka"]);
    const brief = await briefFromJob(store, "j1");
    const facts = await factsFor(
      store,
      ["b-direct", "b-alias", "b-implies", "b-near"],
      heldKeys(reach),
      brief as NonNullable<typeof brief>,
      skillNames(reach),
      { details: true },
    );
    const direct = facts.get("b-direct");
    expect(direct?.claims.get("apache kafka")).toMatchObject({ level: 3, src: "seed:test" });
    expect(direct?.counts.get("apache kafka")).toEqual({ projects: 1, roles: 1 });
    expect(direct?.evidence.get("apache kafka")?.map((e) => [e.kind, e.title])).toEqual([
      ["project", "Event pipeline"],
      ["role", "Data Engineer at Ledgerline"],
    ]);
    expect(direct?.distanceKm).toBe(0);
    expect(direct?.domain.map((d) => d.industry)).toEqual(["Fintech"]);

    const near = facts.get("b-near");
    expect(near?.claims.get("rabbitmq")).toMatchObject({ basis: "chat", src: "exec:x1" });
    expect(near?.evidence.get("rabbitmq")?.[0]).toMatchObject({
      kind: "project",
      title: "Order queue",
      src: "exec:x1",
      skill: { key: "rabbitmq", name: "RabbitMQ" },
    });
    expect(near).toMatchObject({ tz: "Europe/Lisbon", city: "Lisbon", country: "PT" });
    expect(near?.distanceKm).toBeGreaterThan(2000);
    expect(facts.get("b-alias")?.claims.has("kafka")).toBe(true);
    expect(facts.get("b-implies")?.claims.get("ksqldb")?.level).toBe(4);
  });
});
