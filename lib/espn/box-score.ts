/* eslint-disable @typescript-eslint/no-explicit-any -- parses untyped ESPN API JSON */
// A finished game's box score from ESPN's game summary: both teams' totals and every player's line.
// The same response feeds espn_games (espn-game.ts); this reads the parts that one leaves out.

export interface TeamBox {
	teamId: number;
	oppId: number;
	home: boolean;
	pts: number | null;
	fgm: number | null;
	fga: number | null;
	fg3m: number | null;
	fg3a: number | null;
	ftm: number | null;
	fta: number | null;
	orb: number | null;
	drb: number | null;
	/** Total turnovers (players' plus the team's), or the players' when ESPN gives no total */
	tov: number | null;
	blk: number | null;
	stl: number | null;
	ast: number | null;
}

export interface PlayerBox {
	athleteId: number;
	teamId: number;
	name: string;
	/** 0 for a player who was listed and did not play */
	minutes: number;
	starter: boolean;
	pts: number | null;
	fgm: number | null;
	fga: number | null;
	fg3m: number | null;
	fg3a: number | null;
	ftm: number | null;
	fta: number | null;
	reb: number | null;
	ast: number | null;
	stl: number | null;
	blk: number | null;
	tov: number | null;
}

export interface BoxScore {
	gameId: string;
	/** Tip-off, as ESPN gives it (UTC) */
	start: string;
	/** Played to the end: false for a game called off or not finished */
	completed: boolean;
	teams: TeamBox[];
	players: PlayerBox[];
}

const SUMMARY = 'https://site.web.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/summary?event=';

const int = (v: unknown): number | null => {
	if (v === null || v === undefined || v === '' || v === '--') return null;
	const n = Number(v);
	return Number.isFinite(n) ? Math.round(n) : null;
};
/** "5-11" -> [5, 11] */
const pair = (v: unknown): [number | null, number | null] => {
	const [made, tried] = String(v ?? '').split('-');
	return [int(made), int(tried)];
};

/** The box score in an ESPN summary response. Throws when the response is not a game. */
export function parseBoxScore(gameId: string, data: any): BoxScore {
	const comp = data?.header?.competitions?.[0];
	if (!comp?.competitors?.length) throw new Error(`game ${gameId}: no game in ESPN's answer`);

	const sides: { id: number; home: boolean; score: number | null }[] = comp.competitors.map((c: any) => ({
		id: Number(c.team?.id ?? c.id),
		home: c.homeAway === 'home',
		score: int(c.score)
	}));
	const other = (id: number) => sides.find(s => s.id !== id)?.id ?? 0;

	const teams: TeamBox[] = sides.map(side => {
		const stats = new Map<string, unknown>(
			(data.boxscore?.teams ?? [])
				.find((t: any) => Number(t.team?.id) === side.id)
				?.statistics?.map((s: any) => [s.name, s.displayValue]) ?? []
		);
		const [fgm, fga] = pair(stats.get('fieldGoalsMade-fieldGoalsAttempted'));
		const [fg3m, fg3a] = pair(stats.get('threePointFieldGoalsMade-threePointFieldGoalsAttempted'));
		const [ftm, fta] = pair(stats.get('freeThrowsMade-freeThrowsAttempted'));
		return {
			teamId: side.id,
			oppId: other(side.id),
			home: side.home,
			pts: side.score,
			fgm,
			fga,
			fg3m,
			fg3a,
			ftm,
			fta,
			orb: int(stats.get('offensiveRebounds')),
			drb: int(stats.get('defensiveRebounds')),
			tov: int(stats.get('totalTurnovers')) ?? int(stats.get('turnovers')),
			blk: int(stats.get('blocks')),
			stl: int(stats.get('steals')),
			ast: int(stats.get('assists'))
		};
	});

	const players: PlayerBox[] = [];
	const seen = new Set<number>();
	for (const team of data.boxscore?.players ?? []) {
		const teamId = Number(team.team?.id);
		for (const block of team.statistics ?? []) {
			const keys: string[] = block.keys ?? [];
			const at = (stats: unknown[], key: string) => stats[keys.indexOf(key)];
			for (const a of block.athletes ?? []) {
				const athleteId = Number(a.athlete?.id);
				// a player listed twice in one game counts once (the first line)
				if (!Number.isFinite(athleteId) || !Number.isFinite(teamId) || seen.has(athleteId)) continue;
				seen.add(athleteId);
				const stats: unknown[] = a.stats ?? [];
				const [fgm, fga] = pair(at(stats, 'fieldGoalsMade-fieldGoalsAttempted'));
				const [fg3m, fg3a] = pair(at(stats, 'threePointFieldGoalsMade-threePointFieldGoalsAttempted'));
				const [ftm, fta] = pair(at(stats, 'freeThrowsMade-freeThrowsAttempted'));
				players.push({
					athleteId,
					teamId,
					name: a.athlete?.displayName ?? a.athlete?.shortName ?? String(athleteId),
					minutes: int(at(stats, 'minutes')) ?? 0,
					starter: !!a.starter,
					pts: int(at(stats, 'points')),
					fgm,
					fga,
					fg3m,
					fg3a,
					ftm,
					fta,
					reb: int(at(stats, 'rebounds')),
					ast: int(at(stats, 'assists')),
					stl: int(at(stats, 'steals')),
					blk: int(at(stats, 'blocks')),
					tov: int(at(stats, 'turnovers'))
				});
			}
		}
	}

	return {
		gameId,
		start: comp.date,
		completed: comp.status?.type?.completed === true,
		teams,
		players
	};
}

export async function fetchBoxScore(gameId: string): Promise<BoxScore> {
	const res = await fetch(SUMMARY + gameId, { signal: AbortSignal.timeout(20_000) });
	if (!res.ok) throw new Error(`game ${gameId}: ESPN answered ${res.status}`);
	return parseBoxScore(gameId, await res.json());
}
