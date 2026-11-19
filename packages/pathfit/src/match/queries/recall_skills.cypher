// P07.T02, skill leg: every builder with a claim on one of the given skills (the reach of the
// brief's must-haves). It starts from the skills, which is what keeps it fast (D-037).
MATCH (s:Skill)
WHERE s.key IN $keys
MATCH (b:Builder)-[h:HAS_SKILL]->(s)
RETURN b.id AS builder, s.key AS skill, h.level AS level, h.last_used AS last_used
