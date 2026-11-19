// P06.T01 to T05: the builder lane end to end over HTTP and SSE, with a fake provider and a clone
// of the committed store. Inês adds the Kafka and ClickHouse work that makes her a match for the
// hero ClickHouse job (D-034), with a path back to her sentence.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ServerEvent } from "@pathfit/contracts";
import { createRegistry, DDL, RUNTIME_DDL } from "@pathfit/core";
import { createLoom, LOOM_DDL } from "@pathfit/loom";
import { callTools, type FakeStep, fakeProvider, quietLog, reply } from "@pathfit/loom/testing";
import { bootStore, repoRoot, type Store } from "@pathfit/relate-kit";
import { beforeAll, describe, expect, test } from "vitest";
import { createApp } from "./app.ts";
import { createLog } from "./log.ts";
import { ProviderSettings } from "./settings.ts";

const KEY = "sk-test-chat-0123456789abcdef";
const SEED = join(repoRoot() ?? process.cwd(), "data", "pathfit.rl");
let store: Store;

beforeAll(async () => {
  const dir = mkdtempSync(join(tmpdir(), "pathfit-chat-"));
  ({ store } = await bootStore({
    seed: SEED,
    store: join(dir, "store"),
    ddl: [...DDL, ...LOOM_DDL, ...RUNTIME_DDL],
    log: quietLog,
  }));
}, 120_000);

function harness(steps: FakeStep[]) {
  const provider = fakeProvider(steps);
  const settings = new ProviderSettings(() => provider);
  settings.set({ provider: "openai", apiKey: KEY });
  const lines: string[] = [];
  const log = createLog({ secrets: () => settings.secrets(), write: (l) => lines.push(l) });
  const loom = createLoom({
    store,
    registry: createRegistry({ month: () => "2026-11" }),
    log: quietLog,
  });
  const app = createApp({ store, settings, log, loom });
  // biome-ignore lint/suspicious/noExplicitAny: JSON bodies in tests
  const json = async (
    method: string,
    path: string,
    body?: unknown,
  ): Promise<{ status: number; body: any }> => {
    const res = await app.request(path, {
      method,
      headers: { "content-type": "application/json" },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });
    return { status: res.status, body: await res.json() };
  };
  /** Posts and reads the whole SSE stream. */
  const events = async (
    path: string,
    body: unknown,
  ): Promise<{ raw: string; list: ServerEvent[] }> => {
    const res = await app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    expect(res.status, await res.clone().text()).toBe(200);
    expect(res.headers.get("content-type")).toContain("text/event-stream");
    const raw = await res.text();
    const list = raw
      .split("\n\n")
      .filter((block) => block.includes("data:"))
      .map((block) => {
        const data = block
          .split("\n")
          .filter((l) => l.startsWith("data:"))
          .map((l) => l.slice(5).trimStart())
          .join("\n");
        return JSON.parse(data) as ServerEvent;
      });
    return { raw, list };
  };
  const card = (list: ServerEvent[]) => {
    const e = list.find((x) => x.type === "card" && x.card.kind === "confirmation");
    // biome-ignore lint/suspicious/noExplicitAny: the confirmation card's fields
    return (e as any)?.card as { confirmationId: string; payloadHash: string; preview: any };
  };
  return { app, provider, settings, lines, json, events, card };
}

const PROPOSE = "propose_profile_changes";
const INES_SAYS =
  "Since March 2025 I've been building an ad events pipeline: Go services push the events through Kafka into ClickHouse.";

