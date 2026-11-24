// The model key form (D-047, D-045): provider, model and key. The key goes to the server once and
// is cleared from the form; the browser never stores it, and the server only says whether one is held.
import type { ProviderName, ProviderSettingsView } from "@pathfit/contracts";
import { type FormEvent, useId, useState } from "react";
import { cx } from "./cx.ts";
import { Button } from "./parts.tsx";

export const PROVIDER_NAMES: Record<ProviderName, string> = {
  openai: "OpenAI",
  gemini: "Gemini",
  openrouter: "OpenRouter",
};

export interface KeyFormProps {
  settings: ProviderSettingsView;
  saveLabel?: string;
  busy?: boolean;
  error?: string | null;
  onSave: (input: { provider: ProviderName; model?: string; apiKey: string }) => void;
  onRemove: () => void;
}

export function KeyForm(props: KeyFormProps) {
  const { settings } = props;
  const ids = settings.providers.map((p) => p.id);
  const [provider, setProvider] = useState<ProviderName>(settings.provider ?? ids[0] ?? "openai");
  const defaultOf = (id: ProviderName) =>
    settings.providers.find((p) => p.id === id)?.defaultModel ?? "";
  const [model, setModel] = useState(
    settings.provider === provider && settings.model ? settings.model : defaultOf(provider),
  );
  const [key, setKey] = useState("");
  const [problem, setProblem] = useState<string | null>(null);
  const base = useId();

  const pick = (id: ProviderName) => {
    setProvider(id);
    setModel(settings.provider === id && settings.model ? settings.model : defaultOf(id));
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    const apiKey = key.trim();
    if (apiKey.length < 8) {
      setProblem(apiKey ? "Paste the whole key. It's longer than that." : "Paste a key first.");
      return;
    }
    setProblem(null);
    const chosen = model.trim();
    props.onSave({
      provider,
      apiKey,
      ...(chosen && chosen !== defaultOf(provider) ? { model: chosen } : {}),
    });
    setKey("");
  };

  const held = settings.hasKey && settings.provider;
  const message = problem ?? props.error ?? null;
  return (
    <form className="pf-key" onSubmit={submit} noValidate>
      <span className="pf-eyebrow">Model key</span>
      {held ? (
        <p className="pf-key__status pf-key__status--on">
          Key held for {PROVIDER_NAMES[settings.provider as ProviderName]} · {settings.model}
          {settings.source === "env" ? " (from the server's environment)" : ""}
        </p>
      ) : (
        <p className="pf-key__status">
          Add a key from OpenAI, Gemini or OpenRouter to start chatting.
        </p>
      )}
      <fieldset className="pf-key__providers">
        <legend className="pf-sr">Provider</legend>
        {ids.map((id) => (
          <label
            key={id}
            className={cx("pf-key__provider", id === provider && "pf-key__provider--on")}
          >
            <input
              type="radio"
              name={`${base}-provider`}
              className="pf-sr"
              value={id}
              checked={id === provider}
              onChange={() => pick(id)}
            />
            {PROVIDER_NAMES[id]}
          </label>
        ))}
      </fieldset>
      <label className="pf-field" htmlFor={`${base}-model`}>
        <span className="pf-field__label">Model</span>
        <input
          id={`${base}-model`}
          className="pf-input"
          value={model}
          onChange={(e) => setModel(e.target.value)}
          spellCheck={false}
          autoComplete="off"
        />
      </label>
      <label className="pf-field" htmlFor={`${base}-key`}>
        <span className="pf-field__label">API key</span>
        <input
          id={`${base}-key`}
          className="pf-input"
          type="password"
          value={key}
          onChange={(e) => setKey(e.target.value)}
          placeholder={held ? "Replace the key" : "Paste a key"}
          spellCheck={false}
          autoComplete="off"
          aria-invalid={message ? true : undefined}
          aria-describedby={message ? `${base}-error` : undefined}
        />
      </label>
      {message ? (
        <p id={`${base}-error`} className="pf-key__error" role="alert">
          {message}
        </p>
      ) : null}
      <p className="pf-key__note">
        The key stays in this server's memory. It is never written to the graph, a log or the
        browser.
      </p>
      <div className="pf-key__actions">
        <Button variant="primary" type="submit" disabled={props.busy}>
          {props.saveLabel ?? "Save key"}
        </Button>
        {settings.hasKey ? (
          <Button variant="ghost" onClick={props.onRemove} disabled={props.busy}>
            Remove key
          </Button>
        ) : null}
      </div>
    </form>
  );
}
