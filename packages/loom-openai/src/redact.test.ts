// P06.AC4: a key quoted in a provider's error never reaches the LoomError.
import { isLoomError } from "@pathfit/loom";
import { afterAll, describe, expect, test } from "vitest";
import { openaiProvider } from "./index.ts";
import { PROVIDERS } from "./providers.ts";
import { REDACTED, redact } from "./redact.ts";
import { replayServer } from "./testing/fixtures.ts";

const KEY = "sk-test-AC4-0123456789abcdef";
const servers: { close(): Promise<void> }[] = [];
afterAll(async () => {
  for (const s of servers) await s.close();
});

describe("redact", () => {
  test("removes the given secrets and anything shaped like a key", () => {
    expect(redact(`bad key ${KEY}.`, [KEY])).toBe(`bad key ${REDACTED}.`);
    expect(redact("Incorrect API key provided: sk-proj-********************cdef.")).toBe(
      `Incorrect API key provided: ${REDACTED}.`,
    );
    expect(redact("key=AIzaSyA1234567890abcdefghijklmnop")).toBe(`key=${REDACTED}`);
    expect(redact("hunter2-not-a-key", ["hunter2-not-a-key"])).toBe(REDACTED);
    expect(redact("plain text", ["", undefined, "abc"])).toBe("plain text");
  });

  test("a provider's 401 that quotes the key becomes an error without it", async () => {
    const server = await replayServer();
    servers.push(server);
    server.serveSequence([
      {
        status: 401,
        contentType: "application/json",
        body: { error: { message: `Incorrect API key provided: ${KEY}`, code: "invalid_api_key" } },
      },
    ]);
    const provider = openaiProvider({
      provider: PROVIDERS.openai,
      apiKey: KEY,
      model: "gpt-6-luna",
      baseURL: server.url,
      maxRetries: 0,
    });
    const error = await provider
      .complete({ messages: [{ role: "user", content: "hi" }] })
      .catch((e: unknown) => e);
    expect(isLoomError(error)).toBe(true);
    const text = JSON.stringify({ message: (error as Error).message, ...(error as object) });
    expect(text).not.toContain(KEY);
    expect(text).not.toContain(KEY.slice(-8));
    expect((error as Error).message).toBe(`auth: 401 Incorrect API key provided: ${REDACTED}`);
  });
});
