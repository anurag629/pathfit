// Every empty, loading and error state (P08.AC3): each code the server can send has a plain
// title and a next step, so no screen is ever blank. Ported from the design system (D-047).
import type { ApiErrorCode, StreamErrorKind } from "@pathfit/contracts";
import type { ReactNode } from "react";

/** A code the UI shows: the API's, `network` for a fetch that never reached the server, and a
 * provider failure in a chat stream as `provider_<kind>`. */
export type ShownCode = ApiErrorCode | "network" | `provider_${StreamErrorKind}`;

type Message = readonly [title: string, hint: string];

const STORE: Message = [
  "The graph store had a problem",
  "Retry. If it keeps happening, restart with docker compose up.",
];

/** A plain title and a next step for every code (P08.AC3). */
export const ERRORS: Record<ShownCode, Message> = {
  no_key: [
    "Chat needs a model key",
    "Add an OpenAI, Gemini or OpenRouter key in Settings, then come back here.",
  ],
  busy: ["This chat is still answering", "Wait for the current reply to finish, or cancel it."],
  not_found: [
    "Not found",
    "That builder, job or session isn't in the graph. It may have been removed when the store was reset.",
  ],
  bad_request: ["That didn't fit", "Check the highlighted fields and try again."],
  bad_node: [
    "That isn't a node the explorer knows",
    "The explorer takes a node as Label:key, like Builder:h-ines. Search for it by name instead.",
  ],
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
  store_conflict: [
    "Two changes collided in the graph",
    "Nothing was half saved. Try the same step again.",
  ],
  store_constraint: [
    "The graph already holds that",
    "Something with the same key is stored. Reload to see what the graph holds now.",
  ],
  store_read_only: [
    "This graph is read-only",
    "The server opened the store read-only, so nothing can be saved. Restart it with docker compose up.",
  ],
  store_locked: [
    "Another process holds the graph",
    "Only one server can write the store at a time. Stop the other one, then restart this one.",
  ],
  store_syntax: [
    "A query didn't parse",
    "That's a bug in Pathfit, not something you did. The server log has the query.",
  ],
  store_bad_params: ["A query got a value it can't use", "Check what you typed and try again."],
  store_write_in_read: [
    "A read tried to write",
    "That's a bug in Pathfit, not something you did. The server log says which query.",
  ],
  store_timeout: [
    "The graph took too long to answer",
    "Try again. A smaller limit or a narrower brief answers faster.",
  ],
  store_shutting_down: [
    "The server is shutting down",
    "Wait for docker compose up to start it again, then reload.",
  ],
  store_other: STORE,
  provider_auth: [
    "The provider refused the key",
    "The key may be wrong, revoked or out of credit. Check it in Settings, then send your message again.",
  ],
  provider_rate_limit: [
    "The provider is rate limiting this key",
    "Wait a minute, then send your message again. Free models have low limits; another provider may help.",
  ],
  provider_bad_request: [
    "The provider rejected the request",
    "Send your message again. If it keeps failing, choose another model in Settings.",
  ],
  provider_server: ["The provider had an error", "Send your message again in a moment."],
  provider_network: [
    "The server can't reach the provider",
    "Check this machine's internet connection, then send your message again.",
  ],
  provider_aborted: ["The model call was stopped", "Send your message again when you're ready."],
  provider_timeout: [
    "The model took too long",
    "Send your message again, or choose a faster model in Settings.",
  ],
};

/** Plain words for an error code. An unknown code reads as `internal`, never as nothing. */
export function errorMessage(code: string | undefined): { title: string; hint: string } {
  const known = code ? ERRORS[code as ShownCode] : undefined;
  const [title, hint] = known ?? (code?.startsWith("store_") ? STORE : ERRORS.internal);
  return { title, hint };
}

/** Codes that are a step to take, not a fault: the notice doesn't print them (Q-010). */
const PLAIN_CODES = new Set<string>(["no_key"]);

export interface NoticeProps {
  kind?: "empty" | "loading" | "error";
  title?: string;
  /** A server error code; the notice writes its title and hint. */
  code?: string;
  action?: ReactNode;
  /** What the server or provider said, under the hint, for an error whose cause matters. */
  detail?: string | undefined;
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
      {props.detail ? <p className="pf-notice__detail">{props.detail}</p> : null}
      {kind === "error" && props.code && !PLAIN_CODES.has(props.code) ? (
        <code className="pf-id">{props.code}</code>
      ) : null}
      {props.action ?? null}
    </div>
  );
}
