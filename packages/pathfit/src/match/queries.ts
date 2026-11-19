// The ranker's Cypher, one file per query in ./queries, and small helpers for reading rows.
import { join } from "node:path";
import { loadQueries, type NamedQuery, num } from "@pathfit/relate-kit";

const NAMES = [
  "as_of",
  "claims",
  "domain",
  "evidence",
  "find_city",
  "industries",
  "job_briefs",
  "places",
  "reach",
  "recall_skills",
  "recall_text",
  "recall_vector",
  "resolve_skills",
  "suggest_skills",
] as const;

const loaded = loadQueries(join(import.meta.dirname, "queries"));

/** Every query by name; importing fails if a file is missing. */
export const Q = Object.fromEntries(
  NAMES.map((name) => {
    const query = loaded[name];
    if (!query) throw new Error(`missing query file queries/${name}.cypher`);
    return [name, query];
  }),
) as Record<(typeof NAMES)[number], NamedQuery>;

/** A Relate number (or bigint) as a JS number; null stays null. */
export function numOrNull(value: unknown): number | null {
  return value === null || value === undefined ? null : num(value);
}

export function str(value: unknown): string {
  return value === null || value === undefined ? "" : String(value);
}

export function strOrNull(value: unknown): string | null {
  return value === null || value === undefined ? null : String(value);
}

export function strings(value: unknown): string[] {
  return Array.isArray(value) ? value.map(String) : [];
}
