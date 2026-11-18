// Every builder lives in a city with a point and an IANA time zone.
MATCH (b:Builder)
OPTIONAL MATCH (b)-[:LIVES_IN]->(c:City)
WITH b, c
WHERE c IS NULL OR c.location IS NULL OR c.tz IS NULL
RETURN count(b) AS missing
