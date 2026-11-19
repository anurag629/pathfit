// P07.T02, full-text leg: builders whose headline or summary names the brief's skills.
MATCH (b:Builder)
SEARCH b IN (FULLTEXT INDEX builder_text FOR $q LIMIT $k) SCORE AS score
RETURN b.id AS builder, score
