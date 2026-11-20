// P08.T10: settings, step 1 of starting a chat (D-045). The key goes to the server's memory; the
// page only ever learns whether one is held. After a save, "Start chat" leads to the chat picker.
import type { ProviderName, ProviderSettingsView } from "@pathfit/contracts";
import { useState } from "react";
import { ApiFailure, api } from "../api.ts";
import { ChatSteps } from "../chat/steps.tsx";
import { KeyForm, PROVIDER_NAMES } from "../ds/key.tsx";
import { Notice } from "../ds/notice.tsx";
import { Link, useLocation } from "../router.tsx";
import { useSettings } from "../shell.tsx";

/** What each provider was like in our runs of the builder lane (D-023). */
const NOTES: Record<ProviderName, string> = {
  openai: "The fastest in our tests. A builder turn costs well under a cent.",
  gemini:
    "Free tier. Four builder messages took 70 s against OpenAI's 17 s, with the same correct cards.",
  openrouter: "Free. The same four messages took 52 s.",
};

/** Only chat paths come back from ?next=, so the link can't be pointed anywhere else. */
function nextPath(raw: string | null): string {
  return raw && /^\/chat(\/[\w-]+)?(\?[\w=&%.-]*)?$/.test(raw) ? raw : "/chat";
}

export function Settings() {
  const { settings, error: unread, reload } = useSettings();
  const { query } = useLocation();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const next = nextPath(query.get("next"));

  const save = async (input: { provider: ProviderName; model?: string; apiKey: string }) => {
    setBusy(true);
    setError(null);
    try {
      await api<ProviderSettingsView>("/api/settings/provider", {
        method: "PUT",
        body: JSON.stringify(input),
      });
      setSaved(true);
      reload();
    } catch (e) {
      const failure = e instanceof ApiFailure ? e : null;
      setError(
        failure?.code === "bad_request"
          ? "The server didn't take that. Check the provider, the model and the key."
          : (failure?.message ?? "Saving failed."),
      );
    } finally {
      setBusy(false);
    }
  };

  const remove = async () => {
    setBusy(true);
    setError(null);
    try {
      await api<ProviderSettingsView>("/api/settings/provider", { method: "DELETE" });
      setSaved(false);
      reload();
    } catch (e) {
      setError(e instanceof ApiFailure ? e.message : "Removing failed.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <main className="page">
      <ChatSteps at={1} keyHeld={Boolean(settings?.hasKey)} />
      <div className="page-head">
        <h1 className="page-title">Connect a model</h1>
        <p className="page-lead">
          Pathfit's chats run on your own key. Pick a provider, paste the key, and you're ready to
          talk to the builder, hiring and find-work lanes.
        </p>
      </div>
      <div className="settings">
        <section aria-label="Model key" className="settings__main">
          {settings ? (
            <KeyForm
              key={`${settings.provider}-${settings.model}-${settings.hasKey}`}
              settings={settings}
              saveLabel="Save and continue"
              busy={busy}
              error={error}
              onSave={save}
              onRemove={remove}
            />
          ) : unread ? (
            <Notice
              kind="error"
              code={unread.code}
              action={
                <button type="button" className="pf-btn pf-btn--quiet" onClick={reload}>
                  Try again
                </button>
              }
            />
          ) : (
            <Notice kind="loading" title="Reading the settings" />
          )}
          {settings?.hasKey ? (
            <div className="settings__next" role="status">
              <span className="settings__next-text">
                {saved
                  ? "Key saved. Next, pick who you are and what to talk about."
                  : "A key is held. Pick who you are and what to talk about."}
              </span>
              <Link to={next} className="pf-btn pf-btn--primary settings__go">
                Start chat
              </Link>
            </div>
          ) : null}
        </section>
        <aside aria-label="Which model" className="settings__aside">
          <section className="results-aside__card">
            <span className="pf-eyebrow">Which provider</span>
            <dl className="settings__providers">
              {(settings?.providers ?? []).map((p) => (
                <div key={p.id}>
                  <dt>
                    {PROVIDER_NAMES[p.id]} · <code>{p.defaultModel}</code>
                  </dt>
                  <dd>{NOTES[p.id]}</dd>
                </div>
              ))}
            </dl>
          </section>
          <section className="results-aside__card settings__how">
            <span className="pf-eyebrow">How the key is handled</span>
            <ul>
              <li>Held in this server's memory. Restarting the container forgets it.</li>
              <li>Never written to the graph, a log, the browser or a recorded session.</li>
              <li>
                Provider errors are scrubbed of anything that looks like a key before you see them.
              </li>
            </ul>
          </section>
        </aside>
      </div>
    </main>
  );
}
