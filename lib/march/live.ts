// Gathers what ./build.ts needs for the season in progress: box scores (espn_team_box,
// espn_player_box, kept by ./box-sync.ts), the rankings, Bracket Matrix's projected field,
// BartTorvik's tempo and the AP poll.
import { PostgresService } from '../database';
import { getBracketMatrixField } from '../rankings/profile';
import { getRankings } from '../rankings/rankings';
import { getCurrentSeason, seasonFullYear } from '../season';
import type { MarchInputs, RankRow } from './build';
import type { PlayerGame, TeamGame } from './features';

const db = PostgresService.getInstance();

const easternDate = (d: Date) => d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' });

type Official = [teamKey: string, points: number][];

/** Rank by points; teams level on points share the place */
const ranksByPoints = (official: Official) =>
	new Map(official.map(([team, points]) => [team, { rank: 1 + official.filter(([, p]) => p > points).length, points }]));

/**
 * The AP poll for the checklist. Preseason: rank and points from the voters' ballots (ap_polls).
 * Now: ap_rankings, as on the rankings page, unless the ballots hold a newer poll (a database whose
 * ESPN poll has not been refreshed).
 */
async function apPoll(season: number, rankings: { team_key: string; ap_rank?: number | null }[]) {
	const now: Record<string, number> = {};
	for (const r of rankings) if (r.ap_rank) now[r.team_key] = r.ap_rank;
	const pre: MarchInputs['apPre'] = {};
	try {
		const [polls, [stored]] = await Promise.all([
			db.query<{ week: string; date: string; official: Official }>(`SELECT week, date, official FROM ap_polls WHERE season = $1 ORDER BY date`, [season]),
			db.query<{ date: string | null }>(`SELECT max(date) AS date FROM ap_rankings`)
		]);
		const first = polls.find(p => p.week === 'pre-season') ?? polls[0];
		if (first) for (const [team, v] of ranksByPoints(first.official)) pre[team] = v;
		const latest = polls.at(-1);
		if (latest && (!stored?.date || latest.date.slice(0, 10) > stored.date.slice(0, 10))) {
			for (const key of Object.keys(now)) delete now[key];
			for (const [team, v] of ranksByPoints(latest.official)) if (v.rank <= 25) now[team] = v.rank;
		}
	} catch (e) {
		console.error('[march] could not read the AP ballots:', e);
	}
	return { now, pre };
}

/** Thrown while the season's box scores are still being read in: nothing true can be shown yet. */
export class BoxScoresNotReady extends Error {}

/**
 * Whether the box scores reach the present. The first start of a season reads them a day at a
 * time from Nov 1 (./box-sync.ts, about ten minutes): until the newest one is within three days
 * of the newest finished game, a team's numbers would be from a season cut short.
 */
async function boxScoresReady(year: number): Promise<boolean> {
	const [row] = await db.query<{ box: string | null; games: string | null }>(
		`SELECT (SELECT max(date) FROM espn_team_box WHERE season = $1)::text AS box,
			(SELECT max(date::date) FROM espn_games WHERE season = $1 AND status = 'final')::text AS games`,
		[year]
	);
	if (!row?.box) return false;
	return !row.games || Date.parse(row.box) >= Date.parse(row.games) - 3 * 86_400_000;
}

export async function loadMarchInputs(season = getCurrentSeason()): Promise<MarchInputs> {
	const year = seasonFullYear(season);
	if (!(await boxScoresReady(year))) throw new BoxScoresNotReady(`box scores for ${year} are still being read in`);
	const [games, players, rankings, field, tempo] = await Promise.all([
		db.query<TeamGame>(
			`SELECT game_id AS "gameId", date, team_id AS "teamId", opp_id AS "oppId", fgm, fga, fg3m, fg3a, ftm, fta, orb, drb, tov, blk
			FROM espn_team_box WHERE season = $1`,
			[year]
		),
		db.query<PlayerGame>(
			`SELECT game_id AS "gameId", team_id AS "teamId", athlete_id AS "athleteId", name, minutes, pts, fgm, fga, fg3m, fg3a, ftm, fta, reb, ast, stl, blk, tov
			FROM espn_player_box WHERE season = $1`,
			[year]
		),
		getRankings(),
		getBracketMatrixField(),
		db.query<{ team_key: string; adj_t: number | string | null }>(
			`SELECT team_key, adj_t FROM barttorvik_rankings
			WHERE season::int = $1 AND date = (SELECT max(date) FROM barttorvik_rankings WHERE season::int = $1)`,
			[season]
		)
	]);
	const ap = await apPoll(season, rankings);
	return {
		season,
		today: easternDate(new Date()),
		games,
		players,
		rankings: rankings as unknown as RankRow[],
		seeds: field.seeds,
		seedsAsOf: field.updated,
		seedSources: field.sources,
		tempo: Object.fromEntries(tempo.filter(t => t.adj_t !== null).map(t => [t.team_key, Number(t.adj_t)])),
		ap: ap.now,
		apPre: ap.pre
	};
}
