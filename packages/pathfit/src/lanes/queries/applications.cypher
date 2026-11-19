// P06.T11: a builder's applications, newest first, with the fit frozen when they applied.
MATCH (b:Builder {id: $id})-[:SUBMITTED]->(a:Application)-[:FOR]->(j:Job)
OPTIONAL MATCH (co:Company)-[:POSTED]->(j)
RETURN a.id AS id, a.at AS at, a.label AS label, a.score AS score, j.id AS job,
  j.title AS title, co.name AS company
ORDER BY at DESC
