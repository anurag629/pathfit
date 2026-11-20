// The chat stream's reader, shared by `pnpm chat` and the web UI. It imports types only, so the
// browser bundle gets this file and nothing from the server's packages.
import type { ServerEvent } from "./index.ts";

/** The events in an SSE body, in order. Blocks without a `data:` line are skipped. */
export async function* readEvents(
  body: ReadableStream<Uint8Array>,
): AsyncGenerator<ServerEvent, void, undefined> {
  const reader = body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  const parse = (block: string): ServerEvent | undefined => {
    const data = block
      .split("\n")
      .filter((line) => line.startsWith("data:"))
      .map((line) => line.slice(5).trimStart())
      .join("\n");
    return data ? (JSON.parse(data) as ServerEvent) : undefined;
  };
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true }).replace(/\r\n?/g, "\n");
      let cut = buffer.indexOf("\n\n");
      while (cut >= 0) {
        const event = parse(buffer.slice(0, cut));
        buffer = buffer.slice(cut + 2);
        cut = buffer.indexOf("\n\n");
        if (event) yield event;
      }
    }
    buffer += decoder.decode();
    const last = buffer.trim() ? parse(buffer) : undefined;
    if (last) yield last;
  } finally {
    reader.releaseLock();
  }
}
