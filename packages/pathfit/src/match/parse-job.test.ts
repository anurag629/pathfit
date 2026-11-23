// The job description parser, on a hand-written JD and on the committed store's vocabulary.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { openReadOnly, repoRoot, type Store } from "@pathfit/relate-kit";
import { describe, expect, test } from "vitest";
import { BriefInputSchema } from "./brief.ts";
import { SkillMatcher } from "./mentions.ts";
import {
  type CityRef,
  experienceOf,
  loadJobParser,
  parseJobDescription,
  payOf,
  remoteOf,
  titleOf,
} from "./parse-job.ts";

const matcher = new SkillMatcher([
  { key: "go", name: "Go", names: ["Golang"] },
  { key: "postgresql", name: "PostgreSQL", names: ["Postgres"] },
  { key: "apache kafka", name: "Apache Kafka", names: ["Kafka"] },
  { key: "kubernetes", name: "Kubernetes", names: ["k8s"] },
  { key: "terraform", name: "Terraform", names: [] },
  { key: "grpc", name: "gRPC", names: [] },
]);
const cities: CityRef[] = [
  { id: 2267057, name: "Lisbon", country: "PT", population: 517802, hub: 2 },
  { id: 2643743, name: "London", country: "GB", population: 8961989, hub: 5 },
  { id: 6058560, name: "London", country: "CA", population: 346765, hub: 0 },
];

const JD = `Senior Backend Engineer

About us
We build payment rails for small shops across Europe.

What you'll do
- Design gRPC services in Go

Requirements
- 5+ years building backend services
- Strong Go and PostgreSQL
- Production experience with Kafka

Nice to have
- Kubernetes and Terraform

Hybrid from our Lisbon office, full-time. €70k–€85k per year.`;

describe("parseJobDescription", () => {
  const parsed = parseJobDescription(JD, matcher, cities);

  test("reads the title, level, years, place, engagement and pay", () => {
    expect(parsed.title).toBe("Senior Backend Engineer");
    expect(parsed.seniority).toBe("senior");
    expect(parsed.experience).toEqual({ min: 5 });
    expect(parsed.remote).toBe("hybrid");
    expect(parsed.city).toEqual({ id: 2267057, name: "Lisbon", country: "PT" });
    expect(parsed.engagement).toBe("full-time");
    expect(parsed.pay).toEqual({ min: 70000, max: 85000, unit: "year", currency: "EUR" });
  });

  test("required skills become must-haves, nice-to-haves weigh least", () => {
    const req = Object.fromEntries(parsed.brief.requirements?.map((r) => [r.skill, r]) ?? []);
    expect(req.Go).toMatchObject({ must: true, weight: 3 });
    expect(req.PostgreSQL).toMatchObject({ must: true });
    expect(req["Apache Kafka"]).toMatchObject({ must: true });
    expect(req.Kubernetes).toMatchObject({ must: false, weight: 1 });
    expect(req.Terraform).toMatchObject({ must: false, weight: 1 });
    // gRPC is under "What you'll do": a skill, not a must-have.
    expect(req.gRPC).toMatchObject({ must: false, weight: 2 });
  });

  test("the draft brief is a valid brief", () => {
    expect(() => BriefInputSchema.parse(parsed.brief)).not.toThrow();
    expect(parsed.brief.location).toEqual({ city: "Lisbon, PT" });
  });

  test("with no requirements heading, the first two skills mentioned are the must-haves", () => {
    const p = parseJobDescription("We use Go and Kafka, with some Postgres.", matcher, cities);
    expect(p.brief.requirements?.map((r) => r.must)).toEqual([true, true, false]);
  });

  test("a bigger city of the same name wins, and a field the text doesn't state stays null", () => {
    const p = parseJobDescription("Backend developer in London", matcher, cities);
    expect(p.city?.country).toBe("GB");
    expect(p.pay).toBeNull();
    expect(p.engagement).toBeNull();
  });
});

describe("the title", () => {
  test("ends where the company or place starts", () => {
    expect(titleOf("Staff Platform Engineer at a fintech in Amsterdam\n\nWhat we need")).toBe(
      "Staff Platform Engineer",
    );
    expect(titleOf("Senior Data Engineer @ Halcridge Clinic")).toBe("Senior Data Engineer");
    expect(titleOf("Backend Developer | Remote, EU")).toBe("Backend Developer");
    expect(titleOf("Title: Backend Engineer, Payments Platform")).toBe(
      "Backend Engineer, Payments Platform",
    );
  });
});

describe("the small readers", () => {
  test("years, pay and remote", () => {
    expect(experienceOf("3 to 5 years of experience")).toEqual({ min: 3, max: 5 });
    expect(experienceOf("at least 4 years")).toEqual({ min: 4 });
    expect(payOf("$59K-$99K")).toEqual({ min: 59000, max: 99000, unit: "year", currency: "USD" });
    expect(payOf("60-80 EUR per hour")).toEqual({
      min: 60,
      max: 80,
      unit: "hour",
      currency: "EUR",
    });
    expect(payOf("3-5 years")).toBeNull();
    // One figure, with a pay word or a period, or with both a currency and a "k".
    expect(payOf("Hybrid. Up to 130,000 EUR a year.")).toEqual({
      max: 130000,
      unit: "year",
      currency: "EUR",
    });
    expect(payOf("130000 EUR/year")).toEqual({ max: 130000, unit: "year", currency: "EUR" });
    expect(payOf("Compensation: 120,000 EUR")).toEqual({
      max: 120000,
      unit: "year",
      currency: "EUR",
    });
    expect(payOf("We pay €95k plus equity")).toEqual({ max: 95000, unit: "year", currency: "EUR" });
    expect(payOf("Rate: $85 per hour")).toEqual({ max: 85, unit: "hour", currency: "USD" });
    expect(payOf("We raised a $20M Series B")).toBeNull();
    expect(payOf("Our app serves 10k users and costs $400 to run")).toBeNull();
    expect(payOf("8+ years of experience")).toBeNull();
    expect(remoteOf("Fully remote, EU hours")).toBe("remote");
    expect(remoteOf("On-site in Berlin")).toBe("onsite");
  });
});

const STORE = join(repoRoot() ?? process.cwd(), "data", "pathfit.rl");
describe.skipIf(!existsSync(STORE))("on the committed store", () => {
  test("finds skills by alias and cities by name", async () => {
    const store = openReadOnly(STORE, { log: { info() {}, warn() {} } }) as Store;
    try {
      const parse = await loadJobParser(store);
      const p = parse(
        "Data Engineer, Berlin. Must have: Postgres, Kafka Streams and Airflow. Nice to have: dbt.",
      );
      expect(p.skills.map((s) => s.name)).toEqual(
        expect.arrayContaining(["PostgreSQL", "Kafka Streams", "Apache Airflow"]),
      );
      expect(p.city?.name).toBe("Berlin");
    } finally {
      await store.close();
    }
  });
});
