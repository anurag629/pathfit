// P06.T09 and T10: settings and the key-free API, on the committed store opened read-only.
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { loadEmbedder, modelsDir } from "@pathfit/embed";
import { openReadOnly, repoRoot } from "@pathfit/relate-kit";
import { beforeAll, describe, expect, test } from "vitest";
import { createApp } from "./app.ts";
import { createLog } from "./log.ts";
import { ProviderSettings } from "./settings.ts";

const KEY = "sk-test-settings-0123456789";
const lines: string[] = [];
const settings = new ProviderSettings();
const log = createLog({ secrets: () => settings.secrets(), write: (l) => lines.push(l) });
const store = openReadOnly(join(repoRoot() ?? process.cwd(), "data", "pathfit.rl"), { log });
let app: ReturnType<typeof createApp>;
// biome-ignore lint/suspicious/noExplicitAny: JSON bodies in tests
type Body = any;

const get = async (path: string): Promise<{ status: number; body: Body }> => {
  const res = await app.request(path);
  return { status: res.status, body: await res.json() };
};
const send = async (
  method: string,
  path: string,
  body?: unknown,
): Promise<{ status: number; body: Body }> => {
  const res = await app.request(path, {
    method,
    headers: { "content-type": "application/json" },
    ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
  });
  return { status: res.status, body: await res.json() };
};

beforeAll(async () => {
  const dir = modelsDir();
  const model = dir ? await loadEmbedder(dir) : undefined;
  const embed = model
    ? async (text: string) => Array.from((await model.embed([text]))[0] ?? [])
    : undefined;
  app = createApp({ store, settings, log, ...(embed ? { embed } : {}) });
}, 60_000);

describe("settings (T09)", () => {
  test("a key is held in memory and never returned", async () => {
    expect((await get("/api/settings")).body).toMatchObject({ hasKey: false, provider: null });
    const set = await send("PUT", "/api/settings/provider", { provider: "openai", apiKey: KEY });
    expect(set.status).toBe(200);
    expect(set.body).toMatchObject({
      provider: "openai",
      model: "gpt-6-luna",
      hasKey: true,
      source: "settings",
    });
    expect(JSON.stringify(set.body)).not.toContain(KEY.slice(-8));
    expect(JSON.stringify((await get("/api/health")).body)).not.toContain(KEY.slice(-8));
    expect((await send("DELETE", "/api/settings/provider")).body.hasKey).toBe(false);
    expect(lines.join("\n")).not.toContain(KEY.slice(-8));
  });

  test("bad settings are a 400 that names the problem", async () => {
    const bad = await send("PUT", "/api/settings/provider", { provider: "acme", apiKey: KEY });
    expect(bad.status).toBe(400);
    expect(bad.body.error).toBe("bad_request");
    expect(JSON.stringify(bad.body)).not.toContain(KEY);
  });

  test("keys from the environment seed the settings", () => {
    const fromEnv = ProviderSettings.fromEnv({
      GEMINI_API_KEY: "AIza-env-key-0123456789",
      PATH: "",
    });
    expect(fromEnv.view()).toMatchObject({ provider: "gemini", hasKey: true, source: "env" });
    expect(fromEnv.secrets()).toEqual(["AIza-env-key-0123456789"]);
    expect(ProviderSettings.fromEnv({}).view().hasKey).toBe(false);
  });
});

