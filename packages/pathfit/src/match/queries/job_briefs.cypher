// P07.T01: what a brief needs from stored jobs: requirements, place, window, budget and the
// company's industry. $vectors adds the stored embedding (searches need it, reverse match doesn't).
MATCH (j:Job)
WHERE j.id IN $ids
OPTIONAL MATCH (j)-[:LOCATED_IN]->(c:City)-[:IN]->(k:Country)
OPTIONAL MATCH (co:Company)-[:POSTED]->(j)
OPTIONAL MATCH (co)-[:IN_INDUSTRY]->(i:Industry)
RETURN j.id AS id, j.title AS title, j.summary AS summary, j.seniority AS seniority,
  j.engagement AS engagement, j.remote AS remote, j.tz_window AS tz_window,
  j.min_overlap_hours AS min_overlap_hours, j.budget_min AS budget_min,
  j.budget_max AS budget_max, j.budget_unit AS budget_unit, j.currency AS currency,
  j.min_years AS min_years, j.max_years AS max_years,
  CASE WHEN $vectors THEN j.embedding ELSE null END AS embedding,
  c.id AS city_id, c.name AS city, k.code AS country, c.tz AS tz,
  c.location.latitude AS lat, c.location.longitude AS lon,
  co.id AS company_id, co.name AS company, i.name AS industry,
  [(j)-[r:REQUIRES]->(s:Skill) | {key: s.key, name: s.name, weight: r.weight,
    must: r.must_have, minLevel: r.min_level}] AS requires
