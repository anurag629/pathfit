// P01.T09, writer side: owns the directory store /data/live and appends a :Tick every second.
// It writes /data/ready once the store exists, so the read-only server can start after it.
import { writeFileSync } from "node:fs";
import { Database } from "@relate/relate";

const conn = Database.open(process.env.STORE ?? "/data/live").connect();
let n = 0;
const tick = () => {
  n += 1;
  conn.query("CREATE (:Tick {n: $n})", { n });
};
tick();
writeFileSync("/data/ready", "ready\n");
console.log("writer ready");
setInterval(tick, 1000);
