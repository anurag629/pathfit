// P05.AC3, in CI with no keys: each recorded real-provider Loom turn is replayed through
// openaiProvider against a local server. The graph shape must match the fake-provider run, and
// Loom must send exactly the requests it sent live, including Gemini's thought signatures.
import { readFileSync } from "node:fs";
import { describe, expect, test } from "vitest";
import { openaiProvider } from "./index.ts";
import { PROVIDERS, type ProviderId } from "./providers.ts";
import { LOOM_FIXTURES_DIR, loadFixtures, replayServer } from "./testing/fixtures.ts";
import { fakeLoomTurn, type LoomTurnFixture, runLoomTurn } from "./testing/loom-turn.ts";

const recorded = loadFixtures<LoomTurnFixture>(LOOM_FIXTURES_DIR);

describe("recorded Loom turns", () => {
  test("there is one recording per provider", () => {
    expect(recorded.map((r) => r.fixture.provider).sort()).toEqual(Object.keys(PROVIDERS).sort());
  });

  test.each(recorded.map((r) => [r.fixture.provider, r.fixture] as const))(
    "%s replays to the fake provider's graph shape",
    async (_, fixture) => {
      const server = await replayServer();
      try {
        server.serveSequence(fixture.exchanges.map((e) => e.response));
        const provider = openaiProvider({
          provider: PROVIDERS[fixture.provider as ProviderId],
          apiKey: "replay-key",
          model: fixture.model,
          baseURL: server.url,
          maxRetries: 0,
        });
        const replay = await runLoomTurn(provider);
        const fake = await fakeLoomTurn();
        expect(replay.result).toEqual({ status: "idle", reason: "end" });
        expect(replay.shape).toEqual(fixture.shape);
        expect(replay.shape).toEqual(fake.shape);
        expect(server.receivedAll()).toEqual(fixture.exchanges.map((e) => e.wireRequest));
      } finally {
        await server.close();
      }
    },
  );

  test.each(recorded.map((r) => r.path))("%s holds no keys or auth headers", (path) => {
    const text = readFileSync(path, "utf8");
    for (const pattern of [
      /authorization/i,
      /\bsk-[A-Za-z0-9_-]{16,}/,
      /\bsk-or-v1-[A-Za-z0-9]{16,}/,
      /\bAIza[0-9A-Za-z_-]{30,}/,
    ]) {
      expect(text).not.toMatch(pattern);
    }
    for (const config of Object.values(PROVIDERS)) {
      const key = process.env[config.keyEnv]?.trim();
      if (key && key.length >= 8) expect(text.includes(key)).toBe(false);
    }
  });
});
