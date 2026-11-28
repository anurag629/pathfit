// The frame every screen shares: the header with the nav and "Start chat", the footer with the
// Relate mark, the trademark line and the theme switch (D-062), and the provider settings that
// decide where "Start chat" goes (D-045).
import type { ProviderSettingsView } from "@pathfit/contracts";
import { createContext, type ReactNode, useContext, useEffect, useState } from "react";
import { type ApiFailure, useApi } from "./api.ts";
import { PROVIDER_NAMES } from "./ds/key.tsx";
import { RelateMark } from "./relate-mark.tsx";
import { Link, useLocation } from "./router.tsx";

interface SettingsState {
  settings: ProviderSettingsView | null;
  /** Why the settings couldn't be read, so a screen that needs them can say so. */
  error: ApiFailure | null;
  reload: () => void;
}

const SettingsContext = createContext<SettingsState>({
  settings: null,
  error: null,
  reload: () => {},
});

export function useSettings(): SettingsState {
  return useContext(SettingsContext);
}

/** Where "Start chat" goes: the chat picker with a key, Settings without one. */
export function useChatEntry(): string {
  return useSettings().settings?.hasKey ? "/chat" : "/settings";
}

const NAV = [
  { to: "/jobs", label: "Jobs", match: ["/jobs"] },
  // A full ranking opens from a hiring chat's results card (D-059).
  { to: "/chat", label: "Chat", match: ["/chat", "/results"] },
  { to: "/explorer", label: "Explorer", match: ["/explorer"] },
  { to: "/replay", label: "Replay", match: ["/replay"] },
  { to: "/settings", label: "Settings", match: ["/settings"] },
];

function Brand() {
  return (
    <Link to="/" className="app-brand">
      <svg width="36" height="14" viewBox="0 0 36 14" aria-hidden="true">
        <circle cx="6" cy="7" r="6" className="app-brand__ink" />
        <rect x="11" y="4" width="16" height="6" className="app-brand__line" />
        <rect x="26" y="1" width="10" height="12" className="app-brand__ink" />
      </svg>
      <span className="app-brand__name">Pathfit</span>
    </Link>
  );
}

function Header() {
  const { path } = useLocation();
  const { settings } = useSettings();
  const entry = useChatEntry();
  return (
    <header className="app-header">
      <Brand />
      <nav aria-label="Main" className="app-nav">
        {NAV.map((item) => {
          const current = item.match.some((m) => path === m || path.startsWith(`${m}/`));
          return (
            <Link key={item.to} to={item.to} aria-current={current ? "page" : undefined}>
              {item.label}
            </Link>
          );
        })}
      </nav>
      <div className="app-header__end">
        {settings?.hasKey ? (
          <Link to="/settings" className="app-key">
            <span className="app-key__dot" aria-hidden="true" />
            {settings.provider ? PROVIDER_NAMES[settings.provider] : "Model"} key held ·{" "}
            {settings.model}
          </Link>
        ) : null}
        {path.startsWith("/chat") || path === "/settings" ? null : (
          <Link to={entry} className="pf-btn pf-btn--quiet app-header__chat">
            Start chat
          </Link>
        )}
      </div>
    </header>
  );
}

type Theme = "light" | "dark";

function readTheme(): Theme {
  try {
    const saved = window.localStorage.getItem("pathfit-theme");
    if (saved === "light" || saved === "dark") return saved;
  } catch {
    // Storage can be off; the system setting decides then.
  }
  return window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light";
}

function Footer() {
  const [theme, setTheme] = useState<Theme>(readTheme);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  const flip = () => {
    const next: Theme = theme === "dark" ? "light" : "dark";
    try {
      window.localStorage.setItem("pathfit-theme", next);
    } catch {
      // Not remembered, but still switched.
    }
    setTheme(next);
  };
  return (
    <footer className="app-footer">
      <a className="app-footer__relate" href="https://relatedb.ai/">
        <RelateMark height={16} />
        <span>Built on Relate</span>
      </a>
      <span>
        A Relate by Neo4j Hackathon project. Every builder, job and hiring company in it is made up.
      </span>
      <span>
        Relate and its logo and mascot are trademarks of Neo4j, Inc. Pathfit isn't affiliated with
        or endorsed by Neo4j.
      </span>
      <button type="button" className="pf-btn pf-btn--ghost app-footer__theme" onClick={flip}>
        {theme === "dark" ? "Light theme" : "Dark theme"}
      </button>
    </footer>
  );
}

export function Shell({ children }: { children: ReactNode }) {
  const settings = useApi<ProviderSettingsView>("/api/settings");
  const value: SettingsState = {
    settings: settings.state === "ready" ? settings.data : null,
    error: settings.state === "error" ? settings.error : null,
    reload: settings.reload,
  };
  return (
    <SettingsContext.Provider value={value}>
      <div className="app">
        <a className="app-skip" href="#main">
          Skip to content
        </a>
        <Header />
        <div id="main" className="app-main">
          {children}
        </div>
        <Footer />
      </div>
    </SettingsContext.Provider>
  );
}
