// P12.T09: a chat that opens with its first message already written: "Search with this job" on the
// hiring start, a pasted job description, or "Ask about this job" on a post. The message waits
// here (and in sessionStorage, so a reload keeps it) until the new chat takes it, once.
import type { LaneId } from "@pathfit/contracts";

const pending = new Map<string, string>();
const STORE = "pathfit:first:";

/** A new chat's own key: its lane, who it acts as, and the job it starts from. */
export function draftKeyOf(lane: LaneId, subject: string, job?: string | null): string {
  return `new:${lane}:${subject}${job ? `:${job}` : ""}`;
}

export function newChatHref(lane: LaneId, subject: string, job?: string | null): string {
  const params = new URLSearchParams({ lane });
  if (subject) params.set("as", subject);
  if (job) params.set("job", job);
  return `/chat/new?${params.toString()}`;
}

/** Leaves the first message for the chat at `newChatHref(lane, subject, job)`. */
export function leaveFirst(
  lane: LaneId,
  subject: string,
  job: string | null | undefined,
  message: string,
): void {
  const key = draftKeyOf(lane, subject, job);
  pending.set(key, message);
  try {
    sessionStorage.setItem(STORE + key, message);
  } catch {
    // A private window can refuse storage; the in-memory copy still covers the same page.
  }
}

/** The first message left for this chat, if any. It is handed out once. */
export function takeFirst(key: string): string | null {
  let message = pending.get(key) ?? null;
  pending.delete(key);
  try {
    message ??= sessionStorage.getItem(STORE + key);
    sessionStorage.removeItem(STORE + key);
  } catch {
    // As above.
  }
  return message;
}
