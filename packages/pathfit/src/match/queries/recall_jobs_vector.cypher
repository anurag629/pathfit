// P07.T08, vector leg: jobs whose title and summary sit nearest the builder's own text.
MATCH (j:Job)
SEARCH j IN (VECTOR INDEX job_vec FOR $vector LIMIT $k) SCORE AS score
RETURN j.id AS job, score
