// The hero data the landing page uses as its examples. The ids are hero personas and jobs in
// data/sources/personas.yaml (D-034); the live routes and ranks still come from the server.
import type { DiffStation } from "./ds/chat.tsx";
import type { RouteProps } from "./ds/route.tsx";

/** Fernquill Analytics' Senior Analytics Engineer: ClickHouse and Kafka must-haves. */
export const HERO_JOB = "h-j-analytics";

/** One route through an interchange and one near miss, both to the hero job. */
export const HERO_ROUTES = [
  { builder: "h-agnieszka", requirement: "apache kafka" },
  { builder: "h-tomasz", requirement: "clickhouse" },
];

/** Inês's story from the builder lane, as the recorded session tells it. */
export const INES = {
  name: "Inês Duarte",
  says: "Since March 2025 I've been building an ad events pipeline: Go services push the events through Kafka into ClickHouse.",
  changes: ["Project: Ad events pipeline, 2025-03 to now: Apache Kafka, ClickHouse, Go"],
  stations: [
    { name: "Go", change: "kept", caption: "level 4" },
    { name: "Apache Kafka", change: "new", caption: "new · level 2" },
    { name: "ClickHouse", change: "new", caption: "new · level 2" },
  ] satisfies DiffStation[],
  route: {
    requirement: { name: "Apache Kafka", must: true, minLevel: 2, weight: 3 },
    tier: "direct",
    claim: { level: 2, years: 1.7 },
    evidence: [
      {
        kind: "project",
        title: "Ad events pipeline",
        from: "2025-03",
        to: null,
        src: "exec:example",
      },
    ],
  } satisfies RouteProps,
};
