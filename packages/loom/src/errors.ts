// P05: the errors Loom's API throws. Store errors from relate-kit pass through unchanged.
import type { ProviderError } from "./types.ts";

export type LoomErrorKind =
  | "unknown_session"
  | "unknown_lane"
  | "busy"
  | "not_pending"
  | "payload_mismatch"
  | "bad_state"
  | "provider";

export class LoomError extends Error {
  readonly kind: LoomErrorKind;
  /** Set when kind is "provider". */
  readonly provider: ProviderError | undefined;

  constructor(kind: LoomErrorKind, message: string, provider?: ProviderError) {
    super(message);
    this.name = "LoomError";
    this.kind = kind;
    this.provider = provider;
  }
}

export function isLoomError(error: unknown, kind?: LoomErrorKind): error is LoomError {
  return error instanceof LoomError && (kind === undefined || error.kind === kind);
}
