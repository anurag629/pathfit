// P07.T03 to T07: the scorer on hand-made facts, no store.
import { describe, expect, test } from "vitest";
import type { Brief, Requirement } from "./brief.ts";
import {
  compareResults,
  evaluate,
  failedDealBreakers,
  monthsCovered,
  type ScoreContext,
  scoreCandidate,
  strength,
  tierCredit,
} from "./score.ts";
import type { BuilderFacts, Claim, EvidenceItem, MatchResult, Reach, ReachPath } from "./types.ts";

const ctx: ScoreContext = { asOf: "2026-11", evidenceLimit: 3 };
const skill = (key: string, name = key) => ({ key, name });
const path = (tier: ReachPath["tier"], keys: string[], weight = 1): ReachPath => ({
  req: keys[keys.length - 1] as string,
  tier,
  path: keys.map((k) => skill(k)),
  weight,
});
const claim = (s: string, level = 3, lastUsed = 2026, src = "seed:test"): Claim => ({
  skill: s,
  level,
  years: level * 1.5,
  lastUsed,
  basis: "evidence",
  src,
});
const project = (id: string, s: string, to: string | null = null): EvidenceItem => ({
  kind: "project",
  id,
  title: id,
  from: "2024-01",
  to,
  src: "seed:test",
  skill: skill(s),
});

/** Facts with the evidence counts derived from the evidence items, as the queries would give. */
function facts(over: Partial<BuilderFacts> = {}): BuilderFacts {
  const counts = new Map<string, { projects: number; roles: number }>();
  for (const [key, items] of over.evidence ?? []) {
    counts.set(key, {
      projects: items.filter((e) => e.kind === "project").length,
      roles: items.filter((e) => e.kind === "role").length,
    });
  }
  return {
    counts,
    id: "b1",
    name: "B One",
    headline: "",
    years: 6,
    seniority: "senior",
    rate: 60,
    availability: "now",
    engagements: ["full-time"],
    workModes: ["remote"],
    relocate: false,
    src: "seed:test",
    city: "Berlin",
    country: "DE",
    tz: "Europe/Berlin",
    distanceKm: 0,
    claims: new Map(),
    evidence: new Map(),
    domain: [],
    ...over,
  };
}

const kafka: Requirement = { key: "kafka", name: "Kafka", weight: 3, must: true, minLevel: 2 };
const go: Requirement = { key: "go", name: "Go", weight: 3, must: true, minLevel: 2 };
const kafkaReach: ReachPath[] = [
  path("direct", ["kafka"]),
  path("implies", ["kafka streams", "kafka"]),
  path("implies", ["ksqldb", "kafka streams", "kafka"]),
  path("near_miss", ["rabbitmq", "kafka"], 0.6),
];
const reach: Reach = new Map([
  ["kafka", kafkaReach],
  ["go", [path("direct", ["go"])]],
]);
const brief = (over: Partial<Brief> = {}): Brief => ({
  requirements: [kafka, go],
  domains: [],
  remote: "remote",
  dealBreakers: [],
  timezone: { tz: "Europe/Berlin", window: [9, 17], minOverlapHours: 4 },
  experience: { min: 5, max: 9 },
  ...over,
});
const withClaims = (...claims: Claim[]) => new Map(claims.map((c) => [c.skill, c]));

describe("tiers and strength", () => {
  test("credit falls from direct to implies to a near miss", () => {
    expect(kafkaReach.map(tierCredit)).toEqual([1, 0.9, 0.8, 0.4 * 0.6]);
  });

  test("years don't count past the asked level; evidence caps at three", () => {
    const veteran = { ...claim("kafka", 4), years: 15 };
    const solid = claim("kafka", 3);
    expect(strength(veteran, 3, 3, 2026)).toBe(strength(solid, 3, 3, 2026));
    expect(strength(solid, 3, 9, 2026)).toBe(strength(solid, 3, 3, 2026));
    expect(strength(solid, 3, 0, 2026)).toBeLessThan(strength(solid, 3, 1, 2026));
    expect(strength(claim("kafka", 3, 2022), 3, 0, 2026)).toBeLessThan(
      strength(claim("kafka", 3, 2024), 3, 0, 2026),
    );
    expect(strength(claim("kafka", 1), 3, 0, 2026)).toBeLessThan(
      strength(claim("kafka", 2), 3, 0, 2026),
    );
  });

  test("a met tier beats a near miss, and the strongest met option wins", () => {
    const f = facts({
      claims: withClaims(claim("rabbitmq", 4), claim("kafka streams", 3), claim("ksqldb", 4)),
      evidence: new Map([["kafka streams", [project("p1", "kafka streams")]]]),
    });
    const m = evaluate(kafka, kafkaReach, f, ctx);
    expect(m.tier).toBe("implies");
    expect(m.via?.key).toBe("kafka streams");
    expect(m.path).toEqual([
      { node: "Builder", id: "b1", name: "B One" },
      { rel: "HAS_SKILL", level: 3, years: 4.5, lastUsed: 2026, src: "seed:test" },
      { node: "Skill", key: "kafka streams", name: "kafka streams" },
      { rel: "IMPLIES" },
      { node: "Skill", key: "kafka", name: "kafka" },
    ]);
    expect(m.evidence.map((e) => e.id)).toEqual(["p1"]);
  });

  test("a listed skill is backed by the projects of a skill that implies it", () => {
    const f = facts({
      claims: withClaims(claim("kafka", 3), claim("kafka streams", 3)),
      evidence: new Map([["kafka streams", [project("p1", "kafka streams")]]]),
    });
    const m = evaluate(kafka, kafkaReach, f, ctx);
    expect(m.tier).toBe("direct");
    expect(m.evidenceCount).toBe(1);
  });

  test("nothing that reaches the requirement is missing, with no path", () => {
    const m = evaluate(kafka, kafkaReach, facts({ claims: withClaims(claim("go")) }), ctx);
    expect(m).toMatchObject({ tier: "missing", via: null, path: [], credit: 0 });
  });
});

