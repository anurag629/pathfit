// One chat run over SSE: a message, an answer to a card, or picking a stopped turn back up. An
// error before the stream starts (no key, busy, a stale card) is an ApiFailure like any other
// call; errors during the run arrive as `error` events.
import type { ApiError, ServerEvent } from "@pathfit/contracts";
import { readEvents } from "@pathfit/contracts/sse";
import { ApiFailure } from "../api.ts";

export type DoneEvent = Extract<ServerEvent, { type: "done" }>;

export async function streamRun(
  path: string,
  body: unknown,
  onEvent: (event: ServerEvent) => void,
  signal: AbortSignal,
): Promise<DoneEvent | undefined> {
  let res: Response;
  try {
    res = await fetch(path, {
      method: "POST",
      headers: { "content-type": "application/json", accept: "text/event-stream" },
      body: JSON.stringify(body),
      signal,
    });
  } catch (error) {
    if (signal.aborted) throw error;
    throw new ApiFailure("network", "Can't reach the server.", 0);
  }
  if (!res.ok || !res.body) {
    const err = (await res.json().catch(() => null)) as Partial<ApiError> | null;
    throw new ApiFailure(
      err?.error ?? "internal",
      err?.message ?? `The server answered ${res.status}.`,
      res.status,
    );
  }
  let done: DoneEvent | undefined;
  for await (const event of readEvents(res.body)) {
    if (event.type === "done") done = event;
    onEvent(event);
  }
  return done;
}
