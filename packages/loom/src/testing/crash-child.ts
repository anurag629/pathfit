// P05.T09: runs one turn in its own process and kills that process with SIGKILL inside a tool,
// after the tool's `running` state is committed. The parent test then reopens the store.
//
//   node crash-child.ts <store dir> <marker file>
import { appendFileSync } from "node:fs";
import { applyDdl, openStore } from "@pathfit/relate-kit";
import { LOOM_DDL } from "../ddl.ts";
import { createLoom } from "../runner.ts";
import { callTools, fakeProvider } from "./fake-provider.ts";
import { NOTES_DDL, notesRegistry, seedNotes } from "./notes.ts";
import { quietLog } from "./support.ts";

const [dir, marker] = process.argv.slice(2) as [string, string];
const store = openStore(dir, { log: quietLog });
await applyDdl(store, [...LOOM_DDL, ...NOTES_DDL]);
await seedNotes(store);

const registry = notesRegistry({
  beforeTag() {
    // Count handler starts in a file: the parent checks the tool never runs a second time.
    appendFileSync(marker, "started\n");
    process.kill(process.pid, "SIGKILL");
  },
});
const provider = fakeProvider([callTools([["add_tag", { note: "n1", tag: "crash" }]])]);
const loom = createLoom({ store, registry, provider, log: quietLog });
const session = await loom.createSession({ lane: "notes" });
await loom.send(session, "Tag n1 as crash");
console.error("the tool should have killed this process");
process.exit(2);
