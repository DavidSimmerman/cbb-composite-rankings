// Keeps espn_games complete enough for the What-If models: every finished Division I game of the
// season, each with its neutral-site flag. The daily job only saves yesterday's games, so a day it
// missed (or a team added to the ESPN id map later) leaves holes that would skew the ratings.
// Also keeps upcoming_games: the rest of the season's schedule, so results can be set for games
// that have not been played.
import { PostgresService } from '../database';
import { refetchGames } from '../espn/espn-game';
import { getScoreboard } from '../espn/scoreboard';
import { getCurrentSeason, seasonFullYear } from '../season';
import { invalidateWhatIfCache } from './data';

const db = PostgresService.getInstance();

// Days already seen with no Division I games (Christmas, the odd off day): no need to ask again
const emptyDays = new Set<string>();
let running: Promise<SyncResult> | null = null;

export interface SyncResult {
	daysChecked: number;
	gamesAdded: number;
	flagsSet: number;
}

const easternDate = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

function daysBetween(from: string, to: string): string[] {
	const out: string[] = [];
	for (let t = Date.parse(`${from}T12:00:00Z`); t <= Date.parse(`${to}T12:00:00Z`); t += 86_400_000)
		out.push(new Date(t).toISOString().slice(0, 10));
	return out;
}

/**
 * Checks the season day by day against ESPN's scoreboard and fills what is missing. Only days that
 * need it are fetched: days with no stored games, games without a neutral-site flag or games not
 * yet final, plus the last three days. Runs one at a time; a second call waits for the first.
 */
export function syncSeasonGames(season = getCurrentSeason()): Promise<SyncResult> {
	running ??= run(season).finally(() => (running = null));
	return running;
}

async function run(season: number): Promise<SyncResult> {
	const year = seasonFullYear(season);
	const start = `${year - 1}-11-01`;
	const yesterday = easternDate(new Date(Date.now() - 86_400_000));
	const recent = easternDate(new Date(Date.now() - 3 * 86_400_000));
	const result: SyncResult = { daysChecked: 0, gamesAdded: 0, flagsSet: 0 };
	if (yesterday < start) return result;

	let stored: { date: string; games: number; flagged: number; open: number }[];
	try {
		stored = await db.query(
			`SELECT date, count(*)::int AS games, count(neutral_site)::int AS flagged,
				(count(*) FILTER (WHERE status <> 'final'))::int AS open
			FROM espn_games WHERE season = $1 GROUP BY date`,
			[year]
		);
	} catch (e) {
		// no neutral_site column: scripts/migrations/2026-12-espn-games-neutral-site.sql hasn't run
		console.error('[whatif sync] could not read espn_games:', e);
		return result;
	}
	const byDate = new Map(stored.map(r => [r.date.slice(0, 10), r]));

	const days = daysBetween(start, yesterday).filter(day => {
		const row = byDate.get(day);
		if (!row) return !emptyDays.has(day);
		return row.flagged < row.games || row.open > 0 || day >= recent;
	});

	for (const day of days) {
		try {
			const events = (await getScoreboard(day.replaceAll('-', ''))).filter(
				e => e.homeTeam.teamKey && e.awayTeam.teamKey && e.status.state === 'post'
			);
			result.daysChecked++;
			if (!events.length) {
				if (!byDate.has(day)) emptyDays.add(day);
				continue;
			}

			const ids = events.map(e => e.id);
			const have = new Set(
				(await db.query<{ game_id: string }>(`SELECT game_id FROM espn_games WHERE game_id = ANY($1) AND status = 'final'`, [ids])).map(
					r => r.game_id
				)
			);
			const missing = ids.filter(id => !have.has(id));
			if (missing.length) {
				// fetches each game's box score from ESPN and saves it (with its neutral-site flag)
				result.gamesAdded += await refetchGames(missing);
			}

			const flagged = await db.query<{ game_id: string }>(
				`UPDATE espn_games g SET neutral_site = v.neutral
				FROM unnest($1::text[], $2::boolean[]) AS v(game_id, neutral)
				WHERE g.game_id = v.game_id AND g.neutral_site IS DISTINCT FROM v.neutral
				RETURNING g.game_id`,
				[ids, events.map(e => e.neutralSite)]
			);
			result.flagsSet += flagged.length;
		} catch (e) {
			console.error(`[whatif sync] ${day} failed:`, e);
		}
		await new Promise(resolve => setTimeout(resolve, 300));
	}

	if (result.gamesAdded || result.flagsSet) invalidateWhatIfCache();
	console.log(
		`[whatif sync] season ${season}: checked ${result.daysChecked} day(s), added ${result.gamesAdded} game(s), set ${result.flagsSet} neutral-site flag(s)`
	);
	return result;
}

