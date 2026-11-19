// P07.AC3: p95 latency on the committed store. Each run is what a caller waits for: building the
// brief (from a job, or resolving and embedding a typed one) plus the search, or a reverse match.
import { existsSync } from "node:fs";
import { join } from "node:path";
import { loadEmbedder, modelsDir } from "@pathfit/embed";
import { openReadOnly, repoRoot } from "@pathfit/relate-kit";
import { describe, expect, test } from "vitest";
import { type BriefInput, briefFromJob, resolveBrief } from "./brief.ts";
import { reverse } from "./reverse.ts";
import { type Embed, search } from "./search.ts";

const STORE = join(repoRoot() ?? process.cwd(), "data", "pathfit.rl");
const present = existsSync(STORE);
const silent = { info() {}, warn() {} };

/** Briefs a company might type into the structured search. */
const TYPED: BriefInput[] = [
  {
    title: "Senior Data Engineer",
    summary: "Build our streaming analytics on ClickHouse and Kafka for ad events.",
    requirements: [
      { skill: "ClickHouse", must: true, minLevel: 3 },
      { skill: "Kafka", must: true },
      { skill: "dbt" },
    ],
    seniority: ["senior"],
  },
  {
    title: "Mobile Engineer",
    summary: "Ship our React Native banking app.",
    requirements: [
      { skill: "React Native", must: true },
      { skill: "TypeScript", must: true },
    ],
    domains: ["Fintech"],
  },
  {
    title: "Platform Engineer",
    summary: "Run our Kubernetes platform on AWS with Terraform.",
    requirements: [
      { skill: "Kubernetes", must: true },
      { skill: "Terraform", must: true },
      { skill: "AWS" },
    ],
  },
  {
    title: "Machine Learning Engineer",
    summary: "Train and serve ranking models.",
    requirements: [
      { skill: "PyTorch", must: true },
      { skill: "Python", must: true },
      { skill: "MLflow" },
    ],
  },
  {
    title: "Backend Engineer",
    summary: "Go services with PostgreSQL and gRPC.",
    requirements: [
      { skill: "Go", must: true },
      { skill: "Postgres", must: true },
      { skill: "gRPC" },
    ],
    timezone: { tz: "America/New_York", minOverlapHours: 4 },
  },
  {
    title: "Rails Developer",
    summary: "Grow our e-commerce platform.",
    requirements: [{ skill: "Ruby on Rails", must: true }, { skill: "PostgreSQL" }],
    domains: ["E-commerce"],
  },
  {
    title: "Data Scientist",
    summary: "Clinical data analysis in Python and SQL.",
    requirements: [
      { skill: "Python", must: true },
      { skill: "SQL", must: true },
      { skill: "scikit-learn" },
    ],
    domains: ["Healthtech"],
  },
  {
    title: "iOS Engineer",
    summary: "Build our SwiftUI app in our Berlin office.",
    requirements: [{ skill: "Swift", must: true }, { skill: "SwiftUI" }],
    remote: "onsite",
    location: { city: "Berlin, DE" },
  },
  {
    title: "Frontend Engineer",
    summary: "A Vue.js and Nuxt storefront, hybrid in Paris.",
    requirements: [{ skill: "Vue.js", must: true }, { skill: "Nuxt" }],
    remote: "hybrid",
    location: { city: "Paris, FR" },
  },
  {
    title: "Analytics Engineer",
    summary: "Snowflake and dbt for our marketing data.",
    requirements: [
      { skill: "Snowflake", must: true },
      { skill: "dbt", must: true },
    ],
    seniority: ["mid", "senior"],
  },
];

const JOBS = [
  "h-j-analytics",
  "h-j-payments",
  "h-j-product",
  "h-j-go-backend",
  ...Array.from({ length: 40 }, (_, i) => `j-${String(1 + i * 15).padStart(4, "0")}`),
];
const BUILDERS = ["h-ines", "h-joris", "b-0001", "b-0400", "b-1200", "b-2000"];

describe.skipIf(!present)("latency on the committed store", () => {
  test("p95 under 300 ms (1 s on CI runners)", async () => {
    const store = openReadOnly(STORE, { log: silent });
    const models = modelsDir();
    const embedder = models ? await loadEmbedder(models) : undefined;
    const embed: Embed | undefined = embedder
      ? async (text) => Array.from((await embedder.embed([text]))[0] ?? [])
      : undefined;

    const runs: (() => Promise<unknown>)[] = [
      ...JOBS.map((id) => async () => search(store, (await briefFromJob(store, id)) as never)),
      ...BUILDERS.map((id) => () => reverse(store, id)),
      ...(embed
        ? TYPED.map((input) => async () => {
            const { brief, problems } = await resolveBrief(store, input);
            expect(problems).toEqual([]);
            return search(store, brief, { embed });
          })
        : []),
    ];
    // Warm up once: the first query of each shape pays for planning and page loads.
    for (const run of [runs[0], runs[JOBS.length], runs.at(-1)]) await run?.();

    const times: number[] = [];
    for (const run of runs) {
      const started = performance.now();
      await run();
      times.push(performance.now() - started);
    }
    times.sort((a, b) => a - b);
    const at = (q: number) => times[Math.min(times.length - 1, Math.ceil(q * times.length) - 1)];
    const p95 = at(0.95) as number;
    console.log(
      `[match] latency over ${times.length} runs: median ${at(0.5)?.toFixed(0)} ms, ` +
        `p95 ${p95.toFixed(0)} ms, max ${times.at(-1)?.toFixed(0)} ms` +
        (embed ? "" : " (no model: typed briefs skipped)"),
    );
    expect(times.length).toBeGreaterThanOrEqual(embed ? 60 : 50);
    expect(p95).toBeLessThan(process.env.CI ? 1000 : 300);
  }, 120_000);
});
