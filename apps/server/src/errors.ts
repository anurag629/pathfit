// Errors as JSON. Every message is redacted, so a provider error that quoted a key can't leak
// through a response either (P06.AC4).
import type { ApiError } from "@pathfit/contracts";
import type { ApiErrorCode } from "@pathfit/contracts/errors";
import { isLoomError, type LoomErrorKind } from "@pathfit/loom";
import { redact } from "@pathfit/loom-openai";
import { StoreError, type StoreErrorKind } from "@pathfit/relate-kit";
import { ZodError, z } from "zod";

export type HttpStatus = 400 | 404 | 409 | 500 | 502 | 503;

// Every code this file can send is in contracts' list, so the UI has a message for it (P08.AC3).
// A Loom or store kind missing from the list fails to compile here.
type Listed<T extends ApiErrorCode> = T;
export type LoomCodes = Listed<LoomErrorKind>;
export type StoreCodes = Listed<`store_${StoreErrorKind}`>;

export class HttpError extends Error {
  readonly status: HttpStatus;
  readonly code: ApiErrorCode;
  readonly details: unknown;

  constructor(status: HttpStatus, code: ApiErrorCode, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const LOOM_STATUS: Record<LoomErrorKind, HttpStatus> = {
  unknown_session: 404,
  unknown_lane: 400,
  busy: 409,
  not_pending: 409,
  payload_mismatch: 400,
  bad_state: 409,
  provider: 502,
};

export function toApiError(
  error: unknown,
  secrets: string[],
): { status: HttpStatus; body: ApiError } {
  const clean = (text: string) => redact(text, secrets);
  if (error instanceof HttpError) {
    return {
      status: error.status,
      body: {
        error: error.code,
        message: clean(error.message),
        ...(error.details !== undefined ? { details: error.details } : {}),
      },
    };
  }
  if (error instanceof ZodError) {
    return {
      status: 400,
      body: { error: "bad_request", message: clean(z.prettifyError(error)), details: error.issues },
    };
  }
  if (error instanceof SyntaxError) {
    return { status: 400, body: { error: "bad_request", message: "The body isn't valid JSON." } };
  }
  if (isLoomError(error)) {
    return {
      status: LOOM_STATUS[error.kind] ?? 500,
      body: { error: error.kind, message: clean(error.message) },
    };
  }
  if (error instanceof StoreError) {
    const status = error.kind === "bad_params" ? 400 : error.kind === "shutting_down" ? 503 : 500;
    return { status, body: { error: `store_${error.kind}`, message: clean(error.message) } };
  }
  const message = error instanceof Error ? error.message : String(error);
  return { status: 500, body: { error: "internal", message: clean(message) } };
}
