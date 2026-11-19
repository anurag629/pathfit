// P02.T05, lifted in P05.T06: record live provider exchanges and replay them through the real SDK.
//
// A fixture holds the request body the SDK sent and the response body (or the SSE data lines),
// plus the status, content type and retry-after. Request and response headers are never kept,
// so an Authorization header can't end up in the repo. replay.test.ts also scans for keys.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from "node:fs";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import { join } from "node:path";
import type { ChatResult, ProviderError } from "../normalize.ts";
import type { ChatRequest } from "../transport.ts";

/** This package's own recordings (the Loom turns for P05.AC3). */
export const LOOM_FIXTURES_DIR = join(import.meta.dirname, "..", "..", "fixtures");

export interface RecordedResponse {
  status: number;
  contentType: string;
  retryAfter?: string;
  /** JSON body, for non-streamed responses and errors. */
  body?: unknown;
  /** The `data:` payloads of a streamed response, in order, including "[DONE]". */
  sse?: string[];
}

export interface Fixture {
  provider: string;
  case: string;
  source: "recorded" | "synthetic";
  recordedAt?: string;
  model: string;
  mode: "chat" | "stream";
  request: ChatRequest;
  /** What the SDK put on the wire. null for synthetic fixtures. */
  wireRequest: unknown;
  response: RecordedResponse;
  expected: { result?: ChatResult; error?: Omit<ProviderError, "message"> };
}

export interface Exchange {
  wireRequest: unknown;
  response: RecordedResponse;
}

/** A fetch that passes everything through and keeps each exchange's bodies (no headers). */
export function recordingFetch(): {
  fetch: typeof fetch;
  last(): Exchange | undefined;
  all(): Exchange[];
} {
  const exchanges: Exchange[] = [];
  const wrapped: typeof fetch = async (input, init) => {
    const response = await fetch(input, init);
    let wireRequest: unknown = null;
    if (typeof init?.body === "string") {
      try {
        wireRequest = JSON.parse(init.body);
      } catch {
        wireRequest = null;
      }
    }
    const text = await response.clone().text();
    const contentType = response.headers.get("content-type") ?? "";
    const retryAfter = response.headers.get("retry-after") ?? undefined;
    const recorded: RecordedResponse = {
      status: response.status,
      contentType,
      ...(retryAfter ? { retryAfter } : {}),
    };
    if (contentType.includes("text/event-stream")) recorded.sse = parseSse(text);
    else {
      try {
        recorded.body = JSON.parse(text);
      } catch {
        recorded.body = text;
      }
    }
    exchanges.push({ wireRequest, response: recorded });
    return response;
  };
  return { fetch: wrapped, last: () => exchanges.at(-1), all: () => [...exchanges] };
}

export function parseSse(text: string): string[] {
  const out: string[] = [];
  for (const block of text.split(/\r?\n\r?\n/)) {
    const data = block
      .split(/\r?\n/)
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).replace(/^ /, ""))
      .join("\n");
    if (data) out.push(data);
  }
  return out;
}

export function saveFixture(
  root: string,
  fixture: object & { provider: string; case: string },
): string {
  const dir = join(root, fixture.provider);
  mkdirSync(dir, { recursive: true });
  const path = join(dir, `${fixture.case}.json`);
  writeFileSync(path, `${JSON.stringify(fixture, null, 2)}\n`);
  return path;
}

export function loadFixtures<T = Fixture>(root: string): { path: string; fixture: T }[] {
  if (!existsSync(root)) return [];
  const out: { path: string; fixture: T }[] = [];
  for (const provider of readdirSync(root)) {
    const dir = join(root, provider);
    for (const file of readdirSync(dir).filter((f) => f.endsWith(".json"))) {
      const path = join(dir, file);
      out.push({ path, fixture: JSON.parse(readFileSync(path, "utf8")) });
    }
  }
  return out;
}

/**
 * A local server that answers with the given response (or each queued response in turn) and
 * keeps the bodies it received.
 */
export async function replayServer(): Promise<{
  url: string;
  serve(response: RecordedResponse): void;
  serveSequence(responses: RecordedResponse[]): void;
  received(): unknown;
  receivedAll(): unknown[];
  close(): Promise<void>;
}> {
  let current: RecordedResponse | undefined;
  let queue: RecordedResponse[] = [];
  const bodies: unknown[] = [];
  const server: Server = createServer((req, res) => {
    const chunks: Buffer[] = [];
    req.on("data", (c: Buffer) => chunks.push(c));
    req.on("end", () => {
      const raw = Buffer.concat(chunks).toString("utf8");
      let body: unknown;
      try {
        body = raw ? JSON.parse(raw) : undefined;
      } catch {
        body = raw;
      }
      bodies.push(body);
      const r = queue.length > 0 ? queue.shift() : current;
      if (!r) {
        res.writeHead(500).end("no response queued");
        return;
      }
      const headers: Record<string, string> = { "content-type": r.contentType };
      if (r.retryAfter) headers["retry-after"] = r.retryAfter;
      res.writeHead(r.status, headers);
      if (r.sse) res.end(r.sse.map((d) => `data: ${d}\n\n`).join(""));
      else res.end(typeof r.body === "string" ? r.body : JSON.stringify(r.body));
    });
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return {
    url: `http://127.0.0.1:${port}/v1`,
    serve(response) {
      current = response;
      queue = [];
    },
    serveSequence(responses) {
      current = undefined;
      queue = [...responses];
    },
    received: () => bodies.at(-1),
    receivedAll: () => [...bodies],
    close: () => new Promise((resolve) => server.close(() => resolve())),
  };
}
