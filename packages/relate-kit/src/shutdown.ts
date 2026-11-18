// P03.T08: orderly exit on SIGTERM and SIGINT (docker stop, Ctrl-C). Closers run in order (the
// HTTP server first, the store last), each within what's left of the time budget. Relate has no
// close(), so exiting the process is what releases the store's lock (P01: within 50 ms).
import { defaultLogger, type Logger } from "./log.ts";

export interface Closer {
  name: string;
  close(): Promise<unknown> | unknown;
}

export interface ShutdownOptions {
  timeoutMs?: number;
  log?: Logger;
  signals?: NodeJS.Signals[];
  exit?: (code: number) => void;
}

/** Installs the handlers and returns a function that removes them. */
export function installShutdown(closers: Closer[], options: ShutdownOptions = {}): () => void {
  const log = options.log ?? defaultLogger;
  const timeoutMs = options.timeoutMs ?? 8000;
  const signals = options.signals ?? ["SIGTERM", "SIGINT"];
  const exit = options.exit ?? ((code: number) => process.exit(code));
  let shuttingDown = false;

  const onSignal = async (signal: NodeJS.Signals) => {
    if (shuttingDown) {
      log.warn("second signal, exiting now", { signal });
      exit(1);
      return;
    }
    shuttingDown = true;
    log.info("shutting down", { signal });
    const deadline = Date.now() + timeoutMs;
    let code = 0;
    for (const closer of closers) {
      const left = Math.max(0, deadline - Date.now());
      let timer: NodeJS.Timeout | undefined;
      try {
        await Promise.race([
          Promise.resolve(closer.close()),
          new Promise((_, reject) => {
            timer = setTimeout(() => reject(new Error(`timed out after ${left} ms`)), left);
          }),
        ]);
      } catch (error) {
        code = 1;
        log.warn(`closing ${closer.name} failed`, { error: (error as Error).message });
      } finally {
        clearTimeout(timer);
      }
    }
    exit(code);
  };

  for (const signal of signals) process.on(signal, onSignal);
  return () => {
    for (const signal of signals) process.off(signal, onSignal);
  };
}
