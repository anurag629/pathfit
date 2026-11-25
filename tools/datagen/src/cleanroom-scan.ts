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
import { DATA } from "./paths.ts";
import { storeProps } from "./store-props.ts";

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
for (const file of stores) {
  const { props, nodes, relationships } = await storeProps(file);
  for (const { where, text } of props) {
    if (patterns.some((re) => re.test(text))) {
      hits++;
      console.log(`${relative(process.cwd(), file)}: ${where} matches the denylist`);
    }
  }
  console.log(
    `${relative(process.cwd(), file)}: ${nodes} nodes and ${relationships} relationships scanned`,
  );
}
if (hits > 0) {
  console.error(`cleanroom-scan: ${hits} properties match the denylist`);
  process.exit(1);
}
console.log("cleanroom-scan: no denylisted terms in the stores");
