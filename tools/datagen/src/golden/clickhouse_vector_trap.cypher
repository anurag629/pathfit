// The ClickHouse trap P07 has to avoid (P07.AC1): a vector search with the hero job's own text
// (its stored embedding) finds builders who only have PostgreSQL, the hand-written decoy among
// them. A short query like "ClickHouse analytics database" doesn't show the trap at v1: real
// ClickHouse builders name it in their summaries. A real job description does.
MATCH (j:Job {id: 'h-j-analytics'})
MATCH (b:Builder)
SEARCH b IN (VECTOR INDEX builder_vec FOR j.embedding LIMIT 10)
OPTIONAL MATCH (b)-[:HAS_SKILL]->(w:Skill)
  WHERE w.key IN ['clickhouse', 'snowflake', 'bigquery', 'redshift', 'databricks', 'duckdb',
                  'apache druid', 'apache pinot', 'starrocks', 'azure synapse analytics', 'teradata']
WITH b, count(w) AS warehouses
OPTIONAL MATCH (b)-[:HAS_SKILL]->(p:Skill {key: 'postgresql'})
WITH b, warehouses, count(p) AS postgres
WHERE warehouses = 0 AND postgres > 0
RETURN count(b) AS postgres_only, sum(CASE WHEN b.id = 'h-lena' THEN 1 ELSE 0 END) AS hero_decoy
