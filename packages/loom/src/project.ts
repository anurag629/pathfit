// P05.T07: the history projection. A pure function from stored entries to provider messages, so
// what the model sees is reproducible from the graph alone.
import type { StoredEntry } from "./entries.ts";
import { LoomError } from "./errors.ts";
import { TERMINAL } from "./executions.ts";
import type { Message, ToolCall } from "./types.ts";

function parse(json: string | undefined): Record<string, unknown> | undefined {
  return json ? (JSON.parse(json) as Record<string, unknown>) : undefined;
}

/**
 * What the model reads before the result of a call whose card the user confirmed. A rejected card
 * already reads as "The user rejected this change"; without this, a live model once read a saved
 * profile's result and still asked the user to confirm the card (P13, round 1).
 */
export const CONFIRMED = "The user confirmed the card.";

/**
 * Users become user messages; each assistant entry becomes an assistant message followed by one
 * tool message per call, in call order. Opaque provider data goes back only to the provider that
 * produced it (D-033). cancel_requested and turn_finish entries add nothing.
 */
export function project(entries: StoredEntry[], providerId: string): Message[] {
  const out: Message[] = [];
  for (const entry of entries) {
    if (entry.kind === "user") {
      out.push({ role: "user", content: entry.text ?? "" });
      continue;
    }
    if (entry.kind !== "assistant") continue;
    const same = entry.provider === providerId;
    const toolCalls = entry.calls.map((c): ToolCall => {
      const extra = same ? parse(c.call.extra_json) : undefined;
      return {
        id: c.call.provider_id,
        name: c.call.name,
        argumentsJson: c.call.args_json,
        ...(extra ? { extra } : {}),
      };
    });
    const extra = same ? parse(entry.extra_json) : undefined;
    out.push({
      role: "assistant",
      content: entry.text ?? "",
      ...(toolCalls.length > 0 ? { toolCalls } : {}),
      ...(extra ? { extra } : {}),
    });
    for (const c of entry.calls) {
      const result = c.execution.result_text;
      if (!TERMINAL.has(c.execution.status) || result === undefined) {
        throw new LoomError(
          "bad_state",
          `tool call ${c.call.id} (${c.call.name}) has no result yet`,
        );
      }
      const confirmed =
        c.confirmation?.state === "confirmed" &&
        c.execution.status === "completed" &&
        !c.execution.is_error;
      out.push({
        role: "tool",
        toolCallId: c.call.provider_id,
        content: confirmed ? `${CONFIRMED} ${result}` : result,
      });
    }
  }
  return out;
}
