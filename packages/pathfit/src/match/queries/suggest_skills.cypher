// P07.T01: skills whose name or description share words with a name the graph doesn't know.
MATCH (s:Skill)
SEARCH s IN (FULLTEXT INDEX skill_text FOR $q LIMIT 8) SCORE AS score
OPTIONAL MATCH (s)-[:ALIAS_OF]->(c:Skill)
RETURN coalesce(c.name, s.name) AS name, score
