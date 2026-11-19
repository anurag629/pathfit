// P05.AC3: one Loom turn, run the same way with the fake provider, a real provider (live) and a
// recording of that real provider (replay). The tagger lane has a single tool, so a model that
// follows the instruction makes the same graph shape every time.
import { createLoom, type Provider, type RunResult } from "@pathfit/loom";
import {
  callTools,
  fakeProvider,
  NOTES_DDL,
  notesRegistry,
  quietLog,
  reply,
  type SessionShape,
  seedNotes,
  shapeOf,
  tempStore,
} from "@pathfit/loom/testing";
import type { Exchange } from "./fixtures.ts";

export const LOOM_TURN_MESSAGE = "Please tag note n1 with the tag graph.";

export interface LoomTurnFixture {
  provider: string;
  case: "loom-turn";
  source: "recorded";
  recordedAt: string;
  model: string;
  message: string;
  /** Every HTTP exchange of the turn, request and response bodies only (no headers). */
  exchanges: Exchange[];
  shape: SessionShape;
}

export async function runLoomTurn(provider: Provider): Promise<{
  result: RunResult;
  shape: SessionShape;
}> {
  const store = await tempStore(NOTES_DDL);
  await seedNotes(store);
  const loom = createLoom({ store, registry: notesRegistry(), provider, log: quietLog });
  const id = await loom.createSession({ lane: "tagger" });
  const result = await loom.send(id, LOOM_TURN_MESSAGE);
  return { result, shape: await shapeOf(store, id) };
}

/** The same turn with the scripted fake provider: the reference shape. */
export function fakeLoomTurn() {
  return runLoomTurn(
    fakeProvider([callTools([["add_tag", { note: "n1", tag: "graph" }]]), reply("Tagged n1.")]),
  );
}
