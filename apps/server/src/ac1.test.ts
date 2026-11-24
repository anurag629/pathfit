// P06.AC1: with a real model, a builder profile built in 4 messages or fewer appears in the matches
// for a seeded job. Live, with the keys in .env, it records each provider's conversation:
//
//   PATHFIT_LIVE=1 pnpm exec vitest run apps/server/src/ac1.test.ts
//
// Without PATHFIT_LIVE it replays the recordings in order and checks the same outcome, so CI
// needs no key. Replies are served by order, not matched on request bodies, so a prompt edit
// doesn't break the replay; record again after one to keep it honest.
import { existsSync, mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { ServerEvent } from "@pathfit/contracts";
import { createRegistry, DDL, RUNTIME_DDL } from "@pathfit/core";
import { createLoom, LOOM_DDL, type Provider } from "@pathfit/loom";
import { quietLog } from "@pathfit/loom/testing";
import { apiKey, modelFor, openaiProvider, PROVIDERS, type ProviderId } from "@pathfit/loom-openai";
import {
  loadFixtures,
  type RecordedResponse,
  recordingFetch,
  replayServer,
  saveFixture,
} from "@pathfit/loom-openai/testing";
import { bootStore, repoRoot, runRelate } from "@pathfit/relate-kit";
import { afterAll, beforeAll, describe, expect, test } from "vitest";
import { createApp } from "./app.ts";
import { createLog } from "./log.ts";
import { ProviderSettings } from "./settings.ts";

const ROOT = repoRoot() ?? process.cwd();
const LIVE = process.env.PATHFIT_LIVE === "1";
if (LIVE && existsSync(join(ROOT, ".env"))) process.loadEnvFile(join(ROOT, ".env"));
const FIXTURES = join(import.meta.dirname, "..", "fixtures", "ac1");
const JOB = "h-j-analytics";

/** A new builder's story, in four messages. */
export const MESSAGES = [
  "Hi! I'm Rui Almada, a data engineer living in Porto, Portugal.",
  "Since April 2019 I've been a data engineer at Lumen Ads, an ad-tech company: I build our ad analytics on ClickHouse, fed by Kafka, with dbt models and Python jobs.",
  "Before that, from June 2016 to March 2019, I was a backend developer at Parcelpoint, mostly Python and PostgreSQL. I also built an open-source Kafka to ClickHouse connector, from January 2022 to August 2023.",
  "I'm available now, I want remote full-time work, and my rate is 70 dollars an hour.",
];

interface Ac1Fixture {
  provider: string;
  case: "ac1-builder";
  source: "recorded";
  recordedAt: string;
  model: string;
  messages: string[];
  /** The provider's replies in order. Requests aren't kept: replay serves by order, and each one
   * repeats the whole prompt and history. */
  exchanges: { response: RecordedResponse }[];
  outcome: { label: string; rank: number; cards: number };
}

const servers: { close(): Promise<void> }[] = [];
afterAll(async () => {
  for (const s of servers) await s.close();
});

/**
 * A fresh clone of the committed store for each conversation, all made before this worker opens
 * any store: once a worker holds a few open stores (each reserves about 200 MB of address space,
 * P05), CI's runner refuses to spawn `relate clone`. One shared store won't do either: the second
 * conversation would find the first one's new company.
 */
const clones: string[] = [];
beforeAll(() => {
  for (let i = 0; i < Object.keys(PROVIDERS).length; i++) {
    const dir = join(mkdtempSync(join(tmpdir(), "pathfit-ac1-")), "store");
    const result = runRelate(["clone", join(ROOT, "data", "pathfit.rl"), dir]);
    if (result.code !== 0)
      throw new Error(`relate clone failed (${result.code}): ${result.stderr}`);
    clones.push(dir);
  }
}, 120_000);

/** Plays the four messages, confirming every card, then looks the builder up in job A's matches. */
async function conversation(provider: Provider, key: string) {
  const dir = clones.shift();
  if (!dir) throw new Error("no store clone left for this conversation");
  const { store } = await bootStore({
    store: dir,
    ddl: [...DDL, ...LOOM_DDL, ...RUNTIME_DDL],
    log: quietLog,
  });
  const settings = new ProviderSettings(() => provider);
  settings.set({ provider: "openai", apiKey: key });
  const lines: string[] = [];
  const log = createLog({ secrets: () => settings.secrets(), write: (l) => lines.push(l) });
  const loom = createLoom({ store, registry: createRegistry({ month: () => "2026-11" }), log });
  const app = createApp({ store, settings, log, loom });
  const post = async (path: string, body: unknown): Promise<ServerEvent[]> => {
    const res = await app.request(path, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(body),
    });
    return (await res.text())
      .split("\n\n")
      .filter((b) => b.includes("data:"))
      .map((b) =>
        JSON.parse(
          b
            .split("\n")
            .filter((l) => l.startsWith("data:"))
            .map((l) => l.slice(5).trimStart())
            .join("\n"),
        ),
      );
  };
  const created = await app.request("/api/sessions", {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({ lane: "builder" }),
  });
  const { id, subject } = (await created.json()) as { id: string; subject: string };

  let cards = 0;
  for (const text of MESSAGES) {
    let events = await post(`/api/sessions/${id}/messages`, { text });
    for (let guard = 0; guard < 4; guard++) {
      const done = events.at(-1);
      const card = events.find((e) => e.type === "card" && e.card.kind === "confirmation");
      if (done?.type !== "done" || done.status !== "blocked" || card?.type !== "card") break;
      cards++;
      const { confirmationId, payloadHash } = card.card as unknown as {
        confirmationId: string;
        payloadHash: string;
      };
      events = await post(`/api/sessions/${id}/confirmations/${confirmationId}`, {
        decision: "confirm",
        payloadHash,
      });
    }
  }
  const json = async (path: string) =>
    (await (await app.request(path)).json()) as Record<string, unknown>;
  const matches = await json(`/api/jobs/${JOB}/matches?limit=200`);
  const results = (
    matches.result as { results: { builder: { id: string }; label: string; rank: number }[] }
  ).results;
  const mine = results.find((r) => r.builder.id === subject);
  const profile = await json(`/api/builders/${subject}`);
  return { id, subject, mine, profile, cards, lines, app };
}

