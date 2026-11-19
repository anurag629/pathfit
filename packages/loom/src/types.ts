// P05.T06: the provider-neutral shapes Loom works with. No provider SDK type crosses this line;
// `@pathfit/loom-openai` converts to and from the wire format (lifted from the P02 spike).

/** Provider fields beyond the common shape, kept as-is and sent back (Gemini's thought signatures). */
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
  /** Message-level fields beyond the common shape (OpenRouter's reasoning_details, for example). */
  extra?: Extra;
}

export type StreamEvent =
  | { type: "text"; text: string }
  | { type: "tool_call_start"; index: number; id: string; name: string }
  | { type: "tool_call_args"; index: number; delta: string }
  | { type: "tool_call_end"; index: number; call: ToolCall }
  | { type: "usage"; usage: Usage }
  | { type: "finish"; result: ChatResult };

export type JsonSchema = { [key: string]: unknown };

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
}

export type ProviderErrorKind =
  | "auth"
  | "rate_limit"
  | "bad_request"
  | "server"
  | "network"
  | "aborted";

export interface ProviderError {
  kind: ProviderErrorKind;
  status: number | undefined;
  retryable: boolean;
  retryAfterMs?: number;
  code?: string;
  message: string;
}

/**
 * What Loom calls to run a model step. `stream` yields events and returns the final result;
 * a failure is thrown as a LoomError of kind "provider" carrying a ProviderError.
 */
export interface Provider {
  /** Stored on each assistant entry; opaque `extra` data is only sent back to the same id. */
  readonly id: string;
  readonly model: string;
  complete(request: ChatRequest, signal?: AbortSignal): Promise<ChatResult>;
  stream(request: ChatRequest, signal?: AbortSignal): AsyncGenerator<StreamEvent, ChatResult>;
}
