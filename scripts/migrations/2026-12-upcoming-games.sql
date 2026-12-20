-- Games on the schedule that have not been played yet, from ESPN's scoreboard (syncUpcomingGames in
-- lib/whatif/sync.ts). Custom Adjustments lists them so a result can be set before the game is
-- played. Only games between two Division I teams; a game leaves the table once its day has passed.

CREATE TABLE IF NOT EXISTS upcoming_games (
	game_id text PRIMARY KEY,
	season integer NOT NULL,
	date date NOT NULL,
	home_team_key text NOT NULL,
	away_team_key text NOT NULL,
	neutral_site boolean NOT NULL DEFAULT false
);

CREATE INDEX IF NOT EXISTS upcoming_games_season_date ON upcoming_games (season, date);
