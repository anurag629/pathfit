// P04.AC5: the chat builder's reverse match. For each job, how many must-haves she meets
// directly or through IMPLIES, and how many only as a curated near miss. Kept: the hero jobs,
// jobs she fully meets, and jobs she's one near miss away from.
MATCH (b:Builder {id: 'h-ines'})
MATCH (j:Job)-[:REQUIRES {must_have: true}]->(req:Skill)
WITH j, req,
  EXISTS { (b)-[:HAS_SKILL]->(req) }
    OR EXISTS { (b)-[:HAS_SKILL]->(:Skill)-[:IMPLIES]->{1,2}(req) } AS is_met,
  EXISTS { (b)-[:HAS_SKILL]->(:Skill)-[r:RELATED_TO]-(req) WHERE r.basis = 'curated' } AS is_near
WITH j, count(req) AS must,
  sum(CASE WHEN is_met THEN 1 ELSE 0 END) AS met,
  sum(CASE WHEN NOT is_met AND is_near THEN 1 ELSE 0 END) AS near
WHERE j.src = 'seed:personas' OR met = must OR (met + near = must AND near = 1)
RETURN j.id AS job, must, met, near
ORDER BY job
