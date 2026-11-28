// P03.T02: the single write path. Jobs run one at a time, each in its own transaction on the
// queue's one connection, which is replaced only when it can't be trusted (Q-031: Relate keeps a
// thread for every connection, so a connection per write leaked one). Relate reports write-write conflicts at commit with `retryable: true` (P01), so a
// retryable failure is rolled back and the whole job runs again after a short, jittered wait.
import type { Connection, ParamValue, Result } from "@relate/relate";
import { isRelateError, StoreError, toStoreError } from "./errors.ts";
import { defaultLogger, type Logger } from "./log.ts";
import { poisons } from "./pool.ts";

/**
 * After a failed commit there's no transaction left, so a refused rollback is expected and the
 * connection is fine. Any other refused rollback means a statement is still running on it.
 */
function committedOrNone(error: unknown): boolean {
  return error instanceof StoreError && error.kind === "conflict";
}

export type Params = { [name: string]: ParamValue };

/** What a write job gets: run statements inside the job's transaction. */
export interface Tx {
  run(cypher: string, params?: Params): Promise<Result>;
}

export interface QueueOptions {
  /** Attempts per job, including the first. */
  maxAttempts?: number;
  /** First retry delay; doubles each attempt, with jitter. */
  baseDelayMs?: number;
  /** A job still running after this is rolled back and fails with kind "timeout". */
  timeoutMs?: number;
  log?: Logger;
}

export interface QueueStats {
  committed: number;
  retried: number;
  failed: number;
  depth: number;
  maxDepth: number;
  lastMs: number | null;
}

const sleep = (ms: number) => new Promise<void>((resolve) => setTimeout(resolve, ms));

export class WriteQueue {
  private tail: Promise<unknown> = Promise.resolve();
  private closed = false;
  private readonly maxAttempts: number;
  private readonly baseDelayMs: number;
  private readonly timeoutMs: number;
  private readonly log: Logger;
  readonly stats: QueueStats = {
    committed: 0,
    retried: 0,
    failed: 0,
    depth: 0,
    maxDepth: 0,
    lastMs: null,
  };

  private readonly connect: () => Connection;
  private conn: Connection | undefined;
  /** Connections this queue has opened: one, unless one had to be replaced (Q-031). */
  connectionsOpened = 0;

  constructor(connect: () => Connection, options: QueueOptions = {}) {
    this.connect = connect;
    this.maxAttempts = options.maxAttempts ?? 5;
    this.baseDelayMs = options.baseDelayMs ?? 5;
    this.timeoutMs = options.timeoutMs ?? 30_000;
    this.log = options.log ?? defaultLogger;
  }

  /**
   * Queues a write. `job` may run more than once (on a retryable conflict), so it must not have
   * side effects outside the store. Errors from Relate come back as StoreError; anything else
   * the job throws comes back unchanged, and the transaction is rolled back either way.
   */
  enqueue<T>(job: (tx: Tx) => Promise<T>): Promise<T> {
    if (this.closed) {
      return Promise.reject(new StoreError("shutting_down", "the store is closing; no new writes"));
    }
    this.stats.depth++;
    this.stats.maxDepth = Math.max(this.stats.maxDepth, this.stats.depth);
    const result = this.tail.then(() => this.execute(job));
    this.tail = result.catch(() => undefined);
    return result.finally(() => {
      this.stats.depth--;
    });
  }

  /** Stops new writes and waits for queued ones. Returns false if the budget ran out first. */
  async drain(timeoutMs: number): Promise<boolean> {
    this.closed = true;
    let timer: NodeJS.Timeout | undefined;
    const timedOut = new Promise<false>((resolve) => {
      timer = setTimeout(() => resolve(false), timeoutMs);
    });
    const drained = await Promise.race([this.tail.then(() => true as const), timedOut]);
    clearTimeout(timer);
    return drained;
  }

  get isClosed(): boolean {
    return this.closed;
  }

  private async execute<T>(job: (tx: Tx) => Promise<T>): Promise<T> {
    const started = performance.now();
    for (let attempt = 1; ; attempt++) {
      if (!this.conn) {
        this.conn = this.connect();
        this.connectionsOpened++;
      }
      const conn = this.conn;
      let active = true;
      const tx: Tx = {
        run: async (cypher, params) => {
          if (!active) throw new StoreError("timeout", "this write's transaction already ended");
          try {
            return await conn.queryAsync(cypher, params ?? {});
          } catch (error) {
            throw isRelateError(error) ? toStoreError(error) : error;
          }
        },
      };
      conn.begin();
      let timer: NodeJS.Timeout | undefined;
      try {
        const timeout = new Promise<never>((_, reject) => {
          timer = setTimeout(
            () => reject(new StoreError("timeout", `write took longer than ${this.timeoutMs} ms`)),
            this.timeoutMs,
          );
        });
        const value = await Promise.race([job(tx), timeout]);
        active = false;
        try {
          conn.commit();
        } catch (error) {
          throw toStoreError(error);
        }
        this.stats.committed++;
        this.stats.lastMs = Math.round(performance.now() - started);
        return value;
      } catch (error) {
        active = false;
        try {
          conn.rollback();
        } catch {
          // Nothing to roll back after a failed commit, or a timed-out statement is still running
          // on the connection. Either way the next job gets a new one.
          if (!committedOrNone(error)) this.conn = undefined;
        }
        if (poisons(error)) this.conn = undefined;
        const mapped = isRelateError(error) ? toStoreError(error) : error;
        if (mapped instanceof StoreError && mapped.retryable && attempt < this.maxAttempts) {
          this.stats.retried++;
          const delay = this.baseDelayMs * 2 ** (attempt - 1) * (0.5 + Math.random());
          this.log.info("write conflict, retrying", { attempt, delayMs: Math.round(delay) });
          await sleep(delay);
          continue;
        }
        this.stats.failed++;
        throw mapped;
      } finally {
        clearTimeout(timer);
      }
    }
  }
}