// ── Games not played yet ──

// The national title game is in early April
const lastDayOfSeason = (year: number) => `${year}-04-15`;
let runningUpcoming: Promise<number> | null = null;

/**
 * Refreshes upcoming_games from ESPN's scoreboard: every game from today to the end of the season
 * that has not tipped off, between two Division I teams. A day ESPN could not be read for keeps
 * what it had. Returns how many games are listed. Runs one at a time, like syncSeasonGames.
 */
export function syncUpcomingGames(season = getCurrentSeason()): Promise<number> {
	runningUpcoming ??= runUpcoming(season).finally(() => (runningUpcoming = null));
	return runningUpcoming;
}

async function runUpcoming(season: number): Promise<number> {
	const year = seasonFullYear(season);
	const today = easternDate(new Date());
	const first = today < `${year - 1}-11-01` ? `${year - 1}-11-01` : today;

	const games = new Map<string, { date: string; home: string; away: string; neutral: boolean }>();
	const daysRead: string[] = [];
	for (const day of daysBetween(first, lastDayOfSeason(year))) {
		try {
			const events = await getScoreboard(day.replaceAll('-', ''));
			daysRead.push(day);
			for (const e of events) {
				const home = e.homeTeam.teamKey;
				const away = e.awayTeam.teamKey;
				if (e.status.state === 'pre' && home && away && home !== away) games.set(e.id, { date: day, home, away, neutral: e.neutralSite });
			}
		} catch (e) {
			console.error(`[whatif sync] upcoming games for ${day} failed:`, e);
		}
		await new Promise(resolve => setTimeout(resolve, 200));
	}

	const ids = [...games.keys()];
	const rows = [...games.values()];
	try {
		if (ids.length)
			await db.query(
				`INSERT INTO upcoming_games (game_id, season, date, home_team_key, away_team_key, neutral_site)
				SELECT v.game_id, $2::int, v.date, v.home, v.away, v.neutral
				FROM unnest($1::text[], $3::date[], $4::text[], $5::text[], $6::boolean[]) AS v(game_id, date, home, away, neutral)
				ON CONFLICT (game_id) DO UPDATE SET season = EXCLUDED.season, date = EXCLUDED.date,
					home_team_key = EXCLUDED.home_team_key, away_team_key = EXCLUDED.away_team_key, neutral_site = EXCLUDED.neutral_site`,
				[ids, year, rows.map(r => r.date), rows.map(r => r.home), rows.map(r => r.away), rows.map(r => r.neutral)]
			);
		// Gone: days that have passed, and games ESPN no longer lists on a day it was read for
		await db.query(
			`DELETE FROM upcoming_games
			WHERE season = $1 AND (date < $2::date OR (date = ANY($3::date[]) AND NOT (game_id = ANY($4::text[]))))`,
			[year, today, daysRead, ids]
		);
	} catch (e) {
		// no upcoming_games table: scripts/migrations/2026-12-upcoming-games.sql hasn't run
		console.error('[whatif sync] could not save upcoming games:', e);
		return 0;
	}
	invalidateWhatIfCache();
	console.log(`[whatif sync] season ${season}: ${ids.length} upcoming game(s) listed from ${daysRead.length} day(s)`);
	return ids.length;
}
