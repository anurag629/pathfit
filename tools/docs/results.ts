// Rewrites the result table under every Cypher block in the docs from a fresh run of the Relate
// CLI, so the pages print what the queries print (P10.AC2). Run it after a data change, read the
// diff, and commit it:
//
//   pnpm docs:results
//
// A block whose query fails stops the run with the CLI's message, and the files are left alone.
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { cypherBlocks, QUERY_DOCS, ROOT, runBlock } from "./blocks.ts";

const pending: { path: string; text: string }[] = [];
for (const file of QUERY_DOCS) {
  const path = join(ROOT, file);
  const lines = readFileSync(path, "utf8").split("\n");
  // From the bottom up, so earlier line numbers stay put.
  for (const q of cypherBlocks(file, lines.join("\n")).reverse()) {
    const run = runBlock(q);
    if (run.code !== 0) {
      console.error(`${file}:${q.line}: the query failed\n${run.stderr.trim()}`);
      process.exit(1);
    }
    const table = run.stdout.trim().split("\n");
    const fresh = q.expected === null ? ["", ...table] : table;
    lines.splice(q.table.start, q.table.end - q.table.start, ...fresh);
  }
  pending.push({ path, text: lines.join("\n") });
}
for (const { path, text } of pending) writeFileSync(path, text);
console.log(`Rewrote the result tables in ${QUERY_DOCS.join(" and ")}.`);
