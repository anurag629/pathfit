// P08: every builder's id, name and city, so explain_candidate can take a name as well as an id.
// The model often has only the name the user typed; names are compared in code, ignoring case
// and accents, because "Ines Duarte" should find Inês Duarte.
MATCH (b:Builder)
OPTIONAL MATCH (b)-[:LIVES_IN]->(c:City)
RETURN b.id AS id, b.name AS name, c.name AS city
