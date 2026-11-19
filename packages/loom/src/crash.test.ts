// P05.AC1 and T09: a crash mid-tool reloads as interrupted. This test has its own file so its
// worker forks the child before it opens any store: every open Relate Database reserves address
// space and can't be closed, and GitHub's runner refused to fork a worker that already had about
// 15 stores open (spawnSync ENOMEM).
import { spawnSync } from "node:child_process";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { openStore } from "@pathfit/relate-kit";
import { describe, expect, test } from "vitest";
import { entriesFrom } from "./entries.ts";
import { createLoom, RESULT_TEXT } from "./runner.ts";
import { fakeProvider, notesRegistry, quietLog, reply, tempDir } from "./testing/index.ts";

describe("reload recovery", () => {
  test("a crash mid-tool reloads as interrupted and the tool never runs again", async () => {
    const dir = join(tempDir(), "store");
    const marker = join(tempDir(), "marker.txt");
    const child = spawnSync(
      process.execPath,
      [join(import.meta.dirname, "testing", "crash-child.ts"), dir, marker],
      { encoding: "utf8", timeout: 60_000 },
    );
    const report = {
      status: child.status,
      signal: child.signal,
      error: child.error?.message,
      stdout: child.stdout?.slice(-1500),
      stderr: child.stderr?.slice(-1500),
    };
    expect(child.signal, JSON.stringify(report)).toBe("SIGKILL");
    expect(readFileSync(marker, "utf8")).toBe("started\n");

    // A new process (here, this one) opens the store and runs the session again.
    const store = openStore(dir, { log: quietLog });
    const [row] = (await store.read("MATCH (s:Session) RETURN s.id AS id")).rows;
    const id = row?.id as string;
    const before = await entriesFrom(store, id, 1);
    expect(before.flatMap((e) => e.calls).map((c) => c.execution.status)).toEqual(["running"]);

    const provider = fakeProvider([reply("The tag was interrupted; please try again.")]);
    const loom = createLoom({ store, registry: notesRegistry(), provider, log: quietLog });
    expect(await loom.status(id)).toBe("open");
    expect(await loom.run(id)).toEqual({ status: "idle", reason: "end" });

    const after = await entriesFrom(store, id, 1);
    const [call] = after.flatMap((e) => e.calls);
    expect(call?.execution).toMatchObject({ status: "interrupted", is_error: true });
    expect(provider.requests[0]?.messages.at(-1)).toEqual({
      role: "tool",
      toolCallId: call?.call.provider_id,
      content: RESULT_TEXT.interrupted,
    });
    expect(readFileSync(marker, "utf8")).toBe("started\n");
  }, 90_000);
});
