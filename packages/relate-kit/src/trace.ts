// P08: which named queries a request ran, with their row counts and times, so the UI can show
// the Cypher behind a view (its "query fold"). Store.run records into the trace of the async
// context it runs in; outside traced() nothing is recorded and nothing is kept.
import { AsyncLocalStorage } from "node:async_hooks";

export interface QueryTrace {
  /** The named query's file name, such as "reach". */
  name: string;
  rows: number;
  /** Wall time from the call to the rows, to a tenth of a millisecond. */
  ms: number;
}

const current = new AsyncLocalStorage<QueryTrace[]>();

/** Runs `fn` and returns its value with every named query it ran, in the order they finished. */
export async function traced<T>(
  fn: () => Promise<T>,
): Promise<{ value: T; queries: QueryTrace[] }> {
  const queries: QueryTrace[] = [];
  const value = await current.run(queries, fn);
  return { value, queries };
}

export function recordQuery(trace: QueryTrace): void {
  current.getStore()?.push(trace);
}