describe("key-free API (T10)", () => {
  test("health", async () => {
    const { status, body } = await get("/api/health");
    expect(status).toBe(200);
    expect(body).toMatchObject({ ok: true, chat: false, store: { readOnly: true } });
  });

  test("personas and jobs", async () => {
    const { body } = await get("/api/personas");
    expect(body.builders.map((b: { id: string }) => b.id)).toContain("h-ines");
    const fernquill = body.companies.find((c: { id: string }) => c.id === "h-c-fernquill");
    expect(fernquill).toMatchObject({ name: "Fernquill Analytics", city: "Berlin" });
    expect(fernquill.jobs).toEqual([{ id: "h-j-analytics", title: "Senior Analytics Engineer" }]);
    const list = await get("/api/jobs?company=h-c-fernquill");
    expect(list.body.jobs).toEqual([
      expect.objectContaining({
        id: "h-j-analytics",
        must: expect.arrayContaining(["ClickHouse", "Apache Kafka"]),
      }),
    ]);
  });

  test("a builder's profile carries the about text and certifications (Q-008)", async () => {
    const { status, body } = await get("/api/builders/b-0001");
    expect(status).toBe(200);
    expect(body.summary.length).toBeGreaterThan(40);
    expect(body.credentials).toContainEqual({
      title: "Microsoft Certified: Azure Developer Associate",
      issuer: "Microsoft",
      year: 2023,
    });
    expect((await get("/api/builders/h-ines")).body.credentials).toEqual([]);
  });

  test("matches for a stored job, its vector-only comparison, and a 404", async () => {
    const { status, body } = await get("/api/jobs/h-j-analytics/matches?limit=5");
    expect(status).toBe(200);
    expect(body.brief.vector).toBeUndefined();
    expect(body.result.results).toHaveLength(5);
    expect(body.result.results[0].builder.id).toBe("h-joris");
    expect((await get("/api/jobs/h-j-analytics/vector")).body.results[0].id).toBe("h-lena");
    expect((await get("/api/jobs/nope/matches")).status).toBe(404);
  });

  test("each search names the queries it ran, with rows and time (P08)", async () => {
    const { body } = await get("/api/jobs/h-j-analytics/matches?limit=5");
    const names = body.queries.map((q: { name: string }) => q.name);
    expect(names).toEqual(expect.arrayContaining(["reach", "recall_skills", "recall_vector"]));
    const reach = body.queries.find((q: { name: string }) => q.name === "reach");
    expect(reach.rows).toBeGreaterThan(0);
    expect(reach.ms).toBeGreaterThanOrEqual(0);

    const text = await get("/api/queries/reach");
    expect(text.status).toBe(200);
    expect(text.body.cypher).toMatch(/^MATCH \(req:Skill\)/);
    expect(text.body.cypher).not.toContain("//");
    expect(text.body.comment).toMatch(/near miss/);
    expect(text.body.params).toEqual(["keys"]);
    expect((await get("/api/queries/profile")).body.params).toEqual(["id"]);
    expect((await get("/api/queries/nope")).status).toBe(404);
  });

  test("the comparison: vector search's top 10, each with its rank by route (P08)", async () => {
    const { status, body } = await get("/api/jobs/h-j-analytics/compare");
    expect(status).toBe(200);
    expect(body.vector).toHaveLength(10);
    expect(body.vector[0]).toMatchObject({
      id: "h-lena",
      rank: 1,
      label: "partial",
      why: "no ClickHouse",
    });
    expect(body.vector[0].routeRank).toBeGreaterThan(10);
    const joris = body.vector.find((v: { id: string }) => v.id === "h-joris");
    expect(joris.routeRank).toBe(1);
    expect(body.top).toHaveLength(10);
    expect(body.top[0]).toMatchObject({ rank: 1, id: "h-joris", label: "strong match" });
    expect(body.total).toBeGreaterThan(body.top.length);
    const inBoth = body.vector.filter(
      (v: { routeRank: number | null }) => (v.routeRank ?? 99) <= 10,
    );
    expect(inBoth.length).toBeLessThanOrEqual(5);
  });

  test("a typed search resolves names, reports what it can't, and compares with vector search", async () => {
    const { status, body } = await send("POST", "/api/search", {
      brief: {
        title: "Senior Data Engineer",
        summary: "Streaming analytics on ClickHouse and Kafka.",
        requirements: [
          { skill: "ClickHouse", must: true },
          { skill: "Kafka", must: true },
          { skill: "Clickhose" },
        ],
      },
      limit: 3,
      compare: true,
    });
    expect(status).toBe(200);
    expect(body.brief.requirements.map((r: { key: string }) => r.key)).toEqual([
      "apache kafka",
      "clickhouse",
    ]);
    expect(body.problems[0]).toMatchObject({ value: "Clickhose", suggestions: ["ClickHouse"] });
    expect(body.result.results).toHaveLength(3);
    if (modelsDir()) {
      expect(body.vector).toHaveLength(10);
      // Each vector hit carries its place by route, or null when the ranker didn't recall it.
      for (const hit of body.vector) {
        expect(hit).toHaveProperty("routeRank");
        expect(hit).toHaveProperty("why");
      }
    }
    const bad = await send("POST", "/api/search", {
      brief: { requirements: [{ skill: "Go", weight: 9 }] },
    });
    expect(bad.status).toBe(400);
  });

  test("a label filter keeps each result's place in the full ranking, and counts every label (P08)", async () => {
    const all = (await get("/api/jobs/h-j-analytics/matches?limit=5")).body.result;
    const counts = all.labels;
    expect(counts["strong match"] + counts.match + counts["near miss"] + counts.partial).toBe(
      all.total,
    );
    const near = (await get("/api/jobs/h-j-analytics/matches?label=near%20miss&limit=3")).body
      .result;
    expect(near.results).toHaveLength(3);
    expect(near.results.every((r: { label: string }) => r.label === "near miss")).toBe(true);
    // Near misses rank after every full match, so the first one's place is past the matches.
    expect(near.results[0].rank).toBe(counts["strong match"] + counts.match + 1);
    expect(near.labels).toEqual(counts);
    const next = (await get("/api/jobs/h-j-analytics/matches?label=near%20miss&limit=3&offset=3"))
      .body.result;
    expect(next.results[0].rank).toBeGreaterThan(near.results[2].rank);
    expect((await get("/api/jobs/h-j-analytics/matches?label=nope")).status).toBe(400);

    const job = await get("/api/jobs/h-j-analytics");
    expect(job.status).toBe(200);
    expect(job.body.brief).toMatchObject({ job: "h-j-analytics", company: "Fernquill Analytics" });
    expect(job.body.brief.vector).toBeUndefined();
    expect((await get("/api/jobs/nope")).status).toBe(404);
  });

  test("a builder's jobs and one explanation", async () => {
    const jobs = await get("/api/builders/h-ines/jobs?limit=3");
    expect(jobs.body.results[0].job.id).toBe("h-j-go-backend");
    const why = await get("/api/explain?job=h-j-payments&builder=h-ines");
    expect(why.body.result.label).toBe("near miss");
    expect((await get("/api/explain?job=h-j-payments")).status).toBe(400);
    expect((await get("/api/builders/nobody/jobs")).status).toBe(404);
  });

  test("the explorer: a neighbourhood, its provenance edge, and bad references", async () => {
    const { body } = await get("/api/graph?node=Builder:h-ines&layers=domain,provenance");
    expect(body.center).toBe("Builder:h-ines");
    const ids = body.nodes.map((n: { id: string }) => n.id);
    expect(ids).toEqual(
      expect.arrayContaining(["Skill:rabbitmq", "City:2267057", "Source:seed:personas"]),
    );
    expect(body.edges).toContainEqual(
      expect.objectContaining({ type: "LIVES_IN", from: "Builder:h-ines", to: "City:2267057" }),
    );
    expect(body.edges).toContainEqual(
      expect.objectContaining({
        type: "SOURCE",
        from: "Builder:h-ines",
        to: "Source:seed:personas",
      }),
    );
    expect(body.nodes.every((n: { props: object }) => !("embedding" in n.props))).toBe(true);
    const skill = await get("/api/graph?node=Skill:python&limit=10");
    expect(skill.body).toMatchObject({ truncated: true });
    expect(skill.body.edges).toHaveLength(10);
    expect((await get("/api/graph?node=Nope:x")).status).toBe(400);
    expect((await get("/api/graph?node=Builder:nobody")).status).toBe(404);
  });

  test("finding a node by name: accents folded, exact before prefix, an alias finds its skill", async () => {
    const ines = (await get("/api/nodes?q=ines duarte")).body;
    expect(ines.nodes[0]).toMatchObject({ id: "Builder:h-ines", name: "Inês Duarte" });
    const go = (await get("/api/nodes?q=golang")).body;
    expect(go.nodes[0]).toMatchObject({ id: "Skill:go", name: "Go", alias: "Golang" });
    const kafka = (await get("/api/nodes?q=kafka")).body;
    expect(kafka.nodes.map((n: { id: string }) => n.id)).toContain("Skill:apache kafka");
    const job = (await get("/api/nodes?q=senior analytics engineer")).body;
    expect(job.nodes[0]).toMatchObject({ label: "Job", detail: "Fernquill Analytics" });
    expect((await get("/api/nodes?q=zzzz-nothing")).body.nodes).toEqual([]);
    expect((await get("/api/nodes?q=")).status).toBe(400);
  });

  test("the replay and context need what this server has", async () => {
    expect(await get("/api/replay")).toMatchObject({
      status: 404,
      body: { error: "no_recording" },
    });
    expect((await get("/api/graph?node=Builder:h-ines&from=replay")).status).toBe(404);
    expect(await get("/api/context?lane=builder&subject=h-ines")).toMatchObject({
      status: 503,
      body: { error: "no_chat" },
    });
  });

  test("provenance of seeded facts names no chat turn", async () => {
    const { body } = await get("/api/provenance?src=seed:personas");
    expect(body.origin).toBeNull();
    expect(body.source).toMatchObject({ id: "Source:seed:personas", label: "Source" });
    expect(body.nodes.length).toBeGreaterThan(50);
    expect(body.relationships.length).toBeGreaterThan(100);
  });

  test("the built UI: screens get index.html, assets their type, /api stays JSON (P08)", async () => {
    const dir = mkdtempSync(join(tmpdir(), "pathfit-web-"));
    mkdirSync(join(dir, "assets"));
    writeFileSync(join(dir, "index.html"), "<!doctype html><title>Pathfit</title>");
    writeFileSync(join(dir, "assets", "app-1.js"), "console.log(1)");
    const web = createApp({ store, settings, log, webDir: dir });
    for (const path of ["/", "/search", "/chat/abc"]) {
      const res = await web.request(path);
      expect(res.status).toBe(200);
      expect(res.headers.get("content-type")).toMatch(/text\/html/);
      expect(await res.text()).toContain("<title>Pathfit</title>");
    }
    const js = await web.request("/assets/app-1.js");
    expect(js.headers.get("content-type")).toMatch(/javascript/);
    expect(js.headers.get("cache-control")).toMatch(/immutable/);
    expect((await web.request("/assets/missing.js")).status).toBe(404);
    expect((await web.request("/..%2f..%2fetc%2fpasswd.txt")).status).toBe(404);
    const api = await web.request("/api/nope");
    expect(api.status).toBe(404);
    expect(((await api.json()) as Body).error).toBe("not_found");
    expect((await web.request("/api/health")).status).toBe(200);
  });

  test("an unknown route is a JSON 404", async () => {
    expect(await get("/api/nope")).toMatchObject({ status: 404, body: { error: "not_found" } });
  });
});

