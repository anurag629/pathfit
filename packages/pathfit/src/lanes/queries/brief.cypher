// P06.T06: a hiring session's draft brief, and the latest search run made from it.
OPTIONAL MATCH (b:Brief {id: $id})
OPTIONAL MATCH (r:SearchRun {session: $id})
WITH b, r ORDER BY r.at DESC
WITH b, collect(r)[0] AS run
RETURN b.input_json AS input_json, b.src AS src,
  [(b)-[:FOR_JOB]->(j:Job) | j.id] AS jobs,
  CASE WHEN run IS NULL THEN null ELSE {id: run.id, total: run.total, at: run.at,
    top_json: run.top_json} END AS run
