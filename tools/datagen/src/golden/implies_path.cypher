// Builders who meet a job's must-have only through IMPLIES (Next.js -> React), one or two hops.
// It starts from the IMPLIES edges, which are few, rather than from every job and builder.
MATCH (s:Skill)-[:IMPLIES]->{1,2}(req:Skill)<-[:REQUIRES {must_have: true}]-(j:Job)
MATCH (b:Builder)-[:HAS_SKILL]->(s)
WHERE NOT EXISTS { (b)-[:HAS_SKILL]->(req) }
RETURN count(DISTINCT b) AS builders, count(DISTINCT j) AS jobs
