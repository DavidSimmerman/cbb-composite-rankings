-- Whether a game was played at a neutral site, from ESPN. The What-If models (lib/whatif) need it:
-- home-court advantage only applies when one team is really at home. New games get it when they are
-- saved; older rows are filled by syncSeasonGames (lib/whatif/sync.ts). NULL = not known yet, read
-- as a normal home game.

ALTER TABLE espn_games ADD COLUMN IF NOT EXISTS neutral_site boolean;
