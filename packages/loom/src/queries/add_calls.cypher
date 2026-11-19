// mode: write
// P05.T01: the tool calls of an assistant entry, each with its execution, created pending.
MATCH (e:Entry {id: $entry})
UNWIND $calls AS c
CREATE (e)-[:CALLED {order: c.order}]->(t:ToolCall)
SET t = c.call
CREATE (t)-[:EXECUTED_AS]->(x:ToolExecution)
SET x = c.execution
RETURN count(t) AS n
