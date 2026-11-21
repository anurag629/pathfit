// P12: cities a job description may name: tech hubs and cities of a million people or more.
MATCH (c:City)-[:IN]->(k:Country)
WHERE c.hub > 0 OR c.population >= 1000000
RETURN c.id AS id, c.name AS name, k.code AS country, c.population AS population, c.hub AS hub
ORDER BY id
