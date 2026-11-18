// Near misses: the builder lacks a must-have but has a curated neighbour of it (RabbitMQ ~ Kafka).
MATCH (j:Job)-[:REQUIRES {must_have: true}]->(req:Skill)-[r:RELATED_TO]-(:Skill)<-[:HAS_SKILL]-(b:Builder)
WHERE r.basis = 'curated' AND NOT (b)-[:HAS_SKILL]->(req)
RETURN count(DISTINCT b) AS builders, count(DISTINCT j) AS jobs
