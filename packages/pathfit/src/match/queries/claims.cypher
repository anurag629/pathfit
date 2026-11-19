// P07.T04: the given builders' claims on the given skills, with where each claim came from.
MATCH (s:Skill)
WHERE s.key IN $keys
MATCH (b:Builder)-[h:HAS_SKILL]->(s)
WHERE b.id IN $ids
RETURN b.id AS builder, s.key AS skill, h.level AS level, h.years AS years,
  h.last_used AS last_used, h.basis AS basis, h.src AS src
