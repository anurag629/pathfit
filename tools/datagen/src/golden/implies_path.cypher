// Builders who meet a job's must-have only through IMPLIES (Next.js -> React), one or two hops.
MATCH (j:Job)-[:REQUIRES {must_have: true}]->(req:Skill)
MATCH (b:Builder)-[:HAS_SKILL]->(:Skill)-[:IMPLIES]->{1,2}(req)
WHERE NOT (b)-[:HAS_SKILL]->(req)
RETURN count(DISTINCT b) AS builders, count(DISTINCT j) AS jobs
