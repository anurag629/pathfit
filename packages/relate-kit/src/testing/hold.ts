// Child process: opens a store for writing, prints "ready", and holds the lock until killed.
//   node hold.ts <store path>
import { Database } from "@relate/relate";

const store = process.argv[2];
if (!store) throw new Error("usage: hold.ts <store>");
Database.open(store).connect().query("MERGE (:Holder)");
console.log("ready");
setInterval(() => {}, 1000);
