// The session and the turn number of its newest entry (null before the first message).
MATCH (s:Session {id: $session})
OPTIONAL MATCH (s)-[:HEAD]->(h:Entry)
RETURN properties(s) AS session, h.turn AS turn
