// mode: write
// P05.T05: a confirm tool's stored payload, waiting for the user. The execution stays pending.
MATCH (x:ToolExecution {id: $execution})
WHERE x.status = 'pending'
CREATE (x)-[:AWAITS]->(f:Confirmation)
SET f = $props
RETURN f.id AS id
