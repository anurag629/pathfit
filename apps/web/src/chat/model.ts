// A chat as the screen draws it: the user's messages, the model's turns with their tool calls,
// and notes for errors and stops. A stored session (GET /api/sessions/:id) and the live stream's
// events build the same items, so a reload shows what the stream showed.
import type { Card, ServerEvent, SessionView } from "@pathfit/contracts";
import { streamErrorCode } from "@pathfit/contracts/errors";

export interface ChatConfirmation {
  id: string;
  /** pending, confirmed, rejected, superseded, cancelled; the screen adds expired. */
  state: string;
  payloadHash: string;
  preview: unknown;
  expiresAt: string;
}

export interface ChatCall {
  callId: string;
  /** The execution behind the call, once the stored session says so (the replay's facts). */
  executionId?: string;
  name: string;
  status: string;
  text: string | null;
  isError: boolean;
  cards: Card[];
  confirmation: ChatConfirmation | null;
}

export type ChatItem =
  | { kind: "user"; text: string }
  | { kind: "assistant"; text: string; calls: ChatCall[] }
  | { kind: "note"; tone: "error" | "info"; text: string; code?: string };

const STOPS: Record<string, string> = {
  cancelled: "Stopped before the reply finished.",
  max_steps: "Stopped after the most tool steps a turn may take.",
};

/** Cards other than the confirmation, which a call carries on its own. */
function plainCards(cards: Card[]): Card[] {
  return cards.filter((c) => c.kind !== "confirmation");
}

/** A provider's message often starts with its kind again ("auth: ..."); the code says it already. */
function withoutKind(kind: string, text: string): string {
  let out = text;
  while (out.startsWith(`${kind}: `)) out = out.slice(kind.length + 2);
  return out;
}

/** A stored turn error is "<kind>: <why>"; the kind becomes the note's code. */
export function storedError(error: string | null): { text: string; code?: string } {
  const m = /^([a-z_]+): ([\s\S]*)$/.exec(error ?? "");
  if (!m) return { text: error ?? "The turn failed." };
  const kind = m[1] as string;
  return { text: withoutKind(kind, m[2] as string), code: streamErrorCode(kind) };
}

export function fromView(view: SessionView): ChatItem[] {
  const items: ChatItem[] = [];
  for (const item of view.items) {
    if (item.kind === "user") items.push({ kind: "user", text: item.text });
    else if (item.kind === "assistant") {
      items.push({
        kind: "assistant",
        text: item.text,
        calls: item.calls.map((c) => ({
          callId: c.callId,
          executionId: c.executionId,
          name: c.name,
          status: c.status,
          text: c.resultText,
          isError: c.isError,
          cards: plainCards(c.cards),
          confirmation: c.confirmation,
        })),
      });
    } else if (item.kind === "turn_end") {
      if (item.reason === "error") {
        items.push({ kind: "note", tone: "error", ...storedError(item.error) });
      } else if (STOPS[item.reason]) {
        items.push({ kind: "note", tone: "info", text: STOPS[item.reason] as string });
      }
    }
  }
  return items;
}

function mapCall(
  items: ChatItem[],
  callId: string,
  change: (call: ChatCall) => ChatCall,
): ChatItem[] {
  for (let i = items.length - 1; i >= 0; i--) {
    const item = items[i] as ChatItem;
    if (item.kind !== "assistant" || !item.calls.some((c) => c.callId === callId)) continue;
    const next = [...items];
    next[i] = {
      ...item,
      calls: item.calls.map((c) => (c.callId === callId ? change(c) : c)),
    };
    return next;
  }
  return items;
}

/** A model response with calls whose results are in has ended; what follows is a new one. */
function responseEnded(item: ChatItem | undefined): boolean {
  return item?.kind !== "assistant" || item.calls.some((c) => c.status !== "running");
}

/** One stream event applied to the items. Events for calls the items don't hold are dropped. */
export function applyEvent(items: ChatItem[], event: ServerEvent): ChatItem[] {
  const last = items.at(-1);
  switch (event.type) {
    case "text_delta": {
      if (last?.kind === "assistant" && last.calls.length === 0) {
        return [...items.slice(0, -1), { ...last, text: last.text + event.text }];
      }
      return [...items, { kind: "assistant", text: event.text, calls: [] }];
    }
    case "tool_call": {
      const call: ChatCall = {
        callId: event.callId,
        name: event.name,
        status: "running",
        text: null,
        isError: false,
        cards: [],
        confirmation: null,
      };
      if (last?.kind === "assistant" && !responseEnded(last)) {
        return [...items.slice(0, -1), { ...last, calls: [...last.calls, call] }];
      }
      return [...items, { kind: "assistant", text: "", calls: [call] }];
    }
    case "card": {
      const card = event.card;
      if (card.kind === "confirmation") {
        return mapCall(items, event.callId, (c) => ({
          ...c,
          status: "pending",
          confirmation: {
            id: String(card.confirmationId),
            state: "pending",
            payloadHash: String(card.payloadHash),
            preview: card.preview,
            expiresAt: String(card.expiresAt),
          },
        }));
      }
      return mapCall(items, event.callId, (c) => ({ ...c, cards: [...c.cards, card] }));
    }
    case "tool_done":
      return mapCall(items, event.callId, (c) => ({
        ...c,
        status: event.status,
        text: event.text,
        isError: event.isError,
      }));
    case "error":
      return [
        ...items,
        {
          kind: "note",
          tone: "error",
          text: withoutKind(event.kind, event.message),
          code: streamErrorCode(event.kind),
        },
      ];
    default:
      return items;
  }
}

