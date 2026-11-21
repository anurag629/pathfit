// The profile counts keep nothing about any one person. Every name here is made up.
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { SkillMatcher } from "@pathfit/core";
import { describe, expect, test } from "vitest";
import {
  assertNoLeak,
  type CareersFile,
  checkCareersFile,
  degreeLevel,
  deriveCareers,
  headlineShape,
  K,
  monthOf,
  normalizeTitle,
  seniorityOf,
  trackOf,
} from "./linkedin.ts";

const matcher = new SkillMatcher([
  { key: "go", name: "Go", names: ["Golang"] },
  { key: "apache kafka", name: "Apache Kafka", names: ["Kafka"] },
]);

describe("reading titles", () => {
  test("drops the company and extras, and spells out short forms", () => {
    expect(normalizeTitle("Sr. Software Engineer @ Acme | Go, Kafka")).toBe(
      "senior software engineer",
    );
    expect(normalizeTitle("Front-End Developer at Some Shop")).toBe("front end developer");
    expect(normalizeTitle("Data Engineer - Payments team")).toBe("data engineer");
  });

  test("finds the track and the level", () => {
    expect(trackOf("senior software engineer")).toBe("software");
    expect(trackOf("front end developer")).toBe("frontend");
    expect(trackOf("site reliability engineer")).toBe("devops");
    expect(trackOf("account manager")).toBeNull();
    expect(seniorityOf("senior software engineer")).toBe("senior");
    expect(seniorityOf("associate software engineer")).toBe("junior");
    expect(seniorityOf("staff engineer")).toBe("staff");
    expect(seniorityOf("software engineer")).toBe("mid");
  });

  test("degrees, dates and headline layouts", () => {
    expect(degreeLevel("Bachelor of Technology - BTech")).toBe("Bachelor's");
    expect(degreeLevel("Master of Science - MS")).toBe("Master's");
    expect(degreeLevel("High school")).toBeNull();
    expect(monthOf("Mar 2020", 0)).toBe(2020 * 12 + 2);
    expect(monthOf("Present", 99)).toBe(99);
    expect(headlineShape("Backend Engineer at Acme | Go | Kafka")).toBe(
      "{title} at {company} | {skills}",
    );
    expect(headlineShape("Backend Engineer")).toBe("{title}");
  });
});

describe("deriveCareers", () => {
  const header = "name,position,about,experience,education,certifications,languages";
  const person = (i: number, title: string) =>
    [
      `Testy Person${i}`,
      `"${title} at Shop${i} | Go | Kafka"`,
      `"I am person number ${i} and I write services all day long."`,
      `"${JSON.stringify([{ title, company: `Shop${i}`, start_date: "Jan 2020", end_date: "Present" }]).replaceAll('"', '""')}"`,
      `"${JSON.stringify([{ title: `Own School ${i}`, degree: "Bachelor of Science", field: "Computer Science" }]).replaceAll('"', '""')}"`,
      `"${JSON.stringify([{ title: "Cloud Practitioner" }]).replaceAll('"', '""')}"`,
      `"${JSON.stringify([{ title: "English" }]).replaceAll('"', '""')}"`,
    ].join(",");

  test("keeps what K people share and nothing that only a few have", async () => {
    const dir = mkdtempSync(join(tmpdir(), "careers-"));
    const rows = [header];
    for (let i = 0; i < K; i++) rows.push(person(i, "Backend Engineer"));
    rows.push(person(99, "Quantum Software Gardener"));
    rows.push(person(100, "Account Manager"));
    const path = join(dir, "people.csv");
    writeFileSync(path, `${rows.join("\n")}\n`);

    const out = await deriveCareers(path, matcher);
    expect(out.people).toEqual({ rows: K + 2, tech: K + 1 });
    expect(out.titles.map((t) => t.title)).toEqual(["Backend Engineer"]);
    expect(out.degrees).toEqual([
      { level: "Bachelor's", field: "Computer Science", people: K + 1 },
    ]);
    expect(out.certifications).toEqual([{ name: "Cloud Practitioner", people: K + 1 }]);
    expect(out.skill_pairs).toEqual([{ a: "apache kafka", b: "go", people: K + 1 }]);
    const body = JSON.stringify(out);
    expect(body).not.toMatch(/Testy|Person\d|Shop\d|Own School|person number/);
    expect(checkCareersFile(out)).toEqual([]);
  });

  test("refuses output that carries a name or a sentence from the raw file", () => {
    const file: CareersFile = {
      source: "",
      k: K,
      people: { rows: 1, tech: 1 },
      titles: [
        { title: "Engineer to Testy Persona", track: "software", seniority: "mid", people: K },
      ],
      tenure_months: {},
      roles_per_career: [],
      degrees: [],
      certifications: [],
      languages: [],
      headline_shapes: [],
      skill_pairs: [],
    };
    expect(() =>
      assertNoLeak(file, {
        fullNames: new Set(["testy persona"]),
        lastNames: new Set(["persona"]),
        sentences: new Set(),
      }),
    ).toThrow(/full name/);
    expect(
      checkCareersFile({ ...file, titles: file.titles.map((t) => ({ ...t, people: K - 1 })) }),
    ).toHaveLength(1);
  });
});
