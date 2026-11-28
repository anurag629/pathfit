// Q-031: Relate 1.1.0 keeps a native thread for every connection it hands out, and a Connection
// has no close(), so the thread lives as long as the process. A connection per read leaked one
// thread a read: Docker's health check alone (three reads every 5 s) left 95,000 threads and
// 9.7 GB in the QA container after three days. Connections are reused instead, a few at most.
import type { Connection } from "@relate/relate";
import { isRelateError } from "./errors.ts";

/** Whether an error leaves a connection that can't be trusted: Relate says "open a new one". */
export function poisons(error: unknown): boolean {
  const cause = (error as { cause?: unknown } | undefined)?.cause ?? error;
  return isRelateError(cause) && cause.stage === "internal";
}

export class ConnectionPool {
  private readonly idle: Connection[] = [];
  private readonly waiting: ((conn: Connection) => void)[] = [];
  private opened = 0;
  private dropped = 0;
  private readonly open: () => Connection;
  readonly max: number;

  constructor(open: () => Connection, max: number) {
    this.open = open;
    this.max = max;
  }

  /** An idle connection, a new one while fewer than `max` exist, or the next one released. */
  acquire(): Promise<Connection> {
    const idle = this.idle.pop();
    if (idle) return Promise.resolve(idle);
    if (this.opened - this.dropped < this.max) {
      this.opened++;
      return Promise.resolve(this.open());
    }
    return new Promise((resolve) => this.waiting.push(resolve));
  }

  release(conn: Connection): void {
    const next = this.waiting.shift();
    if (next) next(conn);
    else this.idle.push(conn);
  }

  /**
   * Gives up on a connection that can't be reused (an internal error, or a rollback refused
   * because a query is still running on it). Its thread stays, but this is rare.
   */
  discard(): void {
    this.dropped++;
    const next = this.waiting.shift();
    if (next) {
      this.opened++;
      next(this.open());
    }
  }

  /** Connections opened over the pool's life, so a test can tell reuse from a leak. */
  get stats(): { opened: number; live: number; idle: number } {
    return { opened: this.opened, live: this.opened - this.dropped, idle: this.idle.length };
  }
}
