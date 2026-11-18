// Opens $STORE for writing, prints "ready", and keeps the process (and the store's writer lock)
// alive until it's killed. Used to test what other processes see and how the lock is released.
import { Database } from "@relate/relate";

const conn = Database.open(process.env.STORE).connect();
conn.query("CREATE (:Holder {pid: $pid})", { pid: process.pid });
console.log("ready");
setInterval(() => {}, 60_000);
