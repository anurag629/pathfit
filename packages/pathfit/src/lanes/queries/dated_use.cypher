// P06.T04: every dated role and project of a builder with the skills it used, inside the
// transaction that changes the profile, so claims are recomputed from all the evidence.
MATCH (b:Builder {id: $id})
RETURN [(b)-[:WORKED_AS]->(r:Role) | {from: r.from, to: r.to,
    skills: [(r)-[:USED]->(s:Skill) | s.key]}] AS roles,
  [(b)-[:BUILT]->(p:Project) | {from: p.from, to: p.to,
    skills: [(p)-[:USES]->(s:Skill) | s.key]}] AS projects,
  [(b)-[h:HAS_SKILL]->(s:Skill) | {key: s.key, level: h.level, years: h.years,
    lastUsed: h.last_used, basis: h.basis, src: h.src}] AS claims
