// Keeps espn_team_box and espn_player_box complete: every finished game of the season with at
// least one Division I team, with both teams' totals and every player's line. The March pages
// are worked out from these (./features.ts).
//
// The season is checked a day at a time against ESPN's scoreboard. A day whose games are all
// stored is written to espn_box_days and never asked for again; the last three days are always
// checked, since a box score can be corrected or arrive late. Safe to run again at any time.
import { PostgresService } from '../database';
import { fetchBoxScore, type BoxScore } from '../espn/box-score';
import { getScoreboard } from '../espn/scoreboard';
import { getCurrentSeason, seasonFullYear } from '../season';

const db = PostgresService.getInstance();

/** Games asked for at once, and the pause between groups (ms) */
const AT_ONCE = 4;
const PAUSE = 250;

export interface BoxSyncResult {
	daysChecked: number;
	gamesStored: number;
	playerLines: number;
	/** Called off or never finished: nothing to store */
	notPlayed: number;
	failed: number;
}

const easternDate = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });
const sleep = (ms: number) => new Promise(resolve => setTimeout(resolve, ms));

function daysBetween(from: string, to: string): string[] {
	const out: string[] = [];
	for (let t = Date.parse(`${from}T12:00:00Z`); t <= Date.parse(`${to}T12:00:00Z`); t += 86_400_000)
		out.push(new Date(t).toISOString().slice(0, 10));
	return out;
}

let running: Promise<BoxSyncResult> | null = null;

/** Fills in the box scores the tables are missing. Runs one at a time; a second call waits for the first. */
export function syncBoxScores(season = getCurrentSeason()): Promise<BoxSyncResult> {
	running ??= run(season).finally(() => (running = null));
	return running;
}

async function run(season: number): Promise<BoxSyncResult> {
	const year = seasonFullYear(season);
	const start = `${year - 1}-11-01`;
	const today = easternDate(new Date());
	const end = today < `${year}-04-15` ? today : `${year}-04-15`;
	const recent = easternDate(new Date(Date.now() - 3 * 86_400_000));
	const result: BoxSyncResult = { daysChecked: 0, gamesStored: 0, playerLines: 0, notPlayed: 0, failed: 0 };
	if (end < start) return result;

	let done: Set<string>;
	try {
		done = new Set(
			(await db.query<{ day: string }>(`SELECT day FROM espn_box_days WHERE day >= $1 AND day < $2`, [start, recent])).map(r =>
				r.day.slice(0, 10)
			)
		);
	} catch (e) {
		// no tables: scripts/migrations/2026-12-box-scores.sql has not run
		console.error('[box scores] could not read espn_box_days:', e);
		return result;
	}

	for (const day of daysBetween(start, end)) {
		if (done.has(day)) continue;
		try {
			const settled = await syncDay(day, year, day >= recent, result);
			result.daysChecked++;
			if (settled !== null && day < recent)
				await db.query(
					`INSERT INTO espn_box_days (day, games) VALUES ($1, $2)
					ON CONFLICT (day) DO UPDATE SET games = EXCLUDED.games, checked_at = now()`,
					[day, settled]
				);
		} catch (e) {
			result.failed++;
			console.error(`[box scores] ${day} failed:`, e);
		}
		await sleep(PAUSE);
	}

	console.log(
		`[box scores] season ${season}: checked ${result.daysChecked} day(s), stored ${result.gamesStored} game(s) with ${result.playerLines} player lines, ${result.notPlayed} not played, ${result.failed} failed`
	);
	return result;
}

