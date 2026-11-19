// Where the heroes are: each hero builder's and hero job's IANA time zone, for the overlap check.
MATCH (b:Builder)-[:LIVES_IN]->(c:City)
WHERE b.src = 'seed:personas'
RETURN b.id AS id, c.tz AS tz
UNION
MATCH (j:Job)-[:LOCATED_IN]->(c:City)
WHERE j.src = 'seed:personas'
RETURN j.id AS id, c.tz AS tz
