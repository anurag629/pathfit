// P05.T03: the tool execution state machine. A ToolCall (what the model asked for) never changes;
// its ToolExecution moves through these states. Every update is guarded in Cypher by the states
// it may come from, so an illegal move fails loudly instead of overwriting a result.
import type { Params, Tx } from "@pathfit/relate-kit";
import { LoomError } from "./errors.ts";

export type ExecutionStatus =
  | "pending"
  | "running"
  | "completed"
  | "failed"
  | "rejected"
  | "interrupted"
  | "cancelled";

/**
 * pending: waiting for the registry or for a user confirmation.
 * running: committed before the handler starts.
 * completed: the handler returned (is_error may still be true).
 * failed: the handler threw or timed out.
 * rejected: the registry or the user said no.
 * interrupted: the process died while it was running; never run again.
 * cancelled: the turn was cancelled or closed before it started.
 */
export const TRANSITIONS: Record<ExecutionStatus, readonly ExecutionStatus[]> = {
  pending: ["running", "rejected", "cancelled"],
  running: ["completed", "failed", "interrupted"],
  completed: [],
  failed: [],
  rejected: [],
  interrupted: [],
  cancelled: [],
};

export const TERMINAL: ReadonlySet<ExecutionStatus> = new Set(
  (Object.keys(TRANSITIONS) as ExecutionStatus[]).filter((s) => TRANSITIONS[s].length === 0),
);

export function canMove(from: ExecutionStatus, to: ExecutionStatus): boolean {
  return TRANSITIONS[from].includes(to);
}

/** The states an execution may be in to move to `to`. */
export function sourcesOf(to: ExecutionStatus): ExecutionStatus[] {
  return (Object.keys(TRANSITIONS) as ExecutionStatus[]).filter((s) => canMove(s, to));
}

/** What a move may set besides the status. */
export interface ExecutionUpdate {
  result_text?: string;
  is_error?: boolean;
  error?: string;
  started_at?: string;
  finished_at?: string;
  /** The cards the tool sent, as JSON, so a reloaded session can show them again. */
  cards_json?: string;
}

/** Moves one execution to `to` inside a write transaction, or throws bad_state. */
export async function moveExecution(
  tx: Tx,
  id: string,
  to: ExecutionStatus,
  update: ExecutionUpdate = {},
): Promise<void> {
  const result = await tx.run(
    "MATCH (x:ToolExecution {id: $id}) WHERE x.status IN $from SET x += $update, x.status = $to RETURN count(x) AS n",
    { id, from: sourcesOf(to), to, update: update as Params },
  );
  if (Number(result.rows[0]?.n ?? 0) !== 1) {
    throw new LoomError("bad_state", `execution ${id} can't move to ${to} from its current state`);
  }
}
