# Queries to try

Twelve read-only queries: ten against `data/pathfit.rl`, the graph committed to this repo, and two against the recorded chats. Each one is shown with the result it gives today. CI runs every query on this page and fails if a result changes ([tools/docs/queries.test.ts](../tools/docs/queries.test.ts)).

The people and companies are made up. The skills, the links between them and the cities are real ([data/sources/LICENSES.md](../data/sources/LICENSES.md)). Most of the queries use the demo's job: Senior Analytics Engineer at Fernquill Analytics (`h-j-analytics`), which must have Apache Kafka at level 2 and ClickHouse at level 3.

## Running them

Opened with `--read-only`, the file never changes.

- In the Relate shell. Install the CLI with `curl -sSfL https://relatedb.ai/install.sh | bash`, or use the pinned copy this repo installs into `.bin/` with `node tools/relate/install.mjs`. Then open the graph, paste a query, and end it with `;`. `.quit` leaves.

  ```sh
  relate --read-only -d data/pathfit.rl
  ```

- From a file, which is how CI runs them: `relate query --read-only -d data/pathfit.rl < query.cypher`.
- With nothing installed, while `docker compose up` is running. The image has the CLI and the same file:

  ```sh
  docker compose exec pathfit relate --read-only -d data/pathfit.rl
  ```

## 1. What's in the graph

One row per node label. Builders, their roles and projects, companies and jobs are generated from a fixed seed. Cities and countries come from GeoNames. The two `Source` nodes say what produced everything else (query 9).

```cypher
MATCH (n)
RETURN labels(n)[0] AS label, count(*) AS nodes
ORDER BY nodes DESC, label;
```

| label        | nodes |
|--------------|-------|
| "Role"       | 6157  |
| "Project"    | 4703  |
| "City"       | 2028  |
| "Builder"    | 2012  |
| "School"     | 1154  |
| "Credential" | 698   |
| "Skill"      | 642   |
| "Job"        | 604   |
| "Company"    | 572   |
| "Country"    | 152   |
| "Language"   | 31    |
| "Category"   | 14    |
| "Industry"   | 14    |
| "Issuer"     | 7     |
| "Source"     | 2     |

## 2. A job and what it asks for

Each requirement is a `REQUIRES` relationship with a weight (1 to 3), a minimum level (1 beginner to 4 expert) and a must-have flag. Every must-have is a destination: a builder matches only if a route reaches each one.

```cypher
MATCH (c:Company)-[:POSTED]->(j:Job {id: 'h-j-analytics'})-[r:REQUIRES]->(s:Skill)
RETURN c.name AS company, j.title AS job, s.name AS skill,
  r.must_have AS must_have, r.weight AS weight, r.min_level AS min_level
ORDER BY must_have DESC, weight DESC, skill;
```

| company               | job                         | skill            | must_have | weight | min_level |
|-----------------------|-----------------------------|------------------|-----------|--------|-----------|
| "Fernquill Analytics" | "Senior Analytics Engineer" | "Apache Kafka"   | true      | 3      | 2         |
| "Fernquill Analytics" | "Senior Analytics Engineer" | "ClickHouse"     | true      | 3      | 3         |
| "Fernquill Analytics" | "Senior Analytics Engineer" | "dbt"            | false     | 2      | 1         |
| "Fernquill Analytics" | "Senior Analytics Engineer" | "Apache Airflow" | false     | 1      | 1         |
| "Fernquill Analytics" | "Senior Analytics Engineer" | "Python"         | false     | 1      | 1         |

## 3. A direct route, backed by dated work

Joris has both must-haves himself. The level on `HAS_SKILL` is worked out from the dates of his roles and projects, not typed in, and these are the projects behind it.

```cypher
MATCH (:Job {id: 'h-j-analytics'})-[:REQUIRES {must_have: true}]->(req:Skill)
MATCH (b:Builder {id: 'h-joris'})-[h:HAS_SKILL]->(req)
MATCH (b)-[:BUILT]->(p:Project)-[:USES]->(req)
RETURN b.name AS builder, req.name AS skill, h.level AS level,
  p.title AS project, p.from AS from, coalesce(p.to, 'now') AS to
ORDER BY skill, from;
```

