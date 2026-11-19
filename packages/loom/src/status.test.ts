// P05.T02: status is a pure function of the newest turn's entries.
import { describe, expect, test } from "vitest";
import type { StoredCall, StoredEntry } from "./entries.ts";
import type { ExecutionStatus } from "./executions.ts";
import { deriveStatus, viewTurn } from "./status.ts";

const NOW = "2026-11-19T10:00:00.000Z";

function entry(kind: StoredEntry["kind"], seq: number, calls: StoredCall[] = []): StoredEntry {
  return { id: `e${seq}`, session: "s", seq, turn: 1, kind, at: NOW, calls };
}

function call(status: ExecutionStatus, confirmation?: { state: string; expires_at: string }) {
  return {
    order: 0,
    call: { id: "c", provider_id: "p", name: "t", args_json: "{}" },
    execution: { id: "x", session: "s", turn: 1, status },
    ...(confirmation ? { confirmation } : {}),
  } as StoredCall;
}

const LATER = "2026-11-19T10:30:00.000Z";
const EARLIER = "2026-11-19T09:00:00.000Z";

describe("deriveStatus", () => {
  test.each([
    ["no entries", [], false, "idle"],
    ["a closed turn", [entry("user", 1), entry("turn_finish", 2)], false, "idle"],
    ["a closed turn while running", [entry("user", 1), entry("turn_finish", 2)], true, "idle"],
    ["an open turn this process runs", [entry("user", 1)], true, "running"],
    ["an open turn nobody runs", [entry("user", 1)], false, "open"],
    [
      "a stored cancel",
      [entry("user", 1), entry("assistant", 2, [call("pending")]), entry("cancel_requested", 3)],
      false,
      "cancelling",
    ],
    [
      "a pending confirmation",
      [
        entry("user", 1),
        entry("assistant", 2, [call("pending", { state: "pending", expires_at: LATER })]),
      ],
      false,
      "blocked",
    ],
    [
      "an expired confirmation",
      [
        entry("user", 1),
        entry("assistant", 2, [call("pending", { state: "pending", expires_at: EARLIER })]),
      ],
      false,
      "open",
    ],
    [
      "an answered confirmation",
      [
        entry("user", 1),
        entry("assistant", 2, [call("pending", { state: "confirmed", expires_at: LATER })]),
      ],
      false,
      "open",
    ],
    [
      "a crash left a running tool",
      [entry("user", 1), entry("assistant", 2, [call("running")])],
      false,
      "open",
    ],
  ] as const)("%s: %s", (_, entries, running, expected) => {
    const turn = entries.length > 0 ? viewTurn(1, [...entries]) : undefined;
    expect(deriveStatus(turn, NOW, running)).toBe(expected);
  });

  test("viewTurn counts steps and lists unfinished calls in order", () => {
    const turn = viewTurn(1, [
      entry("user", 1),
      entry("assistant", 2, [call("completed")]),
      entry("assistant", 3, [call("running"), call("pending")]),
    ]);
    expect(turn.steps).toBe(2);
    expect(turn.lastAssistant?.seq).toBe(3);
    expect(turn.open.map((c) => c.execution.status)).toEqual(["running", "pending"]);
  });
});
