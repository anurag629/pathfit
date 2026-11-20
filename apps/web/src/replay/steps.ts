// P08.T09: a recorded session as steps. The user's message, the model's reply, each tool call, and
// the card a call sent (where the user confirmed or rejected) are each a step; the conversation at
// step n is the chat as it stood then, drawn with the chat's own components.
import type { ChatCall, ChatItem } from "../chat/model.ts";
import { toolLine } from "../chat/model.ts";

export type StepKind = "user" | "reply" | "tool" | "card" | "note";

export interface ReplayStep {
  kind: StepKind;
  /** The chat item the step belongs to. */
  item: number;
  /** The call within that item, for tool and card steps. */
  call?: number;
}

/** Cards the chat draws on their own; a brief or a saved profile shows elsewhere. */
const DRAWN = new Set(["results", "jobs", "explanation", "job_posted"]);

export function hasCard(call: ChatCall): boolean {
  return call.confirmation !== null || call.cards.some((c) => DRAWN.has(c.kind));
}

export function stepsOf(items: ChatItem[]): ReplayStep[] {
  const steps: ReplayStep[] = [];
  items.forEach((item, i) => {
    if (item.kind !== "assistant") {
      steps.push({ kind: item.kind, item: i });
      return;
    }
    // A model writes its words before the calls it makes in the same response.
    if (item.text && item.calls.length) steps.push({ kind: "reply", item: i });
    item.calls.forEach((call, j) => {
      steps.push({ kind: "tool", item: i, call: j });
      if (hasCard(call)) steps.push({ kind: "card", item: i, call: j });
    });
    if (item.text && !item.calls.length) steps.push({ kind: "reply", item: i });
  });
  return steps;
}

/** A call before its card: made, still running, with nothing to show yet. */
function unanswered(call: ChatCall): ChatCall {
  return { ...call, status: "running", text: null, cards: [], confirmation: null };
}

/** The chat as it stood after step `at` (0-based). */
export function itemsAt(items: ChatItem[], steps: ReplayStep[], at: number): ChatItem[] {
  const shown = steps.slice(0, at + 1);
  const order: number[] = [];
  for (const s of shown) if (!order.includes(s.item)) order.push(s.item);
  return order.map((i) => {
    const item = items[i] as ChatItem;
    if (item.kind !== "assistant") return item;
    const mine = shown.filter((s) => s.item === i);
    const calls = item.calls.flatMap((call, j) => {
      if (!mine.some((s) => s.kind === "tool" && s.call === j)) return [];
      const waiting = hasCard(call) && !mine.some((s) => s.kind === "card" && s.call === j);
      return [waiting ? unanswered(call) : call];
    });
    return { ...item, text: mine.some((s) => s.kind === "reply") ? item.text : "", calls };
  });
}

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

const VERDICT: Record<string, string> = {
  confirmed: "Confirmed",
  rejected: "Rejected",
  superseded: "Replaced by a newer card",
  cancelled: "Cancelled",
  pending: "Never answered",
};

interface Preview {
  changes?: string[];
  claims?: { before: unknown }[];
}

/** One line for a step in the list: what was said, called, or decided. */
export function stepLine(step: ReplayStep, items: ChatItem[]): string {
  const item = items[step.item] as ChatItem;
  if (item.kind === "user" || item.kind === "note") return item.text;
  if (step.kind === "reply") return item.kind === "assistant" ? item.text : "";
  const call = item.kind === "assistant" ? item.calls[step.call ?? 0] : undefined;
  if (!call) return "";
  if (step.kind === "tool") return call.name;
  const conf = call.confirmation;
  if (conf) {
    const preview = (conf.preview ?? {}) as Preview;
    const fresh = (preview.claims ?? []).filter((c) => c.before === null).length;
    const parts = [plural(preview.changes?.length ?? 0, "change")];
    if (fresh) parts.push(plural(fresh, "new skill"));
    return `${VERDICT[conf.state] ?? conf.state}: ${parts.join(", ")}`;
  }
  return toolLine(call) ?? call.name;
}

/** The step a fact's execution leads to: its card, or the call when it sent none. */
export function stepOfExecution(
  items: ChatItem[],
  steps: ReplayStep[],
  execution: string,
): number | undefined {
  let found: number | undefined;
  steps.forEach((s, n) => {
    if (s.call === undefined) return;
    const item = items[s.item];
    const call = item?.kind === "assistant" ? item.calls[s.call] : undefined;
    if (call?.executionId === execution && (found === undefined || s.kind === "card")) found = n;
  });
  return found;
}

/** The execution whose facts a step shows: a card step's call, or a call that sends no card. */
export function executionOf(step: ReplayStep, items: ChatItem[]): ChatCall | undefined {
  if (step.call === undefined) return undefined;
  const item = items[step.item];
  const call = item?.kind === "assistant" ? item.calls[step.call] : undefined;
  if (!call) return undefined;
  if (step.kind === "card") return call;
  return step.kind === "tool" && !hasCard(call) ? call : undefined;
}
