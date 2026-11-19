// P04.AC2, AC3 and AC5: the committed store answers the golden queries, and the hero personas
// (data/sources/personas.yaml) produce every path the video and P07 depend on.
import { existsSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { openReadOnly, sha256File } from "@pathfit/relate-kit";
import { beforeAll, describe, expect, test } from "vitest";
import { countStore, MAX_BYTES } from "../build.ts";
import { loadPlaces } from "../generate/places.ts";
import { loadOntology } from "../ontology.ts";
import { COMMITTED_STORE, DATA } from "../paths.ts";
import { type HeroJob, loadPersonas, type Tier } from "../personas.ts";
import { type GoldenResults, runGolden } from "./golden.ts";

const present = existsSync(COMMITTED_STORE);
const manifest = present ? JSON.parse(readFileSync(join(DATA, "pathfit.json"), "utf8")) : undefined;
const personas = loadPersonas(loadOntology(), loadPlaces(), manifest?.as_of ?? "2026-11");

interface TierRow {
  job: string;
  skill: string;
  builder: string;
  tier: Tier;
  via: string;
  projects: number;
}

/** Hours from UTC in a time zone in the middle of the data's month (`asOf`). */
function utcOffset(tz: string, asOf: string): number {
  const at = new Date(`${asOf}-15T12:00:00Z`);
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: tz,
    hourCycle: "h23",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).formatToParts(at);
  const part = (type: string) => Number(parts.find((p) => p.type === type)?.value);
  const local = Date.UTC(
    part("year"),
    part("month") - 1,
    part("day"),
    part("hour"),
    part("minute"),
  );
  return (local - at.getTime()) / 3_600_000;
}

/** Hours two 9-to-5 days overlap, in UTC. P07 models working windows the same way. */
function overlapHours(a: string, b: string, asOf: string, [start, end] = [9, 17]): number {
  const [a0, a1] = [start - utcOffset(a, asOf), end - utcOffset(a, asOf)];
  const [b0, b1] = [start - utcOffset(b, asOf), end - utcOffset(b, asOf)];
  return Math.max(0, Math.min(a1, b1) - Math.max(a0, b0));
}

describe.skipIf(!present)("committed store data/pathfit.rl", () => {
  let golden: GoldenResults;
  let tiers: TierRow[];
  const store = present ? openReadOnly(COMMITTED_STORE) : undefined;
  const job = (id: string) => personas.jobs.find((j) => j.id === id) as HeroJob;

  /** Every expected row is there, with its via skill and project count when given. */
  const meetsExpectations = (j: HeroJob) => {
    const rows = tiers.filter((r) => r.job === j.id);
    for (const e of j.expect) {
      expect(rows, JSON.stringify(e)).toContainEqual(
        expect.objectContaining({
          builder: e.builder,
          skill: e.skill,
          tier: e.tier,
          ...(e.via ? { via: e.via } : {}),
          ...(e.projects !== undefined ? { projects: e.projects } : {}),
        }),
      );
    }
    for (const a of j.absent) {
      const found = rows.filter(
        (r) => r.builder === a.builder && r.skill === a.skill && (!a.tier || r.tier === a.tier),
      );
      expect(found, JSON.stringify(a)).toEqual([]);
    }
  };

  beforeAll(async () => {
    golden = await runGolden(store as NonNullable<typeof store>);
    tiers = golden.hero_jobs as unknown as TierRow[];
    const { hero_jobs: _, ...summary } = golden;
    console.log(`[datagen] golden: ${JSON.stringify(summary)}`);
  }, 120_000);

  test("AC2: under 25 MB, and it is the file the manifest describes", async () => {
    expect(statSync(COMMITTED_STORE).size).toBeLessThan(MAX_BYTES);
    expect(await sha256File(COMMITTED_STORE)).toBe(manifest.sha256);
    expect(await countStore(store as NonNullable<typeof store>)).toEqual(manifest.counts);
  });

  test("AC3: every node and relationship has provenance", () => {
    expect(golden.provenance_nodes).toEqual([{ missing: 0 }]);
    expect(golden.provenance_rels).toEqual([{ missing: 0 }]);
  });

  test("every builder has a city with a point and a time zone", () => {
    expect(golden.places).toEqual([{ missing: 0 }]);
  });

  test("AC5.1 ClickHouse: evidence, the vector trap on the hero job's text, and job A's paths", () => {
    expect(golden.clickhouse_evidence?.[0]?.builders).toBeGreaterThanOrEqual(30);
    // Vector-only search for job A's description puts Postgres-only builders in its top 10,
    // and the hand-written decoy is one of them.
    expect(golden.clickhouse_vector_trap?.[0]?.postgres_only).toBeGreaterThanOrEqual(3);
    expect(golden.clickhouse_vector_trap?.[0]?.hero_decoy).toBe(1);
    meetsExpectations(job("h-j-analytics"));
  });

  test("AC5.2 platform: Go, Kafka and Kubernetes, with Helm and GKE as IMPLIES paths", () => {
    meetsExpectations(job("h-j-payments"));
  });

  test("AC5.3 frontend: React through Next.js, Vue.js as the near miss", () => {
    meetsExpectations(job("h-j-product"));
    meetsExpectations(job("h-j-go-backend"));
  });

  test("AC5.4 the chat builder's reverse match: one fit, two near misses", () => {
    const rows = golden.hero_reverse ?? [];
    for (const e of personas.reverse.expect) expect(rows, e.job).toContainEqual(e);
  });

  test("AC5.5 time zones: outliers fall short of the overlap, the chat builder fits job D", () => {
    const tz = new Map((golden.hero_places ?? []).map((r) => [String(r.id), String(r.tz)]));
    const asOf = manifest.as_of as string;
    for (const j of personas.jobs) {
      for (const id of j.outliers) {
        const hours = overlapHours(tz.get(id) as string, tz.get(j.id) as string, asOf);
        expect(hours, `${id} for ${j.id}`).toBeLessThan(j.minOverlapHours);
      }
    }
    const d = job("h-j-go-backend");
    expect(
      overlapHours(tz.get("h-ines") as string, tz.get(d.id) as string, asOf),
    ).toBeGreaterThanOrEqual(d.minOverlapHours);
  });

  test("AC5: every hero persona has a near miss and an IMPLIES path", () => {
    const personaRows = {
      "job A": tiers.filter((r) => r.job === "h-j-analytics"),
      "job B": tiers.filter((r) => r.job === "h-j-payments"),
      "job C": tiers.filter((r) => r.job === "h-j-product"),
      "the chat builder": tiers.filter((r) => r.builder === "h-ines"),
    };
    for (const [name, rows] of Object.entries(personaRows)) {
      expect(
        rows.some((r) => r.tier === "near_miss"),
        `${name} has a near miss`,
      ).toBe(true);
      expect(
        rows.some((r) => r.tier === "implies"),
        `${name} has an IMPLIES path`,
      ).toBe(true);
    }
  });

  test("IMPLIES paths and near misses exist for generated jobs too", () => {
    expect(golden.implies_path?.[0]?.builders).toBeGreaterThan(0);
    expect(golden.near_miss?.[0]?.builders).toBeGreaterThan(0);
  });
});
