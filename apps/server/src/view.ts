// A session as the UI reloads it, built from Loom's stored entries: turns, model responses, tool
// calls with their results and cards, and each confirmation's state. The replay viewer reads a
// recorded store the same way.
import type { SessionSummary, SessionView, ViewItem } from "@pathfit/contracts";
import { cardsOf, entriesFrom, type Loom, readSession, type SessionStatus } from "@pathfit/loom";
import type { Store } from "@pathfit/relate-kit";

const parse = (json: string | undefined): unknown => {
  if (json === undefined) return null;
  try {
    return JSON.parse(json);
  } catch {
    return json;
  }
};

export function summary(raw: Record<string, unknown>): SessionSummary {
  return {
    id: String(raw.id),
    lane: String(raw.lane),
    subject: raw.subject === undefined || raw.subject === null ? null : String(raw.subject),
    title: raw.title === undefined || raw.title === null ? null : String(raw.title),
    created_at: String(raw.created_at),
  };
}

export async function sessionView(store: Store, id: string, loom?: Loom): Promise<SessionView> {
  const { session } = await readSession(store, id);
  const entries = await entriesFrom(store, id, 1);
  const status: SessionStatus = loom ? await loom.status(id) : "idle";
  const items: ViewItem[] = entries.map((e): ViewItem => {
    switch (e.kind) {
      case "user":
        return { kind: "user", turn: e.turn, at: e.at, text: e.text ?? "" };
      case "assistant":
        return {
          kind: "assistant",
          turn: e.turn,
          at: e.at,
          text: e.text ?? "",
          provider: e.provider ?? null,
          model: e.model ?? null,
          usage: { input: Number(e.input ?? 0), output: Number(e.output ?? 0) },
          calls: e.calls.map((c) => ({
            callId: c.call.id,
            executionId: c.execution.id,
            name: c.call.name,
            args: parse(c.call.args_json),
            status: c.execution.status,
            resultText: c.execution.result_text ?? null,
            isError: c.execution.is_error ?? false,
            cards: cardsOf(c.execution),
            confirmation: c.confirmation
              ? {
                  id: c.confirmation.id,
                  state: c.confirmation.state,
                  payloadHash: c.confirmation.payload_hash,
                  preview: parse(c.confirmation.preview_json),
                  expiresAt: c.confirmation.expires_at,
                }
              : null,
          })),
        };
      case "cancel_requested":
        return { kind: "cancel", turn: e.turn, at: e.at };
      default:
        return {
          kind: "turn_end",
          turn: e.turn,
          at: e.at,
          reason: e.reason ?? "end",
          error: e.error ?? null,
        };
    }
  });
  return { session: summary(session as unknown as Record<string, unknown>), status, items };
}

export async function listSessions(store: Store, subject?: string): Promise<SessionSummary[]> {
  const rows = await store.read(
    `MATCH (s:Session) WHERE $subject IS NULL OR s.subject = $subject
     RETURN properties(s) AS s ORDER BY s.created_at DESC LIMIT 100`,
    { subject: subject ?? null },
  );
  return rows.rows.map((r) => summary(r.s as Record<string, unknown>));
}
