// P06.T01 to T05: the builder lane end to end over HTTP and SSE, with a fake provider and a clone
// of the committed store. Inês adds the Kafka and ClickHouse work that makes her a match for the
// hero ClickHouse job (D-034), with a path back to her sentence.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ServerEvent } from "@pathfit/contracts";
import { builderNamed, createRegistry, DDL, RUNTIME_DDL } from "@pathfit/core";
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
  // The replay reads the same store here, so `?from=replay` is tested on a session that exists.
  const app = createApp({ store, settings, log, loom, replay: store, recording: "the test store" });
  const json = async (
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

// biome-ignore lint/suspicious/noExplicitAny: JSON bodies in tests
type Body = any;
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
    // P12: her roles say what she did, and her school is a real university.
    expect(profile.education[0]).toMatchObject({ school: "Universidade de Lisboa", degree: "MSc" });
    expect(profile.roles[0].description).toMatch(/order services/);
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
    expect(`exec:${call.executionId}`).toBe(kafka.src);

    // The explorer (P08.T07): her facts, the execution that wrote them, and the turn behind it.
    const graph = (
      await h.json("GET", "/api/graph?node=Builder:h-ines&layers=domain,provenance,session")
    ).body;
    const exec = `ToolExecution:${call.executionId}`;
    const edge = (type: string, from: string, to: string) =>
      graph.edges.some(
        (e: { type: string; from: string; to: string }) =>
          e.type === type && e.from === from && e.to === to,
      );
    expect(edge("SOURCE", "Skill:apache kafka", exec)).toBe(true);
    expect(edge("SOURCE", "Skill:clickhouse", exec)).toBe(true);
    expect(edge("SOURCE", "Builder:h-ines", "Source:seed:personas")).toBe(true);
    expect(edge("EXECUTED_AS", `ToolCall:${call.callId}`, exec)).toBe(true);
    const entries = graph.nodes.filter((n: { label: string }) => n.label === "Entry");
    expect(entries.map((e: { props: { kind: string } }) => e.props.kind)).toEqual([
      "user",
      "assistant",
    ]);
    expect(entries[0].props.text).toBe(INES_SAYS);
    expect(edge("NEXT", entries[0].id, entries[1].id)).toBe(true);
    expect(edge("CALLED", entries[1].id, `ToolCall:${call.callId}`)).toBe(true);
    expect(edge("AWAITS", exec, `Confirmation:${call.confirmation.id}`)).toBe(true);
    // Without the session layer, the execution stays but the turn doesn't come with it.
    const bare = (await h.json("GET", "/api/graph?node=Builder:h-ines&layers=domain,provenance"))
      .body;
    expect(bare.nodes.some((n: { id: string }) => n.id === exec)).toBe(true);
    expect(bare.nodes.some((n: { label: string }) => n.label === "Entry")).toBe(false);

    // Provenance names both ends of every relationship it wrote.
    expect(why.body.source).toBeNull();
    expect(why.body.relationships).toContainEqual(
      expect.objectContaining({
        type: "HAS_SKILL",
        fromName: "Inês Duarte",
        toName: "Apache Kafka",
      }),
    );

    // The lane's context as it reads now (video beat 4): the profile, with the new project.
    const context = (await h.json("GET", `/api/context?session=${id}`)).body;
    expect(context).toMatchObject({ lane: "builder", subject: "h-ines", session: id });
    expect(context.facts).toContain("Ad events pipeline");
    expect(context.queries.map((q: { name: string }) => q.name)).toContain("profile");
    const bySubject = (await h.json("GET", "/api/context?lane=builder&subject=h-ines")).body;
    expect(bySubject.facts).toBe(context.facts);
    expect((await h.json("GET", "/api/context?session=nope")).status).toBe(404);
    expect((await h.json("GET", "/api/context?lane=nope")).status).toBe(400);
    expect((await h.json("GET", "/api/context")).status).toBe(400);

    // The replay store answers the same questions with ?from=replay.
    const replayed = (await h.json("GET", "/api/replay")).body;
    expect(replayed.recording).toBe("the test store");
    expect(replayed.sessions.map((s: { id: string }) => s.id)).toContain(id);
    const fromReplay = await h.json(
      "GET",
      `/api/provenance?src=${encodeURIComponent(kafka.src)}&from=replay`,
    );
    expect(fromReplay.body.origin.user_text).toBe(INES_SAYS);
    expect((await h.json("GET", `/api/context?session=${id}&from=replay`)).body.facts).toBe(
      context.facts,
    );
  });

  test("a card that renames a stored builder names them and shows both names (Q-042)", async () => {
    const h = harness([
      callTools([[PROPOSE, { profile: { name: "Mira Talvik" }, city: "Tallinn, EE" }]]),
      reply("Nothing saved yet."),
    ]);
    const { id } = (await h.json("POST", "/api/sessions", { lane: "builder", subject: "h-ines" }))
      .body;
    const turn = await h.events(`/api/sessions/${id}/messages`, {
      text: "I'm Mira Talvik, a frontend engineer in Tallinn.",
    });
    const card = h.card(turn.list);
    expect(card.preview.title).toBe("Update Inês Duarte's profile?");
    expect(card.preview.changes).toContain("Name: Inês Duarte, renamed to Mira Talvik");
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
      callTools([[PROPOSE, { profile: { name: "Rui Almada" }, roles: [role] }]]),
      callTools([
        [
          PROPOSE,
          {
            profile: {
              name: "Rui Almada",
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
    expect(proposal.preview.title).toBe("Create Rui Almada's profile?");
    expect(proposal.preview.changes).toContain(
      "Role: Data Engineer at Lumen Ads (new company), 2019-04 to now: Apache Kafka, ClickHouse, dbt, Python",
    );
    await h.events(`/api/sessions/${id}/confirmations/${proposal.confirmationId}`, {
      decision: "confirm",
      payloadHash: proposal.payloadHash,
    });

    const profile = (await h.json("GET", `/api/builders/${subject}`)).body;
    expect(profile).toMatchObject({
      name: "Rui Almada",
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

  test("the same project told twice is refused, so it can't count twice (Q-027)", async () => {
    const replay = {
      title: "Match replay viewer",
      from: "2024-02",
      to: "2024-09",
      skills: ["Scala", "Apache Spark"],
    };
    const h = harness([
      callTools([[PROPOSE, { projects: [replay] }]]),
      reply("Saved."),
      callTools([[PROPOSE, { projects: [{ ...replay, title: "match Replay viewer " }] }]]),
      reply("That one is already on your profile."),
    ]);
    const { id } = (await h.json("POST", "/api/sessions", { lane: "builder", subject: "h-tomasz" }))
      .body;
    const told =
      "In 2024 I built a match replay viewer in Scala on Spark, from February to September.";
    const first = await h.events(`/api/sessions/${id}/messages`, { text: told });
    const card = h.card(first.list);
    await h.events(`/api/sessions/${id}/confirmations/${card.confirmationId}`, {
      decision: "confirm",
      payloadHash: card.payloadHash,
    });
    const projects = async () =>
      (await h.json("GET", "/api/builders/h-tomasz")).body.projects.filter(
        (p: { title: string }) => p.title.toLowerCase() === "match replay viewer",
      );
    expect(await projects()).toHaveLength(1);

    const again = await h.events(`/api/sessions/${id}/messages`, { text: told });
    expect(again.list.some((e) => e.type === "card")).toBe(false);
    expect(again.list.find((e) => e.type === "tool_done")).toMatchObject({ isError: true });
    expect(JSON.stringify(again.list)).toContain("is already on the profile as");
    expect(await projects()).toHaveLength(1);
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
    // A real company is only ever someone's earlier employer (D-056): it can't hire.
    const real = await h.json("POST", "/api/sessions", {
      lane: "hiring",
      subject: "c-e-alibaba-group",
    });
    expect(real.status).toBe(400);
    expect(real.body.message).toMatch(/real company/);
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

describe("hiring lane over SSE", () => {
  // Runs after the builder tests above: Inês's confirmed Kafka and ClickHouse work is in the store.
  test("Fernquill searches from job A and sees Inês as a match, explained down to her chat", async () => {
    const h = harness([
      callTools([
        ["update_brief", { fromJob: "h-j-analytics" }],
        ["search_candidates", { limit: 10 }],
      ]),
      reply("Joris leads; Agnieszka meets Kafka through Kafka Connect."),
      // The model often has only the name the user typed, without its accent.
      callTools([["explain_candidate", { builder: "Ines Duarte" }]]),
      reply("Inês has Kafka and ClickHouse since March 2025, from her own chat."),
    ]);
    const { id } = (
      await h.json("POST", "/api/sessions", { lane: "hiring", subject: "h-c-fernquill" })
    ).body;

    const first = await h.events(`/api/sessions/${id}/messages`, {
      text: "Let's find people for our Senior Analytics Engineer role.",
    });
    const cards = first.list.flatMap((e) => (e.type === "card" ? [e.card] : []));
    expect(cards.map((c) => c.kind)).toEqual(["brief", "results"]);
    // biome-ignore lint/suspicious/noExplicitAny: card fields
    const results = cards[1] as any;
    expect(results.total).toBeGreaterThan(300);
    expect(results.results[0]).toMatchObject({
      rank: 1,
      builder: { id: "h-joris" },
      label: "strong match",
    });
    // The card carries the brief it searched, so the UI can open the full ranking.
    expect(results.brief).toMatchObject({
      title: "Senior Analytics Engineer",
      input: { requirements: expect.arrayContaining([expect.objectContaining({ must: true })]) },
    });
    const searchText = first.list.find(
      (e) => e.type === "tool_done" && e.name === "search_candidates",
    );
    expect((searchText as { text: string }).text).toContain(
      "1. Joris van Dijk (h-joris), Amsterdam: strong match",
    );

    const second = await h.events(`/api/sessions/${id}/messages`, {
      text: "Why is Inês Duarte a match?",
    });
    const explanation = second.list.find((e) => e.type === "card" && e.card.kind === "explanation");
    // biome-ignore lint/suspicious/noExplicitAny: card fields
    const result = (explanation as any).card.result;
    expect(result.builder.id).toBe("h-ines");
    expect(result.label).toBe("match");
    const clickhouse = result.requirements.find((r: { key: string }) => r.key === "clickhouse");
    expect(clickhouse.claim.src).toMatch(/^exec:/);
    expect(clickhouse.evidence[0]).toMatchObject({
      title: "Ad events pipeline",
      src: expect.stringMatching(/^exec:/),
    });
    const told = second.list.find((e) => e.type === "tool_done" && e.name === "explain_candidate");
    expect((told as { text: string }).text).toContain("from their chat (exec:");

    // The brief, the stored run and its ranks are graph data too, with the run's tool as source.
    const view = (await h.json("GET", `/api/sessions/${id}`)).body;
    const run = view.items[1].calls.find((c: { name: string }) => c.name === "search_candidates");
    expect(run.cards[0]).toMatchObject({ kind: "results", run: results.run });
    const graph = await h.json(
      "GET",
      `/api/graph?node=SearchRun:${results.run}&layers=domain,provenance&limit=30`,
    );
    expect(graph.status).toBe(200);
    expect(graph.body.edges.filter((e: { type: string }) => e.type === "RANKED")).toHaveLength(20);
    expect(graph.body.edges).toContainEqual(
      expect.objectContaining({ type: "SOURCE", to: `ToolExecution:${results.run}` }),
    );
    const brief = await h.json("GET", `/api/graph?node=Brief:${id}`);
    expect(brief.body.edges).toContainEqual(
      expect.objectContaining({ type: "FOR_JOB", from: `Brief:${id}`, to: "Job:h-j-analytics" }),
    );
  });

  test("a new company writes a brief, posts the job, and Inês fits it", async () => {
    const h = harness([
      callTools([
        [
          "update_brief",
          {
            title: "Backend Engineer (Go)",
            requirements: [
              { skill: "Go", must: true, minLevel: 2, weight: 3 },
              { skill: "Postgres", must: true, weight: 3 },
              { skill: "RabbitMQ", weight: 2 },
            ],
            seniority: ["mid", "senior"],
            remote: "hybrid",
            location: { city: "Lisbon, PT" },
          },
        ],
      ]),
      callTools([
        [
          "propose_job",
          {
            title: "Backend Engineer (Go)",
            summary:
              "Build and run the Go services behind our freight bookings, on PostgreSQL and RabbitMQ. Hybrid in Lisbon.",
            budget: { max: 80, unit: "hour" },
            company: {
              name: "Tidewell Freight",
              industry: "Logistics",
              city: "Lisbon, PT",
              size: "11-50",
            },
          },
        ],
      ]),
      reply("Posted."),
    ]);
    const { id, subject } = (await h.json("POST", "/api/sessions", { lane: "hiring" })).body;
    expect(subject).toMatch(/^uc-/);
    const first = await h.events(`/api/sessions/${id}/messages`, {
      text: "We're Tidewell Freight in Lisbon: we need a Go and Postgres backend engineer, hybrid. Post it.",
    });
    const proposal = h.card(first.list);
    expect(proposal.preview.title).toBe('Post "Backend Engineer (Go)" for Tidewell Freight?');
    const second = await h.events(`/api/sessions/${id}/confirmations/${proposal.confirmationId}`, {
      decision: "confirm",
      payloadHash: proposal.payloadHash,
    });
    const posted = second.list.find((e) => e.type === "card" && e.card.kind === "job_posted");
    // biome-ignore lint/suspicious/noExplicitAny: card fields
    const jobId = (posted as any).card.job as string;
    const jobs = (await h.json("GET", `/api/jobs?company=${subject}`)).body.jobs;
    expect(jobs).toEqual([
      expect.objectContaining({
        id: jobId,
        company: "Tidewell Freight",
        city: "Lisbon",
        remote: "hybrid",
      }),
    ]);
    const why = await h.json("GET", `/api/explain?job=${jobId}&builder=h-ines`);
    expect(why.body.brief).toMatchObject({ remote: "hybrid", domains: ["Logistics"] });
    expect(why.body.result).toMatchObject({ label: "strong match", place: { distanceKm: 0 } });
    // The job and its company trace back to the company's message.
    const job = (await h.json("GET", `/api/graph?node=Job:${jobId}`)).body;
    const origin = (await h.json("GET", `/api/provenance?src=${job.nodes[0].props.src}`)).body;
    expect(origin.origin.user_text).toContain("We're Tidewell Freight in Lisbon");
    expect(origin.nodes.map((n: { id: string }) => n.id).sort()).toEqual([
      `Company:${subject}`,
      `Job:${jobId}`,
    ]);
  });

  test("a tool from another lane is refused with a reason the model reads (AC3)", async () => {
    const h = harness([callTools([["search_candidates", {}]]), reply("I can't search from here.")]);
    const { id } = (await h.json("POST", "/api/sessions", { lane: "builder", subject: "h-ines" }))
      .body;
    const run = await h.events(`/api/sessions/${id}/messages`, { text: "Search for jobs for me." });
    expect(run.list.find((e) => e.type === "tool_done")).toMatchObject({
      name: "search_candidates",
      status: "rejected",
      isError: true,
      text: "The tool search_candidates isn't available in the builder lane.",
    });
    expect(run.list.at(-1)).toMatchObject({ type: "done", status: "idle", reason: "end" });
  });
});

describe("find-work lane over SSE", () => {
  test("Inês finds her jobs, applies to job D with the fit frozen, and can't apply twice", async () => {
    const apply = callTools([
      [
        "apply_to_job",
        { job: "h-j-go-backend", note: "Go and PostgreSQL every day for six years." },
      ],
    ]);
    const h = harness([
      callTools([["find_jobs", { limit: 5 }]]),
      reply("The Go backend role at Wendcrest fits you fully."),
      apply,
      reply("Applied."),
      apply,
      reply("You've already applied there."),
    ]);
    const { id } = (await h.json("POST", "/api/sessions", { lane: "find_work", subject: "h-ines" }))
      .body;
    const found = await h.events(`/api/sessions/${id}/messages`, { text: "Which jobs fit me?" });
    const jobs = found.list.find((e) => e.type === "card" && e.card.kind === "jobs");
    // biome-ignore lint/suspicious/noExplicitAny: card fields
    const card = (jobs as any).card;
    // The Lisbon job the new company posted above fits her best now; job D is still a full fit.
    expect(card.results).toContainEqual(
      expect.objectContaining({
        job: expect.objectContaining({ id: "h-j-go-backend" }),
        label: "strong match",
      }),
    );
    expect(card.openers.length).toBeGreaterThan(0);

    const asked = await h.events(`/api/sessions/${id}/messages`, { text: "Apply to the Go role." });
    const proposal = h.card(asked.list);
    expect(proposal.preview.title).toBe(
      "Apply to Senior Backend Engineer (Go) at Wendcrest Learning?",
    );
    expect(proposal.preview.changes[0]).toMatch(
      /^Fit now: strong match, \d+\. Go: has it; PostgreSQL: has it\.$/,
    );
    await h.events(`/api/sessions/${id}/confirmations/${proposal.confirmationId}`, {
      decision: "confirm",
      payloadHash: proposal.payloadHash,
    });
    const graph = (await h.json("GET", "/api/graph?node=Job:h-j-go-backend&limit=200")).body;
    const application = graph.nodes.find((n: { label: string }) => n.label === "Application");
    expect(application.props).toMatchObject({
      label: "strong match",
      src: expect.stringMatching(/^exec:/),
    });
    expect(JSON.parse(application.props.fit_json)).toMatchObject({
      builder: { id: "h-ines" },
      label: "strong match",
    });

    const again = await h.events(`/api/sessions/${id}/messages`, { text: "Apply again." });
    expect(again.list.find((e) => e.type === "tool_done")).toMatchObject({
      name: "apply_to_job",
      status: "rejected",
      text: "Inês Duarte has already applied to h-j-go-backend.",
    });
  });

  test("find_jobs narrows by skill, city, region and way of working (D-059: no filter form)", async () => {
    const h = harness([
      callTools([["find_jobs", { limit: 20 }]]),
      reply("All of them."),
      callTools([
        ["find_jobs", { limit: 20, skill: "Golang", region: "Europe", remote: "remote" }],
      ]),
      reply("Remote Go jobs in Europe."),
      callTools([["find_jobs", { limit: 20, city: "dublin" }]]),
      reply("Dublin."),
      callTools([["find_jobs", { limit: 5, skill: "Underwater basket weaving" }]]),
      reply("No such skill."),
    ]);
    const { id } = (await h.json("POST", "/api/sessions", { lane: "find_work", subject: "h-ines" }))
      .body;
    // biome-ignore lint/suspicious/noExplicitAny: card fields
    const cardOf = (list: any[]) =>
      list.find((e) => e.type === "card" && e.card.kind === "jobs").card;
    const all = cardOf((await h.events(`/api/sessions/${id}/messages`, { text: "All." })).list);

    const go = cardOf((await h.events(`/api/sessions/${id}/messages`, { text: "Go." })).list);
    expect(go.filters).toBe("Golang, Europe, remote");
    expect(go.total).toBeGreaterThan(0);
    expect(go.total).toBeLessThan(all.total);
    expect(go.results.map((r: { rank: number }) => r.rank)).toEqual(
      go.results.map((_: unknown, i: number) => i + 1),
    );
    for (const r of go.results) expect(r.job.remote).toBe("remote");
    // The alias resolves to Go, and every job kept asks for it.
    const asks = await h.json("GET", `/api/jobs/${go.results[0].job.id}`);
    expect(asks.body.post.requirements.map((q: { name: string }) => q.name)).toContain("Go");

    const dublin = cardOf((await h.events(`/api/sessions/${id}/messages`, { text: "D." })).list);
    expect(dublin.total).toBeGreaterThan(0);
    for (const r of dublin.results) expect(r.job.city).toBe("Dublin");

    const unknown = await h.events(`/api/sessions/${id}/messages`, { text: "Weaving." });
    expect(unknown.list.find((e) => e.type === "tool_done")).toMatchObject({
      name: "find_jobs",
      isError: true,
      text: 'Pathfit doesn\'t know the skill "Underwater basket weaving".',
    });
  });
});

describe("provenance of everything chat wrote (AC2)", () => {
  // Runs last: by now the builder, hiring and find-work flows above have written their facts.
  test("every node and relationship with an exec: source leads back to the user's sentence", async () => {
    const sources = await store.read(
      `MATCH (n) WHERE n.src STARTS WITH 'exec:' RETURN DISTINCT n.src AS src
       UNION
       MATCH ()-[r]->() WHERE r.src STARTS WITH 'exec:' RETURN DISTINCT r.src AS src
       UNION
       MATCH (b:Builder) WHERE b.last_src IS NOT NULL RETURN DISTINCT b.last_src AS src`,
    );
    const srcs = sources.rows.map((r) => String(r.src));
    // Four profile cards, two briefs, a search run, a job post and an application.
    expect(srcs.length).toBeGreaterThanOrEqual(9);
    // One query, from a fact's source to the user entry of the turn that wrote it.
    const traced = await store.read(
      `UNWIND $srcs AS src
       MATCH (x:ToolExecution {id: substring(src, 5)})<-[:EXECUTED_AS]-(:ToolCall)<-[:CALLED]-(a:Entry)
       MATCH (u:Entry)-[:NEXT*0..]->(a)
       WHERE u.kind = 'user' AND u.session = a.session AND u.turn = a.turn
       RETURN src, u.text AS text`,
      { srcs },
    );
    const bySrc = new Map(traced.rows.map((r) => [String(r.src), String(r.text)]));
    for (const src of srcs) {
      expect(bySrc.get(src), src).toEqual(expect.any(String));
      expect(bySrc.get(src)?.length).toBeGreaterThan(5);
    }
  });
});

describe("explain_candidate names", () => {
  test("a builder is found by id, by full name without accents, or asked about when several fit", async () => {
    expect(await builderNamed(store, "h-ines")).toEqual({ id: "h-ines" });
    expect(await builderNamed(store, "INES duarte")).toEqual({ id: "h-ines" });
    expect(await builderNamed(store, "Joris van Dijk")).toEqual({ id: "h-joris" });
    expect(await builderNamed(store, "Nobody Atall")).toEqual({
      error: "There is no builder with the id or name Nobody Atall.",
    });
    const several = await builderNamed(store, "a");
    expect("error" in several && several.error).toMatch(
      /builders match a: .*\(.+\).*Ask which one/,
    );
  });
});

describe("a hiring chat that starts from a posted job, and new people in the pickers (P12)", () => {
  test("the brief is the job's before the first turn; another company's job is refused", async () => {
    const h = harness([]);
    const created = await h.json("POST", "/api/sessions", {
      lane: "hiring",
      subject: "h-c-fernquill",
      job: "h-j-analytics",
    });
    expect(created.status).toBe(201);
    const brief = await store.read(
      `MATCH (b:Brief {id: $id})-[:FOR_JOB]->(j:Job) RETURN b.input_json AS input, b.src AS src, j.id AS job`,
      { id: created.body.id },
    );
    const row = brief.rows[0] as Body;
    expect(row.job).toBe("h-j-analytics");
    expect(row.src).toBe(`start:${created.body.id}`);
    const musts = JSON.parse(row.input)
      .requirements.filter((r: Body) => r.must)
      .map((r: Body) => r.skill);
    expect(musts).toEqual(expect.arrayContaining(["ClickHouse", "Apache Kafka"]));

    // The chat's side panel reads the held brief before any update_brief card.
    const held = await h.json("GET", `/api/sessions/${created.body.id}/brief`);
    expect(held.status).toBe(200);
    expect(held.body.brief).toMatchObject({ title: "Senior Analytics Engineer" });
    expect(held.body.brief.vector).toBeUndefined();
    const fresh = await h.json("POST", "/api/sessions", {
      lane: "hiring",
      subject: "h-c-fernquill",
    });
    expect((await h.json("GET", `/api/sessions/${fresh.body.id}/brief`)).body).toEqual({
      brief: null,
      problems: [],
    });
    expect((await h.json("GET", "/api/sessions/nope/brief")).status).toBe(404);

    expect(
      (
        await h.json("POST", "/api/sessions", {
          lane: "hiring",
          subject: "h-c-fernquill",
          job: "h-j-payments",
        })
      ).status,
    ).toBe(404);
    expect(
      (
        await h.json("POST", "/api/sessions", {
          lane: "builder",
          subject: "h-ines",
          job: "h-j-analytics",
        })
      ).status,
    ).toBe(400);
  });

  test("a pasted job description is read, then searched; a started job searches with no fromJob", async () => {
    const JD = `Senior Analytics Engineer\n\nRequirements\n- ClickHouse and Kafka in production\n\nNice to have\n- dbt\n\nRemote, full-time.`;
    const h = harness([
      callTools([["parse_job_description", { text: JD }]]),
      reply("You need ClickHouse and Kafka, with dbt as a plus. Shall I search?"),
      callTools([["search_candidates", { limit: 5 }]]),
      reply("Joris leads."),
    ]);
    const { id } = (
      await h.json("POST", "/api/sessions", {
        lane: "hiring",
        subject: "h-c-fernquill",
        job: "h-j-analytics",
      })
    ).body;
    const first = await h.events(`/api/sessions/${id}/messages`, { text: JD });
    const parsed = first.list.find(
      (e) => e.type === "tool_done" && e.name === "parse_job_description",
    ) as { text: string };
    expect(parsed.text).toContain("Skills under requirements: ClickHouse, Apache Kafka.");
    expect(parsed.text).toContain("Skills under nice to have: dbt.");
    expect(parsed.text).toContain("Place: remote.");

    // The session started from job A, so the search runs on its brief with no update_brief.
    const second = await h.events(`/api/sessions/${id}/messages`, { text: "Yes, search." });
    const cards = second.list.flatMap((e) => (e.type === "card" ? [e.card] : []));
    // biome-ignore lint/suspicious/noExplicitAny: card fields
    const results = cards.find((c) => c.kind === "results") as any;
    expect(results.results[0].builder.id).toBe("h-joris");
  });

  test("a pasted description's years and single pay figure reach the brief", async () => {
    const JD = `Staff Platform Engineer at a fintech in Amsterdam\n\nWhat we need\n- 8+ years in backend or platform work\n- Kubernetes and Terraform in production (must)\n\nHybrid, 3 days a week in Amsterdam. Up to 130,000 EUR a year.`;
    const h = harness([
      callTools([["parse_job_description", { text: JD }]]),
      reply("Kubernetes and Terraform, 8 or more years, up to 130,000 EUR. Shall I search?"),
      callTools([["update_brief", { experience: { min: 8 } }]]),
      reply("Saved."),
    ]);
    const { id } = (
      await h.json("POST", "/api/sessions", {
        lane: "hiring",
        subject: "h-c-fernquill",
        job: "h-j-analytics",
      })
    ).body;
    const first = await h.events(`/api/sessions/${id}/messages`, { text: JD });
    const parsed = first.list.find(
      (e) => e.type === "tool_done" && e.name === "parse_job_description",
    ) as { text: string };
    expect(parsed.text).toContain(
      "Title: Staff Platform Engineer. Level: staff. Experience: 8+ years.",
    );
    expect(parsed.text).toContain("Pay: up to 130000 EUR per year.");
    expect(parsed.text).toContain('"experience":{"min":8}');
    expect(parsed.text).toContain('"rate":{"max":130000,"unit":"year","currency":"EUR"}');

    await h.events(`/api/sessions/${id}/messages`, { text: "Keep the 8 years." });
    const held = await h.json("GET", `/api/sessions/${id}/brief`);
    expect(held.body.brief.experience).toEqual({ min: 8 });
  });

  test("a post keeps the currency its role states, and find_jobs lists each post's pay (Q-029, Q-030)", async () => {
    const h = harness([
      callTools([
        [
          "update_brief",
          {
            title: "Staff Platform Engineer",
            requirements: [{ skill: "Kubernetes", must: true, minLevel: 2, weight: 3 }],
            remote: "hybrid",
            location: { city: "Amsterdam, NL" },
            rate: { max: 130000, unit: "year", currency: "EUR" },
            experience: { min: 8 },
          },
        ],
      ]),
      callTools([
        [
          "propose_job",
          {
            title: "Staff Platform Engineer",
            summary: "Run the Kubernetes platform behind our payment rails, hybrid in Amsterdam.",
          },
        ],
      ]),
      reply("Posted."),
    ]);
    const { id } = (
      await h.json("POST", "/api/sessions", { lane: "hiring", subject: "h-c-skellmere" })
    ).body;
    const first = await h.events(`/api/sessions/${id}/messages`, {
      text: "Kubernetes, hybrid in Amsterdam, up to 130,000 EUR a year. Post it.",
    });
    const proposal = h.card(first.list);
    const second = await h.events(`/api/sessions/${id}/confirmations/${proposal.confirmationId}`, {
      decision: "confirm",
      payloadHash: proposal.payloadHash,
    });
    const posted = second.list.find((e) => e.type === "card" && e.card.kind === "job_posted");
    // biome-ignore lint/suspicious/noExplicitAny: card fields
    const jobId = (posted as any).card.job as string;
    const stored = (await h.json("GET", `/api/jobs/${jobId}`)).body;
    expect(stored.post.budget).toMatchObject({ max: 130000, unit: "year", currency: "EUR" });
    // Q-044: the post keeps the years the brief asked for, not the seniority's range.
    expect(stored.brief.experience).toEqual({ min: 8 });

    const work = harness([callTools([["find_jobs", { limit: 20 }]]), reply("Those fit.")]);
    const session = (
      await work.json("POST", "/api/sessions", { lane: "find_work", subject: "h-ines" })
    ).body.id;
    const found = await work.events(`/api/sessions/${session}/messages`, { text: "What fits?" });
    const listed = found.list.find((e) => e.type === "tool_done" && e.name === "find_jobs") as {
      text: string;
    };
    expect(listed.text).toMatch(/\(h-j-go-backend\), [^,]+, remote, 130000 to 155000 USD a year:/);
  });

  test("find work reads one post in full", async () => {
    const h = harness([
      callTools([["read_job", { job: "h-j-payments" }]]),
      reply("It's at Skellmere Pay."),
    ]);
    const { id } = (await h.json("POST", "/api/sessions", { lane: "find_work", subject: "h-ines" }))
      .body;
    const run = await h.events(`/api/sessions/${id}/messages`, {
      text: "Tell me about h-j-payments",
    });
    const read = run.list.find((e) => e.type === "tool_done" && e.name === "read_job") as {
      text: string;
    };
    expect(read.text).toContain("at Skellmere Pay (h-j-payments)");
    expect(read.text).toMatch(/Must-haves: .*Kubernetes/);
  });

  test("people and companies made in chat show up to act as", async () => {
    const h = harness([]);
    const { body } = await h.json("GET", "/api/personas");
    const added = body.builders.filter((b: Body) => b.added);
    expect(added.map((b: Body) => b.name)).toContain("Rui Almada");
    expect(body.builders.find((b: Body) => b.id === "h-ines")?.added).toBe(false);
    expect(body.companies.some((c: Body) => c.added)).toBe(true);
  });
});
