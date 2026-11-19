// P04.AC5: how each hero builder meets each hero job's must-haves, by the strongest tier only:
// the skill itself; then IMPLIES, one or two hops, with the skill it goes through; then a
// curated near miss, with the neighbouring skill. `projects` counts the builder's projects that
// used the skill named in `via`.
MATCH (j:Job)-[:REQUIRES {must_have: true}]->(req:Skill), (b:Builder)-[:HAS_SKILL]->(req)
WHERE j.src = 'seed:personas' AND b.src = 'seed:personas'
RETURN j.id AS job, req.name AS skill, b.id AS builder, 'direct' AS tier, req.name AS via,
  COUNT { (b)-[:BUILT]->(:Project)-[:USES]->(req) } AS projects
UNION
MATCH (j:Job)-[:REQUIRES {must_have: true}]->(req:Skill),
  (b:Builder)-[:HAS_SKILL]->(via:Skill)-[:IMPLIES]->{1,2}(req)
WHERE j.src = 'seed:personas' AND b.src = 'seed:personas'
  AND NOT EXISTS { (b)-[:HAS_SKILL]->(req) }
RETURN j.id AS job, req.name AS skill, b.id AS builder, 'implies' AS tier, via.name AS via,
  COUNT { (b)-[:BUILT]->(:Project)-[:USES]->(via) } AS projects
UNION
MATCH (j:Job)-[:REQUIRES {must_have: true}]->(req:Skill),
  (b:Builder)-[:HAS_SKILL]->(near:Skill)-[r:RELATED_TO]-(req)
WHERE j.src = 'seed:personas' AND b.src = 'seed:personas' AND r.basis = 'curated'
  AND NOT EXISTS { (b)-[:HAS_SKILL]->(req) }
  AND NOT EXISTS { (b)-[:HAS_SKILL]->(:Skill)-[:IMPLIES]->{1,2}(req) }
RETURN j.id AS job, req.name AS skill, b.id AS builder, 'near_miss' AS tier, near.name AS via,
  COUNT { (b)-[:BUILT]->(:Project)-[:USES]->(near) } AS projects
