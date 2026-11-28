// P03.T01: a Store wraps one Relate Database. Relate refuses a second writable Database for the
// same store in one process (P01), so openStore() keeps a registry and hands back the same Store.
import { existsSync } from "node:fs";
import { resolve } from "node:path";
import { Database, type Result } from "@relate/relate";
import { StoreError, toStoreError } from "./errors.ts";
import { defaultLogger, type Logger } from "./log.ts";
import { ConnectionPool, poisons } from "./pool.ts";
import { checkParams, type NamedQuery } from "./queries.ts";
import { type Params, type QueueOptions, type QueueStats, type Tx, WriteQueue } from "./queue.ts";
import { recordQuery } from "./trace.ts";

/** Reads that run at once on one Store; more wait for a connection (Q-031). */
export const READERS = 8;

export interface StoreOptions {
  readOnly?: boolean;
  log?: Logger;
  queue?: QueueOptions;
}

export class Store {
  readonly path: string;
  readonly readOnly: boolean;
  readonly openedAt = Date.now();
  readonly log: Logger;
  private readonly db: Database;
  private readonly queue: WriteQueue | undefined;
  private readonly readers: ConnectionPool;
  private closing: Promise<boolean> | undefined;

  constructor(path: string, db: Database, readOnly: boolean, log: Logger, queue?: QueueOptions) {
    this.path = path;
    this.db = db;
    this.readOnly = readOnly;
    this.log = log;
    this.readers = new ConnectionPool(() => db.connect(), READERS);
    this.queue = readOnly
      ? undefined
      : new WriteQueue(() => db.connect(), { ...queue, log: queue?.log ?? log });
  }

  /**
   * A read on a pooled connection, not the write queue's, with queryAsync, so it never blocks
   * the event loop and never waits behind a write. Up to READERS run at once; connections are
   * reused because Relate keeps a thread for every one it opens (Q-031).
   */
  async read(cypher: string, params: Params = {}): Promise<Result> {
    // Inside a transaction that's always rolled back, so a write statement sent here by mistake
    // can't commit around the queue. Relate reports what a statement did in `queryType`.
    const conn = await this.readers.acquire();
    let reusable = true;
    let result: Result;
    try {
      conn.begin();
      result = await conn.queryAsync(cypher, params);
    } catch (error) {
      if (poisons(error)) reusable = false;
      throw toStoreError(error);
    } finally {
      try {
        conn.rollback();
      } catch {
        reusable = false;
      }
      if (reusable) this.readers.release(conn);
      else this.readers.discard();
    }
    if (result.queryType === "w" || result.queryType === "rw") {
      throw new StoreError("write_in_read", "read() got a statement that writes; use write()");
    }
    return result;
  }

  /**
   * A write in its own transaction, queued behind every other write. The job can run more than
   * once when Relate reports a retryable conflict, so it must not have side effects outside the
   * store (no HTTP calls, no events) inside it.
   */
  write<T>(job: (tx: Tx) => Promise<T>): Promise<T> {
    if (!this.queue) {
      return Promise.reject(new StoreError("read_only", `${this.path} is open read-only`));
    }
    return this.queue.enqueue(job);
  }

  /** Runs a named query after checking its parameters; write queries go through the queue. */
  run(query: NamedQuery, params: Params = {}): Promise<Result> {
    try {
      checkParams(query, params);
    } catch (error) {
      return Promise.reject(error);
    }
    const started = performance.now();
    const pending =
      query.mode === "write"
        ? this.write((tx) => tx.run(query.text, params))
        : this.read(query.text, params);
    return pending.then((result) => {
      recordQuery({
        name: query.name,
        rows: result.rows.length,
        ms: Math.round((performance.now() - started) * 10) / 10,
      });
      return result;
    });
  }

  get queueStats(): QueueStats | undefined {
    return this.queue ? { ...this.queue.stats } : undefined;
  }

  /** Relate connections this Store has opened: the readers', and the write queue's (Q-031). */
  get connections(): { readers: ConnectionPool["stats"]; writer: number } {
    return { readers: this.readers.stats, writer: this.queue?.connectionsOpened ?? 0 };
  }

  /**
   * Refuses new writes, waits for queued ones (up to `timeoutMs`), then checkpoints so the
   * store on disk is complete without its WAL. Relate has no close(): the lock is released when
   * the process exits (P01), which is the caller's next step.
   */
  close(timeoutMs = 5000): Promise<boolean> {
    this.closing ??= (async () => {
      if (!this.queue) return true;
      const drained = await this.queue.drain(timeoutMs);
      if (!drained) this.log.warn("writes still queued at shutdown", { ...this.queue.stats });
      const started = performance.now();
      this.db.checkpoint();
      this.log.info("store checkpointed", { ms: Math.round(performance.now() - started) });
      return drained;
    })();
    return this.closing;
  }

  /** A read-only view sharing this store's Database. */
  asReadOnly(): Store {
    return new Store(this.path, this.db, true, this.log);
  }
}

const registry = new Map<string, Store>();

/** Opens a store, or returns the one this process already has open for that path. */
export function openStore(path: string, options: StoreOptions = {}): Store {
  const key = resolve(path);
  const readOnly = options.readOnly ?? false;
  const existing = registry.get(key);
  if (existing) {
    if (existing.readOnly && !readOnly) {
      throw new StoreError("locked", `${key} is already open read-only in this process`);
    }
    return readOnly && !existing.readOnly ? existing.asReadOnly() : existing;
  }
  if (readOnly && !existsSync(key)) {
    throw new StoreError("other", `no store at ${key}`);
  }
  let db: Database;
  try {
    db = Database.open(key, { readOnly });
  } catch (error) {
    throw toStoreError(error, true);
  }
  const store = new Store(key, db, readOnly, options.log ?? defaultLogger, options.queue);
  registry.set(key, store);
  return store;
}
