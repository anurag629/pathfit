// One error type for everything relate-kit throws. Relate gives several unrelated errors the same
// generic gqlStatus (42000: a locked store, a constraint violation, a second open), so errors
// are matched by `code` first, then by status and stage (P01, D-021).
import { RelateError } from "@relate/relate";

export type StoreErrorKind =
  | "conflict"
  | "constraint"
  | "read_only"
  | "locked"
  | "syntax"
  | "bad_params"
  | "write_in_read"
  | "timeout"
  | "shutting_down"
  | "other";

export class StoreError extends Error {
  readonly kind: StoreErrorKind;
  readonly code: string | null;
  readonly gqlStatus: string | null;
  readonly retryable: boolean;

  constructor(
    kind: StoreErrorKind,
    message: string,
    options: {
      code?: string | null;
      gqlStatus?: string | null;
      retryable?: boolean;
      cause?: unknown;
    } = {},
  ) {
    super(message, options.cause === undefined ? undefined : { cause: options.cause });
    this.name = "StoreError";
    this.kind = kind;
    this.code = options.code ?? null;
    this.gqlStatus = options.gqlStatus ?? null;
    this.retryable = options.retryable ?? false;
  }
}

export function isRelateError(error: unknown): error is RelateError {
  return error instanceof RelateError;
}

/** Maps a Relate error to a StoreError. `opening` marks errors from Database.open. */
export function toStoreError(error: unknown, opening = false): StoreError {
  if (error instanceof StoreError) return error;
  if (!isRelateError(error)) {
    const message = error instanceof Error ? error.message : String(error);
    return new StoreError("other", message, { cause: error });
  }
  const meta = { code: error.code, gqlStatus: error.gqlStatus, cause: error };
  const code = error.code ?? "";
  if (error.retryable || code === "Neo.TransientError.Transaction.Outdated") {
    return new StoreError("conflict", error.message, { ...meta, retryable: true });
  }
  if (code.startsWith("Neo.ClientError.Schema.ConstraintValidationFailed")) {
    return new StoreError("constraint", error.message, meta);
  }
  if (error.gqlStatus === "42N18") return new StoreError("read_only", error.message, meta);
  if (/\block(ed)?\b/i.test(error.message) || (opening && error.stage === "internal")) {
    // The Node binding reports a store held by another writer as a bare "internal error" on open.
    return new StoreError(
      "locked",
      `${error.message} (the store is probably open in another process)`,
      meta,
    );
  }
  if (error.stage === "compile") return new StoreError("syntax", error.message, meta);
  return new StoreError("other", error.message, meta);
}
