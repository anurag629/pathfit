// P03.T05: named queries. One .cypher file per query; the file name is the query's name.
// An optional header line `// mode: write` sends it through the write queue (default: read).
// The parameters a query uses are found in its text, so a missing or misspelled parameter fails
// before the query runs instead of silently matching nothing.
import { readdirSync, readFileSync } from "node:fs";
import { basename, join } from "node:path";
import { StoreError } from "./errors.ts";

export interface NamedQuery {
  name: string;
  text: string;
  mode: "read" | "write";
  /** Parameter names used in the text, sorted, without the `$`. */
  params: string[];
}

/** Removes comments and the contents of string literals and backtick names. */
function stripLiterals(text: string): string {
  let out = "";
  let i = 0;
  while (i < text.length) {
    const c = text[i] as string;
    const next = text[i + 1];
    if (c === "/" && next === "/") {
      while (i < text.length && text[i] !== "\n") i++;
      continue;
    }
    if (c === "/" && next === "*") {
      const end = text.indexOf("*/", i + 2);
      i = end < 0 ? text.length : end + 2;
      out += " ";
      continue;
    }
    if (c === "'" || c === '"' || c === "`") {
      i++;
      while (i < text.length && text[i] !== c) i += text[i] === "\\" ? 2 : 1;
      i++;
      out += " ";
      continue;
    }
    out += c;
    i++;
  }
  return out;
}

export function parseQuery(name: string, text: string): NamedQuery {
  const header = /^\s*\/\/\s*mode:\s*(read|write)\b/im.exec(text);
  const mode = header?.[1] === "write" ? "write" : "read";
  const params = new Set<string>();
  for (const match of stripLiterals(text).matchAll(/\$([A-Za-z_][A-Za-z0-9_]*)/g)) {
    params.add(match[1] as string);
  }
  return { name, text, mode, params: [...params].sort() };
}

/** Every loaded query by name; null marks a name two different files used. */
const registry = new Map<string, NamedQuery | null>();

function register(query: NamedQuery): void {
  const seen = registry.get(query.name);
  if (seen === undefined) registry.set(query.name, query);
  else if (seen !== null && seen.text !== query.text) registry.set(query.name, null);
}

/** A query loaded anywhere in this process, by name, so the UI can show its Cypher (P08). */
export function namedQuery(name: string): NamedQuery | undefined {
  return registry.get(name) ?? undefined;
}

/** Every `*.cypher` file in `dir`, keyed by file name without the extension. */
export function loadQueries(dir: string): Record<string, NamedQuery> {
  const out: Record<string, NamedQuery> = {};
  for (const file of readdirSync(dir)
    .filter((f) => f.endsWith(".cypher"))
    .sort()) {
    const name = basename(file, ".cypher");
    const query = parseQuery(name, readFileSync(join(dir, file), "utf8"));
    register(query);
    out[name] = query;
  }
  return out;
}

/** Throws a `bad_params` StoreError when params are missing or not used by the query. */
export function checkParams(query: NamedQuery, params: Record<string, unknown>): void {
  const given = Object.keys(params);
  const missing = query.params.filter((p) => !(p in params));
  const unknown = given.filter((p) => !query.params.includes(p));
  if (missing.length > 0 || unknown.length > 0) {
    const parts = [
      missing.length > 0 ? `missing ${missing.map((p) => `$${p}`).join(", ")}` : "",
      unknown.length > 0 ? `not used by the query: ${unknown.join(", ")}` : "",
    ].filter(Boolean);
    throw new StoreError("bad_params", `query ${query.name}: ${parts.join("; ")}`);
  }
}
