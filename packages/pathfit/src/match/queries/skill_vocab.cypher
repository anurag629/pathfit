// P12: every canonical skill with the names that point to it, for reading skills out of free text.
MATCH (s:Skill)
WHERE s.alias = false
OPTIONAL MATCH (a:Skill)-[:ALIAS_OF]->(s)
RETURN s.key AS key, s.name AS name, collect(a.name) AS names
ORDER BY key