describe("builder lane over SSE", () => {
  test("Inês confirms her Kafka and ClickHouse work and becomes a match for job A", async () => {
    const h = harness([
      callTools([
        [
          PROPOSE,
          {
            projects: [
              {
                title: "Ad events pipeline",
                description: "Go services push ad events through Kafka into ClickHouse.",
                from: "2025-03",
                to: null,
                skills: ["Go", "Kafka", "ClickHouse"],
              },
            ],
          },
        ],
      ]),
      reply("Saved. What else have you built with Kafka?"),
    ]);
    const before = await h.json("GET", "/api/explain?job=h-j-analytics&builder=h-ines");
    expect(before.body.result.label).toBe("partial");

    const session = await h.json("POST", "/api/sessions", { lane: "builder", subject: "h-ines" });
    expect(session.status).toBe(201);
    const id = session.body.id as string;

    const first = await h.events(`/api/sessions/${id}/messages`, { text: INES_SAYS });
    expect(first.list.map((e) => e.type)).toEqual(["conversation", "tool_call", "card", "done"]);
    expect(first.list.at(-1)).toMatchObject({ type: "done", status: "blocked" });
    const proposal = h.card(first.list);
    expect(proposal.preview.title).toBe("Update Inês Duarte's profile?");
    expect(proposal.preview.changes).toEqual([
      "Project: Ad events pipeline, 2025-03 to now: Apache Kafka, ClickHouse, Go",
    ]);
    expect(proposal.preview.claims).toEqual(
      expect.arrayContaining([
        {
          skill: "apache kafka",
          name: "Apache Kafka",
          level: 2,
          years: 1.7,
          basis: "evidence",
          before: null,
        },
        {
          skill: "clickhouse",
          name: "ClickHouse",
          level: 2,
          years: 1.7,
          basis: "evidence",
          before: null,
        },
      ]),
    );

    const second = await h.events(`/api/sessions/${id}/confirmations/${proposal.confirmationId}`, {
      decision: "confirm",
      payloadHash: proposal.payloadHash,
    });
    const types = second.list.map((e) => e.type);
    expect(types[0]).toBe("card");
    expect(types).toContain("tool_done");
    expect(types.slice(-2)).toEqual(["turn_end", "done"]);
    expect(second.list.at(-1)).toMatchObject({ status: "idle", reason: "end" });

    // The graph: a chat-written project and claims, each with its execution as the source.
    const profile = (await h.json("GET", "/api/builders/h-ines")).body;
    const kafka = profile.skills.find((s: { key: string }) => s.key === "apache kafka");
    expect(kafka).toMatchObject({ level: 2, years: 1.7, basis: "evidence" });
    expect(kafka.src).toMatch(/^exec:/);
    expect(profile.src).toBe("seed:personas");
    expect(profile.lastSrc).toBe(kafka.src);
    const go = profile.skills.find((s: { key: string }) => s.key === "go");
    expect(go.src).toBe("seed:personas");

    // Job A now ranks her as a match, through the claims she just confirmed.
    const after = await h.json("GET", "/api/explain?job=h-j-analytics&builder=h-ines");
    expect(after.body.result.label).toBe("match");
    const tiers = after.body.result.requirements
      .filter((r: { must: boolean }) => r.must)
      .map((r: { key: string; tier: string; claim: { src: string } }) => [
        r.key,
        r.tier,
        r.claim.src,
      ]);
    expect(tiers).toEqual([
      ["apache kafka", "direct", kafka.src],
      ["clickhouse", "direct", expect.stringMatching(/^exec:/)],
    ]);
    const ranked = await h.json("GET", "/api/jobs/h-j-analytics/matches?limit=200");
    expect(
      ranked.body.result.results.map((r: { builder: { id: string } }) => r.builder.id),
    ).toContain("h-ines");

    // One query from the claim back to her sentence.
    const why = await h.json("GET", `/api/provenance?src=${encodeURIComponent(kafka.src)}`);
    expect(why.body.origin).toMatchObject({
      user_text: INES_SAYS,
      tool: PROPOSE,
      status: "completed",
    });
    expect(why.body.nodes.map((n: { label: string }) => n.label)).toEqual(["Project"]);
    expect(why.body.relationships.map((r: { type: string }) => r.type).sort()).toEqual(
      expect.arrayContaining(["BUILT", "HAS_SKILL", "USES"]),
    );

    // The session reloads with the card and the confirmation state.
    const view = (await h.json("GET", `/api/sessions/${id}`)).body;
    expect(view.status).toBe("idle");
    expect(view.items.map((i: { kind: string }) => i.kind)).toEqual([
      "user",
      "assistant",
      "assistant",
      "turn_end",
    ]);
    const call = view.items[1].calls[0];
    expect(call).toMatchObject({ name: PROPOSE, status: "completed" });
    expect(call.confirmation.state).toBe("confirmed");
    expect(call.cards).toEqual([expect.objectContaining({ kind: "profile", builder: "h-ines" })]);
    expect((await h.json("GET", "/api/sessions?subject=h-ines")).body.sessions[0].id).toBe(id);
  });

  test("a new builder: the first card needs a name and a city, then the profile exists", async () => {
    const role = {
      title: "Data Engineer",
      company: "Lumen Ads",
      industry: "Marketing tech",
      from: "2019-04",
      to: null,
      skills: ["ClickHouse", "Kafka", "Python", "dbt"],
    };
    const h = harness([
      callTools([[PROPOSE, { profile: { name: "Rui Costa" }, roles: [role] }]]),
      callTools([
        [
          PROPOSE,
          {
            profile: {
              name: "Rui Costa",
              city: "Porto, PT",
              availability: "now",
              workModes: ["remote"],
              engagements: ["full-time"],
              rate: 70,
            },
            roles: [role],
          },
        ],
      ]),
      reply("Your profile is saved."),
    ]);
    const session = await h.json("POST", "/api/sessions", { lane: "builder" });
    const { id, subject } = session.body;
    expect(subject).toMatch(/^u-/);
    const first = await h.events(`/api/sessions/${id}/messages`, {
      text: "I'm Rui, a data engineer at Lumen Ads since April 2019: ClickHouse, Kafka, Python and dbt. I live in Porto.",
    });
    const refused = first.list.find((e) => e.type === "tool_done");
    expect(refused).toMatchObject({ status: "rejected", isError: true });
    expect((refused as { text: string }).text).toContain("needs at least their name and the city");
    const proposal = h.card(first.list);
    expect(proposal.preview.title).toBe("Create Rui Costa's profile?");
    expect(proposal.preview.changes).toContain(
      "Role: Data Engineer at Lumen Ads (new company), 2019-04 to now: Apache Kafka, ClickHouse, dbt, Python",
    );
    await h.events(`/api/sessions/${id}/confirmations/${proposal.confirmationId}`, {
      decision: "confirm",
      payloadHash: proposal.payloadHash,
    });

    const profile = (await h.json("GET", `/api/builders/${subject}`)).body;
    expect(profile).toMatchObject({
      name: "Rui Costa",
      city: { name: "Porto", country: "PT" },
      years: 7.6,
      seniority: "senior",
      headline: "Data Engineer · Apache Kafka, ClickHouse, dbt",
      rate: 70,
    });
    expect(profile.src).toMatch(/^exec:/);
    expect(profile.roles[0]).toMatchObject({ company: "Lumen Ads", from: "2019-04", to: null });
    expect(profile.skills.find((s: { key: string }) => s.key === "clickhouse")).toMatchObject({
      level: 4,
      basis: "evidence",
    });
    const ranked = await h.json("GET", "/api/jobs/h-j-analytics/matches?limit=200");
    const rui = ranked.body.result.results.find(
      (r: { builder: { id: string } }) => r.builder.id === subject,
    );
    expect(["strong match", "match"]).toContain(rui?.label);
  });

  test("a pasted resume becomes one card (T05)", async () => {
    const h = harness([
      callTools([
        [
          PROPOSE,
          {
            profile: {
              name: "Mira Holm",
              city: "Copenhagen, DK",
              headline: "Backend Engineer · Go, PostgreSQL",
            },
            roles: [
              {
                title: "Backend Engineer",
                company: "Ledgerline",
                from: "2022-01",
                to: null,
                skills: ["Go", "PostgreSQL"],
              },
              {
                title: "Software Engineer",
                company: "Parcelpoint",
                from: "2019-06",
                to: "2021-12",
                skills: ["Java", "PostgreSQL"],
              },
            ],
            projects: [
              { title: "Payment retries", from: "2023-02", to: "2023-09", skills: ["Go", "Redis"] },
            ],
            education: [
              { school: "University of Copenhagen", degree: "MSc", field: "Computer Science" },
            ],
            languages: [
              { language: "Danish", fluency: "native" },
              { language: "English", fluency: "professional" },
            ],
          },
        ],
      ]),
      reply("Saved your resume. What's your rate?"),
    ]);
    const { id, subject } = (await h.json("POST", "/api/sessions", { lane: "builder" })).body;
    const first = await h.events(`/api/sessions/${id}/messages`, {
      text: "Mira Holm, Copenhagen\nBackend Engineer, Ledgerline, Jan 2022 to now: Go, PostgreSQL\nSoftware Engineer, Parcelpoint, Jun 2019 to Dec 2021: Java, PostgreSQL\nProject: Payment retries (Go, Redis), Feb to Sep 2023\nMSc Computer Science, University of Copenhagen\nDanish (native), English",
    });
    expect(first.list.filter((e) => e.type === "card")).toHaveLength(1);
    const proposal = h.card(first.list);
    await h.events(`/api/sessions/${id}/confirmations/${proposal.confirmationId}`, {
      decision: "confirm",
      payloadHash: proposal.payloadHash,
    });
    const profile = (await h.json("GET", `/api/builders/${subject}`)).body;
    expect(profile.roles).toHaveLength(2);
    expect(profile.projects).toHaveLength(1);
    expect(profile.education[0]).toMatchObject({ degree: "MSc", field: "Computer Science" });
    expect(profile.languages.map((l: { name: string }) => l.name).sort()).toEqual([
      "Danish",
      "English",
    ]);
    expect(profile.years).toBe(7.3); // 30 + 58 months: an end month is exclusive, as in the generator
  });

  test("a rejected card writes nothing; a card answered with the wrong hash is refused", async () => {
    const stated = callTools([[PROPOSE, { skills: [{ skill: "Rust", level: 2 }] }]]);
    const h = harness([stated, reply("Okay, I left it out."), stated, reply("Saved Rust.")]);
    const { id } = (await h.json("POST", "/api/sessions", { lane: "builder", subject: "h-ines" }))
      .body;

    const first = await h.events(`/api/sessions/${id}/messages`, { text: "I know some Rust." });
    const proposal = h.card(first.list);
    expect(proposal.preview.claims).toEqual([
      { skill: "rust", name: "Rust", level: 2, years: 0, basis: "stated", before: null },
    ]);
    const no = await h.events(`/api/sessions/${id}/confirmations/${proposal.confirmationId}`, {
      decision: "reject",
    });
    expect(no.list.find((e) => e.type === "tool_done")).toMatchObject({ status: "rejected" });
    const skills = (await h.json("GET", "/api/builders/h-ines")).body.skills;
    expect(skills.some((s: { key: string }) => s.key === "rust")).toBe(false);

    const again = await h.events(`/api/sessions/${id}/messages`, { text: "Add Rust, level 2." });
    const second = h.card(again.list);
    const wrong = await h.json(
      "POST",
      `/api/sessions/${id}/confirmations/${second.confirmationId}`,
      {
        decision: "confirm",
        payloadHash: "0".repeat(64),
      },
    );
    expect(wrong).toMatchObject({ status: 400, body: { error: "payload_mismatch" } });
    await h.events(`/api/sessions/${id}/confirmations/${second.confirmationId}`, {
      decision: "confirm",
      payloadHash: second.payloadHash,
    });
    const rust = (await h.json("GET", "/api/builders/h-ines")).body.skills.find(
      (s: { key: string }) => s.key === "rust",
    );
    expect(rust).toMatchObject({ level: 2, basis: "stated" });
  });

  test("errors before a run: no key, unknown lane, unknown subject or session", async () => {
    const h = harness([]);
    expect((await h.json("POST", "/api/sessions", { lane: "nope" })).body).toMatchObject({
      error: "unknown_lane",
    });
    expect((await h.json("POST", "/api/sessions", { lane: "nope" })).status).toBe(400);
    expect(
      (await h.json("POST", "/api/sessions", { lane: "builder", subject: "b-nobody" })).status,
    ).toBe(404);
    expect((await h.json("GET", "/api/sessions/nope")).status).toBe(404);
    const { id } = (await h.json("POST", "/api/sessions", { lane: "builder", subject: "h-ines" }))
      .body;
    expect((await h.json("POST", `/api/sessions/${id}/cancel`)).body).toEqual({ cancelled: false });
    h.settings.clear();
    const noKey = await h.json("POST", `/api/sessions/${id}/messages`, { text: "hi" });
    expect(noKey).toMatchObject({ status: 409, body: { error: "no_key" } });
    expect(h.lines.join("\n")).not.toContain(KEY.slice(-8));
  });
});
