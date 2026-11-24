// P13: the clean-room scan of the committed stores. The file scan in CI and the pre-commit hook
// reads text files only, and a store is compressed, so a term inside one is invisible to grep and
// a raw byte scan finds false hits in compressed pages. This opens each store read-only and
// checks every node and relationship property against the local denylist. It prints where a
// match is (label, id, property), never the matched text, because CI logs become public.
//
//   node tools/datagen/src/cleanroom-scan.ts [store.rl ...]   default: data/pathfit.rl, data/demo-session.rl
//
// The denylist path is PATHFIT_CLEANROOM, or ~/.config/pathfit/cleanroom.txt.
import { existsSync, readFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, relative } from "node:path";
import { openReadOnly } from "@pathfit/relate-kit";
import { DATA } from "./paths.ts";

const path =
  process.env.PATHFIT_CLEANROOM ?? join(homedir(), ".config", "pathfit", "cleanroom.txt");
if (!existsSync(path)) {
  console.error(`cleanroom-scan: no denylist at ${path}`);
  process.exit(2);
}
const patterns = readFileSync(path, "utf8")
  .split("\n")
  .map((l) => l.trim())
  .filter((l) => l && !l.startsWith("#"))
  .map((l) => new RegExp(l, "i"));

const files = process.argv.slice(2);
const stores = files.length
  ? files
  : [join(DATA, "pathfit.rl"), join(DATA, "demo-session.rl")].filter(existsSync);

let hits = 0;
const check = (file: string, where: string, value: unknown) => {
  const text =
    typeof value === "string" ? value : Array.isArray(value) ? JSON.stringify(value) : "";
  if (text && patterns.some((re) => re.test(text))) {
    hits++;
    console.log(`${relative(process.cwd(), file)}: ${where} matches the denylist`);
  }
};

for (const file of stores) {
  const store = openReadOnly(file);
  const nodes = await store.read(
    "MATCH (n) RETURN labels(n) AS labels, elementId(n) AS eid, properties(n) AS props",
    {},
  );
  for (const row of nodes.rows) {
    const props = (row.props ?? {}) as Record<string, unknown>;
    const id = props.id ?? props.key ?? row.eid;
    for (const [key, value] of Object.entries(props)) {
      if (key !== "embedding")
        check(
          file,
          `${(row.labels as string[]).join(":")} ${String(id).slice(0, 40)} .${key}`,
          value,
        );
    }
  }
  const rels = await store.read(
    "MATCH ()-[r]->() RETURN type(r) AS type, properties(r) AS props",
    {},
  );
  for (const row of rels.rows) {
    for (const [key, value] of Object.entries((row.props ?? {}) as Record<string, unknown>)) {
      check(file, `relationship ${String(row.type)} .${key}`, value);
    }
  }
  await store.close();
  console.log(
    `${relative(process.cwd(), file)}: ${nodes.rows.length} nodes and ${rels.rows.length} relationships scanned`,
  );
}
if (hits > 0) {
  console.error(`cleanroom-scan: ${hits} properties match the denylist`);
  process.exit(1);
}
console.log("cleanroom-scan: no denylisted terms in the stores");
