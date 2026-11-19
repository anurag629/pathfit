// P05.T06: a scripted provider for tests. Each model step takes the next scripted result and
// streams it as text chunks and tool-call events, the same event shapes the real normalizer
// produces. Steps can be written by hand or made from P02 recordings (loom-openai's
// scriptFromResponse). Every request is kept, so tests can check what the model was sent.
import { LoomError } from "../errors.ts";
import type {
  ChatRequest,
  ChatResult,
  Provider,
  ProviderError,
  StreamEvent,
  ToolCall,
  Usage,
} from "../types.ts";

export type FakeStep =
  | ChatResult
  | ((request: ChatRequest) => ChatResult | Promise<ChatResult>)
  | { error: Omit<ProviderError, "message"> & { message?: string } }
  /** Streams nothing and waits until the run is aborted (for cancel tests). */
  | { hang: true };

export interface FakeProviderOptions {
  id?: string;
  model?: string;
  /** Characters per text_delta event. */
  chunkSize?: number;
  /** Wait between streamed events, in ms. */
  delayMs?: number;
}

export interface FakeProvider extends Provider {
  /** Deep copies of every request, in order. */
  readonly requests: ChatRequest[];
  remaining(): number;
}

const DEFAULT_USAGE: Usage = { input: 100, output: 20 };

/** A final answer with no tool calls. */
export function reply(text: string, usage: Usage = DEFAULT_USAGE): ChatResult {
  return { text, toolCalls: [], usage, stop: "end", finishReason: "stop", model: "fake" };
}

/** A step that calls tools, each given as [name, args]. Ids are call_<step>_<n>. */
export function callTools(
  calls: [name: string, args: unknown][],
  options: { text?: string; step?: number; usage?: Usage } = {},
): ChatResult {
  const toolCalls: ToolCall[] = calls.map(([name, args], i) => ({
    id: `call_${options.step ?? 1}_${i}`,
    name,
    argumentsJson: typeof args === "string" ? args : JSON.stringify(args),
  }));
  return {
    text: options.text ?? "",
    toolCalls,
    usage: options.usage ?? DEFAULT_USAGE,
    stop: "tool_use",
    finishReason: "tool_calls",
    model: "fake",
  };
}

function aborted(): LoomError {
  return new LoomError("provider", "aborted: the request was aborted", {
    kind: "aborted",
    status: undefined,
    retryable: false,
    message: "the request was aborted",
  });
}

function wait(ms: number, signal: AbortSignal | undefined): Promise<void> {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(aborted());
    const timer = setTimeout(resolve, ms);
    signal?.addEventListener(
      "abort",
      () => {
        clearTimeout(timer);
        reject(aborted());
      },
      { once: true },
    );
  });
}

export function fakeProvider(steps: FakeStep[], options: FakeProviderOptions = {}): FakeProvider {
  const script = [...steps];
  const requests: ChatRequest[] = [];
  const chunkSize = options.chunkSize ?? 8;
  const delayMs = options.delayMs ?? 0;

  async function next(request: ChatRequest, signal: AbortSignal | undefined): Promise<ChatResult> {
    requests.push(structuredClone(request));
    const step = script.shift();
    if (!step) throw new Error("the fake provider's script ran out of steps");
    if (signal?.aborted) throw aborted();
    if (typeof step === "function") return step(request);
    if ("hang" in step) {
      await new Promise<never>((_, reject) => {
        if (signal?.aborted) reject(aborted());
        signal?.addEventListener("abort", () => reject(aborted()), { once: true });
      });
    }
    if ("error" in step) {
      const error: ProviderError = { message: `fake ${step.error.kind} error`, ...step.error };
      throw new LoomError("provider", `${error.kind}: ${error.message}`, error);
    }
    return structuredClone(step as ChatResult);
  }

  async function* stream(
    request: ChatRequest,
    signal?: AbortSignal,
  ): AsyncGenerator<StreamEvent, ChatResult> {
    const result = await next(request, signal);
    const pause = async () => {
      if (delayMs > 0) await wait(delayMs, signal);
      else if (signal?.aborted) throw aborted();
    };
    for (let i = 0; i < result.text.length; i += chunkSize) {
      await pause();
      yield { type: "text", text: result.text.slice(i, i + chunkSize) };
    }
    for (const [index, call] of result.toolCalls.entries()) {
      await pause();
      yield { type: "tool_call_start", index, id: call.id, name: call.name };
      yield { type: "tool_call_args", index, delta: call.argumentsJson };
      yield { type: "tool_call_end", index, call };
    }
    if (result.usage) yield { type: "usage", usage: result.usage };
    yield { type: "finish", result };
    return result;
  }

  return {
    id: options.id ?? "fake",
    model: options.model ?? "fake-model",
    requests,
    remaining: () => script.length,
    complete: (request, signal) => next(request, signal),
    stream,
  };
}
