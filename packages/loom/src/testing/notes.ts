// A tiny domain for engine tests: notes and tags. One read tool, one write tool and one confirm
// tool, in two lanes. Pathfit's real lanes and tools come in P06.
import type { Store } from "@pathfit/relate-kit";
import { z } from "zod";
import { defineLane, defineTool, type Tool, ToolRegistry } from "../registry.ts";

export const NOTES_DDL = [
  "CREATE CONSTRAINT note_id IF NOT EXISTS FOR (n:Note) REQUIRE n.id IS UNIQUE",
  "CREATE CONSTRAINT tag_name IF NOT EXISTS FOR (n:Tag) REQUIRE n.name IS UNIQUE",
];

export async function seedNotes(store: Store): Promise<void> {
  await store.write((tx) =>
    tx.run(
      "CREATE (:Note {id: 'n1', text: 'Relate keeps the graph in one file', src: 'seed:test'}), (:Note {id: 'n2', text: 'Loom stores sessions as entries', src: 'seed:test'})",
    ),
  );
}

export interface NotesOptions {
  /** Runs inside add_tag before it writes, to simulate slow tools and crashes. */
  beforeTag?: (signal: AbortSignal) => Promise<void> | void;
}

export function notesTools(options: NotesOptions = {}): Tool[] {
  return [
    defineTool({
      name: "read_notes",
      description: "List every note with its id and text",
      kind: "read",
      input: z.object({}),
      async execute(_, ctx) {
        const result = await ctx.store.read(
          "MATCH (n:Note) RETURN n.id AS id, n.text AS text ORDER BY id",
        );
        return { data: result.rows };
      },
    }),
    defineTool({
      name: "add_tag",
      description: "Tag a note",
      kind: "write",
      input: z.object({ note: z.string(), tag: z.string().min(1) }),
      async execute({ note, tag }, ctx) {
        await options.beforeTag?.(ctx.signal);
        const result = await ctx.store.write((tx) =>
          tx.run(
            "MATCH (n:Note {id: $note}) MERGE (t:Tag {name: $tag}) ON CREATE SET t.src = $src CREATE (n)-[:TAGGED {src: $src}]->(t) RETURN count(*) AS n",
            { note, tag, src: ctx.src },
          ),
        );
        return Number(result.rows[0]?.n ?? 0) === 1
          ? { text: `Tagged ${note} as ${tag}.` }
          : { text: `There is no note ${note}.`, isError: true };
      },
    }),
    defineTool({
      name: "save_note",
      description: "Save a new note. The user confirms it before it is written.",
      kind: "confirm",
      input: z.object({ text: z.string(), tags: z.array(z.string()).default([]) }),
      prepare({ text, tags }) {
        const clean = text.trim();
        if (!clean) return { error: "The note is empty." };
        const payload = {
          text: clean,
          tags: [...new Set(tags.map((t) => t.toLowerCase()))].sort(),
        };
        return { payload, preview: { title: "Save this note?", ...payload } };
      },
      async apply(payload: { text: string; tags: string[] }, ctx) {
        await ctx.tx.run("CREATE (:Note {id: $id, text: $text, src: $src})", {
          id: ctx.execId,
          text: payload.text,
          src: ctx.src,
        });
        await ctx.tx.run(
          "MATCH (n:Note {id: $id}) UNWIND $tags AS tag MERGE (t:Tag {name: tag}) ON CREATE SET t.src = $src CREATE (n)-[:TAGGED {src: $src}]->(t)",
          { id: ctx.execId, tags: payload.tags, src: ctx.src },
        );
        ctx.card({ kind: "saved", note: ctx.execId });
        return { text: `Saved the note as ${ctx.execId}.` };
      },
    }),
  ];
}

export function notesRegistry(options: NotesOptions = {}): ToolRegistry {
  return new ToolRegistry(notesTools(options), [
    defineLane({
      id: "notes",
      system: "You keep the user's notes. Use the tools; never invent note ids.",
      tools: ["read_notes", "add_tag", "save_note"],
      async facts(store) {
        const result = await store.read("MATCH (n:Note) RETURN count(n) AS n");
        return `There are ${result.rows[0]?.n} notes.`;
      },
    }),
    defineLane({ id: "reader", system: "You read notes.", tools: ["read_notes"] }),
    defineLane({
      id: "tagger",
      system:
        "You tag the user's notes with the add_tag tool. After the tool answers, reply with one short sentence.",
      tools: ["add_tag"],
    }),
  ]);
}