| builder          | skill          | level | project                    | from      | to        |
|------------------|----------------|-------|----------------------------|-----------|-----------|
| "Joris van Dijk" | "Apache Kafka" | 4     | "Viewing events warehouse" | "2021-10" | "2023-04" |
| "Joris van Dijk" | "ClickHouse"   | 3     | "Viewing events warehouse" | "2021-10" | "2023-04" |
| "Joris van Dijk" | "ClickHouse"   | 3     | "Ad reporting models"      | "2023-06" | "now"     |

## 4. A route through IMPLIES

Agnieszka never lists Apache Kafka. She has used Kafka Connect, Kafka Streams and Debezium, and the skill graph says each of those implies Kafka. The `{1,2}` quantifier follows one or two `IMPLIES` hops.

```cypher
MATCH route = (held:Skill)-[:IMPLIES]->{1,2}(req:Skill {key: 'apache kafka'})
MATCH (b:Builder)-[:HAS_SKILL]->(held)
WHERE b.src = 'seed:personas' AND NOT EXISTS { (b)-[:HAS_SKILL]->(req) }
RETURN b.name AS builder, [n IN nodes(route) | n.name] AS route
ORDER BY size(route), builder, route[0];
```

| builder            | route                                         |
|--------------------|-----------------------------------------------|
| "Agnieszka Wróbel" | ["Kafka Connect", "Apache Kafka"]             |
| "Agnieszka Wróbel" | ["Kafka Streams", "Apache Kafka"]             |
| "Agnieszka Wróbel" | ["Debezium", "Kafka Connect", "Apache Kafka"] |

Across the whole graph, this many builders reach some job's must-have only through `IMPLIES`. A filter on listed skills would miss every one of them.

```cypher
MATCH (held:Skill)-[:IMPLIES]->{1,2}(req:Skill)<-[:REQUIRES {must_have: true}]-(j:Job)
MATCH (b:Builder)-[:HAS_SKILL]->(held)
WHERE NOT EXISTS { (b)-[:HAS_SKILL]->(req) }
RETURN count(DISTINCT b) AS builders, count(DISTINCT j) AS jobs;
```

| builders | jobs |
|----------|------|
| 365      | 204  |

## 5. A near miss, one skill short

`RELATED_TO` links neighbouring skills, like RabbitMQ and Kafka. Pathfit shows these as near misses and never counts one as a match: the builder is one skill away, and you can see which skill. Inês is here because the graph knows her RabbitMQ work but not yet her Kafka pipeline. In the demo she tells the builder chat about it, and she becomes a match.

```cypher
MATCH (:Job {id: 'h-j-analytics'})-[:REQUIRES {must_have: true}]->(req:Skill)
MATCH (b:Builder)-[:HAS_SKILL]->(near:Skill)-[r:RELATED_TO]-(req)
WHERE b.src = 'seed:personas' AND r.basis = 'curated'
  AND NOT EXISTS { (b)-[:HAS_SKILL]->(req) }
  AND NOT EXISTS { (b)-[:HAS_SKILL]->(:Skill)-[:IMPLIES]->{1,2}(req) }
RETURN b.name AS builder, req.name AS missing, near.name AS has_instead, r.weight AS closeness
ORDER BY builder, missing;
```

| builder            | missing        | has_instead    | closeness |
|--------------------|----------------|----------------|-----------|
| "Inês Duarte"      | "Apache Kafka" | "RabbitMQ"     | 0.7       |
| "Tomasz Ostrowiak" | "ClickHouse"   | "Apache Druid" | 0.7       |

## 6. Why similarity alone misleads

The same job through the vector index only: the job's own embedding against every builder's. Lena comes first and has no ClickHouse at all. Lena's summary reads like the job, so the embeddings agree. Pathfit ranks Lena 103rd of 316, because no route from Lena's profile reaches ClickHouse. Only 3 of these 10 are in Pathfit's top 10.

