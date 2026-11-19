// P06.T06: the company a hiring session acts as, with its jobs, for the lane's context.
MATCH (co:Company {id: $id})
OPTIONAL MATCH (co)-[:IN_INDUSTRY]->(i:Industry)
OPTIONAL MATCH (co)-[:BASED_IN]->(c:City)-[:IN]->(k:Country)
RETURN co.id AS id, co.name AS name, co.size AS size, i.name AS industry, c.name AS city,
  k.code AS country, co.src AS src,
  [(co)-[:POSTED]->(j:Job) | {id: j.id, title: j.title,
    must: [(j)-[r:REQUIRES]->(s:Skill) WHERE r.must_have | s.name]}] AS jobs
