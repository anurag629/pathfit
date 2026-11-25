// What the key scan (keyscan.ts, C38) looks for. The shapes are generous on purpose, like the
// video's frame scan (tools/video/keyscan.mjs): a hit is reviewed, a miss is a leak. OpenAI and
// OpenRouter keys start "sk-" (OpenRouter's "sk-or-v1-"), Gemini's "AIza".
import { existsSync, readFileSync } from "node:fs";

// A key starts a token: "gdansk-management-college" holds "sk-" but isn't one.
export const SHAPES = [
  /(?<![A-Za-z0-9_-])sk-[A-Za-z0-9_-]{12,}/g,
  /(?<![A-Za-z0-9_-])AIza[0-9A-Za-z_-]{12,}/g,
];

/** The made-up keys the tests use, allowed by exact value, so a new one has to be added here. */
export const MADE_UP = new Set([
  "AIza-env-key-0123456789",
  "AIzaSyA1234567890abcdefghijklmnop",
  "sk-scripted-e2e-test-0000",
  "sk-test-AC4-0123456789abcdef",
  "sk-test-AC4-a1b2c3d4e5f6g7h8",
  "sk-test-chat-0123456789abcdef",
  "sk-test-settings-0123456789",
]);

/** The first 12 characters of each key in an env file. Kept in memory only, never printed. */
export function envKeyPrefixes(file: string): string[] {
  if (!existsSync(file)) return [];
  return readFileSync(file, "utf8")
    .split("\n")
    .map((l) => l.match(/^\s*[A-Z0-9_]*KEY\s*=\s*["']?([^"'\s#]+)/)?.[1])
    .filter((v): v is string => v !== undefined && v.length >= 12)
    .map((v) => v.slice(0, 12));
}

/** The 1-based numbers of the lines in `text` with a key shape that isn't made up, or a prefix. */
export function keyLines(text: string, prefixes: readonly string[] = []): number[] {
  const lines: number[] = [];
  text.split("\n").forEach((line, i) => {
    const shaped = SHAPES.some((re) => [...line.matchAll(re)].some((m) => !MADE_UP.has(m[0])));
    if (shaped || prefixes.some((p) => line.includes(p))) lines.push(i + 1);
  });
  return lines;
}
