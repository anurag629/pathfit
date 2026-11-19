// The trap P07 has to avoid: vector search for "ClickHouse analytics database" finds builders
// who only have PostgreSQL and no analytical warehouse at all.
MATCH (b:Builder)
SEARCH b IN (VECTOR INDEX builder_vec FOR $vector LIMIT 20)
OPTIONAL MATCH (b)-[:HAS_SKILL]->(w:Skill)
  WHERE w.key IN ['clickhouse', 'snowflake', 'bigquery', 'redshift', 'databricks', 'duckdb',
                  'apache druid', 'apache pinot', 'starrocks', 'azure synapse analytics', 'teradata']
WITH b, count(w) AS warehouses
OPTIONAL MATCH (b)-[:HAS_SKILL]->(p:Skill {key: 'postgresql'})
WITH b, warehouses, count(p) AS postgres
WHERE warehouses = 0 AND postgres > 0
RETURN count(b) AS postgres_only
