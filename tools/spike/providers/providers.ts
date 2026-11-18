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
    defaultModel: undefined,
  },
  gemini: {
    id: "gemini",
    baseURL: "https://generativelanguage.googleapis.com/v1beta/openai/",
    keyEnv: "GEMINI_API_KEY",
    modelEnv: "GEMINI_MODEL",
    defaultModel: undefined,
  },
  openrouter: {
    id: "openrouter",
    baseURL: "https://openrouter.ai/api/v1",
    keyEnv: "OPENROUTER_API_KEY",
    modelEnv: "OPENROUTER_MODEL",
    defaultModel: undefined,
  },
};

export function apiKey(provider: ProviderConfig): string | undefined {
  const value = process.env[provider.keyEnv]?.trim();
  return value ? value : undefined;
}

export function modelFor(provider: ProviderConfig): string | undefined {
  return process.env[provider.modelEnv]?.trim() || provider.defaultModel;
}
