// P04.T08: the hero personas load, validate, and keep the paths the video depends on.
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterAll, describe, expect, test } from "vitest";
import { loadPlaces } from "./generate/places.ts";
import { loadOntology } from "./ontology.ts";
import { loadPersonas } from "./personas.ts";

const ontology = loadOntology();
const places = loadPlaces();
const personas = loadPersonas(ontology, places, "2026-11");
const builder = (id: string) => personas.builders.find((b) => b.id === id);
const skills = (id: string) => new Set(builder(id)?.career.claims.map((c) => c.skill));

const dir = mkdtempSync(join(tmpdir(), "personas-"));
afterAll(() => rmSync(dir, { recursive: true, force: true }));

describe("personas.yaml", () => {
  test("has the cast the video needs", () => {
    expect(personas.builders.length).toBeGreaterThanOrEqual(12);
    expect(personas.jobs.map((j) => j.id)).toEqual([
      "h-j-analytics",
      "h-j-payments",
      "h-j-product",
      "h-j-go-backend",
    ]);
  });

  test("the chat builder starts as a near miss: RabbitMQ in two projects, no Kafka, no ClickHouse", () => {
    const ines = builder("h-ines");
    expect(skills("h-ines").has("Apache Kafka")).toBe(false);
    expect(skills("h-ines").has("ClickHouse")).toBe(false);
    expect(skills("h-ines").has("Kubernetes")).toBe(false);
    expect(skills("h-ines").has("Helm")).toBe(true);
    expect(ines?.career.projects.filter((p) => p.skills.includes("RabbitMQ")).length).toBe(2);
  });

  test("IMPLIES heroes never list the implied skill themselves", () => {
    expect(skills("h-agnieszka").has("Kafka Streams")).toBe(true);
    expect(skills("h-agnieszka").has("Apache Kafka")).toBe(false);
    expect(skills("h-marcus").has("Next.js")).toBe(true);
    expect(skills("h-marcus").has("React")).toBe(false);
    expect(skills("h-sofia").has("Kubernetes")).toBe(false);
  });

  test("claims come from the hero's dated evidence", () => {
    const go = builder("h-ines")?.career.claims.find((c) => c.skill === "Go");
    // Go in every role from 2020-09 to 2026-11, less March 2024 between two jobs: 73 months.
    expect(go).toMatchObject({ months: 73, years: 6.1, level: 4, basis: "evidence" });
    expect(builder("h-ines")?.career.seniority).toBe("senior");
  });

  test("broken references are refused with every reason at once", () => {
    const path = join(dir, "bad.yaml");
    writeFileSync(
      path,
      `companies:
  - { id: h-c-x, name: X, industry: Knitting, size: 3, city: "Atlantis, XX", founded: 2020, summary: s }
builders:
  - id: b-1
    name: Y
    city: "Lisbon, PT"
    track: backend
    roles:
      - { title: T, company: h-c-nope, type: full-time, from: 2010-01, to: null, skills: [Kafka, Bun] }
jobs:
  - { id: h-j-x, company: h-c-x, title: T, track: backend, seniority: mid, requires: [{ skill: Go }] }
reverse: { builder: h-nobody, expect: [] }
`,
    );
    let message = "";
    try {
      loadPersonas(ontology, places, "2026-11", path);
    } catch (error) {
      message = (error as Error).message;
    }
    expect(message).toMatch(/unknown industry Knitting/);
    expect(message).toMatch(/no city Atlantis, XX/);
    expect(message).toMatch(/b-1: hero ids start with h-/);
    expect(message).toMatch(/unknown company h-c-nope/);
    expect(message).toMatch(/use the canonical name Apache Kafka, not Kafka/);
    expect(message).toMatch(/Bun used in 2010-01, before its release in 2023/);
    expect(message).toMatch(/h-j-x: needs a must-have/);
    expect(message).toMatch(/reverse: unknown builder h-nobody/);
  });
});
