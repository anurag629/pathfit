// Builders with ClickHouse backed by dated roles or projects (not just listed).
MATCH (b:Builder)-[h:HAS_SKILL]->(:Skill {key: 'clickhouse'})
WHERE h.basis = 'evidence'
RETURN count(DISTINCT b) AS builders
