// One season's inputs for the What-If page: every finished Division I game, the games still to be
// played, each model's latest published ratings and its preseason ratings. Server only (reads the database); the page fetches
// it once from /api/whatif and does the rest in the browser.
import { PostgresService } from '../database';
import { getRatingScale } from '../rankings/rating-scale';
import { getSeasonSnapshot } from '../rankings/snapshot';
import { seasonFullYear } from '../season';
import type { EfficiencyModelKey } from './models';
import type { GameRow, PublishedModel, UpcomingRow, WhatIfPayload, WhatIfTeam } from './whatif';

const db = PostgresService.getInstance();

interface GameDbRow {
	game_id: string;
	date: string;
	home_team_key: string;
	away_team_key: string;
	home_score: number;
	away_score: number;
	neutral_site: boolean | null;
	h_fga: number | null;
	h_orb: number | null;
	h_to: number | null;
	h_fta: number | null;
	a_fga: number | null;
	a_orb: number | null;
	a_to: number | null;
	a_fta: number | null;
}

// Possessions the way KenPom and T-Rank count them: FGA - offensive rebounds + turnovers + 0.475 x FTA,
// averaged over the two teams. (espn_games' own "possessions" stat uses 0.44 and one team only.)
function possessions(r: GameDbRow): number {
	const side = (fga: number | null, orb: number | null, to: number | null, fta: number | null) =>
		fga == null || orb == null || to == null || fta == null ? NaN : fga - orb + to + 0.475 * fta;
	const p = (side(r.h_fga, r.h_orb, r.h_to, r.h_fta) + side(r.a_fga, r.a_orb, r.a_to, r.a_fta)) / 2;
	return Number.isFinite(p) && p > 30 ? Math.round(p * 100) / 100 : 0;
}

async function loadGames(season: number): Promise<GameDbRow[]> {
	const stat = (side: 'home' | 'away', name: string) => `NULLIF(${side}_stats->>'${name}', '')::float`;
	const query = (neutral: string) => `
		SELECT game_id, date, home_team_key, away_team_key, home_score, away_score, ${neutral} AS neutral_site,
			${stat('home', 'field_goals_attempted')} AS h_fga, ${stat('home', 'offensive_rebounds')} AS h_orb,
			COALESCE(${stat('home', 'total_turnovers')}, ${stat('home', 'turnovers')}) AS h_to, ${stat('home', 'free_throws_attempted')} AS h_fta,
			${stat('away', 'field_goals_attempted')} AS a_fga, ${stat('away', 'offensive_rebounds')} AS a_orb,
			COALESCE(${stat('away', 'total_turnovers')}, ${stat('away', 'turnovers')}) AS a_to, ${stat('away', 'free_throws_attempted')} AS a_fta
		FROM espn_games
		WHERE season = $1 AND status = 'final' AND home_score + away_score > 0 AND home_score <> away_score
		ORDER BY date, game_id`;
	try {
		return await db.query<GameDbRow>(query('neutral_site'), [seasonFullYear(season)]);
	} catch (e) {
		// 42703: no neutral_site column yet (scripts/migrations/2026-12-espn-games-neutral-site.sql)
		if ((e as { code?: string }).code !== '42703') throw e;
		return db.query<GameDbRow>(query('NULL::boolean'), [seasonFullYear(season)]);
	}
}

interface UpcomingDbRow {
	game_id: string;
	date: string;
	home_team_key: string;
	away_team_key: string;
	neutral_site: boolean;
}

/** Games on the schedule from today (Eastern) on that have no final score saved. */
async function loadUpcoming(season: number): Promise<UpcomingDbRow[]> {
	try {
		return await db.query<UpcomingDbRow>(
			`SELECT u.game_id, u.date::text AS date, u.home_team_key, u.away_team_key, u.neutral_site
			FROM upcoming_games u
			WHERE u.season = $1 AND u.date >= (now() AT TIME ZONE 'America/New_York')::date
				AND NOT EXISTS (SELECT 1 FROM espn_games g WHERE g.game_id = u.game_id AND g.status = 'final')
			ORDER BY u.date, u.game_id`,
			[seasonFullYear(season)]
		);
	} catch (e) {
		// 42P01: no upcoming_games table yet (scripts/migrations/2026-12-upcoming-games.sql)
		if ((e as { code?: string }).code !== '42P01') throw e;
		return [];
	}
}

// `ranks`: the model's own overall / offense / defense rank columns. The z-score of a number is in
// the column named after it plus `_zscore`.
const MODEL_TABLES: Record<EfficiencyModelKey, { table: string; off: string; def: string; rating: string; ranks: [string, string, string] }> = {
	kp: {
		table: 'kenpom_rankings',
		off: 'offensive_rating',
		def: 'defensive_rating',
		rating: 'net_rating',
		ranks: ['rank', 'offensive_rating_rank', 'defensive_rating_rank']
	},
	em: { table: 'evanmiya_rankings', off: 'o_rate', def: 'd_rate', rating: 'relative_rating', ranks: ['relative_ranking', 'off_rank', 'def_rank'] },
	bt: { table: 'barttorvik_rankings', off: 'adjoe', def: 'adjde', rating: 'barthag', ranks: ['barthag_rank', 'adjoe_rank', 'adjde_rank'] }
};

