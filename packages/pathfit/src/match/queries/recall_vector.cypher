// P07.T02, vector leg: builders whose headline and summary sit nearest the brief's text.
MATCH (b:Builder)
SEARCH b IN (VECTOR INDEX builder_vec FOR $vector LIMIT $k) SCORE AS score
RETURN b.id AS builder, score
