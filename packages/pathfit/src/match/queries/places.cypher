// P07.T05: who the given builders are and where they live, with the distance in km to the
// brief's city when it has one ($lat and $lon are null otherwise).
MATCH (b:Builder)-[:LIVES_IN]->(c:City)-[:IN]->(k:Country)
WHERE b.id IN $ids
RETURN b.id AS builder, b.name AS name, b.headline AS headline, b.years AS years,
  b.seniority AS seniority, b.rate AS rate, b.availability AS availability,
  b.engagements AS engagements, b.work_modes AS work_modes, b.relocate AS relocate,
  b.src AS src, c.name AS city, k.code AS country, c.tz AS tz,
  CASE WHEN $lat IS NULL THEN null
    ELSE point.distance(c.location, point({latitude: $lat, longitude: $lon})) / 1000 END AS km
