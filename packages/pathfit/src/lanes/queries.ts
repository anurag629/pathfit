// The lanes' Cypher, one file per query in ./queries.
import { join } from "node:path";
import { loadQueries, type NamedQuery } from "@pathfit/relate-kit";

const NAMES = [
  "applications",
  "brief",
  "builder_names",
  "company",
  "dated_use",
  "find_company",
  "find_languages",
  "profile",
  "run_rank",
] as const;

const loaded = loadQueries(join(import.meta.dirname, "queries"));

/** Every lane query by name; importing fails if a file is missing. */
export const LQ = Object.fromEntries(
  NAMES.map((name) => {
    const query = loaded[name];
    if (!query) throw new Error(`missing query file lanes/queries/${name}.cypher`);
    return [name, query];
  }),
) as Record<(typeof NAMES)[number], NamedQuery>;
