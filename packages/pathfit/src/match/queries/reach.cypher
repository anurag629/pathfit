// P07.T03: for each requirement, the skills a builder could hold that reach it, strongest first:
// the skill itself, an alias of it, a skill that implies it (one or two hops), and a related
// skill, which is a near miss and never a match. `path` runs from the builder's skill to the
// requirement, so it can be drawn as it is.
UNWIND $keys AS k
MATCH (req:Skill {key: k})
RETURN k AS req, 'direct' AS tier, [req.key] AS path, [req.name] AS names, 1.0 AS weight
UNION
UNWIND $keys AS k
MATCH (a:Skill)-[:ALIAS_OF]->(req:Skill {key: k})
RETURN k AS req, 'alias' AS tier, [a.key, req.key] AS path, [a.name, req.name] AS names,
  1.0 AS weight
UNION
UNWIND $keys AS k
MATCH p = (:Skill)-[:IMPLIES]->{1,2}(req:Skill {key: k})
RETURN k AS req, 'implies' AS tier, [n IN nodes(p) | n.key] AS path,
  [n IN nodes(p) | n.name] AS names, 1.0 AS weight
UNION
UNWIND $keys AS k
MATCH (n:Skill)-[r:RELATED_TO]-(req:Skill {key: k})
RETURN k AS req, 'near_miss' AS tier, [n.key, req.key] AS path, [n.name, req.name] AS names,
  r.weight AS weight
