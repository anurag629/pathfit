// P05.AC3, live: one Loom turn per provider with the user's keys, on each provider's cheap
// default model (D-023). Runs only with PATHFIT_LIVE=1 and records the turn for replay.test.ts.
//
//   PATHFIT_LIVE=1 pnpm exec vitest run packages/loom-openai/src/live.test.ts
import { existsSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, test } from "vitest";
import { openaiProvider } from "./index.ts";
import { apiKey, modelFor, PROVIDERS, type ProviderId } from "./providers.ts";
import { LOOM_FIXTURES_DIR, recordingFetch, saveFixture } from "./testing/fixtures.ts";
import {
  fakeLoomTurn,
  LOOM_TURN_MESSAGE,
  type LoomTurnFixture,
  runLoomTurn,
} from "./testing/loom-turn.ts";

const LIVE = process.env.PATHFIT_LIVE === "1";
const envFile = join(import.meta.dirname, "..", "..", "..", ".env");
if (LIVE && existsSync(envFile)) process.loadEnvFile(envFile);

describe.skipIf(!LIVE)("a live Loom turn", () => {
  test.each(Object.keys(PROVIDERS) as ProviderId[])(
    "%s writes the same graph shape as the fake provider",
    async (id) => {
      const config = PROVIDERS[id];
      const key = apiKey(config);
      const model = modelFor(config);
      if (!key || !model) {
        console.warn(`[loom-openai] ${config.keyEnv} isn't set; skipping ${id}`);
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
      const live = await runLoomTurn(provider);
      const fake = await fakeLoomTurn();
      console.log(`[loom-openai] ${id} ${model}: ${JSON.stringify(live.shape)}`);
      expect(live.result).toEqual({ status: "idle", reason: "end" });
      expect(live.shape).toEqual(fake.shape);

      const fixture: LoomTurnFixture = {
        provider: id,
        case: "loom-turn",
        source: "recorded",
        recordedAt: new Date().toISOString(),
        model,
        message: LOOM_TURN_MESSAGE,
        exchanges: rec.all(),
        shape: live.shape,
      };
      saveFixture(LOOM_FIXTURES_DIR, fixture);
    },
    300_000,
  );
});
