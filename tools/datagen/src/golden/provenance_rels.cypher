// P04.AC3: no relationship without a source.
MATCH ()-[r]->()
WHERE r.src IS NULL
RETURN count(r) AS missing
