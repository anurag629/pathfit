// P07.AC1 and AC2, and the hero personas' story (D-034), on the committed store data/pathfit.rl.
// The expectations are written out here rather than read from personas.yaml, so a change to the
// ranker that breaks the demo fails by name.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { openReadOnly, repoRoot, type Store } from "@pathfit/relate-kit";
import { beforeAll, describe, expect, test } from "vitest";
import { type Brief, briefFromJob } from "./brief.ts";
import { reachOf } from "./evidence.ts";
import { Q, str } from "./queries.ts";
import { type ReverseResult, reverse } from "./reverse.ts";
import { search, vectorOnly } from "./search.ts";
import type { MatchResult } from "./types.ts";

const STORE = join(repoRoot() ?? process.cwd(), "data", "pathfit.rl");
const present = existsSync(STORE);
const silent = { info() {}, warn() {} };

/** Sixteen generated jobs spread over the store, for checks that should hold on any brief. */
const GENERATED = Array.from({ length: 16 }, (_, i) => `j-${String(1 + i * 37).padStart(4, "0")}`);
const HEROES = ["h-j-analytics", "h-j-payments", "h-j-product", "h-j-go-backend"];

describe.skipIf(!present)("ranker on the committed store", () => {
  const store = present ? (openReadOnly(STORE, { log: silent }) as Store) : (undefined as never);
  const briefs = new Map<string, Brief>();
  const ranked = new Map<string, MatchResult[]>();
  let ines: ReverseResult;

  const one = (job: string, builder: string) => {
    const r = ranked.get(job)?.find((x) => x.builder.id === builder);
    expect(r, `${builder} for ${job}`).toBeDefined();
    return r as MatchResult;
  };
  const req = (r: MatchResult, key: string) => r.requirements.find((q) => q.key === key);

  beforeAll(async () => {
    for (const id of [...HEROES, ...GENERATED]) {
      const brief = await briefFromJob(store, id);
      if (!brief) throw new Error(`no job ${id} in the store`);
      briefs.set(id, brief);
      ranked.set(id, (await search(store, brief, { limit: 500 })).results);
    }
    ines = (await reverse(store, "h-ines", { limit: 500 })) as ReverseResult;
  }, 120_000);

  test("AC1: vector search alone puts Postgres-only builders in the top 10; the ranker doesn't", async () => {
    // Postgres-only: PostgreSQL, and nothing that reaches ClickHouse, not even as a near miss.
    const reach = await reachOf(store, ["clickhouse"]);
    const warehouse = [...new Set((reach.get("clickhouse") ?? []).map((p) => p.path[0]?.key))];
    const postgresOnly = async (ids: string[]) => {
      const rows = (
        await store.run(Q.claims, { ids, keys: ["postgresql", ...(warehouse as string[])] })
      ).rows;
      return ids.filter(
        (id) =>
          rows.some((r) => str(r.builder) === id && str(r.skill) === "postgresql") &&
          !rows.some((r) => str(r.builder) === id && str(r.skill) !== "postgresql"),
      );
    };
    const brief = briefs.get("h-j-analytics") as Brief;
    const vector = (await vectorOnly(store, brief, 10)).map((h) => h.id);
    const trapped = await postgresOnly(vector);
    expect(trapped.length).toBeGreaterThanOrEqual(3);
    expect(trapped).toContain("h-lena");

    const top = (ranked.get("h-j-analytics") ?? []).slice(0, 10);
    expect(await postgresOnly(top.map((r) => r.builder.id))).toEqual([]);
    for (const r of top) expect(["strong match", "match"]).toContain(r.label);
  });

  test("job A: direct, IMPLIES, near miss, the time zone outlier and the decoy, in that order", () => {
    const joris = one("h-j-analytics", "h-joris");
    expect(joris.label).toBe("strong match");
    expect([req(joris, "clickhouse")?.tier, req(joris, "apache kafka")?.tier]).toEqual([
      "direct",
      "direct",
    ]);

    const agnieszka = one("h-j-analytics", "h-agnieszka");
    expect(["strong match", "match"]).toContain(agnieszka.label);
    expect(req(agnieszka, "apache kafka")?.tier).toBe("implies");
    expect(["Kafka Streams", "Kafka Connect"]).toContain(req(agnieszka, "apache kafka")?.via?.name);

    const tomasz = one("h-j-analytics", "h-tomasz");
    expect(tomasz.label).toBe("near miss");
    expect(tomasz.nearMisses).toContainEqual(
      expect.objectContaining({
        missing: { key: "clickhouse", name: "ClickHouse" },
        have: { key: "apache druid", name: "Apache Druid" },
        projects: 2,
        text: "No ClickHouse, but Apache Druid in 2 projects. One skill away.",
      }),
    );

    const maya = one("h-j-analytics", "h-maya");
    expect(maya.flags.map((f) => f.kind)).toContain("short_overlap");
    expect(maya.rank).toBeGreaterThan(joris.rank);

    const lena = one("h-j-analytics", "h-lena");
    expect(lena).toMatchObject({ label: "partial", missing: [{ key: "clickhouse" }] });

    const order = [joris, agnieszka, tomasz, lena].map((r) => r.rank);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
  });

  test("job B: Sofia through Google Kubernetes Engine, Inês one skill away", () => {
    expect(one("h-j-payments", "h-ciaran").label).toBe("strong match");
    const sofia = one("h-j-payments", "h-sofia");
    expect(["strong match", "match"]).toContain(sofia.label);
    expect(req(sofia, "kubernetes")).toMatchObject({
      tier: "implies",
      via: { name: "Google Kubernetes Engine" },
    });
    const inesB = one("h-j-payments", "h-ines");
    expect(inesB.label).toBe("near miss");
    expect(req(inesB, "kubernetes")).toMatchObject({ tier: "implies", via: { name: "Helm" } });
    expect(inesB.nearMisses.map((n) => n.text)).toContain(
      "No Apache Kafka, but RabbitMQ in 2 projects. One skill away.",
    );
  });

  test("job C: React through Next.js, Vue.js as the near miss, Bengaluru short on overlap", () => {
    expect(["strong match", "match"]).toContain(one("h-j-product", "h-dana").label);
    const marcus = one("h-j-product", "h-marcus");
    expect(["strong match", "match"]).toContain(marcus.label);
    expect(req(marcus, "react")?.tier).toBe("implies");
    expect(["Next.js", "Remix"]).toContain(req(marcus, "react")?.via?.name);
    const camille = one("h-j-product", "h-camille");
    expect(camille.label).toBe("near miss");
    expect(req(camille, "react")).toMatchObject({ tier: "near_miss", via: { name: "Vue.js" } });
    expect(one("h-j-product", "h-arjun").flags.map((f) => f.kind)).toContain("short_overlap");
  });

  test("job D: Inês is a strong match", () => {
    expect(one("h-j-go-backend", "h-ines").label).toBe("strong match");
  });

  test("reverse: Inês fits job D, is one skill from job B, and Kafka opens doors", () => {
    const label = (job: string) => ines.results.find((r) => r.job.id === job)?.label;
    expect(label("h-j-go-backend")).toBe("strong match");
    expect(label("h-j-payments")).toBe("near miss");
    expect(label("h-j-analytics")).toBe("partial");
    expect(ines.openers).toContainEqual(
      expect.objectContaining({
        skill: { key: "apache kafka", name: "Apache Kafka" },
        have: [{ key: "rabbitmq", name: "RabbitMQ" }],
      }),
    );
  });

  test("AC2: every met requirement has a path to it; every near miss names both skills", () => {
    let checked = 0;
    for (const [job, results] of ranked) {
      for (const r of results.slice(0, 50)) {
        for (const q of r.requirements) {
          if (q.tier === "missing") {
            expect(q.path, `${job} ${r.builder.id} ${q.key}`).toEqual([]);
            continue;
          }
          checked++;
          expect(q.path[0], `${job} ${r.builder.id} ${q.key}`).toEqual({
            node: "Builder",
            id: r.builder.id,
            name: r.builder.name,
          });
          expect(q.path.at(-1)).toMatchObject({ node: "Skill", key: q.key });
          expect(q.claim).not.toBeNull();
          if (q.evidenceCount > 0) expect(q.evidence.length).toBeGreaterThan(0);
          if (q.tier === "near_miss") {
            expect(q.path.at(-2)).toMatchObject({ rel: "RELATED_TO" });
            expect(r.nearMisses).toContainEqual(
              expect.objectContaining({
                missing: { key: q.key, name: q.name },
                have: q.via,
              }),
            );
          }
        }
      }
    }
    expect(checked).toBeGreaterThan(1000);
  });

  test("the same brief gives the same ranking", async () => {
    const brief = briefs.get("h-j-analytics") as Brief;
    const again = await search(store, brief, { limit: 500 });
    expect(again.results).toEqual(ranked.get("h-j-analytics"));
  });
});
