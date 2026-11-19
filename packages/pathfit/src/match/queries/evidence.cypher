// P07.T04: dated evidence for the given builders' skills: projects that used a skill and roles
// that used it, with their sources, so a chat-written project leads back to its sentence.
MATCH (s:Skill)
WHERE s.key IN $keys
MATCH (b:Builder)-[:BUILT]->(p:Project)-[:USES]->(s)
WHERE b.id IN $ids
RETURN b.id AS builder, s.key AS skill, 'project' AS kind, p.id AS id, p.title AS title,
  p.from AS from, p.to AS to, p.src AS src
UNION ALL
MATCH (s:Skill)
WHERE s.key IN $keys
MATCH (b:Builder)-[:WORKED_AS]->(r:Role)-[:USED]->(s)
WHERE b.id IN $ids
MATCH (r)-[:AT]->(c:Company)
RETURN b.id AS builder, s.key AS skill, 'role' AS kind, r.id AS id,
  r.title + ' at ' + c.name AS title, r.from AS from, r.to AS to, r.src AS src
