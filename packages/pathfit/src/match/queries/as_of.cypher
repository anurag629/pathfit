// The month the data describes ("2026-11"). Recency and time zone offsets use it, not the clock.
MATCH (s:Source)
WHERE s.as_of IS NOT NULL
RETURN max(s.as_of) AS as_of
