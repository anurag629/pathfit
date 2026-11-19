// P07.T01: the industry names a brief's domains can use.
MATCH (i:Industry)
RETURN i.name AS name
ORDER BY name