```cypher
MATCH (j:Job {id: 'h-j-analytics'})
MATCH (b:Builder)
SEARCH b IN (VECTOR INDEX builder_vec FOR j.embedding LIMIT 10) SCORE AS similarity
RETURN b.name AS builder, round(similarity, 3) AS similarity,
  EXISTS { (b)-[:HAS_SKILL]->(:Skill {key: 'clickhouse'}) } AS has_clickhouse
ORDER BY similarity DESC, builder;
```

| builder                   | similarity | has_clickhouse |
|---------------------------|------------|----------------|
| "Lena Hoffmann"           | 0.877      | false          |
| "Maya Okafor"             | 0.866      | true           |
| "Joris van Dijk"          | 0.856      | true           |
| "Sarah Farrell"           | 0.853      | false          |
| "Helene Jensen"           | 0.849      | true           |
| "Justin Maggio"           | 0.847      | false          |
| "Isioma Oluwakemi"        | 0.839      | true           |
| "Agnieszka Wróbel"        | 0.837      | true           |
| "José Malave Arias"       | 0.837      | true           |
| "Ricardo Badillo Heredia" | 0.837      | true           |

## 7. Full-text search, then the evidence

Full-text search over builders' headlines and summaries finds who mentions both words. It's one of three ways Pathfit recalls candidates, with the skill graph and the vector index. Recall only proposes people. The score then reads the evidence behind each claim, which is what the last two columns count.

```cypher
MATCH (b:Builder)
SEARCH b IN (FULLTEXT INDEX builder_text FOR 'ClickHouse Kafka' LIMIT 6) SCORE AS score
OPTIONAL MATCH (b)-[h:HAS_SKILL]->(:Skill {key: 'clickhouse'})
RETURN b.name AS builder, round(score, 2) AS score, h.level AS clickhouse_level,
  COUNT { (b)-[:BUILT]->(:Project)-[:USES]->(:Skill {key: 'clickhouse'}) } AS projects,
  COUNT { (b)-[:WORKED_AS]->(:Role)-[:USED]->(:Skill {key: 'clickhouse'}) } AS roles
ORDER BY score DESC, builder;
```

| builder             | score | clickhouse_level | projects | roles |
|---------------------|-------|------------------|----------|-------|
| "Agnieszka Wróbel"  | 6.56  | 3                | 2        | 1     |
| "Eirik Rasmussen"   | 6.16  | 2                | 0        | 1     |
| "José Malave Arias" | 6.07  | 4                | 1        | 3     |
| "Elina Kallio"      | 6.02  | 3                | 1        | 3     |
| "Emilio Wiza"       | 6.02  | 1                | 0        | 1     |
| "Maya Okafor"       | 6.02  | 3                | 1        | 1     |

## 8. Distance

Every city has a WGS-84 point and an IANA time zone. This finds ClickHouse builders within 400 km of Berlin. Pathfit's "far" flag uses the same distance, and its working-hours overlap uses the time zone.

```cypher
MATCH (berlin:City {name: 'Berlin'})-[:IN]->(:Country {code: 'DE'})
MATCH (b:Builder)-[:LIVES_IN]->(c:City), (b)-[h:HAS_SKILL]->(:Skill {key: 'clickhouse'})
WITH b, c, h, toInteger(round(point.distance(berlin.location, c.location) / 1000)) AS km
WHERE km < 400
RETURN b.name AS builder, c.name AS city, km, h.level AS clickhouse_level
ORDER BY km, builder;
```

| builder                | city         | km  | clickhouse_level |
|------------------------|--------------|-----|------------------|
| "James Uhlemann"       | "Berlin"     | 0   | 2                |
| "Jordan Dienel"        | "Berlin"     | 0   | 3                |
| "Maxi Wickert"         | "Berlin"     | 0   | 4                |
| "Voršila Boušková"     | "Prague"     | 280 | 4                |
| "Václava Karlíková"    | "Prague"     | 280 | 1                |
| "Laurencja Jaśkiewicz" | "Wrocław"    | 295 | 4                |
| "Ludwika Drozdowski"   | "Wrocław"    | 295 | 2                |
| "Helene Jensen"        | "Copenhagen" | 355 | 4                |
| "Kirsten Buhl"         | "Copenhagen" | 355 | 4                |
| "Mona Pallesen"        | "Copenhagen" | 355 | 4                |

