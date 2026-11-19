// P05.T05: confirmations. A confirm tool's normalized payload is stored with its SHA-256, and the
// user's answer must carry the same hash. Apply then uses the stored payload, never data the model
// sends again, so what's written is exactly what the user saw.
import { createHash } from "node:crypto";

export type ConfirmationState =
  | "pending"
  | "confirmed"
  | "rejected"
  | "expired"
  | "superseded"
  | "cancelled";

export const CONFIRMATION_TTL_MS = 30 * 60 * 1000;

/** JSON with object keys sorted at every level, so equal payloads always hash the same. */
export function canonicalJson(value: unknown): string {
  return JSON.stringify(sortKeys(value));
}

function sortKeys(value: unknown): unknown {
  if (Array.isArray(value)) return value.map(sortKeys);
  if (value && typeof value === "object") {
    return Object.fromEntries(
      Object.keys(value)
        .sort()
        .map((k) => [k, sortKeys((value as Record<string, unknown>)[k])])
        .filter(([, v]) => v !== undefined),
    );
  }
  return value;
}

export function payloadHash(payload: unknown): string {
  return createHash("sha256").update(canonicalJson(payload)).digest("hex");
}
