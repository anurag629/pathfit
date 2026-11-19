// P05.T07: a session's entries from one turn on, in order, each with its tool calls, their
// executions and any confirmation. The history projection and the status are built from this.
MATCH (e:Entry {session: $session})
WHERE e.turn >= $from_turn
OPTIONAL MATCH (e)-[k:CALLED]->(c:ToolCall)-[:EXECUTED_AS]->(x:ToolExecution)
OPTIONAL MATCH (x)-[:AWAITS]->(f:Confirmation)
WITH e, k, c, x, f
ORDER BY e.seq, k.order
WITH e, collect(
  CASE WHEN c IS NULL THEN NULL ELSE {
    order: k.order,
    call: properties(c),
    execution: properties(x),
    confirmation: CASE WHEN f IS NULL THEN NULL ELSE properties(f) END
  } END
) AS calls
RETURN properties(e) AS entry, calls
ORDER BY e.seq
