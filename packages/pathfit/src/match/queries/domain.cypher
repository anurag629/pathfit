// P07.T05: the given builders' roles at companies in the given industries. It starts from the
// industries; starting from the builders took 0.9 s on v1 (D-037).
MATCH (i:Industry)
WHERE i.name IN $industries
MATCH (i)<-[:IN_INDUSTRY]-(c:Company)<-[:AT]-(r:Role)<-[:WORKED_AS]-(b:Builder)
WHERE b.id IN $ids
RETURN b.id AS builder, i.name AS industry, c.name AS company, r.id AS role, r.from AS from,
  r.to AS to, r.src AS src
