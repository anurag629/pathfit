// P07.T08: a builder's skills and embedding, the starting point of a reverse match.
MATCH (b:Builder {id: $id})
RETURN b.id AS id, b.embedding AS embedding, [(b)-[:HAS_SKILL]->(s:Skill) | s.key] AS skills
