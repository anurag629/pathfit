// P05.T10, AC2: from any fact a tool wrote back to the user message that caused it. A fact's
// `src` is "exec:<execution id>" (D-029); the query walks execution, tool call, assistant entry,
// and NEXT edges back to the turn's user entry.
import type { Store } from "@pathfit/relate-kit";
import { query } from "./entries.ts";

export interface Provenance {
  session: string;
  turn: number;
  user_entry: string;
  user_text: string;
  assistant_entry: string;
  tool: string;
  args_json: string;
  status: string;
}

export function srcFor(executionId: string): string {
  return `exec:${executionId}`;
}

/** The chat turn behind a `src` value, or undefined for seed data and unknown executions. */
export async function provenanceOf(store: Store, src: string): Promise<Provenance | undefined> {
  if (!src.startsWith("exec:")) return undefined;
  const result = await store.run(query("provenance"), { execution: src.slice("exec:".length) });
  const row = result.rows[0];
  return row ? ({ ...row, turn: Number(row.turn) } as unknown as Provenance) : undefined;
}