interface RatingRow {
	team_key: string;
	date: string;
	off: number | null;
	def: number | null;
}

/** A model's ratings from before the season's first game: its last snapshot on or before that day. */
async function loadPreseason(model: EfficiencyModelKey, season: number, firstGame: string): Promise<RatingRow[]> {
	const { table, off, def } = MODEL_TABLES[model];
	return db.query<RatingRow>(
		`SELECT team_key, date, ${off} AS off, ${def} AS def FROM ${table}
		WHERE season::int = $1
			AND date = (SELECT MAX(date) FROM ${table} WHERE season::int = $1 AND date <= $2)`,
		[season, firstGame]
	);
}

async function build(seasonArg?: number): Promise<WhatIfPayload> {
	const snapshot = await getSeasonSnapshot(seasonArg);
	const season = snapshot.season;

	// KenPom's list is the team list, as everywhere else on the site
	const teams: WhatIfTeam[] = snapshot.kenPom.map(t => ({ key: t.team_key, name: t.team, conf: t.conference }));
	const index = new Map(teams.map((t, i) => [t.key, i]));

	const [gameRows, upcomingRows] = await Promise.all([loadGames(season), loadUpcoming(season)]);
	const games: GameRow[] = [];
	for (const r of gameRows) {
		const home = index.get(r.home_team_key);
		const away = index.get(r.away_team_key);
		if (home === undefined || away === undefined) continue; // a non-Division I opponent
		games.push([r.game_id, String(r.date).slice(0, 10), home, away, r.neutral_site ? 1 : 0, r.home_score, r.away_score, possessions(r)]);
	}

	const upcoming: UpcomingRow[] = [];
	for (const r of upcomingRows) {
		const home = index.get(r.home_team_key);
		const away = index.get(r.away_team_key);
		if (home === undefined || away === undefined) continue;
		upcoming.push([r.game_id, String(r.date).slice(0, 10), home, away, r.neutral_site ? 1 : 0]);
	}

	const align = <T extends { team_key: string }>(rows: T[], pick: (row: T) => unknown): (number | null)[] => {
		const out = new Array<number | null>(teams.length).fill(null);
		for (const row of rows) {
			const i = index.get(row.team_key);
			const v = Number(pick(row));
			if (i !== undefined && pick(row) != null && Number.isFinite(v)) out[i] = v;
		}
		return out;
	};
	type Row = { team_key: string; date: string } & Record<string, unknown>;
	const published = (rows: unknown[], key: EfficiencyModelKey): PublishedModel | null => {
		const list = rows as Row[];
		if (!list.length) return null;
		const cols = MODEL_TABLES[key];
		return {
			date: String(list[0].date).slice(0, 10),
			off: align(list, r => r[cols.off]),
			def: align(list, r => r[cols.def]),
			rating: align(list, r => r[cols.rating]),
			rank: align(list, r => r[cols.ranks[0]]),
			offRank: align(list, r => r[cols.ranks[1]]),
			defRank: align(list, r => r[cols.ranks[2]]),
			z: align(list, r => r[`${cols.rating}_zscore`]),
			offZ: align(list, r => r[`${cols.off}_zscore`]),
			defZ: align(list, r => r[`${cols.def}_zscore`])
		};
	};

	const firstGame = games.length ? games[0][1] : new Date().toISOString().slice(0, 10);
	const [kpPre, emPre, btPre, ratingScale] = await Promise.all([
		loadPreseason('kp', season, firstGame),
		loadPreseason('em', season, firstGame),
		loadPreseason('bt', season, firstGame),
		getRatingScale()
	]);
	const preseason = (rows: RatingRow[]) =>
		rows.length ? { date: String(rows[0].date).slice(0, 10), off: align(rows, r => r.off), def: align(rows, r => r.def) } : null;

	return {
		season,
		teams,
		games,
		upcoming,
		published: {
			kp: published(snapshot.kenPom, 'kp'),
			em: published(snapshot.evanMiya, 'em'),
			bt: published(snapshot.bartTorvik, 'bt'),
			net: snapshot.net.length
				? {
						date: String(snapshot.net[0].date).slice(0, 10),
						rank: align(snapshot.net, r => r.rank),
						z: align(snapshot.net, r => r.rank_zscore)
					}
				: null
		},
		preseason: { kp: preseason(kpPre), em: preseason(emPre), bt: preseason(btPre) },
		ratingScale,
		generatedAt: new Date().toISOString()
	};
}

// The payload only changes when a scraper runs or a game is saved; one build serves everyone for a while
const TTL_MS = 5 * 60 * 1000;
const cache = new Map<string, { at: number; payload: Promise<WhatIfPayload> }>();

/** Drop the cached payload (the game sync calls this after adding games). */
export function invalidateWhatIfCache(): void {
	cache.clear();
}

export function getWhatIfPayload(season?: number): Promise<WhatIfPayload> {
	const key = String(season ?? 'latest');
	const hit = cache.get(key);
	if (hit && Date.now() - hit.at < TTL_MS) return hit.payload;
	const payload = build(season).catch(e => {
		cache.delete(key);
		throw e;
	});
	cache.set(key, { at: Date.now(), payload });
	return payload;
}
