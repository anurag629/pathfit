// The Cypher in the docs, as a judge would run it (P10.AC2). Each fenced `cypher` block in
// docs/queries.md and README.md runs through `relate query --read-only -d <store> --markdown` with
// the block on stdin, and the result table printed under the block is what that run prints. The
// store is data/pathfit.rl unless a `<!-- store: path -->` comment sits on the line above.
// queries.test.ts checks the tables; results.ts rewrites them after a data change.
import { join, resolve } from "node:path";
import { type CliResult, runRelate } from "../../packages/relate-kit/src/cli.ts";

export const ROOT = resolve(import.meta.dirname, "..", "..");
export const QUERY_DOCS = ["docs/queries.md", "README.md"];
export const LINK_DOCS = [
  "README.md",
  "docs/queries.md",
  "docs/ARCHITECTURE.md",
  "data/sources/LICENSES.md",
  "plan/devpost.md",
];
export const DEFAULT_STORE = "data/pathfit.rl";

export interface DocQuery {
  file: string;
  /** 1-based line of the opening fence. */
  line: number;
  store: string;
  text: string;
  /** The result table printed under the query, if the page shows one. */
  expected: string | null;
  /** 0-based line range of that table (end exclusive), or where one would go. */
  table: { start: number; end: number };
}

/** The fenced `cypher` blocks of a markdown file, with their store and printed result. */
export function cypherBlocks(file: string, markdown: string): DocQuery[] {
  const lines = markdown.split("\n");
  const found: DocQuery[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (lines[i]?.trim() !== "```cypher") continue;
    const start = i;
    const body: string[] = [];
    for (i++; i < lines.length && lines[i]?.trim() !== "```"; i++) body.push(lines[i] ?? "");
    let before = start - 1;
    while (before >= 0 && lines[before]?.trim() === "") before--;
    const marker = lines[before]?.match(/^<!--\s*store:\s*(\S+)\s*-->$/);
    let after = i + 1;
    while (after < lines.length && lines[after]?.trim() === "") after++;
    const tableStart = after;
    const table: string[] = [];
    while (after < lines.length && lines[after]?.startsWith("|")) table.push(lines[after++] ?? "");
    found.push({
      file,
      line: start + 1,
      store: marker?.[1] ?? DEFAULT_STORE,
      text: body.join("\n"),
      expected: table.length > 0 ? table.join("\n") : null,
      table: table.length > 0 ? { start: tableStart, end: after } : { start: i + 1, end: i + 1 },
    });
  }
  return found;
}

/** Runs one block the way the page says to: read-only, the block on stdin, markdown out. */
export function runBlock(q: DocQuery): CliResult {
  const args = ["query", "--read-only", "-d", join(ROOT, q.store), "--markdown"];
  return runRelate(args, undefined, 120_000, q.text);
}

/** `relate ... "QUERY"` lines in sh blocks, split into arguments. */
export function shellQueries(markdown: string): string[][] {
  const found: string[][] = [];
  let inShell = false;
  for (const raw of markdown.split("\n")) {
    const line = raw.trim();
    if (/^```(sh|bash)$/.test(line)) inShell = true;
    else if (line === "```") inShell = false;
    else if (inShell && /^relate\s.*--read-only.*"[^"]+"$/.test(line)) {
      const args = [...line.matchAll(/"([^"]*)"|(\S+)/g)].map((m) => m[1] ?? m[2] ?? "");
      found.push(args.slice(1));
    }
  }
  return found;
}

/** Relative link targets in a markdown file: `[text](target)` and `src="target"`. */
export function relativeLinks(markdown: string): string[] {
  const targets = [
    ...[...markdown.matchAll(/\]\(([^)\s]+)\)/g)].map((m) => m[1] ?? ""),
    ...[...markdown.matchAll(/src="([^"]+)"/g)].map((m) => m[1] ?? ""),
  ];
  return targets
    .filter((t) => t !== "" && !/^(https?:|mailto:|#)/.test(t))
    .map((t) => decodeURIComponent(t.split("#")[0] ?? ""))
    .filter((t) => t !== "");
}
