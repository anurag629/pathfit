// P07.T08: km from a builder's city to each job's city.
MATCH (b:Builder {id: $id})-[:LIVES_IN]->(bc:City)
MATCH (j:Job)-[:LOCATED_IN]->(c:City)
WHERE j.id IN $ids
RETURN j.id AS job, point.distance(bc.location, c.location) / 1000 AS km
