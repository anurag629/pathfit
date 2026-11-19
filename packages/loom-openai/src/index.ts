// P05.T06: Loom's one real provider. OpenAI, Gemini (compatibility endpoint) and OpenRouter all
// speak Chat Completions, so one transport covers them by base URL and model (P02, D-023).
import { isLoomError, LoomError, type Provider } from "@pathfit/loom";
import { toProviderError } from "./normalize.ts";
import { apiKey, modelFor, PROVIDERS, type ProviderId } from "./providers.ts";
import { redact } from "./redact.ts";
import { createTransport, type TransportOptions } from "./transport.ts";

/** A provider error as a LoomError, with the key scrubbed from its text (P06.AC4). */
function asLoomError(error: unknown, apiKey: string): LoomError {
  if (isLoomError(error)) return error;
  const raw = toProviderError(error);
  const provider = { ...raw, message: redact(raw.message, [apiKey]) };
  return new LoomError("provider", `${provider.kind}: ${provider.message}`, provider);
}

/** A Loom provider over the OpenAI SDK. The SDK retries 429 and 5xx twice, honoring Retry-After. */
export function openaiProvider(options: TransportOptions): Provider {
  const transport = createTransport({ maxRetries: 2, ...options });
  return {
    id: options.provider.id,
    model: options.model,
    async complete(request, signal) {
      try {
        return await transport.chat(request, signal);
      } catch (error) {
        throw asLoomError(error, options.apiKey);
      }
    },
    async *stream(request, signal) {
      try {
        return yield* transport.stream(request, signal);
      } catch (error) {
        throw asLoomError(error, options.apiKey);
      }
    },
  };
}

/** The provider named by id, with its key and model from the environment, or undefined with no key. */
export function providerFromEnv(
  id: ProviderId,
  overrides: Partial<TransportOptions> = {},
): Provider | undefined {
  const config = PROVIDERS[id];
  const key = apiKey(config);
  const model = modelFor(config);
  if (!key || !model) return undefined;
  return openaiProvider({ provider: config, apiKey: key, model, ...overrides });
}

export {
  fromCompletion,
  retryAfterMs,
  StreamAccumulator,
  toProviderError,
  toStop,
  toUsage,
  toWire,
} from "./normalize.ts";
export {
  apiKey,
  MODEL_QUIRKS,
  type ModelQuirks,
  modelFor,
  PROVIDERS,
  type ProviderConfig,
  type ProviderId,
} from "./providers.ts";
export { REDACTED, redact } from "./redact.ts";
export { RULES, type SanitizeRules, sanitizeSchema } from "./sanitize.ts";
export {
  type ChatRequest,
  collect,
  createTransport,
  type Transport,
  type TransportOptions,
} from "./transport.ts";
