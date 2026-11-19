// P05.AC2: from the execution named in a fact's `src` ("exec:<id>") back to the user message that
// started the turn: execution, tool call, the assistant entry that called it, then NEXT edges back
// to the turn's user entry.
MATCH (x:ToolExecution {id: $execution})<-[:EXECUTED_AS]-(c:ToolCall)<-[:CALLED]-(a:Entry)
MATCH (u:Entry)-[:NEXT*0..]->(a)
WHERE u.kind = 'user' AND u.session = a.session AND u.turn = a.turn
RETURN u.session AS session, u.turn AS turn, u.id AS user_entry, u.text AS user_text,
       a.id AS assistant_entry, c.name AS tool, c.args_json AS args_json, x.status AS status
