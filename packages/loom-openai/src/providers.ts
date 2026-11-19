// P02.T01: the three chat providers, all reached through the OpenAI-compatible Chat Completions API.
// Gemini's compatibility layer documents no Responses API, so Chat Completions is the common ground.

export type ProviderId = "openai" | "gemini" | "openrouter";

export interface ProviderConfig {
  id: ProviderId;
  /** undefined means the SDK's default (api.openai.com). */
  baseURL: string | undefined;
  keyEnv: string;
  modelEnv: string;
  /** Picked from the provider's /models list during the spike; the env var overrides it. */
  defaultModel: string | undefined;
}

export const PROVIDERS: Record<ProviderId, ProviderConfig> = {
  openai: {
    id: "openai",
    baseURL: undefined,
    keyEnv: "OPENAI_API_KEY",
    modelEnv: "OPENAI_MODEL",
    // Newest small model, $0.10 in and $0.50 out per 1M tokens (Nov 2026).
    defaultModel: "gpt-6-luna",
  },
  gemini: {
    id: "gemini",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    keyEnv: "GEMINI_API_KEY",
    modelEnv: "GEMINI_MODEL",
    // Free tier. gemini-3.8-flash is also free and stronger, but answered 503 "high demand"
    // during the spike; set GEMINI_MODEL to use it.
    defaultModel: "gemini-3.5-flash-lite",
  },
  openrouter: {
    id: "openrouter",
    baseURL: "https://openrouter.ai/api/v1",
    keyEnv: "OPENROUTER_API_KEY",
    modelEnv: "OPENROUTER_MODEL",
    // Free, and the largest free model with tool support on OpenRouter in Nov 2026.
    defaultModel: "nvidia/nemotron-3-ultra-550b-a55b:free",
  },
};

export function apiKey(provider: ProviderConfig): string | undefined {
  const value = process.env[provider.keyEnv]?.trim();
  return value ? value : undefined;
}

export function modelFor(provider: ProviderConfig): string | undefined {
  return process.env[provider.modelEnv]?.trim() || provider.defaultModel;
}

/** Per-model rules the transport applies on its own, found by the spike. */
export interface ModelQuirks {
  /** Sent as reasoning_effort when a request has tools and doesn't set one itself. */
  toolsNeedReasoningEffort?: string;
}

export const MODEL_QUIRKS: Record<string, ModelQuirks> = {
  // "Function tools with reasoning_effort are not supported for gpt-6-luna in
  // /v1/chat/completions ... set reasoning_effort to 'none'." (OpenAI, Nov 2026)
  "gpt-6-luna": { toolsNeedReasoningEffort: "none" },
};