/** One day's games. Returns how many are stored, or null if any could not be read (the day is tried again next time). */
async function syncDay(day: string, year: number, isRecent: boolean, result: BoxSyncResult): Promise<number | null> {
	const events = (await getScoreboard(day.replaceAll('-', ''))).filter(
		e => e.status.state === 'post' && (e.homeTeam.teamKey || e.awayTeam.teamKey)
	);
	if (!events.length) return 0;

	const ids = events.map(e => e.id);
	// A stored game is left alone, except in the last three days when its numbers are still missing
	const have = new Set(
		(
			await db.query<{ game_id: string }>(
				`SELECT t.game_id FROM espn_team_box t
				WHERE t.game_id = ANY($1)
				GROUP BY t.game_id
				HAVING NOT $2 OR (bool_and(t.fga IS NOT NULL) AND EXISTS (SELECT 1 FROM espn_player_box p WHERE p.game_id = t.game_id))`,
				[ids, isRecent]
			)
		).map(r => r.game_id)
	);
	const missing = ids.filter(id => !have.has(id));

	let stored = have.size;
	let failed = 0;
	for (let i = 0; i < missing.length; i += AT_ONCE) {
		const boxes = await Promise.allSettled(missing.slice(i, i + AT_ONCE).map(id => fetchBoxScore(id)));
		for (const box of boxes) {
			if (box.status === 'rejected') {
				failed++;
				console.error('[box scores]', String(box.reason));
				continue;
			}
			if (!box.value.completed) {
				result.notPlayed++;
				continue;
			}
			try {
				await saveBoxScore(box.value, year);
				stored++;
				result.gamesStored++;
				result.playerLines += box.value.players.length;
			} catch (e) {
				failed++;
				console.error(`[box scores] game ${box.value.gameId} could not be saved:`, e);
			}
		}
		if (i + AT_ONCE < missing.length) await sleep(PAUSE);
	}
	result.failed += failed;
	return failed ? null : stored;
}

/** Replaces a game's rows with what ESPN has now. */
export async function saveBoxScore(box: BoxScore, year: number): Promise<void> {
	const date = easternDate(new Date(box.start));
	const t = box.teams;
	const p = box.players;
	await db.transaction([
		{ query: `DELETE FROM espn_team_box WHERE game_id = $1`, params: [box.gameId] },
		{ query: `DELETE FROM espn_player_box WHERE game_id = $1`, params: [box.gameId] },
		{
			query: `INSERT INTO espn_team_box (game_id, season, date, team_id, opp_id, home, pts, fgm, fga, fg3m, fg3a, ftm, fta, orb, drb, tov, blk, stl, ast)
				SELECT $1, $2, $3, * FROM unnest($4::int[], $5::int[], $6::boolean[], $7::int[], $8::int[], $9::int[], $10::int[], $11::int[],
					$12::int[], $13::int[], $14::int[], $15::int[], $16::int[], $17::int[], $18::int[], $19::int[])`,
			params: [
				box.gameId,
				year,
				date,
				t.map(x => x.teamId),
				t.map(x => x.oppId),
				t.map(x => x.home),
				t.map(x => x.pts),
				t.map(x => x.fgm),
				t.map(x => x.fga),
				t.map(x => x.fg3m),
				t.map(x => x.fg3a),
				t.map(x => x.ftm),
				t.map(x => x.fta),
				t.map(x => x.orb),
				t.map(x => x.drb),
				t.map(x => x.tov),
				t.map(x => x.blk),
				t.map(x => x.stl),
				t.map(x => x.ast)
			]
		},
		{
			query: `INSERT INTO espn_player_box (game_id, season, date, athlete_id, team_id, name, minutes, starter, pts, fgm, fga, fg3m, fg3a, ftm, fta, reb, ast, stl, blk, tov)
				SELECT $1, $2, $3, * FROM unnest($4::bigint[], $5::int[], $6::text[], $7::int[], $8::boolean[], $9::int[], $10::int[], $11::int[],
					$12::int[], $13::int[], $14::int[], $15::int[], $16::int[], $17::int[], $18::int[], $19::int[], $20::int[])`,
			params: [
				box.gameId,
				year,
				date,
				p.map(x => x.athleteId),
				p.map(x => x.teamId),
				p.map(x => x.name),
				p.map(x => x.minutes),
				p.map(x => x.starter),
				p.map(x => x.pts),
				p.map(x => x.fgm),
				p.map(x => x.fga),
				p.map(x => x.fg3m),
				p.map(x => x.fg3a),
				p.map(x => x.ftm),
				p.map(x => x.fta),
				p.map(x => x.reb),
				p.map(x => x.ast),
				p.map(x => x.stl),
				p.map(x => x.blk),
				p.map(x => x.tov)
			]
		}
	]);
}
