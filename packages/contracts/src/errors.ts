// Every error code the API can send (P08.AC3), shared by the server, which types its errors with
// them, and the UI, which has a message for each. Plain values with no imports, so the browser
// bundle can take them without anything from the server's packages.

/** The server's own codes. */
export const SERVER_ERROR_CODES = [
  "bad_request",
  "bad_node",
  "not_found",
  "no_key",
  "no_chat",
  "no_recording",
  "internal",
] as const;

/** Loom's error kinds, sent as they are. */
export const LOOM_ERROR_CODES = [
  "unknown_session",
  "unknown_lane",
  "busy",
  "not_pending",
  "payload_mismatch",
  "bad_state",
  "provider",
] as const;

/** relate-kit's store error kinds, sent as `store_<kind>`. */
export const STORE_ERROR_CODES = [
  "store_conflict",
  "store_constraint",
  "store_read_only",
  "store_locked",
  "store_syntax",
  "store_bad_params",
  "store_write_in_read",
  "store_timeout",
  "store_shutting_down",
  "store_other",
] as const;

export const API_ERROR_CODES = [
  ...SERVER_ERROR_CODES,
  ...LOOM_ERROR_CODES,
  ...STORE_ERROR_CODES,
] as const;

export type ApiErrorCode = (typeof API_ERROR_CODES)[number];

/**
 * The kinds a chat stream's `error` event carries when the model step fails: the provider's
 * error kinds, and `timeout` when the model didn't answer in time. The UI shows them as
 * `provider_<kind>`, since `network` there means the server couldn't reach the provider.
 */
export const STREAM_ERROR_KINDS = [
  "auth",
  "rate_limit",
  "bad_request",
  "server",
  "network",
  "aborted",
  "timeout",
] as const;

export type StreamErrorKind = (typeof STREAM_ERROR_KINDS)[number];

/** The code the UI shows for a stream error kind; anything else is already an API code. */
export function streamErrorCode(kind: string): string {
  return (STREAM_ERROR_KINDS as readonly string[]).includes(kind) ? `provider_${kind}` : kind;
}
