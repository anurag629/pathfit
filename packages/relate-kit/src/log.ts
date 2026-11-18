export interface Logger {
  info(message: string, data?: Record<string, unknown>): void;
  warn(message: string, data?: Record<string, unknown>): void;
}

/** Warnings to stderr, info dropped. The server passes its own logger. */
export const defaultLogger: Logger = {
  info() {},
  warn(message, data) {
    console.warn(`[relate-kit] ${message}${data ? ` ${JSON.stringify(data)}` : ""}`);
  },
};
