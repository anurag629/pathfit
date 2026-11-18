// P04.T03 and T02: the derived source files are complete and usable.
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { SOURCES } from "../paths.ts";

const cities = JSON.parse(readFileSync(join(SOURCES, "cities.json"), "utf8"));
const onet = JSON.parse(readFileSync(join(SOURCES, "onet-tech.json"), "utf8"));
const hubs = JSON.parse(readFileSync(join(SOURCES, "hubs.json"), "utf8"));

describe("cities.json", () => {
  test("every city has a point, a known country and a valid IANA time zone", () => {
    const badZones = new Set<string>();
    for (const c of cities.cities) {
      expect(c.lat).toBeGreaterThanOrEqual(-90);
      expect(c.lat).toBeLessThanOrEqual(90);
      expect(c.lon).toBeGreaterThanOrEqual(-180);
      expect(c.lon).toBeLessThanOrEqual(180);
      expect(cities.countries[c.country]).toBeDefined();
      try {
        new Intl.DateTimeFormat("en", { timeZone: c.tz });
      } catch {
        badZones.add(c.tz);
      }
    }
    expect([...badZones]).toEqual([]);
  });

  test("every hub resolved, and ids are unique", () => {
    const hubCities = cities.cities.filter((c: { hub?: number }) => c.hub);
    expect(hubCities).toHaveLength(hubs.hubs.length);
    const ids = cities.cities.map((c: { id: number }) => c.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe("onet-tech.json", () => {
  test("has the technologies the ontology maps to", () => {
    for (const name of [
      "PostgreSQL",
      "Apache Kafka",
      "React",
      "TypeScript",
      "Kubernetes",
      "Python",
    ]) {
      expect(onet.tech[name], name).toBeDefined();
      expect(onet.tech[name].occupations.length).toBeGreaterThan(0);
    }
  });
});
