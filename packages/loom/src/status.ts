// P05.T02: a session's status is derived from its stored entries, never kept as a flag. The only
// in-memory input is whether this process is running the session right now.
import type { StoredCall, StoredEntry } from "./entries.ts";
import { TERMINAL } from "./executions.ts";

/**
 * idle: no open turn. open: a turn is open and needs a run (after a crash or an answer).
 * blocked: waiting for the user to confirm or reject. cancelling: a cancel is stored and the turn
 * hasn't closed yet. running: this process is running it now.
 */
export type SessionStatus = "idle" | "open" | "blocked" | "cancelling" | "running";

/** The newest turn, read from its entries. */
export interface TurnView {
  number: number;
  entries: StoredEntry[];
  closed: boolean;
  cancelRequested: boolean;
  /** Committed model responses in this turn. */
  steps: number;
  lastAssistant: StoredEntry | undefined;
  /** Calls in this turn whose execution isn't finished, in order. */
  open: StoredCall[];
  /** The confirmation waiting for an answer, if any (expired or not). */
  pendingConfirmation: StoredCall | undefined;
}

export function viewTurn(number: number, entries: StoredEntry[]): TurnView {
  const own = entries.filter((e) => e.turn === number);
  const assistants = own.filter((e) => e.kind === "assistant");
  const calls = assistants.flatMap((e) => e.calls);
  const open = calls.filter((c) => !TERMINAL.has(c.execution.status));
  return {
    number,
    entries: own,
    closed: own.at(-1)?.kind === "turn_finish",
    cancelRequested: own.some((e) => e.kind === "cancel_requested"),
    steps: assistants.length,
    lastAssistant: assistants.at(-1),
    open,
    pendingConfirmation: open.find((c) => c.confirmation?.state === "pending"),
  };
}

export function deriveStatus(
  turn: TurnView | undefined,
  now: string,
  running: boolean,
): SessionStatus {
  if (!turn || turn.closed) return "idle";
  if (running) return "running";
  if (turn.cancelRequested) return "cancelling";
  const waiting = turn.pendingConfirmation?.confirmation;
  if (waiting && waiting.expires_at > now) return "blocked";
  return "open";
}
