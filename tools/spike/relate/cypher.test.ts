// P01.T06: points and distance, quantified paths, SHORTEST, GROUP BY, and a uniqueness constraint.
import { Database, RelateError } from "@relate/relate";
import { describe, expect, it } from "vitest";
import { record, seededRandom } from "./helpers.ts";

const EARTH_RADIUS_M = 6_371_008.8;

function haversine(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const rad = Math.PI / 180;
  const dLat = (lat2 - lat1) * rad;
  const dLon = (lon2 - lon1) * rad;
  const a =
    Math.sin(dLat / 2) ** 2 + Math.cos(lat1 * rad) * Math.cos(lat2 * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(a));
}

describe("T06 Cypher features", { timeout: 120_000 }, () => {
  it("filters 1k points by distance with a POINT index, matching haversine within 0.5%", () => {
    const random = seededRandom(1000);
    const places = Array.from({ length: 1000 }, (_, id) => ({
      id,
      lat: random() * 140 - 70,
      lon: random() * 360 - 180,
    }));
    const conn = Database.open(":memory:").connect();
    conn.query(
      "UNWIND $rows AS r CREATE (:Place {id: r.id, loc: point({latitude: r.lat, longitude: r.lon})})",
      { rows: places },
    );
    conn.query("CREATE POINT INDEX place_loc IF NOT EXISTS FOR (p:Place) ON (p.loc)");

    const center = { lat: 12.97, lon: 77.59 };
    const radius = 2_500_000;
    const rows = conn.query(
      "MATCH (p:Place) WITH p, point.distance(p.loc, point({latitude: $lat, longitude: $lon})) AS d " +
        "WHERE d < $radius RETURN p.id AS id, d",
      { lat: center.lat, lon: center.lon, radius },
    ).rows;

    let worstError = 0;
    for (const row of rows) {
      const place = places[row.id as number];
      if (!place) throw new Error(`unknown place ${row.id}`);
      const expected = haversine(center.lat, center.lon, place.lat, place.lon);
      worstError = Math.max(worstError, Math.abs((row.d as number) - expected) / expected);
    }
    const expectedIds = places
      .filter((p) => haversine(center.lat, center.lon, p.lat, p.lon) < radius * 0.995)
      .map((p) => p.id);
    const gotIds = new Set(rows.map((r) => r.id));
    record("T06 point distance", { matches: rows.length, worstRelativeError: worstError });
    expect(worstError).toBeLessThan(0.005);
    for (const id of expectedIds) expect(gotIds.has(id)).toBe(true);
  });

  it("walks quantified paths, finds the shortest route and groups results", () => {
    const conn = Database.open(":memory:").connect();
    conn.query(`
      CREATE (next:Skill {name: 'Next.js', category: 'frontend'}),
             (react:Skill {name: 'React', category: 'frontend'}),
             (js:Skill {name: 'JavaScript', category: 'language'}),
             (ts:Skill {name: 'TypeScript', category: 'language'}),
             (node:Skill {name: 'Node.js', category: 'backend'}),
             (next)-[:IMPLIES]->(react), (react)-[:IMPLIES]->(js), (ts)-[:IMPLIES]->(js),
             (node)-[:IMPLIES]->(js), (next)-[:RELATED_TO]->(node)
    `);

    const implied = conn
      .query(
        "MATCH (:Skill {name: 'Next.js'})-[:IMPLIES]->{1,3}(t:Skill) RETURN collect(DISTINCT t.name) AS names",
      )
      .single().names as string[];
    expect([...implied].sort()).toEqual(["JavaScript", "React"]);

    const route = conn
      .query(
        "MATCH p = SHORTEST 1 (:Skill {name: 'TypeScript'})-[:IMPLIES|RELATED_TO]-+(:Skill {name: 'Next.js'}) " +
          "RETURN [n IN nodes(p) | n.name] AS route, length(p) AS hops",
      )
      .single();
    record("T06 shortest route TypeScript to Next.js", route);
    expect(route.hops).toBe(3);

    const groups = conn.query(
      "MATCH (s:Skill) RETURN s.category AS category, count(*) AS n GROUP BY category ORDER BY category",
    ).rows;
    expect(groups).toEqual([
      { category: "backend", n: 1 },
      { category: "frontend", n: 2 },
      { category: "language", n: 2 },
    ]);
  });

  it("enforces a uniqueness constraint", () => {
    const conn = Database.open(":memory:").connect();
    conn.query("CREATE CONSTRAINT skill_name IF NOT EXISTS FOR (s:Skill) REQUIRE s.name IS UNIQUE");
    conn.query("CREATE (:Skill {name: 'Kafka'})");
    let caught: unknown;
    try {
      conn.query("CREATE (:Skill {name: 'Kafka'})");
    } catch (error) {
      caught = error;
    }
    expect(caught).toBeInstanceOf(RelateError);
    record("T06 uniqueness violation", {
      gqlStatus: (caught as RelateError).gqlStatus,
      code: (caught as RelateError).code,
    });
  });
});
