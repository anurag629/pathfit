// Q-031: the threads this process has, to catch a leak whatever causes it. Linux (CI, Docker)
// lists them under /proc; macOS through ps.
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync } from "node:fs";

export function threadCount(): number {
  if (existsSync("/proc/self/task")) return readdirSync("/proc/self/task").length;
  const lines = execFileSync("ps", ["-M", String(process.pid)])
    .toString()
    .trim()
    .split("\n");
  return lines.length - 1;
}
