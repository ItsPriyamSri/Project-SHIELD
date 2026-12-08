-- Hot lookups found in review: frame ownership check and FK cascades by candidate, scan subquery,
-- and "is this match already in a case" (match_ids @> / = ANY).
CREATE INDEX IF NOT EXISTS matches_candidate ON matches(candidate_id);
CREATE INDEX IF NOT EXISTS matches_scan ON matches(scan_id);
CREATE INDEX IF NOT EXISTS cases_match_ids ON cases USING gin (match_ids);
