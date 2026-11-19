// mode: write
// P05.T05: moves a confirmation out of `pending`. Guarded, so an answer can only land once.
MATCH (f:Confirmation {id: $id})
WHERE f.state = 'pending'
SET f.state = $state, f.answered_at = $at
RETURN count(f) AS n