## 9. Where every fact came from

Every node and relationship has a `src`. Here the relationships are counted by source and joined to the `Source` node that describes it. The hero personas, written by hand for the demo, are kept apart from the generated data. A fact written by the chat carries `exec:<id>` instead: the tool execution that wrote it, which links back to the user's message in the agent's own part of the graph.

```cypher
MATCH ()-[r]->()
WITH r.src AS src, count(*) AS relationships
MATCH (s:Source {id: src})
RETURN src, relationships, s.generator AS generator, s.as_of AS as_of, s.datasets AS datasets
ORDER BY relationships DESC;
```

| src             | relationships | generator                                     | as_of     | datasets                                                                                                                                                                                                                                                                                              |
|-----------------|---------------|-----------------------------------------------|-----------|-------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------|
| "seed:v1"       | 128448        | "tools/datagen"                               | "2026-11" | ["O*NET 31.0 Software Skills (CC BY 4.0)", "GeoNames cities15000 and countryInfo (CC BY 4.0)", "Job Description Dataset by Ravender Singh Rana, Kaggle (CC0 1.0)", "university-domains-list by Hipo (MIT)", "data/sources/skills.yaml", "certification names in tools/datagen/src/generate/index.ts"] |
| "seed:personas" | 471           | "data/sources/personas.yaml, written by hand" | "2026-11" | ["data/sources/personas.yaml", "GeoNames cities15000 and countryInfo (CC BY 4.0)", "university-domains-list by Hipo (MIT)"]                                                                                                                                                                           |

## 10. The recorded session

The chats from the videos are committed as their own store, `data/demo-session.rl` (P11), so these two run against that file instead: `relate --read-only -d data/demo-session.rl`. First, the sessions the agent kept: one per chat, each a chain of entries, with the tool calls the model made.

<!-- store: data/demo-session.rl -->
```cypher
MATCH (s:Session)
RETURN s.lane AS lane,
       COUNT { MATCH (e:Entry) WHERE e.session = s.id } AS entries,
       COUNT { MATCH (e:Entry)-[:CALLED]->(:ToolCall) WHERE e.session = s.id } AS model_steps_with_tools
ORDER BY lane;
```

| lane        | entries | model_steps_with_tools |
|-------------|---------|------------------------|
| "builder"   | 4       | 1                      |
| "find_work" | 4       | 1                      |
| "hiring"    | 9       | 3                      |

## 11. From a chat-written fact back to the sentence

Inês's new skills carry `src: exec:<id>`, the tool execution that wrote them. That execution hangs off the tool call, the tool call off the model's entry, and `NEXT` leads back to the user's entry in the same turn. This is the chain the explorer and the hiring lane's explanation follow to quote her.

<!-- store: data/demo-session.rl -->
```cypher
MATCH (:Builder {id: 'h-ines'})-[h:HAS_SKILL]->(s:Skill)
WHERE h.src STARTS WITH 'exec:'
MATCH (x:ToolExecution {id: substring(h.src, 5)})<-[:EXECUTED_AS]-(c:ToolCall)<-[:CALLED]-(a:Entry)
MATCH (u:Entry)-[:NEXT*0..]->(a)
WHERE u.kind = 'user' AND u.session = a.session AND u.turn = a.turn
RETURN s.name AS skill, h.level AS level, c.name AS tool, u.text AS she_said
ORDER BY skill;
```

| skill          | level | tool                      | she_said                                                                                                                |
|----------------|-------|---------------------------|-------------------------------------------------------------------------------------------------------------------------|
| "Apache Kafka" | 2     | "propose_profile_changes" | "Since March 2025 I've been building an ad events pipeline: Go services push the events through Kafka into ClickHouse." |
| "ClickHouse"   | 2     | "propose_profile_changes" | "Since March 2025 I've been building an ad events pipeline: Go services push the events through Kafka into ClickHouse." |
| "Go"           | 4     | "propose_profile_changes" | "Since March 2025 I've been building an ad events pipeline: Go services push the events through Kafka into ClickHouse." |
