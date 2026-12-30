-- Box scores of every finished game with at least one Division I team, from ESPN's game summary
-- (syncBoxScores in lib/march/box-sync.ts). The March pages work out each team's numbers from
-- these: lib/march/features.ts. Unlike espn_games, games against teams outside Division I are
-- kept too (the research behind the March factors counted them), so teams are stored by ESPN id.
-- Only new tables, nothing else is touched, so this cannot fail on a database that lacks a table.

-- One row per team per game. Numbers are null when ESPN has no box score for the game.
CREATE TABLE IF NOT EXISTS espn_team_box (
	game_id text NOT NULL,
	team_id integer NOT NULL,
	opp_id integer NOT NULL,
	season integer NOT NULL,
	date date NOT NULL,
	home boolean NOT NULL,
	pts integer,
	fgm integer,
	fga integer,
	fg3m integer,
	fg3a integer,
	ftm integer,
	fta integer,
	orb integer,
	drb integer,
	tov integer,
	blk integer,
	stl integer,
	ast integer,
	PRIMARY KEY (game_id, team_id)
);

CREATE INDEX IF NOT EXISTS espn_team_box_season_date ON espn_team_box (season, date);

-- One row per player listed in the box score, whether he played or not (minutes 0).
CREATE TABLE IF NOT EXISTS espn_player_box (
	game_id text NOT NULL,
	athlete_id bigint NOT NULL,
	team_id integer NOT NULL,
	season integer NOT NULL,
	date date NOT NULL,
	name text NOT NULL,
	minutes integer NOT NULL DEFAULT 0,
	starter boolean NOT NULL DEFAULT false,
	pts integer,
	fgm integer,
	fga integer,
	fg3m integer,
	fg3a integer,
	ftm integer,
	fta integer,
	reb integer,
	ast integer,
	stl integer,
	blk integer,
	tov integer,
	PRIMARY KEY (game_id, athlete_id)
);

CREATE INDEX IF NOT EXISTS espn_player_box_season_team ON espn_player_box (season, team_id);

-- Days whose finished games are all stored, so the sync does not ask ESPN for them again.
CREATE TABLE IF NOT EXISTS espn_box_days (
	day date PRIMARY KEY,
	games integer NOT NULL,
	checked_at timestamptz NOT NULL DEFAULT now()
);
