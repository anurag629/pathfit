// Child process: runs the statements from stdin (a JSON array) against a store, checkpoints, exits.
//   node build-store.ts <store path> < statements.json
import { readFileSync } from "node:fs";
import { Database } from "@relate/relate";

const store = process.argv[2];
if (!store) throw new Error("usage: build-store.ts <store>");
const statements: string[] = JSON.parse(readFileSync(0, "utf8"));
const db = Database.open(store);
for (const statement of statements) await db.connect().queryAsync(statement);
db.checkpoint();
