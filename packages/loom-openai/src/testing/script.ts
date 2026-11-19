// P05.T06: turns a recorded P02 response into the ChatResult the real normalizer makes from it,
// so the fake provider can replay real provider output (thought signatures and all) with no server.
import type { ChatResult } from "@pathfit/loom";
import type { ChatCompletion, ChatCompletionChunk } from "openai/resources/chat/completions";
import { fromCompletion, StreamAccumulator } from "../normalize.ts";
import type { RecordedResponse } from "./fixtures.ts";

export function scriptFromResponse(response: RecordedResponse): ChatResult {
  if (response.status !== 200) {
    throw new Error(`a recorded ${response.status} response has no ChatResult`);
  }
  if (response.sse) {
    const acc = new StreamAccumulator();
    for (const data of response.sse) {
      if (data === "[DONE]") continue;
      acc.push(JSON.parse(data) as ChatCompletionChunk);
    }
    for (const event of acc.finish()) {
      if (event.type === "finish") return event.result;
    }
    throw new Error("the stream had no finish");
  }
  return fromCompletion(response.body as ChatCompletion);
}
