-- Two teams can tie in the AP poll (Dec 21, 2026: Vanderbilt and Florida, both 8th). ap_rankings allowed
-- one team per rank per day, so the second tied team replaced the first and the site showed no AP rank
-- for Vanderbilt. This drops that rule, whether it was made as a constraint or as a unique index.
-- updateApPollRankings (lib/espn/ap-poll.ts) now replaces the day's rows as a set.

DO $$
DECLARE
	c record;
BEGIN
	IF to_regclass('ap_rankings') IS NULL THEN
		RETURN;
	END IF;

	FOR c IN
		SELECT con.conname AS name
		FROM pg_constraint con
		WHERE con.conrelid = 'ap_rankings'::regclass
			AND con.contype = 'u'
			AND (
				SELECT array_agg(a.attname::text ORDER BY a.attname::text)
				FROM unnest(con.conkey) AS k
				JOIN pg_attribute a ON a.attrelid = con.conrelid AND a.attnum = k
			) = ARRAY['date', 'rank']
	LOOP
		EXECUTE format('ALTER TABLE ap_rankings DROP CONSTRAINT %I', c.name);
	END LOOP;

	FOR c IN
		SELECT i.indexrelid::regclass::text AS name
		FROM pg_index i
		WHERE i.indrelid = 'ap_rankings'::regclass
			AND i.indisunique
			AND NOT i.indisprimary
			AND NOT EXISTS (SELECT 1 FROM pg_constraint con WHERE con.conindid = i.indexrelid)
			AND (
				SELECT array_agg(a.attname::text ORDER BY a.attname::text)
				FROM unnest(i.indkey::int2[]) AS k
				JOIN pg_attribute a ON a.attrelid = i.indrelid AND a.attnum = k
			) = ARRAY['date', 'rank']
	LOOP
		EXECUTE format('DROP INDEX %s', c.name);
	END LOOP;

	-- The dropped rule was also the only index with the date in it; lookups are always by date
	CREATE INDEX IF NOT EXISTS ap_rankings_date ON ap_rankings (date);
END $$;