/** The answer the user gave, shown before the stream confirms it. */
export function answered(
  items: ChatItem[],
  confirmationId: string,
  state: "confirmed" | "rejected",
): ChatItem[] {
  for (const item of items) {
    if (item.kind !== "assistant") continue;
    const call = item.calls.find((c) => c.confirmation?.id === confirmationId);
    if (call) {
      return mapCall(items, call.callId, (c) => ({
        ...c,
        confirmation: c.confirmation ? { ...c.confirmation, state } : null,
      }));
    }
  }
  return items;
}

export function allCalls(items: ChatItem[]): ChatCall[] {
  return items.flatMap((i) => (i.kind === "assistant" ? i.calls : []));
}

/** The card waiting for an answer, if it hasn't expired. */
export function waitingCard(items: ChatItem[], now = Date.now()): ChatCall | undefined {
  return allCalls(items).find(
    (c) => c.confirmation?.state === "pending" && Date.parse(c.confirmation.expiresAt) > now,
  );
}

/** Changes the user confirmed that were written, counted so a panel can redraw after each. */
export function savedCount(items: ChatItem[]): number {
  return allCalls(items).filter(
    (c) => c.confirmation?.state === "confirmed" && c.status === "completed",
  ).length;
}

/** The newest card of a kind, across the chat. */
export function latestCard(items: ChatItem[], kind: string): Card | undefined {
  const calls = allCalls(items);
  for (let i = calls.length - 1; i >= 0; i--) {
    const cards = (calls[i] as ChatCall).cards;
    for (let j = cards.length - 1; j >= 0; j--) {
      if ((cards[j] as Card).kind === kind) return cards[j];
    }
  }
  return undefined;
}

/** A tool result's first line, short enough for the activity line under a turn. */
export function toolSummary(text: string | null): string | null {
  if (!text) return null;
  const line = text.split("\n")[0]?.trim() ?? "";
  return line.length > 160 ? `${line.slice(0, 157)}…` : line || null;
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

/**
 * The activity line under a turn, in the user's words. Results are written for the model, with
 * ids and every detail, so a line is made from the card the tool sent where there is one.
 */
export function toolLine(call: ChatCall): string | null {
  if (call.isError) return toolSummary(call.text);
  const card = (kind: string) => call.cards.find((c) => c.kind === kind);
  const conf = call.confirmation;
  if (conf) {
    const preview = (conf.preview ?? {}) as { changes?: unknown[]; builder?: { name?: string } };
    const n = preview.changes?.length ?? 0;
    if (conf.state === "pending") {
      return preview.builder?.name && n > 0
        ? `${plural(n, "change")} for ${preview.builder.name} to confirm.`
        : "Waiting for your confirm.";
    }
    if (conf.state !== "confirmed") return "Not saved.";
    if (call.status !== "completed") return null;
    return card("profile") ? "Saved." : firstSentence(call.text);
  }
  const brief = card("brief");
  if (brief) {
    const reqs = ((brief.brief as { requirements?: { name: string; must: boolean }[] })
      ?.requirements ?? []) as { name: string; must: boolean }[];
    const must = reqs.filter((r) => r.must).map((r) => r.name);
    return must.length > 0 ? `Brief saved. Must have: ${must.join(", ")}.` : "Brief saved.";
  }
  const results = card("results");
  if (results) return `${plural(Number(results.total ?? 0), "builder")} ranked.`;
  const jobs = card("jobs");
  if (jobs) return `${plural(Number(jobs.total ?? 0), "job")} ranked.`;
  const explained = card("explanation");
  if (explained) {
    const r = explained.result as { builder?: { name?: string }; label?: string; score?: number };
    return `${r.builder?.name ?? "The builder"}: ${r.label}, ${r.score}. Every requirement, with the work behind it.`;
  }
  if (call.name === "read_profile" && call.status === "completed") return "Read the profile.";
  return firstSentence(call.text);
}

/** A result's first sentence; a run id in it means nothing to the reader. */
function firstSentence(text: string | null): string | null {
  const first = toolSummary(text);
  return first?.split(/(?<=\.)\s/)[0]?.replace(/\b[0-9a-f]{8}-[0-9a-f-]{27}\b:?\s?/g, "") ?? null;
}
