// P06.T07: the builder at a rank of a stored search run, and the brief the run used.
MATCH (r:SearchRun {id: $run})
OPTIONAL MATCH (r)-[k:RANKED]->(b:Builder)
WHERE k.rank = $rank
RETURN r.brief_json AS brief_json, b.id AS builder
