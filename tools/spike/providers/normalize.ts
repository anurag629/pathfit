// P02.T05: one result shape for every provider, which is what Loom will see (P05).
//
// Providers add fields the OpenAI types don't know about: Gemini puts a thought signature on each
// tool call (`extra_content`), OpenRouter adds `reasoning` and `reasoning_details` to the message.
// Some of these must be sent back on the next turn, so anything unknown is kept in `extra`, as is,
// and `toWire` puts it back.
import { APIConnectionError, APIConnectionTimeoutError, APIError, APIUserAbortError } from "openai";
import type {
  ChatCompletion,
  ChatCompletionChunk,
  ChatCompletionMessageParam,
} from "openai/resources/chat/completions";
import type { CompletionUsage } from "openai/resources/completions";

export type Extra = Record<string, unknown>;

export interface ToolCall {
  id: string;
  name: string;
  argumentsJson: string;
  extra?: Extra;
}

export type Message =
  | { role: "system"; content: string }
  | { role: "user"; content: string }
  | { role: "assistant"; content: string; toolCalls?: ToolCall[]; extra?: Extra }
  | { role: "tool"; toolCallId: string; content: string };

export interface Usage {
  input: number;
  output: number;
  reasoning?: number;
  cached?: number;
}

export type Stop = "end" | "tool_use" | "max_tokens" | "filter" | "other";

export interface ChatResult {
  text: string;
  toolCalls: ToolCall[];
  usage?: Usage;
  stop: Stop;
  finishReason: string | null;
  model: string;
  /** Message-level fields beyond the OpenAI shape (OpenRouter's reasoning_details, for example). */
  extra?: Extra;
}

export type StreamEvent =
  | { type: "text"; text: string }
  | { type: "tool_call_start"; index: number; id: string; name: string }
  | { type: "tool_call_args"; index: number; delta: string }
  | { type: "tool_call_end"; index: number; call: ToolCall }
  | { type: "usage"; usage: Usage }
  | { type: "finish"; result: ChatResult };

const TOOL_CALL_KEYS = new Set(["id", "type", "function", "index"]);
const MESSAGE_KEYS = new Set([
  "role",
  "content",
  "tool_calls",
  "refusal",
  "annotations",
  "audio",
  "function_call",
]);

