// The server's log: one JSON line per event on stdout. Every line passes through the same
// redaction as provider errors, with every key the server has seen (P06.AC4). Request bodies and
// chat text are never logged.

import { redact } from "@pathfit/loom-openai";
import type { Logger } from "@pathfit/relate-kit";

export interface AppLog extends Logger {
  error(message: string, data?: Record<string, unknown>): void;
}

export interface LogOptions {
  secrets: () => string[];
  write?: (line: string) => void;
  /** Drop info lines (tests). */
  quiet?: boolean;
}

export function createLog(options: LogOptions): AppLog {
  const write = options.write ?? ((line: string) => process.stdout.write(`${line}\n`));
  const emit = (level: string, msg: string, data?: Record<string, unknown>) => {
    const line = JSON.stringify({ t: new Date().toISOString(), level, msg, ...data }, (_, v) =>
      typeof v === "bigint" ? Number(v) : v instanceof Error ? v.message : v,
    );
    write(redact(line, options.secrets()));
  };
  return {
    info: (msg, data) => {
      if (!options.quiet) emit("info", msg, data);
    },
    warn: (msg, data) => emit("warn", msg, data),
    error: (msg, data) => emit("error", msg, data),
  };
}
