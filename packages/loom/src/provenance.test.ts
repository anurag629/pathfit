// P05.AC2: any fact a tool wrote, node or relationship, leads back to the user entry that caused
// it, across turns. Seed data has no chat provenance.
import { describe, expect, test } from "vitest";
import { provenanceOf } from "./provenance.ts";
import { createLoom } from "./runner.ts";
import {
  callTools,
  fakeProvider,
  NOTES_DDL,
  notesRegistry,
  quietLog,
  reply,
  seedNotes,
  shapeOf,
  tempStore,
} from "./testing/index.ts";

describe("provenance", () => {
  test("node and relationship facts walk back to the message of their own turn", async () => {
    const store = await tempStore(NOTES_DDL);
    await seedNotes(store);
    const provider = fakeProvider([
      callTools([["add_tag", { note: "n1", tag: "graph" }]]),
      reply("Tagged n1."),
      callTools([["add_tag", { note: "n2", tag: "engine" }]]),
      reply("Tagged n2."),
    ]);
    const loom = createLoom({ store, registry: notesRegistry(), provider, log: quietLog });
    const id = await loom.createSession({ lane: "notes" });
    await loom.send(id, "Tag the Relate note as graph");
    await loom.send(id, "And the Loom note as engine");

    // The question a judge asks: where did we get that this note is about engines?
    const result = await store.read(
      `MATCH (:Note {id: 'n2'})-[r:TAGGED]->(t:Tag {name: 'engine'})
       MATCH (x:ToolExecution {id: substring(r.src, 5)})<-[:EXECUTED_AS]-(:ToolCall)<-[:CALLED]-(a:Entry)
       MATCH (u:Entry)-[:NEXT*0..]->(a)
       WHERE u.kind = 'user' AND u.turn = a.turn AND u.session = a.session
       RETURN u.text AS said, t.src = r.src AS same_execution`,
    );
    expect(result.rows).toEqual([{ said: "And the Loom note as engine", same_execution: true }]);

    const shape = await shapeOf(store, id);
    expect(shape.facts).toEqual({ nodes: 2, relationships: 2 });
    expect(shape.provenance).toBe(true);
    expect(shape.relationships).toEqual(["CALLED", "EXECUTED_AS", "HEAD", "NEXT"]);
  });

  test("seed data and unknown executions have no chat provenance", async () => {
    const store = await tempStore(NOTES_DDL);
    expect(await provenanceOf(store, "seed:v0")).toBeUndefined();
    expect(await provenanceOf(store, "exec:no-such-execution")).toBeUndefined();
  });
});
