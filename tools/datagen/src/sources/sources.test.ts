// P04.T03 and T02: the derived source files are complete and usable.
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { SOURCES } from "../paths.ts";
import { type CareersFile, checkCareersFile } from "./linkedin.ts";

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

describe("universities.json", () => {
  const file = JSON.parse(readFileSync(join(SOURCES, "universities.json"), "utf8"));
  test("names and country codes only, for countries Pathfit has cities in", () => {
    for (const [cc, names] of Object.entries(file.byCountry as Record<string, string[]>)) {
      expect(cities.countries[cc], cc).toBeDefined();
      for (const name of names) expect(typeof name).toBe("string");
    }
    expect(file.byCountry.PT.length).toBeGreaterThan(10);
  });
});

const jobRolesPath = join(SOURCES, "job-roles.json");
describe.skipIf(!existsSync(jobRolesPath))("job-roles.json", () => {
  test("carries only the allowed fields, and no contact, preference or CEO", () => {
    const file = JSON.parse(readFileSync(jobRolesPath, "utf8"));
    expect(Object.keys(file).sort()).toEqual(["benefits", "employers", "roles", "source"]);
    const roleKeys = [
      "description",
      "responsibilities",
      "role",
      "skills",
      "skills_text",
      "title",
      "track",
      "unmatched",
    ];
    for (const r of file.roles) expect(Object.keys(r).sort()).toEqual(roleKeys);
    for (const e of file.employers)
      expect(Object.keys(e).sort()).toEqual(["industry", "name", "sector"]);
    expect(JSON.stringify(file)).not.toMatch(/CEO|Preference|Contact|@|https?:/i);
  });
});

const careersPath = join(SOURCES, "careers.json");
describe.skipIf(!existsSync(careersPath))("careers.json", () => {
  test("only counts that five or more people share, and nothing that names anyone", () => {
    const file = JSON.parse(readFileSync(careersPath, "utf8")) as CareersFile;
    expect(checkCareersFile(file)).toEqual([]);
  });
});
