// Each team's numbers from the season's box scores, counting every game played so far: the
// features behind three of the four things our rankings miss (the fourth, the roster's record, is
// ./roster.ts). A port of the research's feats.py; the names are the research's so the weights in
// ./static/model.json line up.
import { round } from './num';
import type { MarchPlayerOut } from './types';

/** One team's totals in one game (espn_team_box). Numbers are null when the game has no box score. */
export interface TeamGame {
	gameId: string;
	/** Eastern game day, YYYY-MM-DD */
	date: string;
	teamId: number;
	oppId: number;
	fgm: number | null;
	fga: number | null;
	fg3m: number | null;
	fg3a: number | null;
	ftm: number | null;
	fta: number | null;
	orb: number | null;
	drb: number | null;
	tov: number | null;
	blk: number | null;
}

/** One player's line in one game (espn_player_box) */
export interface PlayerGame {
	gameId: string;
	teamId: number;
	athleteId: number;
	name: string;
	minutes: number;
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

/** A player's season with one team */
export interface PlayerSeason {
	athleteId: number;
	name: string;
	minutes: number;
	games: number;
	points: number;
}

export interface TeamFeatures {
	teamId: number;
	/** Games played */
	n: number;
	/** Share of its own misses the team rebounds, share of opponents' misses, opponents' turnovers per possession, blocks per opponent shot */
	orb: number;
	drb: number;
	ftov: number;
	blk: number;
	/** Regulars who sat out the last game, weighted by minutes and how good they are; and how many */
	missing: number;
	nmiss: number;
	/** Whether the last three games' minutes went to better or worse players than the season's */
	lineup: number;
	players: PlayerSeason[];
	who: TopPlayer[];
	out: MarchPlayerOut[];
}

/** One of the seven players with the most minutes: `sh` is his share of the team's minutes, as players on the floor (1 = never sits) */
export interface TopPlayer {
	athleteId: number;
	n: string;
	sh: number;
}

/** A team needs this many games before its numbers count (feats.py: ten rows, the next game included) */
export const MIN_GAMES = 9;

const nz = (v: number | null | undefined) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const sum = (a: number[]) => a.reduce((x, y) => x + y, 0);

/**
 * A player's game in one number (players.py `gs`): points and the good things, less misses and
 * turnovers. 0 when any part is missing, as for a player who did not play.
 */
export function gameScore(p: PlayerGame): number {
	const parts = [p.pts, p.fgm, p.fga, p.fta, p.ftm, p.reb, p.ast, p.stl, p.blk, p.tov];
	if (parts.some(v => v === null || v === undefined)) return 0;
	return p.pts! + 0.4 * p.fgm! - 0.7 * p.fga! - 0.4 * (p.fta! - p.ftm!) + 0.4 * p.reb! + 0.7 * p.ast! + p.stl! + 0.7 * p.blk! - p.tov!;
}

const byGame = (a: { date: string; gameId: string }, b: { date: string; gameId: string }) =>
	a.date < b.date ? -1 : a.date > b.date ? 1 : Number(a.gameId) - Number(b.gameId);

/**
 * Every team's features after all the games given. Teams with fewer than MIN_GAMES games are left
 * out. `games` holds both teams' rows of each game; `players` every player line of those games.
 */
export function teamFeatures(games: TeamGame[], players: PlayerGame[]): Map<number, TeamFeatures> {
	const rowOf = new Map<string, TeamGame>(games.map(g => [`${g.gameId}:${g.teamId}`, g]));
	const gamesOf = new Map<number, TeamGame[]>();
	for (const g of games) (gamesOf.get(g.teamId) ?? gamesOf.set(g.teamId, []).get(g.teamId)!).push(g);
	const linesOf = new Map<number, PlayerGame[]>();
	for (const p of players) (linesOf.get(p.teamId) ?? linesOf.set(p.teamId, []).get(p.teamId)!).push(p);

	const out = new Map<number, TeamFeatures>();
	for (const [teamId, rows] of gamesOf) {
		if (rows.length < MIN_GAMES) continue;
		rows.sort(byGame);
		const n = rows.length;

		// Season totals; a game without a box score adds nothing but still counts as a game
		const t = { orb: 0, drb: 0, blk: 0, poss: 0, oOrb: 0, oDrb: 0, oTov: 0, oFga: 0 };
		for (const g of rows) {
			const o = rowOf.get(`${g.gameId}:${g.oppId}`);
			t.orb += nz(g.orb);
			t.drb += nz(g.drb);
			t.blk += nz(g.blk);
			// possessions need every part: a game missing one adds none
			if ([g.fga, g.orb, g.tov, g.fta].every(v => v !== null)) t.poss += g.fga! - g.orb! + g.tov! + 0.44 * g.fta!;
			t.oOrb += nz(o?.orb);
			t.oDrb += nz(o?.drb);
			t.oTov += nz(o?.tov);
			t.oFga += nz(o?.fga);
		}

		const lines = linesOf.get(teamId) ?? [];
		const minutes = playerMinutes(rows, lines);
		out.set(teamId, {
			teamId,
			n,
			orb: t.orb / (t.orb + t.oDrb),
			drb: t.drb / (t.drb + t.oOrb),
			ftov: t.oTov / t.poss,
			blk: t.blk / t.oFga,
			missing: minutes.missing,
			nmiss: minutes.nmiss,
			lineup: minutes.lineup,
			players: minutes.seasons,
			who: minutes.who,
			out: minutes.out
		});
	}
	return out;
}

/** Who has played, who sat out the last game, and whether the recent minutes went to better or worse players */
function playerMinutes(rows: TeamGame[], lines: PlayerGame[]) {
	const n = rows.length;
	const gameIndex = new Map(rows.map((g, i) => [g.gameId, i]));
	// in id order, so players level on minutes come out in the same order every time
	const ids = [...new Set(lines.map(l => l.athleteId))].sort((a, b) => a - b);
	const col = new Map(ids.map((id, i) => [id, i]));
	// minutes and game score, game by player
	const M = rows.map(() => new Array<number>(ids.length).fill(0));
	const Q = rows.map(() => new Array<number>(ids.length).fill(0));
	const name = new Map<number, string>();
	const season = new Map<number, PlayerSeason>();
	for (const l of lines) {
		const i = gameIndex.get(l.gameId);
		if (i === undefined) continue;
		const j = col.get(l.athleteId)!;
		M[i][j] += l.minutes;
		Q[i][j] += gameScore(l);
		name.set(l.athleteId, l.name);
		const s = season.get(l.athleteId) ?? { athleteId: l.athleteId, name: l.name, minutes: 0, games: 0, points: 0 };
		s.minutes += l.minutes;
		s.games += l.minutes > 0 ? 1 : 0;
		s.points += nz(l.pts);
		s.name = l.name;
		season.set(l.athleteId, s);
	}

	const cm = ids.map((_, j) => sum(M.map(r => r[j])));
	const cq = ids.map((_, j) => sum(Q.map(r => r[j])));
	const gpp = ids.map((_, j) => M.filter(r => r[j] > 0).length);
	const tot = Math.max(sum(cm), 1);
	const sh = cm.map(v => v / tot);
	const last3 = ids.map((_, j) => sum(M.slice(Math.max(0, n - 3)).map(r => r[j])));
	const l3tot = Math.max(sum(last3), 1);
	const last = M[n - 1] ?? [];
	const tq = sum(cq) / tot;
	// how good a player is per minute against his team, pulled toward the team's average while his minutes are few
	const pq = ids.map((_, j) => (cq[j] + tq * 150) / (cm[j] + 150) - tq);
	const mpg = ids.map((_, j) => cm[j] / Math.max(gpp[j], 1));
	const lineup = sum(ids.map((_, j) => (last3[j] / l3tot - sh[j]) * pq[j])) * 200;
	// a regular counts as missing only when the last game's box score is whole (the team's minutes add up)
	const lastWhole = sum(last) > 150;
	const sat = ids.map((_, j) => mpg[j] >= 18 && gpp[j] >= 5 && last[j] === 0 && lastWhole);
	const missing = sum(ids.map((_, j) => (sat[j] ? mpg[j] * (pq[j] + tq) : 0)));

	// The page's lists (export3.py): the seven with the most minutes, and regulars who missed the last game.
	// Only games with a box score count here, and a team needs six of them.
	const withBox = new Set(lines.map(l => gameIndex.get(l.gameId)));
	const played = M.filter((_, i) => withBox.has(i));
	let who: TopPlayer[] = [];
	let out: MarchPlayerOut[] = [];
	if (played.length >= 6) {
		const all = sum(cm);
		who = ids
			.map((id, j) => ({ athleteId: id, n: name.get(id) ?? '', min: cm[j] }))
			.sort((a, b) => b.min - a.min)
			.slice(0, 7)
			.map(p => ({ athleteId: p.athleteId, n: p.n, sh: round((p.min / all) * 5, 2) }));
		const final = played[played.length - 1];
		if (sum(final) >= 150)
			out = ids.flatMap((id, j) => {
				if (!(mpg[j] >= 18 && gpp[j] >= 5 && final[j] === 0)) return [];
				const missed = [...played].reverse().findIndex(r => r[j] > 0);
				return [{ n: name.get(id) ?? '', m: round(mpg[j]), p: round(season.get(id)!.points / gpp[j], 1), g: missed }];
			});
	}

	return { missing, nmiss: sat.filter(Boolean).length, lineup, seasons: [...season.values()], who, out };
}
