// P06.T04: companies by name, any case, so a chat-written role at a seeded company links to it.
UNWIND $names AS name
OPTIONAL MATCH (c:Company)
WHERE toLower(c.name) = toLower(name)
RETURN name, c.id AS id, c.name AS canonical
