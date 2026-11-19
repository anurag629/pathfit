// P07.T03: for each requirement, the skills a builder could hold that reach it, strongest first:
// the skill itself, an alias of it, a skill that implies it (one or two hops), and a related
// skill, which is a near miss and never a match. `path` runs from the builder's skill to the
// requirement, so it can be drawn as it is. Each part filters with `IN $keys` rather than
// UNWIND: ten times faster for a reverse match's hundred keys (D-037).
MATCH (req:Skill)
WHERE req.key IN $keys
RETURN req.key AS req, 'direct' AS tier, [req.key] AS path, [req.name] AS names, 1.0 AS weight
UNION
MATCH (a:Skill)-[:ALIAS_OF]->(req:Skill)
WHERE req.key IN $keys
RETURN req.key AS req, 'alias' AS tier, [a.key, req.key] AS path, [a.name, req.name] AS names,
  1.0 AS weight
UNION
MATCH p = (:Skill)-[:IMPLIES]->{1,2}(req:Skill)
WHERE req.key IN $keys
RETURN req.key AS req, 'implies' AS tier, [n IN nodes(p) | n.key] AS path,
  [n IN nodes(p) | n.name] AS names, 1.0 AS weight
UNION
MATCH (n:Skill)-[r:RELATED_TO]-(req:Skill)
WHERE req.key IN $keys
RETURN req.key AS req, 'near_miss' AS tier, [n.key, req.key] AS path, [n.name, req.name] AS names,
  r.weight AS weight