describe("job posts and a pasted job description (P12)", () => {
  test("the jobs list filters by company, text, skill, city and level, newest first", async () => {
    const all = await get("/api/jobs?limit=1000");
    expect(all.status).toBe(200);
    expect(all.body.total).toBe(all.body.jobs.length);

    const fernquill = await get("/api/jobs?company=h-c-fernquill");
    expect(fernquill.body.jobs.map((j: Body) => j.id)).toEqual(["h-j-analytics"]);

    const golang = await get("/api/jobs?skill=Golang&limit=1000");
    expect(golang.body.total).toBeGreaterThan(0);
    expect(golang.body.jobs.map((j: Body) => j.id)).toContain("h-j-go-backend");

    const payments = await get("/api/jobs?q=payments%20platform");
    expect(payments.body.jobs.map((j: Body) => j.id)).toContain("h-j-payments");

    const lisbon = await get("/api/jobs?city=lisbon&limit=1000");
    expect(lisbon.body.total).toBeGreaterThan(0);
    for (const j of lisbon.body.jobs) expect(j.city).toBe("Lisbon");

    const senior = await get("/api/jobs?seniority=senior&limit=1000");
    for (const j of senior.body.jobs) expect(j.seniority).toBe("senior");

    const page = await get("/api/jobs?limit=5&offset=5");
    expect(page.body.jobs).toHaveLength(5);
    expect(page.body.total).toBe(all.body.total);
    expect(page.body.jobs[0].id).toBe(all.body.jobs[5].id);

    expect((await get("/api/jobs?skill=no-such-skill")).body).toEqual({ jobs: [], total: 0 });
    expect((await get("/api/jobs?remote=sometimes")).status).toBe(400);
  });

  test("a job's post has its company, place and requirements", async () => {
    const { status, body } = await get("/api/jobs/h-j-analytics");
    expect(status).toBe(200);
    expect(body.post.company.name).toBe("Fernquill Analytics");
    expect(body.post.city.country).toBeTruthy();
    const musts = body.post.requirements.filter((r: Body) => r.must).map((r: Body) => r.name);
    expect(musts).toEqual(expect.arrayContaining(["ClickHouse", "Apache Kafka"]));
    expect((await get("/api/jobs/no-such-job")).status).toBe(404);
  });

  test("a pasted job description comes back as skills and a draft brief, with no key", async () => {
    const text = `Senior Data Engineer\n\nRequirements\n- 5+ years\n- ClickHouse and Kafka\n\nNice to have\n- dbt\n\nRemote, full-time.`;
    const { status, body } = await send("POST", "/api/parse-job", { text });
    expect(status).toBe(200);
    expect(body.title).toBe("Senior Data Engineer");
    expect(body.remote).toBe("remote");
    const musts = body.brief.requirements.filter((r: Body) => r.must).map((r: Body) => r.skill);
    expect(musts).toEqual(["ClickHouse", "Apache Kafka"]);
    expect((await send("POST", "/api/parse-job", { text: " " })).status).toBe(400);
    expect((await send("POST", "/api/parse-job", { text: "x".repeat(20_001) })).status).toBe(400);
  });
});
