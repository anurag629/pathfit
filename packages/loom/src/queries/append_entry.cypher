// mode: write
// P05.T01: appends one entry to a session's chain. In one transaction it creates the entry with the
// next seq, links the previous head to it with NEXT, and moves HEAD, so the chain can't fork.
MATCH (s:Session {id: $session})
OPTIONAL MATCH (s)-[h:HEAD]->(prev:Entry)
WITH s, h, prev
CREATE (e:Entry)
SET e = $props, e.session = $session, e.seq = coalesce(prev.seq, 0) + 1
WITH s, h, prev, e
FOREACH (_ IN CASE WHEN prev IS NULL THEN [] ELSE [1] END | CREATE (prev)-[:NEXT]->(e))
DELETE h
CREATE (s)-[:HEAD]->(e)
RETURN e.seq AS seq
