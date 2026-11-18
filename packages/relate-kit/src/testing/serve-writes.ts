// Child process for the shutdown test (P03.AC3): boots a store through relate-kit, installs the
// shutdown hooks, and writes as fast as it can, printing "ack <n>" after each committed write.
//   node serve-writes.ts <store path> [hang]
// With "hang", an extra closer never finishes, to test that a second signal exits at once.
import { bootStore } from "../boot.ts";
import { installShutdown } from "../shutdown.ts";

const path = process.argv[2];
if (!path) throw new Error("usage: serve-writes.ts <store> [hang]");
const hang = process.argv[3] === "hang";

const { store } = await bootStore({ store: path });
installShutdown(
  [
    ...(hang ? [{ name: "stuck server", close: () => new Promise(() => {}) }] : []),
    { name: "store", close: () => store.close(5000) },
  ],
  { timeoutMs: hang ? 60_000 : 8000 },
);

console.log("ready");
for (let n = 0; ; n++) {
  try {
    await store.write((tx) => tx.run("CREATE (:W {n: $n})", { n }));
    console.log(`ack ${n}`);
  } catch {
    break; // shutting_down: the queue is closed
  }
}
