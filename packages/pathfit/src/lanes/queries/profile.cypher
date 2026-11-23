// P06.T04: a builder's whole profile with the source of every fact, for read_profile, the builder
// lane's context and the UI's profile view.
MATCH (b:Builder {id: $id})
OPTIONAL MATCH (b)-[:LIVES_IN]->(c:City)-[:IN]->(k:Country)
RETURN b {.id, .name, .headline, .summary, .years, .seniority, .availability, .weekly_hours,
    .notice_weeks, .work_modes, .engagements, .rate, .relocate, .src, .last_src} AS builder,
  CASE WHEN c IS NULL THEN null ELSE {id: c.id, name: c.name, country: k.code, tz: c.tz} END AS city,
  [(b)-[h:HAS_SKILL]->(s:Skill) | {key: s.key, name: s.name, level: h.level, years: h.years,
    lastUsed: h.last_used, basis: h.basis, src: h.src}] AS skills,
  [(b)-[:WORKED_AS]->(r:Role)-[:AT]->(co:Company) | {id: r.id, title: r.title, type: r.type,
    from: r.from, to: r.to, company: co.name, description: r.description, src: r.src,
    skills: [(r)-[:USED]->(s:Skill) | s.name]}] AS roles,
  [(b)-[bt:BUILT]->(p:Project) | {id: p.id, title: p.title, description: p.description,
    role: bt.role, from: p.from, to: p.to, src: p.src,
    skills: [(p)-[:USES]->(s:Skill) | s.name]}] AS projects,
  [(b)-[st:STUDIED]->(sc:School) | {school: sc.name, degree: st.degree, field: st.field,
    from: st.from, to: st.to, src: st.src}] AS education,
  [(b)-[sp:SPEAKS]->(l:Language) | {code: l.code, name: l.name, fluency: sp.fluency,
    src: sp.src}] AS languages,
  [(b)-[:HOLDS]->(cr:Credential) | {title: cr.title, year: cr.year,
    issuers: [(cr)-[:ISSUED_BY]->(i:Issuer) | i.name]}] AS credentials
