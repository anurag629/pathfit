// P07.T01: skill names from a brief to canonical skills. An alias resolves to what it names.
UNWIND $keys AS k
OPTIONAL MATCH (s:Skill {key: k})
OPTIONAL MATCH (s)-[:ALIAS_OF]->(c:Skill)
RETURN k AS key, coalesce(c.key, s.key) AS canonical, coalesce(c.name, s.name) AS name,
  coalesce(c.since, s.since) AS since
