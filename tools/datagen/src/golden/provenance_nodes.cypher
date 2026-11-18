// P04.AC3: no node without a source (relate-kit's :Meta is the only exception).
MATCH (n)
WHERE n.src IS NULL AND NOT n:Meta
RETURN count(n) AS missing
