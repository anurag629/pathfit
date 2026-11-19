// P07.T08, skill leg: jobs with a must-have among the given skills, with how many of their
// must-haves those skills reach.
MATCH (s:Skill)
WHERE s.key IN $keys
MATCH (j:Job)-[:REQUIRES {must_have: true}]->(s)
WITH j, count(DISTINCT s) AS reached
RETURN j.id AS job, reached, COUNT { (j)-[:REQUIRES {must_have: true}]->() } AS musts
