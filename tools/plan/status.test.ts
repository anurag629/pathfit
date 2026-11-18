import { execFileSync } from "node:child_process";
import {
  appendFileSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  rmSync,
  writeFileSync,
} from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";

const SCRIPT = join(import.meta.dirname, "status.mjs");

interface PartSpec {
  id: string;
  start: string;
  due: string;
  depends?: string[];
  gate?: string;
  items: string[];
}

interface PlanSpec {
  parts: PartSpec[];
  gates: string[];
  compliance: string[];
}

const roots: string[] = [];

afterEach(() => {
  for (const root of roots.splice(0)) rmSync(root, { recursive: true, force: true });
});

function validPlan(): PlanSpec {
  return {
    parts: [
      {
        id: "P00",
        start: "2026-11-18",
        due: "2026-11-19",
        gate: "G0",
        items: ["- [x] P00.T01 First task", "- [ ] P00.T02 Second task", "- [ ] P00.AC1 It works"],
      },
      {
        id: "P01",
        start: "2026-11-20",
        due: "2026-11-22",
        depends: ["P00"],
        items: ["- [ ] P01.T01 Third task"],
      },
    ],
    gates: ["| G0 | 2026-11-20 | pending | First gate |"],
    compliance: ["| C01 | Something required | Required | P00.T01 |"],
  };
}

function makePlan(spec: PlanSpec): string {
  const root = mkdtempSync(join(tmpdir(), "plan-status-test-"));
  roots.push(root);
  const plan = join(root, "plan");
  mkdirSync(join(plan, "parts"), { recursive: true });
  for (const part of spec.parts) {
    const text = [
      "---",
      `id: ${part.id}`,
      `name: Part ${part.id}`,
      `start: ${part.start}`,
      `due: ${part.due}`,
      `depends: [${(part.depends ?? []).join(", ")}]`,
      `gate: ${part.gate ?? "none"}`,
      "---",
      "",
      "## Tasks",
      "",
      ...part.items,
      "",
    ].join("\n");
    writeFileSync(join(plan, "parts", `${part.id}-part.md`), text);
  }
  writeFileSync(
    join(plan, "SCHEDULE.md"),
    [
      "| Gate | Date | State | Meaning |",
      "|---|---|---|---|",
      ...spec.gates,
      "",
      "| Cut | State | Date | Item |",
      "|---|---|---|---|",
      "| X1 | kept | | Something optional |",
      "",
    ].join("\n"),
  );
  writeFileSync(
    join(plan, "RISKS.md"),
    ["| ID | State | Risk |", "|---|---|---|", "| R01 | watch | Something |", ""].join("\n"),
  );
  writeFileSync(
    join(plan, "COMPLIANCE.md"),
    ["| ID | Requirement | Level | Tasks |", "|---|---|---|---|", ...spec.compliance, ""].join(
      "\n",
    ),
  );
  return root;
}

function run(root: string, ...args: string[]): { code: number; output: string } {
  try {
    const output = execFileSync(process.execPath, [SCRIPT, "--root", root, ...args], {
      encoding: "utf8",
      stdio: ["ignore", "pipe", "pipe"],
    });
    return { code: 0, output };
  } catch (error) {
    const failed = error as { status: number; stdout: string; stderr: string };
    return { code: failed.status, output: `${failed.stdout}${failed.stderr}` };
  }
}

function status(root: string): string {
  return readFileSync(join(root, "plan", "STATUS.md"), "utf8");
}

function part(spec: PlanSpec, index: number): PartSpec {
  const found = spec.parts[index];
  if (!found) throw new Error(`the fixture has no part at index ${index}`);
  return found;
}

describe("status generator", () => {
  it("writes STATUS.md and --check accepts it", () => {
    const root = makePlan(validPlan());
    expect(run(root, "--today", "2026-11-18").code).toBe(0);
    expect(run(root, "--check").code).toBe(0);
    const text = status(root);
    expect(text).toContain("As of 2026-11-18.");
    expect(text).toContain("23 days to the deadline");
    expect(text).toContain("Required: 1 of 1 done.");
  });

  it("--check fails after a hand edit to STATUS.md", () => {
    const root = makePlan(validPlan());
    run(root, "--today", "2026-11-18");
    appendFileSync(join(root, "plan", "STATUS.md"), "edited by hand\n");
    const result = run(root, "--check");
    expect(result.code).toBe(1);
    expect(result.output).toContain("out of date");
  });

  it("--check fails when a part changes without regenerating", () => {
    const root = makePlan(validPlan());
    run(root, "--today", "2026-11-18");
    const file = join(root, "plan", "parts", "P00-part.md");
    writeFileSync(file, readFileSync(file, "utf8").replace("- [ ] P00.T02", "- [x] P00.T02"));
    expect(run(root, "--check").code).toBe(1);
  });

  it("refuses a gate that is past its date and still pending", () => {
    const result = run(makePlan(validPlan()), "--today", "2026-11-21");
    expect(result.code).toBe(1);
    expect(result.output).toContain("gate G0 was due 2026-11-20 and is still pending");
  });

  it("refuses a dependency on a part that doesn't exist", () => {
    const spec = validPlan();
    spec.parts[1] = { ...part(spec, 1), depends: ["P99"] };
    const result = run(makePlan(spec), "--today", "2026-11-18");
    expect(result.code).toBe(1);
    expect(result.output).toContain("P01 depends on unknown part P99");
  });

  it("refuses a compliance row that points at a missing task", () => {
    const spec = validPlan();
    spec.compliance = ["| C01 | Something required | Required | P00.T09 |"];
    const result = run(makePlan(spec), "--today", "2026-11-18");
    expect(result.code).toBe(1);
    expect(result.output).toContain("C01: P00.T09 doesn't exist");
  });

  it("refuses malformed, duplicate and misplaced items", () => {
    const spec = validPlan();
    part(spec, 0).items.push(
      "- [X] P00.T03 Uppercase mark",
      "- [ ] P00.T01 Same id again",
      "- [ ] P01.T05 Listed in the wrong part",
    );
    const result = run(makePlan(spec), "--today", "2026-11-18");
    expect(result.code).toBe(1);
    expect(result.output).toContain("malformed item line: - [X] P00.T03");
    expect(result.output).toContain("duplicate item id P00.T01");
    expect(result.output).toContain("P01.T05 is listed under P00");
  });

  it("derives late and at-risk health", () => {
    const root = makePlan(validPlan());
    expect(run(root, "--today", "2026-11-20").code).toBe(0);
    const text = status(root);
    expect(text).toMatch(
      /\| \[P00\]\(parts\/P00-part\.md\) \| Part P00 \| [^|]+ \| active \| late \|/,
    );
    expect(text).toMatch(
      /\| \[P01\]\(parts\/P01-part\.md\) \| Part P01 \| [^|]+ \| planned \| at-risk \|/,
    );
    expect(text).toContain("P00 Part P00 is late");
  });

  it("marks a part done only when every task and acceptance criterion is ticked", () => {
    const spec = validPlan();
    part(spec, 0).items = [
      "- [x] P00.T01 First task",
      "- [-] P00.T02 Cut (X1)",
      "- [x] P00.AC1 Works",
    ];
    const root = makePlan(spec);
    expect(run(root, "--today", "2026-11-19").code).toBe(0);
    expect(status(root)).toMatch(
      /\| \[P00\]\([^)]+\) \| Part P00 \| [^|]+ \| done \| n\/a \| 1\/2 \(1 cut\) \| 1\/1 \|/,
    );
  });
});
