// Every empty, loading and error state (P08.AC3): each code the server can send has a plain
// title and a next step, so no screen is ever blank. Ported from the design system (D-047).
import type { ReactNode } from "react";

/** Server error codes, plus `network` for a fetch that never reached the server. */
export const ERRORS: Record<string, readonly [title: string, hint: string]> = {
  no_key: [
    "Chat needs a model key",
    "Add an OpenAI, Gemini or OpenRouter key in Settings, then start the chat again.",
  ],
  busy: ["This chat is still answering", "Wait for the current reply to finish, or cancel it."],
  not_found: [
    "Not found",
    "That builder, job or session isn't in the graph. It may have been removed when the store was reset.",
  ],
  bad_request: ["That didn't fit", "Check the highlighted fields and try again."],
  unknown_lane: ["Unknown chat lane", "Pick builder, hiring or find work."],
  payload_mismatch: [
    "The card changed",
    "What you confirmed doesn't match what was proposed, so nothing was saved. Read the new card and confirm again.",
  ],
  not_pending: [
    "Already answered",
    "This card was confirmed, rejected or expired. The chat shows what happened.",
  ],
  provider: ["The model provider refused", "Check the key in Settings, or try another provider."],
  no_recording: [
    "No recorded session yet",
    "The replay appears once the demo session is recorded.",
  ],
  no_chat: [
    "Chat isn't running on this server",
    "Search, routes, the explorer and the replay still work. The server log says why chat didn't start.",
  ],
  unknown_session: [
    "That chat no longer exists",
    "It may have been removed when the store was reset. Start a new chat from the same lane.",
  ],
  bad_state: [
    "That chat can't take this step now",
    "Reload the chat to see where it stands, then try again.",
  ],
  network: ["Can't reach the server", "Check that docker compose up is still running, then retry."],
  internal: [
    "Something broke on the server",
    "Retry. If it keeps happening, the server log says why.",
  ],
};

const STORE = [
  "The graph store had a problem",
  "Retry. If it keeps happening, restart with docker compose up.",
] as const;

/** Plain words for a server error code. An unknown code reads as `internal`, never as nothing. */
export function errorMessage(code: string | undefined): { title: string; hint: string } {
  const known = code ? ERRORS[code] : undefined;
  const [title, hint] =
    known ?? (code?.startsWith("store_") ? STORE : (ERRORS.internal as readonly [string, string]));
  return { title, hint };
}

export interface NoticeProps {
  kind?: "empty" | "loading" | "error";
  title?: string;
  /** A server error code; the notice writes its title and hint. */
  code?: string;
  action?: ReactNode;
  children?: ReactNode;
}

export function Notice(props: NoticeProps) {
  const kind = props.kind ?? "empty";
  const msg = kind === "error" ? errorMessage(props.code) : null;
  return (
    <div
      className={`pf-notice pf-notice--${kind}`}
      role={kind === "error" ? "alert" : kind === "loading" ? "status" : undefined}
    >
      {kind === "loading" ? <span className="pf-notice__line" aria-hidden="true" /> : null}
      <p className="pf-notice__title">{props.title ?? msg?.title ?? ""}</p>
      {props.children ?? (msg ? <p className="pf-notice__hint">{msg.hint}</p> : null)}
      {kind === "error" && props.code ? <code className="pf-id">{props.code}</code> : null}
      {props.action ?? null}
    </div>
  );
}
