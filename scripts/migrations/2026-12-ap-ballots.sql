-- Every AP voter's ballot, from College Poll Tracker (lib/ap). Past seasons are loaded once from
-- scripts/data/ap-ballots.json.gz; new polls are added weekly by lib/ap/sync.ts.
-- season is the two-digit end year (2026-27 = 27), week the tracker's own name ("week-7").

CREATE TABLE IF NOT EXISTS ap_polls (
	season integer NOT NULL,
	week text NOT NULL,
	date date NOT NULL,
	-- the published poll, best first: [[team_key, points], ...] including others receiving votes
	official jsonb NOT NULL,
	PRIMARY KEY (season, week)
);

CREATE TABLE IF NOT EXISTS ap_voters (
	voter text PRIMARY KEY,
	name text NOT NULL,
	outlet text NOT NULL DEFAULT ''
);

-- team_keys: the ballot in order, 1st to 25th. Empty when the voter sent none that week.
CREATE TABLE IF NOT EXISTS ap_ballots (
	season integer NOT NULL,
	week text NOT NULL,
	voter text NOT NULL,
	team_keys text[] NOT NULL,
	PRIMARY KEY (season, week, voter)
);
