// C38 (D-062): no real API key is committed, as the organizer asked (plan/organizer-questions.md,
// answer 4). This reads every tracked text file, and every text property of the committed stores
// (a store is compressed, so grep can't see inside it), for anything shaped like an OpenAI,
// OpenRouter or Gemini key, and for the start of each key in a local .env. It prints where a hit
// is, never its text, because CI logs become public.
//
//   node tools/datagen/src/keyscan.ts            every tracked file, the stores among them
//   node tools/datagen/src/keyscan.ts --staged   the staged files only (the pre-commit hook)
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { envKeyPrefixes, keyLines } from "./key-shapes.ts";
import { storeProps } from "./store-props.ts";

const git = (args: string[]) => execFileSync("git", args, { maxBuffer: 1 << 28 });
const root = git(["rev-parse", "--show-toplevel"]).toString("utf8").trim();
process.chdir(root);
const staged = process.argv.includes("--staged");
const names = (args: string[]) => git(args).toString("utf8").split("\0").filter(Boolean);
const files = staged
  ? names(["diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z"])
  : names(["ls-files", "-z"]);
const prefixes = envKeyPrefixes(join(root, ".env"));

let hits = 0;
let scanned = 0;
const stores: string[] = [];
for (const file of files) {
  if (file.endsWith(".rl")) {
    stores.push(file);
    continue;
  }
  if (!staged && !existsSync(file)) continue;
  const bytes = staged ? git(["show", `:${file}`]) : readFileSync(file);
  if (bytes.subarray(0, 8000).includes(0)) continue; // binary
  scanned++;
  for (const line of keyLines(bytes.toString("utf8"), prefixes)) {
    hits++;
    console.log(`${file}:${line}: looks like an API key`);
  }
}
for (const file of stores) {
  const { props } = await storeProps(file);
  for (const { where, text } of props) {
    if (keyLines(text, prefixes).length > 0) {
      hits++;
      console.log(`${file}: ${where} looks like an API key`);
    }
  }
}
if (hits > 0) {
  console.error(`keyscan: ${hits} places look like an API key (listed above)`);
  process.exit(1);
}
console.log(`keyscan: no API key in ${scanned} text files and ${stores.length} stores`);
