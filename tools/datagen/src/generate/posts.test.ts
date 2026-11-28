// P12.T05: post bodies and role texts adapted from the CC0 job dataset read as one person's post
// or career, and never name a technology outside the stack they describe.
import { describe, expect, test } from "vitest";
import { loadOntology } from "../ontology.ts";
import {
  employerSummary,
  industryForSector,
  loadUniversities,
  pickSchool,
  realEmployers,
  schoolId,
} from "./employers.ts";
import {
  daysBefore,
  jobPost,
  loadJobRoles,
  offStack,
  ontologyMatcher,
  pastTense,
  presentTense,
  secondPerson,
  sentences,
  stackKeys,
} from "./posts.ts";
import { Rng } from "./random.ts";

const ontology = loadOntology();
const matcher = ontologyMatcher(ontology);
const file = loadJobRoles();

describe("the dataset's role texts", () => {
  test("every description sentence turns to the second person", () => {
    for (const r of file.roles) {
      for (const s of sentences(r.description)) {
        const out = secondPerson(s, r.role, "Senior Data Engineer");
        expect(out, `${r.role}: ${s}`).not.toBeNull();
        expect(out).toMatch(/^(You'll|You're|You can|As a senior data engineer, you'll|Your role)/);
        expect(out).not.toContain(r.role);
      }
    }
  });

  test("every bullet turns to the past tense, and nothing reads 'undefined'", () => {
    for (const r of file.roles) {
      for (const b of r.responsibilities) {
        const out = pastTense(b);
        expect(out, `${r.role}: ${b}`).not.toBeNull();
        expect(out).not.toContain("undefined");
        expect(out).not.toMatch(/ and (optimize|iterate|fine-tune|integrate) /);
      }
    }
    expect(pastTense("Design, build, and maintain data pipelines.")).toBe(
      "Designed, built, and maintained data pipelines.",
    );
  });

  test("every bullet turns to the present tense for a current role", () => {
    for (const r of file.roles) {
      for (const b of r.responsibilities) {
        const out = presentTense(b);
        expect(out, `${r.role}: ${b}`).not.toBeNull();
        expect(out).not.toContain("undefined");
        expect(out).not.toMatch(/ and (optimize|iterate|fine-tune|integrate) /);
      }
    }
    expect(presentTense("Extract, transform, and load (ETL) data into data warehouses.")).toBe(
      "Extracts, transforms, and loads (ETL) data into data warehouses.",
    );
    expect(presentTense("Debug and resolve issues and optimize queries.")).toBe(
      "Debugs and resolves issues and optimizes queries.",
    );
    expect(presentTense("Backup and restore databases.")).toBe("Backs up and restores databases.");
  });

  test("a sentence naming a skill outside the stack is caught", () => {
    const go = stackKeys(ontology, ["Go", "PostgreSQL"]);
    expect(offStack("Develop server-side logic using Java, Python, or Node.js.", go, matcher)).toBe(
      true,
    );
    expect(offStack("Write SQL queries against PostgreSQL.", go, matcher)).toBe(false);
  });
});

describe("a generated post", () => {
  const post = jobPost(new Rng(7), ontology, matcher, file, {
    track: "backend",
    title: "Senior Backend Engineer",
    company: "Quillfold Pay",
    thing: "a payments API",
    must: ["Go", "PostgreSQL"],
    stack: ["Go", "Gin", "PostgreSQL", "Redis", "Docker", "Git"],
    remote: "remote",
    engagement: "full-time",
    hours: 20,
    city: "Berlin",
    overlap: 4,
    anchor: "2026-11-20",
  });

  test("reads as one post for this stack", () => {
    expect(post.description).toMatch(
      /^As a senior backend engineer at Quillfold Pay, you'll work on a payments API\./,
    );
    expect(post.description).toContain("at least 4 hours of overlap with Berlin");
    const keys = stackKeys(ontology, ["Go", "Gin", "PostgreSQL", "Redis", "Docker", "Git"]);
    expect(offStack(post.description, keys, matcher)).toBe(false);
    for (const b of post.responsibilities) expect(offStack(b, keys, matcher), b).toBe(false);
    expect(post.responsibilities[0]).toBe("Build and run a payments API with Go and PostgreSQL.");
    expect(post.responsibilities.length).toBeGreaterThanOrEqual(3);
    expect(post.responsibilities.length).toBeLessThanOrEqual(6);
    expect(post.benefits).toHaveLength(5);
  });

  test("is posted within 45 days before the anchor", () => {
    expect(post.posted_at >= daysBefore("2026-11-20", 45)).toBe(true);
    expect(post.posted_at <= "2026-11-20").toBe(true);
    expect(daysBefore("2026-11-20", 20)).toBe("2026-10-31");
  });
});

describe("real places", () => {
  test("a sector maps to one of our industries or to none", () => {
    expect(industryForSector("Banking")).toBe("Fintech");
    expect(industryForSector("Technology and Security")).toBe("Security");
    expect(industryForSector("Technology/Music Streaming")).toBe("Media");
    expect(industryForSector("Transportation/Airlines")).toBe("Travel");
    expect(industryForSector("Automotive Parts")).toBeNull();
    expect(industryForSector("Insurance")).toBeNull();
  });

  test("real employers carry their own ids and a plain summary", () => {
    const byIndustry = realEmployers(file.employers, new Set());
    const fintech = byIndustry.get("Fintech") ?? [];
    expect(fintech.length).toBeGreaterThan(20);
    for (const e of fintech) expect(e.id).toMatch(/^c-e-[a-z0-9-]+$/);
    expect(
      employerSummary({ ...(fintech[0] as (typeof fintech)[number]), sector: "Banking" }),
    ).toMatch(/is a large company in banking\.$/);
  });

  test("a school is a real university that fits a software career", () => {
    const universities = loadUniversities();
    const rng = new Rng(3);
    const seen = new Set<string>();
    for (let i = 0; i < 300; i++) {
      const name = pickSchool(rng, universities, "PL", "Warsaw") as string;
      expect(universities.byCountry.PL).toContain(name);
      seen.add(name);
    }
    for (const name of seen) expect(name).not.toMatch(/Music|Fine Arts|Medical|Theolog/);
    expect([...seen].some((n) => /Warsaw|Warszaw/.test(n))).toBe(true);
    expect(schoolId("DE", "Technische Universität München")).toBe(
      "s-de-technische-universitat-munchen",
    );
  });
});