describe("labels, flags and order", () => {
  const strong = facts({ claims: withClaims(claim("kafka", 3), claim("go", 3)) });

  test("all must-haves at level with a high score is a strong match", () => {
    const r = scoreCandidate(brief(), reach, strong, ctx);
    expect(r.label).toBe("strong match");
    expect(r.flags).toEqual([]);
    expect(r.score).toBeGreaterThanOrEqual(75);
  });

  test("one must-have reached only by a neighbour is a near miss, one skill away", () => {
    const f = facts({
      claims: withClaims(claim("rabbitmq", 3), claim("go", 3)),
      evidence: new Map([
        ["rabbitmq", [project("p1", "rabbitmq"), project("p2", "rabbitmq", "2025-01")]],
      ]),
    });
    const r = scoreCandidate(brief(), reach, f, ctx);
    expect(r.label).toBe("near miss");
    expect(r.nearMisses).toEqual([
      expect.objectContaining({
        missing: { key: "kafka", name: "Kafka" },
        have: { key: "rabbitmq", name: "rabbitmq" },
        projects: 2,
        text: "No Kafka, but rabbitmq in 2 projects. One skill away.",
      }),
    ]);
  });

  test("a must-have with no neighbour, or two near misses, is partial", () => {
    const noKafka = facts({ claims: withClaims(claim("go", 3)) });
    expect(scoreCandidate(brief(), reach, noKafka, ctx)).toMatchObject({
      label: "partial",
      missing: [{ key: "kafka", name: "Kafka" }],
    });
    const twoNear = new Map(reach);
    twoNear.set("go", [path("direct", ["go"]), path("near_miss", ["rust", "go"], 0.5)]);
    const f = facts({ claims: withClaims(claim("rabbitmq"), claim("rust")) });
    const r = scoreCandidate(brief(), twoNear, f, ctx);
    expect(r.label).toBe("partial");
    expect(r.nearMisses.map((n) => n.text)).toEqual([
      "No Kafka, but lists rabbitmq.",
      "No Go, but lists rust.",
    ]);
  });

  test("below the asked level is a match with a flag, not a strong match", () => {
    const f = facts({ claims: withClaims(claim("kafka", 1), claim("go", 3)) });
    const r = scoreCandidate(brief(), reach, f, ctx);
    expect(r.label).toBe("match");
    expect(r.flags).toContainEqual({
      kind: "below_level",
      text: "Kafka at level 1; the role asks for 2.",
    });
    expect(r.requirements[0]?.note).toBe("Level 1 in kafka; the role asks for 2.");
  });

  test("experience outside the range is flagged, not hidden", () => {
    const junior = scoreCandidate(brief(), reach, { ...strong, years: 2 }, ctx);
    expect(junior.flags.map((f) => f.kind)).toEqual(["underqualified"]);
    const veteran = scoreCandidate(brief(), reach, { ...strong, years: 14 }, ctx);
    expect(veteran.flags.map((f) => f.kind)).toEqual(["overqualified"]);
    expect(veteran.parts.experience).toBe(0.9);
  });

  test("time zone overlap and distance", () => {
    const sf = scoreCandidate(brief(), reach, { ...strong, tz: "America/Los_Angeles" }, ctx);
    expect(sf.place.overlapHours).toBe(0);
    expect(sf.flags).toContainEqual({
      kind: "short_overlap",
      text: "0 h of overlap with the role's working hours; it needs 4.",
    });
    const onsite = brief({
      remote: "onsite",
      location: { id: 1, city: "Berlin", country: "DE", lat: 0, lon: 0, radiusKm: 50 },
    });
    const far = scoreCandidate(onsite, reach, { ...strong, distanceKm: 1240 }, ctx);
    expect(far.flags.map((f) => f.text)).toContain("1,240 km from Berlin, not open to relocating.");
    expect(far.flags.map((f) => f.kind)).toContain("work_mode");
    const mover = scoreCandidate(
      onsite,
      reach,
      { ...strong, distanceKm: 1240, relocate: true },
      ctx,
    );
    expect(mover.flags.map((f) => f.kind)).toContain("would_relocate");
    expect(mover.parts.place).toBeGreaterThan(far.parts.place);
    expect(scoreCandidate(onsite, reach, { ...strong, distanceKm: 20 }, ctx).parts.place).toBe(1);
  });

  test("far from a hybrid or on-site role and not moving is a match at most, sorted last of them", () => {
    const hybrid = brief({
      remote: "hybrid",
      location: { id: 1, city: "Amsterdam", country: "NL", lat: 0, lon: 0, radiusKm: 100 },
    });
    const near = scoreCandidate(hybrid, reach, { ...strong, distanceKm: 20 }, ctx);
    expect(near.label).toBe("strong match");
    const far = scoreCandidate(hybrid, reach, { ...strong, distanceKm: 660 }, ctx);
    expect(far.label).toBe("match");
    expect(far.flags.map((f) => f.kind)).toContain("far");
    const mover = scoreCandidate(
      hybrid,
      reach,
      { ...strong, distanceKm: 660, relocate: true },
      ctx,
    );
    expect(mover.flags.map((f) => f.kind)).toContain("would_relocate");

    // The far one scores higher than a nearby match, and still sorts after it.
    const row = (id: string, label: "match" | "near miss", score: number, far = false) => ({
      label,
      score,
      builder: { id } as MatchResult["builder"],
      flags: far ? [{ kind: "far" as const, text: "" }] : [],
    });
    const rows = [
      row("far", "match", 75, true),
      row("close", "match", 60),
      row("miss", "near miss", 90),
    ];
    expect(rows.sort(compareResults).map((r) => r.builder.id)).toEqual(["close", "far", "miss"]);
  });

  test("lists of three or more read with commas", () => {
    const role = brief({ engagement: "full-time" });
    const r = scoreCandidate(
      role,
      reach,
      { ...strong, engagements: ["freelance", "contract", "part-time"] },
      ctx,
    );
    expect(r.flags.map((f) => f.text)).toContain(
      "Looking for freelance, contract or part-time work; the role is full-time.",
    );
  });

  test("logistics: hourly budgets compare, salaries don't, freelance meets contract", () => {
    const hourly = brief({ rate: { max: 50, unit: "hour" }, engagement: "contract" });
    const r = scoreCandidate(hourly, reach, { ...strong, engagements: ["freelance"] }, ctx);
    expect(r.flags.map((f) => f.text)).toEqual(["Rate $60/h, over the budget's $50/h."]);
    const salary = brief({ rate: { max: 50_000, unit: "year" } });
    expect(scoreCandidate(salary, reach, strong, ctx).flags).toEqual([]);
    // I-08: another currency compares at fx.ts's rough rate; an unknown one doesn't compare.
    const euros = brief({ rate: { max: 45, unit: "hour", currency: "EUR" } });
    expect(scoreCandidate(euros, reach, strong, ctx).flags.map((f) => f.text)).toEqual([
      "Rate $60/h, a little over the budget's 45 EUR/h (about $52).",
    ]);
    const enough = brief({ rate: { max: 55, unit: "hour", currency: "EUR" } });
    expect(scoreCandidate(enough, reach, strong, ctx).flags).toEqual([]);
    const unknown = brief({ rate: { max: 1, unit: "hour", currency: "XYZ" } });
    expect(scoreCandidate(unknown, reach, strong, ctx).flags).toEqual([]);
    const idle = scoreCandidate(brief(), reach, { ...strong, availability: "not looking" }, ctx);
    expect(idle.flags.map((f) => f.kind)).toEqual(["not_looking"]);
  });

  test("deal-breakers name what a result fails", () => {
    const f = facts({ claims: withClaims(claim("go")), tz: "America/Los_Angeles" });
    const r = scoreCandidate(brief(), reach, f, ctx);
    expect(failedDealBreakers({ dealBreakers: ["must_haves", "time_zone", "budget"] }, r)).toEqual([
      "must_haves",
      "time_zone",
    ]);
    expect(failedDealBreakers({ dealBreakers: [] }, r)).toEqual([]);
  });

  test("matches sort before near misses whatever the score, then by score and id", () => {
    const row = (id: string, label: "match" | "near miss" | "partial", score: number) => ({
      label,
      score,
      builder: { id } as MatchResult["builder"],
    });
    const rows = [
      row("a", "near miss", 90),
      row("b", "match", 60),
      row("c", "partial", 99),
      row("d", "match", 60),
    ];
    expect(rows.sort(compareResults).map((r) => r.builder.id)).toEqual(["b", "d", "a", "c"]);
  });

  test("the same facts score the same every time", () => {
    const f = facts({ claims: withClaims(claim("rabbitmq"), claim("go")) });
    expect(scoreCandidate(brief(), reach, f, ctx)).toEqual(scoreCandidate(brief(), reach, f, ctx));
  });

  test("overlapping roles count their months once", () => {
    expect(
      monthsCovered(
        [
          { from: "2024-01", to: "2025-01" },
          { from: "2024-07", to: null },
        ],
        "2026-11",
      ),
    ).toBe(34);
  });
});
