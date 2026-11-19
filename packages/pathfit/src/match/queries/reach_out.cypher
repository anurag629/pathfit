// P07.T08: the skills a builder's skills reach, the other way round from reach.cypher: each skill
// itself, what it's an alias of, what it implies (one or two hops) and its related skills.
UNWIND $keys AS k
MATCH (s:Skill {key: k})
RETURN s.key AS key
UNION
UNWIND $keys AS k
MATCH (:Skill {key: k})-[:ALIAS_OF]->(c:Skill)
RETURN c.key AS key
UNION
UNWIND $keys AS k
MATCH (:Skill {key: k})-[:IMPLIES]->{1,2}(t:Skill)
RETURN t.key AS key
UNION
UNWIND $keys AS k
MATCH (:Skill {key: k})-[:RELATED_TO]-(n:Skill)
RETURN n.key AS key
