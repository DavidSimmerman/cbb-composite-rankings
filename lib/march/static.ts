// The research results behind the March pages, as files in ./static (made by
// .localdb/march/build/export_static.py, see scripts/march/README.md). Nothing here changes during
// a season: the live numbers are worked out from box scores and ratings against these.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import championJson from './static/champion.json';
import historyJson from './static/history.json';
import modelJson from './static/model.json';
import type { MarchData, MarchFactorKey } from './types';

/** What teams looked like on one date of the season, and how the rule did for numbers read on that date */
export interface DatedSet {
	/** 'Dec 28', 'Jan 15', ... */
	name: string;
	/** Month and day as one number: 1228, 115, ... */
	md: number;
	/** Spread of each feature's gap between two teams */
	sd: number[];
	/** What a team of a given rating usually has for each feature: [slope, value at rating 0] */
	line: Record<string, [number, number]>;
	/** The rating a roster record usually goes with: [constant, per point of rA, per point of rB] */
	rimp: [number, number, number];
	/** Teams marked up / marked down on this date: how they then played in March against their ranking (points a game), and the gap by season */
	rec: MarchData['rec'];
	/** Each of the four alone: the seasons its marked-up teams did better in March than its marked-down teams */
	seas: Record<MarchFactorKey, [number, boolean][]>;
}

export interface MarchModel {
	/** Feature names, in the order of `w` (after its first two) and DatedSet.sd */
	cs: string[];
	/** The features behind each of the four */
	groups: Record<MarchFactorKey, string[]>;
	/** Share of a group counted on our own rankings */
	comp: Partial<Record<MarchFactorKey, number>>;
	/** [rating gap, home court, then one weight per feature in `cs`] in points of a March game: fitted on what is known on Mar 12 and used all season */
	w: number[];
	/** Spread of each group in points of a March game, before `comp` */
	size: Record<MarchFactorKey, number>;
	/** Win chance per rating point in the tournament odds */
	slope: number;
	dates: DatedSet[];
	tested: MarchData['tested'];
}

export const MODEL = modelJson as unknown as MarchModel;
export const CHAMPION = championJson as unknown as MarchData['champ'] & { model: { a: number; b: number; c: number } };

/** A past tournament team: year, name, seed, wins, offense, defense, tempo (spread units within that field), rating with the four, and two of the four */
export interface PastTeam {
	y: number;
	n: string;
	s: number;
	w: number;
	o: number;
	d: number;
	t: number;
	r: number;
	rost: number;
	poss: number;
}

export const HISTORY: PastTeam[] = (historyJson as unknown as { cols: string[]; rows: (string | number)[][] }).rows.map(row => {
	const cols = (historyJson as unknown as { cols: string[] }).cols;
	return Object.fromEntries(cols.map((c, i) => [c, row[i]])) as unknown as PastTeam;
});

/** Last season's players */
export interface PlayerRecords {
	/** Four-digit year of last season */
	season: number;
	/** By ESPN athlete id: the team he played most for last season (ESPN team id), his minutes and game score there, his threes */
	last: Map<number, { team: number; mn: number; gs: number; m3: number; a3: number }>;
	/** By ESPN team id: last season's minutes and game score of all its players, its final KenPom rating, its name */
	teams: Map<number, { mn: number; gs: number; rating: number | null; name: string | null }>;
}

let players: PlayerRecords | null = null;

export function playerRecords(): PlayerRecords {
	if (players) return players;
	const raw = JSON.parse(gunzipSync(readFileSync(join(process.cwd(), 'lib', 'march', 'static', 'players.json.gz'))).toString('utf8')) as {
		season: number;
		players: [number, number, number, number, number, number][];
		teams: Record<string, [number, number, number | null, string | null]>;
	};
	players = {
		season: raw.season,
		last: new Map(raw.players.map(([id, team, mn, gs, m3, a3]) => [id, { team, mn, gs, m3, a3 }])),
		teams: new Map(Object.entries(raw.teams).map(([id, [mn, gs, rating, name]]) => [Number(id), { mn, gs, rating, name }]))
	};
	return players;
}
