// P06.T09: which chat provider to use and its key, held in this process's memory only (D-009).
// The key is never written to the graph, a log, an SSE event or a response: the settings view
// says only whether one is held. Keys in the server's environment (.env in development) seed it.
import type { ProviderName, ProviderSettingsView } from "@pathfit/contracts";
import type { Provider } from "@pathfit/loom";
import { openaiProvider, PROVIDERS, type ProviderId } from "@pathfit/loom-openai";

interface Current {
  provider: ProviderName;
  model: string;
  apiKey: string;
  source: "env" | "settings";
}

export type ProviderFactory = (current: {
  provider: ProviderName;
  model: string;
  apiKey: string;
}) => Provider;

const ORDER: ProviderName[] = ["openai", "gemini", "openrouter"];

const defaultFactory: ProviderFactory = ({ provider, model, apiKey }) =>
  openaiProvider({ provider: PROVIDERS[provider as ProviderId], apiKey, model });

export class ProviderSettings {
  private current: Current | undefined;
  private cached: Provider | undefined;
  /** Every key the server has seen, for redaction even after it was replaced. */
  private readonly known = new Set<string>();

  private readonly factory: ProviderFactory;

  constructor(factory: ProviderFactory = defaultFactory) {
    this.factory = factory;
  }

  /**
   * Settings from the environment: PATHFIT_PROVIDER if it names a provider with a key, otherwise
   * the first of OpenAI, Gemini and OpenRouter that has one.
   */
  static fromEnv(env: NodeJS.ProcessEnv = process.env, factory?: ProviderFactory) {
    const settings = new ProviderSettings(factory);
    const keyOf = (id: ProviderName) => env[PROVIDERS[id as ProviderId].keyEnv]?.trim();
    for (const id of ORDER) {
      const key = keyOf(id);
      if (key) settings.known.add(key);
    }
    const wanted = env.PATHFIT_PROVIDER as ProviderName | undefined;
    const id = wanted && ORDER.includes(wanted) && keyOf(wanted) ? wanted : ORDER.find(keyOf);
    if (id) {
      const config = PROVIDERS[id as ProviderId];
      const model = env[config.modelEnv]?.trim() || config.defaultModel;
      if (model) {
        settings.current = { provider: id, model, apiKey: keyOf(id) as string, source: "env" };
      }
    }
    return settings;
  }

  view(): ProviderSettingsView {
    return {
      provider: this.current?.provider ?? null,
      model: this.current?.model ?? null,
      hasKey: this.current !== undefined,
      source: this.current?.source ?? null,
      providers: ORDER.map((id) => ({
        id,
        defaultModel: PROVIDERS[id as ProviderId].defaultModel,
      })),
    };
  }

  set(input: { provider: ProviderName; model?: string | undefined; apiKey: string }): void {
    const model = input.model ?? PROVIDERS[input.provider as ProviderId].defaultModel;
    if (!model) throw new Error(`${input.provider} has no default model; give one`);
    this.known.add(input.apiKey);
    this.current = { provider: input.provider, model, apiKey: input.apiKey, source: "settings" };
    this.cached = undefined;
  }

  clear(): void {
    this.current = undefined;
    this.cached = undefined;
  }

  /** The provider to run a turn with, or undefined when no key is held. */
  provider(): Provider | undefined {
    if (!this.current) return undefined;
    this.cached ??= this.factory(this.current);
    return this.cached;
  }

  /** Strings that must never leave the process: every key seen. */
  secrets(): string[] {
    return [...this.known];
  }
}
