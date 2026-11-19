// P06.T04: languages by ISO code or English name.
UNWIND $names AS name
OPTIONAL MATCH (l:Language)
WHERE l.code = toLower(name) OR toLower(l.name) = toLower(name)
RETURN name, l.code AS code, l.name AS canonical
