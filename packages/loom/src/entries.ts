// P05.T01: the entry chain. Entries are append-only (D-031): a user entry opens a turn, assistant
// entries hold each committed model response with its tool calls and usage, and a turn_finish
// entry closes the turn. Only executions and confirmations change after they're written.
import {
  checkParams,
  loadQueries,
  type NamedQuery,
  type Params,
  type Store,
  type Tx,
} from "@pathfit/relate-kit";
import type { ConfirmationState } from "./confirm.ts";
import { LoomError } from "./errors.ts";
import type { Card } from "./events.ts";
import type { ExecutionStatus } from "./executions.ts";

export const QUERIES = loadQueries(`${import.meta.dirname}/queries`);

export function query(name: string): NamedQuery {
  const q = QUERIES[name];
  if (!q) throw new Error(`no query named ${name}`);
  return q;
}

/** Runs a named query inside a write transaction, after checking its parameters. */
export function runIn(tx: Tx, name: string, params: Params) {
  const q = query(name);
  checkParams(q, params);
  return tx.run(q.text, params);
}

export type EntryKind = "user" | "assistant" | "cancel_requested" | "turn_finish";
export type FinishReason = "end" | "cancelled" | "error" | "max_steps" | "superseded";

export interface SessionInfo {
  id: string;
  lane: string;
  subject?: string;
  title?: string;
  created_at: string;
}

export interface StoredExecution {
  id: string;
  session: string;
  turn: number;
  status: ExecutionStatus;
  result_text?: string;
  is_error?: boolean;
  error?: string;
  started_at?: string;
  finished_at?: string;
  /** Cards the tool sent (not the confirmation card, which is its Confirmation node). */
  cards_json?: string;
}

/** The cards a finished execution sent, in order. */
export function cardsOf(execution: Pick<StoredExecution, "cards_json">): Card[] {
  return execution.cards_json ? (JSON.parse(execution.cards_json) as Card[]) : [];
}

export interface StoredConfirmation {
  id: string;
  session: string;
  state: ConfirmationState;
  tool: string;
  payload_json: string;
  payload_hash: string;
  preview_json: string;
  created_at: string;
  expires_at: string;
  answered_at?: string;
}

export interface StoredCall {
  order: number;
  call: { id: string; provider_id: string; name: string; args_json: string; extra_json?: string };
  execution: StoredExecution;
  confirmation?: StoredConfirmation;
}

export interface StoredEntry {
  id: string;
  session: string;
  seq: number;
  turn: number;
  kind: EntryKind;
  at: string;
  /** user and assistant */
  text?: string;
  /** assistant */
  provider?: string;
  model?: string;
  stop?: string;
  input?: number;
  output?: number;
  cached?: number;
  reasoning?: number;
  ms?: number;
  extra_json?: string;
  /** turn_finish */
  reason?: FinishReason;
  error?: string;
  calls: StoredCall[];
}

/** Drops undefined values: a Relate parameter map can't hold them. */
export function defined<T extends object>(value: T): Params {
  return Object.fromEntries(Object.entries(value).filter(([, v]) => v !== undefined)) as Params;
}

/** Appends an entry to the session's chain inside `tx` and returns its seq. */
export async function appendEntry(
  tx: Tx,
  session: string,
  props: { id: string; kind: EntryKind; turn: number; at: string } & Record<string, unknown>,
): Promise<number> {
  const result = await runIn(tx, "append_entry", { session, props: defined(props) });
  const seq = result.rows[0]?.seq;
  if (seq === undefined) throw new LoomError("unknown_session", `no session ${session}`);
  return Number(seq);
}

export interface NewCall {
  order: number;
  call: { id: string; provider_id: string; name: string; args_json: string; extra_json?: string };
  execution: { id: string; session: string; turn: number; status: "pending" };
}

export async function addCalls(tx: Tx, entry: string, calls: NewCall[]): Promise<void> {
  if (calls.length === 0) return;
  await runIn(tx, "add_calls", {
    entry,
    calls: calls.map((c) => ({ order: c.order, call: defined(c.call), execution: c.execution })),
  });
}

export async function readSession(
  store: Store,
  id: string,
): Promise<{ session: SessionInfo; turn: number | undefined }> {
  const result = await store.run(query("session"), { session: id });
  const row = result.rows[0];
  if (!row) throw new LoomError("unknown_session", `no session ${id}`);
  const turn = row.turn;
  return {
    session: row.session as unknown as SessionInfo,
    turn: turn === null || turn === undefined ? undefined : Number(turn),
  };
}

/** The session's entries from `fromTurn` on, in order, with calls, executions and confirmations. */
export async function entriesFrom(
  store: Store,
  session: string,
  fromTurn: number,
): Promise<StoredEntry[]> {
  const result = await store.run(query("entries_from"), { session, from_turn: fromTurn });
  return result.rows.map((row) => {
    const calls = ((row.calls as StoredCall[] | null) ?? [])
      .map((c) => {
        const out: StoredCall = { order: Number(c.order), call: c.call, execution: c.execution };
        if (c.confirmation) out.confirmation = c.confirmation;
        return out;
      })
      .sort((a, b) => a.order - b.order);
    return { ...(row.entry as unknown as Omit<StoredEntry, "calls">), calls };
  });
}
