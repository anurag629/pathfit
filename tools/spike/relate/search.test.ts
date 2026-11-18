// P01.T05: full-text search and the hybrid chain (vector, then full-text, then traversal).
import { Database } from "@relate/relate";
import { beforeAll, describe, expect, it } from "vitest";
import { record } from "./helpers.ts";

const conn = Database.open(":memory:").connect();

beforeAll(() => {
  conn.query(`
    CREATE (pay:Project {name: 'payments'}), (feed:Project {name: 'feed'})
    CREATE (:Note {id: 1, text: 'Kafka consumers for the payments ledger', embedding: [0.9, 0.1, 0.0]})-[:ABOUT]->(pay)
    CREATE (:Note {id: 2, text: 'RabbitMQ queues and retries for payments', embedding: [0.8, 0.2, 0.1]})-[:ABOUT]->(pay)
    CREATE (:Note {id: 3, text: 'Kafka streams powering the activity feed', embedding: [0.7, 0.3, 0.0]})-[:ABOUT]->(feed)
    CREATE (:Note {id: 4, text: 'React components for the feed page', embedding: [0.0, 0.1, 0.9]})-[:ABOUT]->(feed)
    CREATE (:Note {id: 5, text: 'Postgres indexes for the payments ledger', embedding: [0.1, 0.9, 0.1]})-[:ABOUT]->(pay)
  `);
  conn.query("CREATE FULLTEXT INDEX note_text IF NOT EXISTS FOR (n:Note) ON EACH [n.text]");
  conn.query(
    "CREATE VECTOR INDEX note_vec IF NOT EXISTS FOR (n:Note) ON (n.embedding) " +
      "OPTIONS {indexConfig: {`vector.dimensions`: 3, `vector.similarity_function`: 'cosine'}}",
  );
});

describe("T05 full-text and hybrid search", () => {
  it("finds notes by word with full-text SEARCH", () => {
    const rows = conn.query(
      "MATCH (n:Note) SEARCH n IN (FULLTEXT INDEX note_text FOR 'kafka' LIMIT 10) SCORE AS score " +
        "RETURN n.id AS id, score ORDER BY score DESC, id",
    ).rows;
    record("T05 full-text 'kafka'", rows);
    expect(rows.map((r) => r.id).sort()).toEqual([1, 3]);
  });

  it("chains vector search, full-text search and a traversal", () => {
    const rows = conn.query(
      "MATCH (n:Note) SEARCH n IN (VECTOR INDEX note_vec FOR [1.0, 0.1, 0.0] LIMIT 3) SCORE AS vs " +
        "WITH n, vs " +
        "MATCH (n) SEARCH n IN (FULLTEXT INDEX note_text FOR 'kafka' LIMIT 10) SCORE AS fs " +
        "MATCH (n)-[:ABOUT]->(p:Project {name: 'payments'}) " +
        "RETURN n.id AS id, round(vs, 4) AS vector, fs AS fulltext",
    ).rows;
    record("T05 hybrid chain", rows);
    expect(rows.map((r) => r.id)).toEqual([1]);
  });
});
