// P06.AC4: an API key never leaves the process. Provider error text can quote the key, whole or
// masked ("sk-proj-****abcd"), so it is scrubbed before it becomes a LoomError, and from there an
// Entry.error in the graph or an `error` event. The server's logger uses the same function.

/** Key shapes the providers use: OpenAI and OpenRouter (`sk-…`, also masked), Gemini (`AIza…`). */
const KEY_PATTERNS = [/sk-[A-Za-z0-9_*-]{8,}/g, /AIza[0-9A-Za-z_-]{20,}/g];

export const REDACTED = "[redacted]";

/** `text` with every given secret (6 characters or more) and every key-shaped string removed. */
export function redact(text: string, secrets: readonly (string | undefined)[] = []): string {
  let out = text;
  for (const secret of secrets) {
    if (secret && secret.length >= 6) out = out.split(secret).join(REDACTED);
  }
  for (const pattern of KEY_PATTERNS) out = out.replace(pattern, REDACTED);
  return out;
}
