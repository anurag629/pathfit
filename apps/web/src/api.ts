// The UI's only way to the server: JSON over /api, typed by packages/contracts (type imports
// only, so nothing from the server's packages reaches the browser bundle). Every failure becomes
// an ApiFailure with the server's error code, so a screen can always say what went wrong (AC3).
import type { ApiError } from "@pathfit/contracts";
import { useCallback, useEffect, useState } from "react";

export class ApiFailure extends Error {
  readonly code: string;
  readonly status: number;

  constructor(code: string, message: string, status: number) {
    super(message);
    this.code = code;
    this.status = status;
  }
}

export async function api<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers: Record<string, string> = { accept: "application/json" };
  if (init.body !== undefined) headers["content-type"] = "application/json";
  let res: Response;
  try {
    res = await fetch(path, {
      ...init,
      headers: { ...headers, ...(init.headers as Record<string, string>) },
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === "AbortError") throw error;
    throw new ApiFailure("network", "Can't reach the server.", 0);
  }
  const text = await res.text();
  let body: unknown = null;
  try {
    body = text ? JSON.parse(text) : null;
  } catch {
    body = null;
  }
  if (!res.ok) {
    const err = body as Partial<ApiError> | null;
    throw new ApiFailure(
      err?.error ?? "internal",
      err?.message ?? `The server answered ${res.status}.`,
      res.status,
    );
  }
  return body as T;
}

export type Loaded<T> =
  | { state: "loading" }
  | { state: "error"; error: ApiFailure }
  | { state: "ready"; data: T };

/**
 * Loads `path` (null waits) and reloads when it or `body` changes. With a body it POSTs it as
 * JSON, for searches whose brief is too rich for a query string.
 */
export function useApi<T>(path: string | null, body?: unknown): Loaded<T> & { reload: () => void } {
  const [loaded, setLoaded] = useState<Loaded<T>>({ state: "loading" });
  const [nonce, setNonce] = useState(0);
  const reload = useCallback(() => setNonce((n) => n + 1), []);
  const payload = body === undefined ? undefined : JSON.stringify(body);
  useEffect(() => {
    if (path === null) return;
    const abort = new AbortController();
    setLoaded({ state: "loading" });
    // A reload skips the HTTP cache, so it always shows what the graph holds now.
    const init: RequestInit = { signal: abort.signal, cache: nonce > 0 ? "no-store" : "default" };
    if (payload !== undefined) {
      init.method = "POST";
      init.body = payload;
    }
    api<T>(path, init).then(
      (data) => setLoaded({ state: "ready", data }),
      (error: unknown) => {
        if (abort.signal.aborted) return;
        setLoaded({
          state: "error",
          error: error instanceof ApiFailure ? error : new ApiFailure("internal", String(error), 0),
        });
      },
    );
    return () => abort.abort();
  }, [path, payload, nonce]);
  return { ...loaded, reload };
}
