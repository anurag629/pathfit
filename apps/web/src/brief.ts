// A typed brief as the URL carries it to the results page. The hiring chat's results card links to
// its full ranking this way, and the results page reads it back (D-059: no search form).
import type { BriefInput } from "@pathfit/contracts";

/** The results page for a brief; `session` is the chat it came from, for "Back to the chat". */
export function briefHref(input: BriefInput, session?: string | null): string {
  const params = new URLSearchParams({ brief: JSON.stringify(input) });
  if (session) params.set("session", session);
  return `/results?${params.toString()}`;
}

/** A brief from the URL, or undefined when there isn't a readable one. */
export function parseBrief(raw: string | null): BriefInput | undefined {
  if (!raw) return undefined;
  try {
    const value = JSON.parse(raw) as BriefInput;
    return value && Array.isArray(value.requirements) ? value : undefined;
  } catch {
    return undefined;
  }
}