function rest(obj: object, known: Set<string>): Extra | undefined {
  const out: Extra = {};
  for (const [key, value] of Object.entries(obj)) {
    if (!known.has(key) && value !== undefined && value !== null) out[key] = value;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

export function toUsage(usage: CompletionUsage | null | undefined): Usage | undefined {
  if (!usage) return undefined;
  const out: Usage = { input: usage.prompt_tokens ?? 0, output: usage.completion_tokens ?? 0 };
  const reasoning = usage.completion_tokens_details?.reasoning_tokens;
  const cached = usage.prompt_tokens_details?.cached_tokens;
  if (typeof reasoning === "number") out.reasoning = reasoning;
  if (typeof cached === "number") out.cached = cached;
  return out;
}

/** Tool calls decide `tool_use`, not the finish reason: some providers say "stop" with calls. */
export function toStop(finishReason: string | null | undefined, toolCalls: number): Stop {
  if (toolCalls > 0) return "tool_use";
  switch (finishReason) {
    case "stop":
    case "end_turn":
      return "end";
    case "length":
    case "max_tokens":
      return "max_tokens";
    case "content_filter":
      return "filter";
    default:
      return "other";
  }
}

export function fromCompletion(completion: ChatCompletion): ChatResult {
  const choice = completion.choices[0];
  const message = choice?.message;
  const toolCalls: ToolCall[] = [];
  for (const call of message?.tool_calls ?? []) {
    if (call.type !== "function") continue;
    const extra = rest(call, TOOL_CALL_KEYS);
    toolCalls.push({
      id: call.id,
      name: call.function.name,
      argumentsJson: call.function.arguments,
      ...(extra ? { extra } : {}),
    });
  }
  const extra = message ? rest(message, MESSAGE_KEYS) : undefined;
  const usage = toUsage(completion.usage);
  return {
    text: message?.content ?? "",
    toolCalls,
    ...(usage ? { usage } : {}),
    stop: toStop(choice?.finish_reason, toolCalls.length),
    finishReason: choice?.finish_reason ?? null,
    model: completion.model,
    ...(extra ? { extra } : {}),
  };
}

interface Slot {
  index: number;
  id: string;
  name: string;
  args: string;
  extra?: Extra;
}

function mergeExtra(target: Extra | undefined, add: Extra | undefined): Extra | undefined {
  if (!add) return target;
  const out: Extra = { ...(target ?? {}) };
  for (const [key, value] of Object.entries(add)) {
    const prev = out[key];
    if (Array.isArray(prev) && Array.isArray(value)) out[key] = [...prev, ...value];
    else if (typeof prev === "string" && typeof value === "string") out[key] = prev + value;
    else out[key] = value;
  }
  return out;
}

/**
 * Folds stream chunks into events and a final result. Tool-call deltas are matched by `index`
 * when the provider sends one, else by `id`, else they continue the last call.
 */
export class StreamAccumulator {
  private text = "";
  private slots: Slot[] = [];
  private finishReason: string | null = null;
  private usage: Usage | undefined;
  private model = "";
  private extra: Extra | undefined;

  push(chunk: ChatCompletionChunk): StreamEvent[] {
    const events: StreamEvent[] = [];
    if (chunk.model) this.model = chunk.model;
    const usage = toUsage(chunk.usage);
    if (usage) {
      this.usage = usage;
      events.push({ type: "usage", usage });
    }
    const choice = chunk.choices?.[0];
    if (!choice) return events;
    const delta = choice.delta ?? {};
    if (typeof delta.content === "string" && delta.content.length > 0) {
      this.text += delta.content;
      events.push({ type: "text", text: delta.content });
    }
    for (const call of delta.tool_calls ?? []) {
      const slot = this.slotFor(call, events);
      const args = call.function?.arguments;
      if (args) {
        slot.args += args;
        events.push({ type: "tool_call_args", index: slot.index, delta: args });
      }
      if (call.function?.name && !slot.name) slot.name = call.function.name;
      const merged = mergeExtra(slot.extra, rest(call, TOOL_CALL_KEYS));
      if (merged) slot.extra = merged;
    }
    this.extra = mergeExtra(this.extra, rest(delta, MESSAGE_KEYS));
    if (choice.finish_reason) this.finishReason = choice.finish_reason;
    return events;
  }

  private slotFor(call: ChatCompletionChunk.Choice.Delta.ToolCall, events: StreamEvent[]): Slot {
    let slot: Slot | undefined;
    if (typeof call.index === "number") slot = this.slots.find((s) => s.index === call.index);
    else if (call.id) slot = this.slots.find((s) => s.id === call.id);
    else slot = this.slots.at(-1);
    if (!slot) {
      const index = typeof call.index === "number" ? call.index : this.slots.length;
      slot = { index, id: call.id ?? `call_${index}`, name: call.function?.name ?? "", args: "" };
      this.slots.push(slot);
      events.push({ type: "tool_call_start", index, id: slot.id, name: slot.name });
    } else if (call.id && slot.id.startsWith("call_") && slot.id !== call.id) {
      slot.id = call.id;
    }
    return slot;
  }

  finish(): StreamEvent[] {
    const events: StreamEvent[] = [];
    const toolCalls = this.slots.map((s) => {
      const call: ToolCall = {
        id: s.id,
        name: s.name,
        argumentsJson: s.args,
        ...(s.extra ? { extra: s.extra } : {}),
      };
      events.push({ type: "tool_call_end", index: s.index, call });
      return call;
    });
    const result: ChatResult = {
      text: this.text,
      toolCalls,
      ...(this.usage ? { usage: this.usage } : {}),
      stop: toStop(this.finishReason, toolCalls.length),
      finishReason: this.finishReason,
      model: this.model,
      ...(this.extra ? { extra: this.extra } : {}),
    };
    events.push({ type: "finish", result });
    return events;
  }
}

/** Our messages to the wire format, putting every kept `extra` back where it came from. */
export function toWire(messages: Message[]): ChatCompletionMessageParam[] {
  return messages.map((m): ChatCompletionMessageParam => {
    if (m.role === "system" || m.role === "user") return { role: m.role, content: m.content };
    if (m.role === "tool") {
      return { role: "tool", tool_call_id: m.toolCallId, content: m.content };
    }
    const calls = m.toolCalls?.map((c) => ({
      ...(c.extra ?? {}),
      id: c.id,
      type: "function" as const,
      function: { name: c.name, arguments: c.argumentsJson },
    }));
    return {
      ...(m.extra ?? {}),
      role: "assistant",
      content: m.content,
      ...(calls && calls.length > 0 ? { tool_calls: calls } : {}),
    } as ChatCompletionMessageParam;
  });
}

export type ErrorKind = "auth" | "rate_limit" | "bad_request" | "server" | "network" | "aborted";

export interface ProviderError {
  kind: ErrorKind;
  status: number | undefined;
  retryable: boolean;
  retryAfterMs?: number;
  code?: string;
  message: string;
}

/** Retry-After as seconds or an HTTP date, or OpenAI's retry-after-ms. */
export function retryAfterMs(headers: Headers | undefined, now = Date.now()): number | undefined {
  if (!headers) return undefined;
  const ms = headers.get("retry-after-ms");
  if (ms && Number.isFinite(Number(ms))) return Number(ms);
  const value = headers.get("retry-after");
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return seconds * 1000;
  const date = Date.parse(value);
  return Number.isFinite(date) ? Math.max(0, date - now) : undefined;
}

export function toProviderError(error: unknown): ProviderError {
  if (error instanceof APIUserAbortError) {
    return { kind: "aborted", status: undefined, retryable: false, message: error.message };
  }
  if (error instanceof APIConnectionTimeoutError || error instanceof APIConnectionError) {
    return { kind: "network", status: undefined, retryable: true, message: error.message };
  }
  if (error instanceof APIError) {
    const status = error.status;
    // Gemini sends its error wrapped in an array: [{"error": {code, message, status}}].
    const wrapped = Array.isArray(error.error)
      ? (error.error[0] as { error?: { message?: string; status?: string } } | undefined)?.error
      : undefined;
    const code = error.code ?? wrapped?.status;
    const message = wrapped?.message ?? error.message;
    const base = { status, message, ...(code ? { code: String(code) } : {}) };
    if (status === 401 || status === 403) return { ...base, kind: "auth", retryable: false };
    // Gemini answers a bad key with 400 INVALID_ARGUMENT; only the message says what's wrong.
    if (status === 400 && /api[ _]?key/i.test(message)) {
      return { ...base, kind: "auth", retryable: false };
    }
    if (status === 429) {
      const after = retryAfterMs(error.headers);
      return {
        ...base,
        kind: "rate_limit",
        retryable: true,
        ...(after !== undefined ? { retryAfterMs: after } : {}),
      };
    }
    if (status !== undefined && status >= 400 && status < 500) {
      return { ...base, kind: "bad_request", retryable: false };
    }
    // 5xx, or an error event in the middle of a stream (no status).
    return { ...base, kind: "server", retryable: true };
  }
  const message = error instanceof Error ? error.message : String(error);
  return { kind: "network", status: undefined, retryable: false, message };
}