async function expectAc1(run: Awaited<ReturnType<typeof conversation>>) {
  expect(run.profile).toMatchObject({ name: "Rui Almada", city: { name: "Porto", country: "PT" } });
  const skills = (run.profile as { skills: { key: string; src: string }[] }).skills;
  for (const key of ["clickhouse", "apache kafka"]) {
    expect(skills.find((s) => s.key === key)?.src, key).toMatch(/^exec:/);
  }
  expect(run.mine, "the new builder is in job A's matches").toBeDefined();
  expect(["strong match", "match"]).toContain(run.mine?.label);
  // Its ClickHouse claim goes back to one of the four messages.
  const src = skills.find((s) => s.key === "clickhouse")?.src as string;
  const why = (await (await run.app.request(`/api/provenance?src=${src}`)).json()) as {
    origin: { user_text: string };
  };
  expect(MESSAGES).toContain(why.origin.user_text);
}

describe.skipIf(!LIVE)("AC1 live: four messages to a match", () => {
  test.each(Object.keys(PROVIDERS) as ProviderId[])(
    "%s",
    async (id) => {
      const config = PROVIDERS[id];
      const key = apiKey(config);
      const model = modelFor(config);
      if (!key || !model) {
        console.warn(`[ac1] ${config.keyEnv} isn't set; skipping ${id}`);
        return;
      }
      const rec = recordingFetch();
      const provider = openaiProvider({
        provider: config,
        apiKey: key,
        model,
        fetch: rec.fetch,
        timeoutMs: 120_000,
      });
      const run = await conversation(provider, key);
      console.log(
        `[ac1] ${id} ${model}: ${run.cards} cards, ${run.mine ? `${run.mine.label} #${run.mine.rank}` : "not in the matches"}`,
      );
      await expectAc1(run);
      const fixture: Ac1Fixture = {
        provider: id,
        case: "ac1-builder",
        source: "recorded",
        recordedAt: new Date().toISOString(),
        model,
        messages: MESSAGES,
        exchanges: rec.all().map((e) => ({ response: e.response })),
        outcome: { label: String(run.mine?.label), rank: Number(run.mine?.rank), cards: run.cards },
      };
      saveFixture(FIXTURES, fixture);
    },
    600_000,
  );
});

const recorded = loadFixtures<Ac1Fixture>(FIXTURES);

describe.skipIf(LIVE || recorded.length === 0)("AC1 replayed from the recordings", () => {
  test.each(recorded.map((r) => [r.fixture.provider, r.fixture] as const))(
    "%s",
    async (_, fixture) => {
      const server = await replayServer();
      servers.push(server);
      server.serveSequence(fixture.exchanges.map((e) => e.response));
      const provider = openaiProvider({
        provider: PROVIDERS[fixture.provider as ProviderId],
        apiKey: "replay-key",
        model: fixture.model,
        baseURL: server.url,
        maxRetries: 0,
      });
      const run = await conversation(provider, "replay-key");
      await expectAc1(run);
      expect(run.cards).toBe(fixture.outcome.cards);
      expect(run.mine?.label).toBe(fixture.outcome.label);
    },
    120_000,
  );
});

test("the recordings hold no key", () => {
  const keyLike = /authorization|sk-[A-Za-z0-9_-]{16,}|AIza[0-9A-Za-z_-]{20,}/i;
  for (const { path, fixture } of recorded) {
    expect(JSON.stringify(fixture), path).not.toMatch(keyLike);
  }
});
