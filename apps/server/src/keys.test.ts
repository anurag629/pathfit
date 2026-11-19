// P06.AC4: the API key never appears in the graph, the logs, an SSE event or a response, even
// when the provider's error quotes it back.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createRegistry, DDL, RUNTIME_DDL } from "@pathfit/core";
import { createLoom, LOOM_DDL } from "@pathfit/loom";
import { quietLog } from "@pathfit/loom/testing";
import { openaiProvider, PROVIDERS } from "@pathfit/loom-openai";
import { replayServer } from "@pathfit/loom-openai/testing";
import { applyDdl, openStore } from "@pathfit/relate-kit";
import { afterAll, expect, test } from "vitest";
import { createApp } from "./app.ts";
import { createLog } from "./log.ts";
import { ProviderSettings } from "./settings.ts";

const KEY = "sk-test-AC4-a1b2c3d4e5f6g7h8";
const TAIL = KEY.slice(-8);
const servers: { close(): Promise<void> }[] = [];
afterAll(async () => {
  for (const s of servers) await s.close();
});

test("a key quoted in a provider error is in no store property, log line, SSE event or response", async () => {
  const server = await replayServer();
  servers.push(server);
  server.serve({
    status: 401,
    contentType: "application/json",
    body: {
      error: {
        message: `Incorrect API key provided: ${KEY}. You can find your API key in your account.`,
        type: "invalid_request_error",
        code: "invalid_api_key",
      },
    },
  });
  const store = openStore(join(mkdtempSync(join(tmpdir(), "pathfit-keys-")), "store"), {
    log: quietLog,
  });
  await applyDdl(store, [...DDL, ...LOOM_DDL, ...RUNTIME_DDL]);
  const settings = new ProviderSettings(({ apiKey, model }) =>
    openaiProvider({
      provider: PROVIDERS.openai,
      apiKey,
      model,
      baseURL: server.url,
      maxRetries: 0,
    }),
  );
  const lines: string[] = [];
  const log = createLog({ secrets: () => settings.secrets(), write: (l) => lines.push(l) });
  const loom = createLoom({ store, registry: createRegistry({ month: () => "2026-11" }), log });
  const app = createApp({ store, settings, log, loom });
  const call = (method: string, path: string, body?: unknown) =>
    app.request(path, {
      method,
      headers: { "content-type": "application/json" },
      ...(body !== undefined ? { body: JSON.stringify(body) } : {}),
    });

  const responses: string[] = [];
  const keep = async (res: Response) => {
    const text = await res.text();
    responses.push(text);
    return text;
  };
  await keep(await call("PUT", "/api/settings/provider", { provider: "openai", apiKey: KEY }));
  const session = JSON.parse(await keep(await call("POST", "/api/sessions", { lane: "builder" })));
  const sse = await keep(
    await call("POST", `/api/sessions/${session.id}/messages`, { text: "Hi, I'm new here." }),
  );
  await keep(await call("GET", `/api/sessions/${session.id}`));
  await keep(await call("GET", "/api/settings"));
  await keep(await call("GET", "/api/health"));

  // The run failed the way a bad key fails, and said so without the key.
  expect(sse).toContain("event: error");
  expect(sse).toContain("[redacted]");
  expect(sse).toContain('"reason":"error"');

  const nodes = await store.read("MATCH (n) RETURN properties(n) AS p");
  const rels = await store.read("MATCH ()-[r]->() RETURN properties(r) AS p");
  const stored = JSON.stringify([...nodes.rows, ...rels.rows], (_, v) =>
    typeof v === "bigint" ? Number(v) : v,
  );
  expect(stored).toContain("[redacted]");
  for (const [where, text] of [
    ["store", stored],
    ["logs", lines.join("\n")],
    ["responses and SSE", responses.join("\n")],
  ] as const) {
    expect(text, where).not.toContain(KEY);
    expect(text, where).not.toContain(TAIL);
  }
});
