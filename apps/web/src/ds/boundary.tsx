// The last line of P08.AC3: a screen that throws while drawing says so, with a way out, instead
// of leaving the page blank. A part of the app that failed to load (the explorer's canvas after
// the server restarted with a new build) gets its own message.
import { Component, type ErrorInfo, type ReactNode } from "react";
import { Notice } from "./notice.tsx";

interface State {
  error: Error | null;
}

/** A dynamic import that failed: the file is gone or the network dropped. */
export function isLoadFailure(error: Error): boolean {
  return /dynamically imported module|Importing a module script failed|error loading dynamically|Loading chunk/i.test(
    error.message,
  );
}

interface Props {
  children: ReactNode;
  /**
   * When this changes while an error shows, the boundary tries again. It is not a React key: a
   * working screen keeps its state across the change, so a new chat keeps its stream when its URL
   * goes from /chat/new to /chat/<id>.
   */
  resetKey?: string;
}

export class ScreenBoundary extends Component<Props, State> {
  override state: State = { error: null };

  static getDerivedStateFromError(error: Error): State {
    return { error };
  }

  override componentDidUpdate(prev: Props): void {
    if (this.state.error && prev.resetKey !== this.props.resetKey) this.setState({ error: null });
  }

  override componentDidCatch(error: Error, info: ErrorInfo): void {
    console.error("A screen failed to draw", error, info.componentStack);
  }

  override render() {
    const { error } = this.state;
    if (!error) return this.props.children;
    const load = isLoadFailure(error);
    return (
      <main className="page">
        <Notice
          kind="error"
          title={load ? "Part of this page didn't load" : "This screen broke"}
          detail={error.message}
          action={
            <span className="boundary-actions">
              <button
                type="button"
                className="pf-btn pf-btn--primary"
                onClick={() => window.location.reload()}
              >
                Reload the page
              </button>
              <a className="pf-btn pf-btn--quiet" href="/">
                Back to the start
              </a>
            </span>
          }
        >
          <p className="pf-notice__hint">
            {load
              ? "The server may have restarted with a newer build. Reloading fetches it."
              : "Pathfit hit a bug while drawing it. Reload the page; if it happens again, the browser console says why."}
          </p>
        </Notice>
      </main>
    );
  }
}
