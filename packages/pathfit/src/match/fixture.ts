// A tiny Pathfit graph for the ranker's tests: one requirement reachable by every tier, a claim and
// a project written by a chat tool (src exec:x1), three cities in different time zones, and a job.
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { applyDdl, openStore, type Store } from "@pathfit/relate-kit";
import { DDL } from "../schema.ts";

const silent = { debug() {}, info() {}, warn() {}, error() {} };

const GRAPH = `
CREATE (:Source {id: 'seed:test', as_of: '2026-11', src: 'seed:test'})
CREATE (kafka:Skill {key: 'apache kafka', name: 'Apache Kafka', description: 'Distributed event streaming platform.', src: 'seed:test'})
CREATE (alias:Skill {key: 'kafka', name: 'Kafka', alias: true, src: 'seed:test'})
CREATE (streams:Skill {key: 'kafka streams', name: 'Kafka Streams', description: 'Stream processing library for Kafka.', src: 'seed:test'})
CREATE (ksql:Skill {key: 'ksqldb', name: 'ksqlDB', description: 'SQL over Kafka streams.', src: 'seed:test'})
CREATE (rabbit:Skill {key: 'rabbitmq', name: 'RabbitMQ', description: 'Message broker.', src: 'seed:test'})
CREATE (ch:Skill {key: 'clickhouse', name: 'ClickHouse', description: 'Columnar analytics database.', src: 'seed:test'})
CREATE (pg:Skill {key: 'postgresql', name: 'PostgreSQL', description: 'Relational database.', src: 'seed:test'})
CREATE (alias)-[:ALIAS_OF {src: 'seed:test'}]->(kafka)
CREATE (streams)-[:IMPLIES {src: 'seed:test'}]->(kafka)
CREATE (ksql)-[:IMPLIES {src: 'seed:test'}]->(streams)
CREATE (rabbit)-[:RELATED_TO {weight: 0.6, basis: 'curated', src: 'seed:test'}]->(kafka)

CREATE (de:Country {code: 'DE', name: 'Germany', src: 'seed:test'})
CREATE (pt:Country {code: 'PT', name: 'Portugal', src: 'seed:test'})
CREATE (us:Country {code: 'US', name: 'United States', src: 'seed:test'})
CREATE (berlin:City {id: 2950159, name: 'Berlin', tz: 'Europe/Berlin', population: 3426354, location: point({latitude: 52.52437, longitude: 13.41053}), src: 'seed:test'})-[:IN {src: 'seed:test'}]->(de)
CREATE (lisbon:City {id: 2267057, name: 'Lisbon', tz: 'Europe/Lisbon', population: 517802, location: point({latitude: 38.71667, longitude: -9.13333}), src: 'seed:test'})-[:IN {src: 'seed:test'}]->(pt)
CREATE (sf:City {id: 5391959, name: 'San Francisco', tz: 'America/Los_Angeles', population: 864816, location: point({latitude: 37.77493, longitude: -122.41942}), src: 'seed:test'})-[:IN {src: 'seed:test'}]->(us)

CREATE (fin:Industry {name: 'Fintech', src: 'seed:test'})
CREATE (co:Company {id: 'c1', name: 'Ledgerline', src: 'seed:test'})-[:IN_INDUSTRY {src: 'seed:test'}]->(fin)
CREATE (co)-[:BASED_IN {src: 'seed:test'}]->(berlin)

CREATE (direct:Builder {id: 'b-direct', name: 'Dee Rect', headline: 'Data Engineer', summary: 'Streams with Kafka.', years: 6.0, seniority: 'senior', rate: 70, availability: 'now', engagements: ['full-time'], work_modes: ['remote'], relocate: false, src: 'seed:test'})-[:LIVES_IN {src: 'seed:test'}]->(berlin)
CREATE (direct)-[:HAS_SKILL {level: 3, years: 4.0, last_used: 2026, basis: 'evidence', src: 'seed:test'}]->(kafka)
CREATE (direct)-[:BUILT {role: 'author', from: '2023-01', to: null, src: 'seed:test'}]->(p1:Project {id: 'p1', title: 'Event pipeline', from: '2023-01', src: 'seed:test'})-[:USES {src: 'seed:test'}]->(kafka)
CREATE (direct)-[:WORKED_AS {src: 'seed:test'}]->(r1:Role {id: 'r1', title: 'Data Engineer', type: 'full-time', from: '2022-03', src: 'seed:test'})-[:AT {src: 'seed:test'}]->(co)
CREATE (r1)-[:USED {src: 'seed:test'}]->(kafka)

CREATE (aliased:Builder {id: 'b-alias', name: 'Al Ias', headline: 'Backend Engineer', summary: 'Queues.', years: 3.0, seniority: 'mid', rate: 50, availability: '1 month', engagements: ['contract'], work_modes: ['remote'], relocate: true, src: 'seed:test'})-[:LIVES_IN {src: 'seed:test'}]->(lisbon)
CREATE (aliased)-[:HAS_SKILL {level: 2, years: 2.0, last_used: 2025, basis: 'evidence', src: 'seed:test'}]->(alias)

CREATE (implied:Builder {id: 'b-implies', name: 'Im Plies', headline: 'Analytics Engineer', summary: 'Streaming SQL.', years: 8.0, seniority: 'senior', rate: 120, availability: 'now', engagements: ['full-time'], work_modes: ['remote'], relocate: false, src: 'seed:test'})-[:LIVES_IN {src: 'seed:test'}]->(sf)
CREATE (implied)-[:HAS_SKILL {level: 4, years: 7.0, last_used: 2026, basis: 'evidence', src: 'seed:test'}]->(ksql)

CREATE (near:Builder {id: 'b-near', name: 'Nia Ermiss', headline: 'Backend Engineer', summary: 'Messaging.', years: 5.0, seniority: 'senior', rate: 60, availability: 'not looking', engagements: ['full-time'], work_modes: ['remote'], relocate: false, src: 'seed:test'})-[:LIVES_IN {src: 'seed:test'}]->(lisbon)
CREATE (near)-[:HAS_SKILL {level: 3, years: 5.0, last_used: 2026, basis: 'chat', src: 'exec:x1'}]->(rabbit)
CREATE (near)-[:BUILT {role: 'author', from: '2024-02', to: '2025-06', src: 'exec:x1'}]->(p2:Project {id: 'p2', title: 'Order queue', from: '2024-02', to: '2025-06', src: 'exec:x1'})-[:USES {src: 'exec:x1'}]->(rabbit)

CREATE (job:Job {id: 'j1', title: 'Streaming Engineer', summary: 'Kafka and ClickHouse for ad events.', seniority: 'senior', engagement: 'full-time', remote: 'remote', tz: 'Europe/Berlin', tz_window: [9, 17], min_overlap_hours: 4, budget_min: 90000, budget_max: 110000, budget_unit: 'year', currency: 'USD', src: 'seed:test'})
CREATE (co)-[:POSTED {src: 'seed:test'}]->(job)
CREATE (job)-[:LOCATED_IN {src: 'seed:test'}]->(berlin)
CREATE (job)-[:REQUIRES {weight: 3, must_have: true, min_level: 2, src: 'seed:test'}]->(kafka)
CREATE (job)-[:REQUIRES {weight: 1, must_have: false, min_level: 1, src: 'seed:test'}]->(ch)
`;

/** A fresh store holding the tiny graph, in its own temp directory. */
export async function fixtureStore(): Promise<Store> {
  const store = openStore(join(mkdtempSync(join(tmpdir(), "pathfit-match-")), "store"), {
    log: silent,
  });
  await applyDdl(store, DDL);
  await store.write((tx) => tx.run(GRAPH));
  return store;
}
