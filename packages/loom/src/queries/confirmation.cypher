// P05.T05: one confirmation, with the execution and tool call it belongs to.
MATCH (t:ToolCall)-[:EXECUTED_AS]->(x:ToolExecution)-[:AWAITS]->(f:Confirmation {id: $id})
RETURN properties(f) AS confirmation, x.id AS execution, x.status AS status, t.name AS tool
