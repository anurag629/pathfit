// P07.T04: how many projects and roles used each of the given builders' skills. Scoring needs
// only the counts; the titles and dates come from evidence.cypher for the page of results shown,
// because returning them for every candidate cost 120 ms on v1 against 19 ms for counts.
MATCH (s:Skill)
WHERE s.key IN $keys
MATCH (b:Builder)-[:BUILT]->(p:Project)-[:USES]->(s)
WHERE b.id IN $ids
RETURN b.id AS builder, s.key AS skill, 'project' AS kind, count(p) AS n
UNION ALL
MATCH (s:Skill)
WHERE s.key IN $keys
MATCH (b:Builder)-[:WORKED_AS]->(r:Role)-[:USED]->(s)
WHERE b.id IN $ids
RETURN b.id AS builder, s.key AS skill, 'role' AS kind, count(r) AS n
