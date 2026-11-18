// P02.T01: one transport for every provider: the `openai` SDK pointed at a per-provider base URL.
import OpenAI from "openai";
import type {
  ChatCompletionCreateParamsNonStreaming,
  ChatCompletionCreateParamsStreaming,
  ChatCompletionTool,
} from "openai/resources/chat/completions";
import {
  type ChatResult,
  fromCompletion,
  type Message,
  StreamAccumulator,
  type StreamEvent,
  toWire,
} from "./normalize.ts";
import { MODEL_QUIRKS, type ProviderConfig } from "./providers.ts";
import { type JsonSchema, sanitizeSchema } from "./sanitize.ts";

export interface ToolSpec {
  name: string;
  description: string;
  parameters: JsonSchema;
  strict?: boolean;
}

export interface ChatRequest {
  messages: Message[];
  tools?: ToolSpec[];
  toolChoice?: "auto" | "required" | "none" | { name: string };
  parallelToolCalls?: boolean;
  reasoningEffort?: string;
  maxCompletionTokens?: number;
  /** Skip the schema sanitizer, to see what a provider rejects. */
  rawSchemas?: boolean;
}

export interface TransportOptions {
  provider: ProviderConfig;
  apiKey: string;
  model: string;
  /** Overrides the provider's base URL (the replay tests point it at a local server). */
  baseURL?: string;
  timeoutMs?: number;
  maxRetries?: number;
  fetch?: typeof fetch;
}

export interface Transport {
  chat(request: ChatRequest): Promise<ChatResult>;
  stream(request: ChatRequest): AsyncGenerator<StreamEvent, ChatResult>;
}

export function createTransport(options: TransportOptions): Transport {
  const client = new OpenAI({
    apiKey: options.apiKey,
    baseURL: options.baseURL ?? options.provider.baseURL ?? null,
    timeout: options.timeoutMs ?? 60_000,
    maxRetries: options.maxRetries ?? 0,
    ...(options.fetch ? { fetch: options.fetch } : {}),
  });

  function body(request: ChatRequest) {
    const tools: ChatCompletionTool[] | undefined = request.tools?.map((t) => ({
      type: "function",
      function: {
        name: t.name,
        description: t.description,
        parameters: request.rawSchemas
          ? t.parameters
          : sanitizeSchema(t.parameters, options.provider.id),
        ...(t.strict !== undefined ? { strict: t.strict } : {}),
      },
    }));
    const choice = request.toolChoice;
    const quirks = MODEL_QUIRKS[options.model];
    const effort =
      request.reasoningEffort ??
      (tools && tools.length > 0 ? quirks?.toolsNeedReasoningEffort : undefined);
    return {
      model: options.model,
      messages: toWire(request.messages),
      ...(tools && tools.length > 0 ? { tools } : {}),
      ...(choice
        ? {
            tool_choice:
              typeof choice === "string"
                ? choice
                : { type: "function" as const, function: { name: choice.name } },
          }
        : {}),
      ...(request.parallelToolCalls !== undefined
        ? { parallel_tool_calls: request.parallelToolCalls }
        : {}),
      ...(effort ? { reasoning_effort: effort } : {}),
      ...(request.maxCompletionTokens
        ? { max_completion_tokens: request.maxCompletionTokens }
        : {}),
    };
  }

  return {
    async chat(request) {
      const params = body(request) as ChatCompletionCreateParamsNonStreaming;
      return fromCompletion(await client.chat.completions.create(params));
    },
    async *stream(request) {
      const params = {
        ...body(request),
        stream: true,
        stream_options: { include_usage: true },
      } as ChatCompletionCreateParamsStreaming;
      const stream = await client.chat.completions.create(params);
      const acc = new StreamAccumulator();
      for await (const chunk of stream) {
        yield* acc.push(chunk);
      }
      let result: ChatResult | undefined;
      for (const event of acc.finish()) {
        if (event.type === "finish") result = event.result;
        yield event;
      }
      return result as ChatResult;
    },
  };
}

/** Runs a stream to the end and returns the events and the final result. */
export async function collect(
  stream: AsyncGenerator<StreamEvent, ChatResult>,
): Promise<{ events: StreamEvent[]; result: ChatResult }> {
  const events: StreamEvent[] = [];
  while (true) {
    const next = await stream.next();
    if (next.done) return { events, result: next.value };
    events.push(next.value);
  }
}
