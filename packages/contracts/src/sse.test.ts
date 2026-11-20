import { describe, expect, it } from "vitest";
import type { ServerEvent } from "./index.ts";
import { readEvents } from "./sse.ts";

function body(chunks: string[]): ReadableStream<Uint8Array> {
  const encoder = new TextEncoder();
  return new ReadableStream({
    start(controller) {
      for (const c of chunks) controller.enqueue(encoder.encode(c));
      controller.close();
    },
  });
}

async function all(stream: ReadableStream<Uint8Array>): Promise<ServerEvent[]> {
  const out: ServerEvent[] = [];
  for await (const e of readEvents(stream)) out.push(e);
  return out;
}

describe("readEvents", () => {
  it("reads events split across chunks, in order", async () => {
    const a = JSON.stringify({ type: "text_delta", session: "s", text: "Hel" });
    const b = JSON.stringify({ type: "done", session: "s", status: "idle" });
    const raw = `event: text_delta\ndata: ${a}\n\nevent: done\ndata: ${b}\n\n`;
    const events = await all(body([raw.slice(0, 17), raw.slice(17, 60), raw.slice(60)]));
    expect(events.map((e) => e.type)).toEqual(["text_delta", "done"]);
    expect(events[0]).toMatchObject({ text: "Hel" });
  });

  it("skips blocks without data and reads a last block with no blank line after it", async () => {
    const done = JSON.stringify({ type: "done", session: "s", status: "open" });
    const events = await all(body([": keep-alive\n\n", `data: ${done}`]));
    expect(events).toEqual([{ type: "done", session: "s", status: "open" }]);
  });

  it("accepts CRLF line endings", async () => {
    const e = JSON.stringify({ type: "conversation", session: "s", title: "Hi" });
    const events = await all(body([`event: conversation\r\ndata: ${e}\r\n\r\n`]));
    expect(events).toEqual([{ type: "conversation", session: "s", title: "Hi" }]);
  });
});
