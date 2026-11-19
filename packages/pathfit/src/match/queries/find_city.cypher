// P07.T01: a city by GeoNames id, or by name with an optional country code (the largest wins).
MATCH (c:City)-[:IN]->(k:Country)
WHERE ($id IS NOT NULL AND c.id = $id)
  OR ($id IS NULL AND toLower(c.name) = $name AND ($country IS NULL OR k.code = $country))
RETURN c.id AS id, c.name AS name, k.code AS country, c.tz AS tz,
  c.location.latitude AS lat, c.location.longitude AS lon
ORDER BY c.population DESC
LIMIT 1
