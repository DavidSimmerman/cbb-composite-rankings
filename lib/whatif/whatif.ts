// What-If: re-runs the four recreated models (lib/whatif/models.ts) on an edited set of games and
// rebuilds the composite from them. Pure and client-safe: the page loads one season's games and
// published ratings (lib/whatif/data.ts) and everything here runs in the browser.
//
// Two ways to read the result:
//   anchored (default)  what-if = the real published rating + the change the recreation predicts.
//                       With no edits it equals the published numbers exactly.
//   recreated           the recreation's own numbers, before and after.
import { barthag, solveEfficiency, solveResults, type EngineGame } from './engine';
import { EFFICIENCY_MODELS, EM_UNIT, NET_MODEL, netScore, priorFor, type EfficiencyModelKey, type ModelKey } from './models';

export interface WhatIfTeam {
	key: string;
	name: string;
	conf: string;
}

export interface WhatIfGame {
	id: string;
	/** Eastern date, YYYY-MM-DD */
	date: string;
	/** Team indexes */
	home: number;
	away: number;
	neutral: boolean;
	homePts: number;
	awayPts: number;
	/** Possessions; 0 when the box score is missing (an estimate is used) */
	poss: number;
}

/** A game on the schedule that has not been played */
export interface UpcomingGame {
	id: string;
	/** Eastern date, YYYY-MM-DD */
	date: string;
	/** Team indexes */
	home: number;
	away: number;
	neutral: boolean;
}

export interface PublishedModel {
	/** Day the snapshot was saved */
	date: string;
	off: (number | null)[];
	def: (number | null)[];
	rating: (number | null)[];
	/** The model's own overall / offense / defense ranks: they order teams its rounded numbers tie */
	rank?: (number | null)[];
	offRank?: (number | null)[];
	defRank?: (number | null)[];
	/** The z-scores saved with the ratings, which the site's composite averages (a good defense is positive) */
	z?: (number | null)[];
	offZ?: (number | null)[];
	defZ?: (number | null)[];
}

export interface WhatIfData {
	season: number;
	teams: WhatIfTeam[];
	/** Finished games between two Division I teams, oldest first */
	games: WhatIfGame[];
	/** Games between two Division I teams still to be played, soonest first */
	upcoming: UpcomingGame[];
	/** Latest published ratings (null: that model has nothing this season) */
	published: {
		kp: PublishedModel | null;
		em: PublishedModel | null;
		bt: PublishedModel | null;
		net: { date: string; rank: (number | null)[]; z?: (number | null)[] } | null;
	};
	/** Each model's ratings before the first game (null: none saved) */
	preseason: Record<EfficiencyModelKey, { date: string; off: (number | null)[]; def: (number | null)[] } | null>;
	/** Ends of the 0-100 composite rating (lib/rankings/rating-scale.ts) */
	ratingScale: { min: number; max: number } | null;
}

/** Games travel as rows, not objects: [id, date, home, away, neutral, homePts, awayPts, possessions] */
export type GameRow = [string, string, number, number, 0 | 1, number, number, number];

/** Games not played yet travel as [id, date, home, away, neutral] */
export type UpcomingRow = [string, string, number, number, 0 | 1];

/** What /api/whatif returns */
export type WhatIfPayload = Omit<WhatIfData, 'games' | 'upcoming'> & {
	games: GameRow[];
	upcoming: UpcomingRow[];
	/** When this was read from the database */
	generatedAt: string;
};

export function unpackGames(rows: GameRow[]): WhatIfGame[] {
	return rows.map(([id, date, home, away, neutral, homePts, awayPts, poss]) => ({
		id,
		date,
		home,
		away,
		neutral: neutral === 1,
		homePts,
		awayPts,
		poss
	}));
}

/** The /api/whatif payload as the functions here take it. */
export function unpackPayload(p: WhatIfPayload): WhatIfData {
	return {
		...p,
		games: unpackGames(p.games),
		upcoming: (p.upcoming ?? []).map(([id, date, home, away, neutral]) => ({ id, date, home, away, neutral: neutral === 1 }))
	};
}

export type GameEdit = { type: 'remove' } | { type: 'score'; homePts: number; awayPts: number };

export interface AddedGame {
	id: string;
	date: string;
	home: number;
	away: number;
	neutral: boolean;
	homePts: number;
	awayPts: number;
}

export interface Scenario {
	/** Changes to real games, by game id */
	edits: Record<string, GameEdit>;
	/** Games that were never played */
	added: AddedGame[];
	/** Results set for games on the schedule that have not been played yet, by game id */
	future: Record<string, { homePts: number; awayPts: number }>;
	/** Only count games on or after / on or before these dates (null = no limit) */
	from: string | null;
	to: string | null;
	/** Blend in each model's preseason rating the way the model does */
	preseason: boolean;
	/** Weight recent games more, the way each model does */
	recency: boolean;
	/** Venues that count */
	venues: { home: boolean; neutral: boolean };
	/** Which games count by conference */
	conference: 'all' | 'conference' | 'nonconference';
}

export const DEFAULT_SCENARIO: Scenario = {
	edits: {},
	added: [],
	future: {},
	from: null,
	to: null,
	preseason: true,
	recency: true,
	venues: { home: true, neutral: true },
	conference: 'all'
};

export function isDefaultScenario(s: Scenario): boolean {
	return (
		Object.keys(s.edits).length === 0 &&
		s.added.length === 0 &&
		Object.keys(s.future).length === 0 &&
		!s.from &&
		!s.to &&
		s.preseason &&
		s.recency &&
		s.venues.home &&
		s.venues.neutral &&
		s.conference === 'all'
	);
}

export const MODEL_KEYS: ModelKey[] = ['kp', 'em', 'bt', 'net'];

/**
 * The models the real composite is built from: those with ratings published this season. A model
 * with nothing published (NET before its first release) is left out of the composite by default,
 * as on the rankings page, though its recreation is still shown.
 */
export function publishedModels(data: WhatIfData): ModelKey[] {
	const keys = MODEL_KEYS.filter(k => data.published[k]);
	return keys.length ? keys : [...MODEL_KEYS];
}

/** One model's numbers for every team, in that model's published units */
export interface ModelTable {
	/** KenPom AdjEM, EvanMiya rating, T-Rank Barthag; for NET an internal score (only its rank is meaningful) */
	rating: Float64Array;
	rank: Int32Array;
	/** null for NET */
	off: Float64Array | null;
	def: Float64Array | null;
	offRank: Int32Array | null;
	defRank: Int32Array | null;
	/** What the composite averages: z-scores of the rating (NET: of the rank), offense and defense, a good defense positive */
	z: Float64Array;
	offZ: Float64Array | null;
	defZ: Float64Array | null;
}

export interface CompositeTable {
	z: Float64Array;
	rank: Int32Array;
	offZ: Float64Array;
	offRank: Int32Array;
	defZ: Float64Array;
	defRank: Int32Array;
	/** 0-100 composite rating; NaN when the scale is unknown */
	score: Float64Array;
	/** Points scored / allowed per 70 possessions on KenPom's scale; null without KenPom */
	per70Off: Float64Array | null;
	per70Def: Float64Array | null;
}

export interface WhatIfResult {
	/** null: the model can't be shown (nothing published and recreation unavailable) */
	models: Record<ModelKey, { now: ModelTable; whatIf: ModelTable; anchored: boolean } | null>;
	composite: { now: CompositeTable; whatIf: CompositeTable; sources: ModelKey[] };
	/** Games that counted in the what-if run */
	gamesUsed: number;
}

// ── Dates ──

export function dayNumber(iso: string): number {
	return Math.round(Date.parse(`${iso.slice(0, 10)}T00:00:00Z`) / 86_400_000);
}

// ── Running the recreations ──

interface RawRun {
	eff: Record<EfficiencyModelKey, { off: Float64Array; def: Float64Array; avg: number }>;
	net: Float64Array;
	/** The two halves of the NET score, kept so a nearly identical run can start from them */
	netEff: { off: Float64Array; def: Float64Array };
	netResults: Float64Array;
	gamesUsed: number;
}

function averagePossessions(data: WhatIfData): { team: Float64Array; league: number } {
	const sum = new Float64Array(data.teams.length);
	const count = new Float64Array(data.teams.length);
	let total = 0;
	let n = 0;
	for (const g of data.games) {
		if (!(g.poss > 0)) continue;
		sum[g.home] += g.poss;
		sum[g.away] += g.poss;
		count[g.home]++;
		count[g.away]++;
		total += g.poss;
		n++;
	}
	const league = n ? total / n : 68;
	return { team: Float64Array.from(sum, (s, i) => (count[i] ? s / count[i] : league)), league };
}

const possCache = new WeakMap<WhatIfData, { team: Float64Array; league: number }>();
function possessions(data: WhatIfData) {
	let p = possCache.get(data);
	if (!p) possCache.set(data, (p = averagePossessions(data)));
	return p;
}

/** Whether a game passes the scenario's date, venue and conference filters (edits aside). */
export function gameCounts(data: WhatIfData, s: Scenario, g: { date: string; home: number; away: number; neutral: boolean }): boolean {
	if (s.from && g.date < s.from) return false;
	if (s.to && g.date > s.to) return false;
	if (g.neutral ? !s.venues.neutral : !s.venues.home) return false;
	if (s.conference !== 'all') {
		const same = !!data.teams[g.home].conf && data.teams[g.home].conf === data.teams[g.away].conf;
		if (same !== (s.conference === 'conference')) return false;
	}
	return true;
}

interface GameList {
	games: EngineGame[];
	/** Game id of each entry in `games` */
	ids: string[];
}

function scenarioGameList(data: WhatIfData, s: Scenario): GameList {
	const poss = possessions(data);
	const games: EngineGame[] = [];
	const ids: string[] = [];
	const estimate = (home: number, away: number) => (poss.team[home] + poss.team[away]) / 2;

	for (const g of data.games) {
		if (!gameCounts(data, s, g)) continue;
		const edit = s.edits[g.id];
		if (edit?.type === 'remove') continue;
		games.push({
			home: g.home,
			away: g.away,
			neutral: g.neutral,
			homePts: edit?.type === 'score' ? edit.homePts : g.homePts,
			awayPts: edit?.type === 'score' ? edit.awayPts : g.awayPts,
			poss: g.poss > 0 ? g.poss : estimate(g.home, g.away),
			day: dayNumber(g.date)
		});
		ids.push(g.id);
	}
	for (const g of s.added) {
		if (!gameCounts(data, s, g)) continue;
		games.push({ home: g.home, away: g.away, neutral: g.neutral, homePts: g.homePts, awayPts: g.awayPts, poss: estimate(g.home, g.away), day: dayNumber(g.date) });
		ids.push(g.id);
	}
	for (const g of data.upcoming) {
		const set = s.future[g.id];
		if (!set || !gameCounts(data, s, g)) continue;
		games.push({ home: g.home, away: g.away, neutral: g.neutral, homePts: set.homePts, awayPts: set.awayPts, poss: estimate(g.home, g.away), day: dayNumber(g.date) });
		ids.push(g.id);
	}
	return { games, ids };
}

/** The games a scenario counts, edits applied, as the engine takes them. */
export function scenarioGames(data: WhatIfData, s: Scenario): EngineGame[] {
	return scenarioGameList(data, s).games;
}

function lastDay(data: WhatIfData): number {
	return data.games.length ? dayNumber(data.games[data.games.length - 1].date) : dayNumber(new Date().toISOString());
}

/**
 * Runs the four recreations on a scenario's games. `tweak` re-runs them with some games switched
 * off (weight 0), starting from an earlier run's answer so it settles in a few passes.
 */
function runModels(data: WhatIfData, s: Scenario, games: EngineGame[], tweak?: { weights: Float64Array; start: RawRun }): RawRun {
	// Ratings are "as of" the latest game played, or the end date if one is set before it. A game
	// dated later (one not played yet, or an added one) counts as if played that day, at full
	// weight, so setting it moves nothing but what its result moves.
	const asOfDay = s.to ? Math.min(dayNumber(s.to), lastDay(data)) : lastDay(data);
	const teamCount = data.teams.length;
	const gameWeights = tweak?.weights;

	const eff = {} as RawRun['eff'];
	for (const key of ['kp', 'em', 'bt'] as const) {
		const settings = { ...EFFICIENCY_MODELS[key].settings };
		if (!s.recency) settings.recency = null;
		const pre = s.preseason ? data.preseason[key] : null;
		if (!pre) {
			settings.prior = null;
			// with no preseason rating to lean on, a little pull to average keeps 1-2 game teams sane
			settings.ridge = Math.max(settings.ridge, 0.5);
		}
		const prior = pre ? priorFor(key, pre) : null;
		const start = tweak?.start.eff[key];
		const res = solveEfficiency(
			{ teamCount, games, asOfDay, priorOff: prior?.off, priorDef: prior?.def, gameWeights, startOff: start?.off, startDef: start?.def },
			settings
		);
		eff[key] = { off: res.off, def: res.def, avg: res.avg };
	}

	const netEff = solveEfficiency(
		{ teamCount, games, asOfDay, gameWeights, startOff: tweak?.start.netEff.off, startDef: tweak?.start.netEff.def },
		NET_MODEL.efficiency
	);
	const netResults = solveResults(teamCount, games, NET_MODEL.results, gameWeights, tweak?.start.netResults);
	let gamesUsed = games.length;
	if (gameWeights) for (let i = 0; i < games.length; i++) if (!(gameWeights[i] > 0)) gamesUsed--;
	return { eff, net: netScore(netEff, netResults, NET_MODEL), netEff: { off: netEff.off, def: netEff.def }, netResults, gamesUsed };
}

/** Engine output in the model's published units. */
function toModelUnits(key: EfficiencyModelKey, raw: RawRun['eff'][EfficiencyModelKey]): { off: Float64Array; def: Float64Array; rating: Float64Array } {
	if (key === 'em') {
		// EvanMiya: points better than the average team, defense counted up for good defenses
		const off = Float64Array.from(raw.off, o => (o - raw.avg) / EM_UNIT);
		const def = Float64Array.from(raw.def, d => (raw.avg - d) / EM_UNIT);
		return { off, def, rating: Float64Array.from(off, (o, i) => o + def[i]) };
	}
	const rating =
		key === 'bt'
			? Float64Array.from(raw.off, (o, i) => barthag(o, raw.def[i], EFFICIENCY_MODELS.bt.settings.pythExp))
			: Float64Array.from(raw.off, (o, i) => o - raw.def[i]);
	return { off: raw.off, def: raw.def, rating };
}

// ── Ranks, z-scores ──

export function rankOf(values: ArrayLike<number>, lowerIsBetter = false): Int32Array {
	const idx = Array.from({ length: values.length }, (_, i) => i);
	const v = (i: number) => (Number.isFinite(values[i]) ? values[i] : lowerIsBetter ? Infinity : -Infinity);
	idx.sort((a, b) => (lowerIsBetter ? v(a) - v(b) : v(b) - v(a)));
	const out = new Int32Array(values.length);
	idx.forEach((i, r) => (out[i] = r + 1));
	return out;
}

/** Population z-scores, as the scrapers compute them (lib/rankings/utils.ts). */
export function zScores(values: ArrayLike<number>, flip = false): Float64Array {
	let sum = 0;
	let n = 0;
	for (let i = 0; i < values.length; i++)
		if (Number.isFinite(values[i])) {
			sum += values[i];
			n++;
		}
	const mean = n ? sum / n : 0;
	let sq = 0;
	for (let i = 0; i < values.length; i++) if (Number.isFinite(values[i])) sq += (values[i] - mean) ** 2;
	const sd = n ? Math.sqrt(sq / n) || 1 : 1;
	return Float64Array.from(values, v => (Number.isFinite(v) ? ((v - mean) / sd) * (flip ? -1 : 1) : NaN));
}

/** Which way is "better" for a model's defense number */
const DEF_LOWER_IS_BETTER: Record<EfficiencyModelKey, boolean> = { kp: true, bt: true, em: false };

type Units = { off: Float64Array; def: Float64Array; rating: Float64Array };

function table(key: EfficiencyModelKey, v: Units): ModelTable {
	return {
		rating: v.rating,
		rank: rankOf(v.rating),
		off: v.off,
		def: v.def,
		offRank: rankOf(v.off),
		defRank: rankOf(v.def, DEF_LOWER_IS_BETTER[key]),
		z: zScores(v.rating),
		offZ: zScores(v.off),
		defZ: zScores(v.def, DEF_LOWER_IS_BETTER[key])
	};
}

/** NET has no rating of its own: `score` only orders the teams, and its z-score is of the rank. */
function netTable(score: Float64Array): ModelTable {
	const rank = rankOf(score);
	return { rating: score, rank, off: null, def: null, offRank: null, defRank: null, z: zScores(Float64Array.from(rank), true), offZ: null, defZ: null };
}

const nums = (a: (number | null)[]) => Float64Array.from(a, v => (typeof v === 'number' && Number.isFinite(v) ? v : NaN));

const logit = (p: number) => Math.log(p / (1 - p));
const sigmoid = (x: number) => 1 / (1 + Math.exp(-x));

// ── The reference run (no edits), once per dataset ──

interface Reference {
	raw: RawRun;
	units: Record<EfficiencyModelKey, Units>;
	/** The unchanged season's tables and composites: the same for every scenario, so built once */
	now: { recreated?: Record<ModelKey, ModelTable>; anchors?: Record<ModelKey, Anchor | null>; composites: Map<string, CompositeTable> };
}

const referenceCache = new WeakMap<WhatIfData, Reference>();

function reference(data: WhatIfData): Reference {
	let ref = referenceCache.get(data);
	if (!ref) {
		const raw = runModels(data, DEFAULT_SCENARIO, scenarioGames(data, DEFAULT_SCENARIO));
		ref = {
			raw,
			units: { kp: toModelUnits('kp', raw.eff.kp), em: toModelUnits('em', raw.eff.em), bt: toModelUnits('bt', raw.eff.bt) },
			now: { composites: new Map() }
		};
		referenceCache.set(data, ref);
	}
	return ref;
}

// ── Composite ──

function composite(data: WhatIfData, models: Record<ModelKey, ModelTable | null>, sources: ModelKey[]): CompositeTable {
	const n = data.teams.length;
	const overall: Float64Array[] = [];
	const offense: Float64Array[] = [];
	const defense: Float64Array[] = [];
	// in the site's order (computeAverageZScores), so the sums round the same way
	for (const key of MODEL_KEYS) {
		const m = sources.includes(key) ? models[key] : null;
		if (!m) continue;
		overall.push(m.z);
		if (m.offZ) offense.push(m.offZ);
		if (m.defZ) defense.push(m.defZ);
	}
	const average = (parts: Float64Array[]) =>
		Float64Array.from({ length: n }, (_, i) => {
			let sum = 0;
			let c = 0;
			for (const p of parts)
				if (Number.isFinite(p[i])) {
					sum += p[i];
					c++;
				}
			return c ? sum / c : 0;
		});
	const z = average(overall);
	const offZ = average(offense);
	const defZ = average(defense);

	// Offense / defense per 70 possessions on KenPom's scale (lib/shared.ts toPer70)
	let per70Off: Float64Array | null = null;
	let per70Def: Float64Array | null = null;
	const kp = models.kp;
	if (kp?.off && kp.def && offense.length) {
		const spread = (v: Float64Array) => {
			const finite = Array.from(v).filter(Number.isFinite);
			const mean = finite.reduce((s, x) => s + x, 0) / finite.length;
			return { mean, sd: Math.sqrt(finite.reduce((s, x) => s + (x - mean) ** 2, 0) / finite.length) };
		};
		const o = spread(kp.off);
		const d = spread(kp.def);
		const round2 = (v: number) => Math.round(v * 100) / 100;
		per70Off = Float64Array.from(offZ, v => round2((o.mean + v * o.sd) * 0.7));
		per70Def = Float64Array.from(defZ, v => round2((d.mean - v * d.sd) * 0.7));
	}

	const scale = data.ratingScale;
	return {
		z,
		rank: rankOf(z),
		offZ,
		offRank: rankOf(offZ),
		defZ,
		defRank: rankOf(defZ),
		score: Float64Array.from(z, v => (scale ? Math.round(((v - scale.min) / (scale.max - scale.min)) * 1000) / 10 : NaN)),
		per70Off,
		per70Def
	};
}

// ── The what-if ──

export interface WhatIfOptions {
	/** Start from the published ratings and add the predicted change (default), or show the recreation itself */
	anchored: boolean;
	/** Models that make up the composite */
	sources: ModelKey[];
}

// One run of the models per scenario object: switching the composite's models or the start-from
// mode, and working out game impacts, reuse it.
interface ScenarioRun {
	data: WhatIfData;
	list: GameList;
	raw: RawRun;
}
const runCache = new WeakMap<Scenario, ScenarioRun>();

function scenarioRun(data: WhatIfData, scenario: Scenario): ScenarioRun {
	const hit = runCache.get(scenario);
	if (hit && hit.data === data) return hit;
	const list = scenarioGameList(data, scenario);
	const raw = isDefaultScenario(scenario) ? reference(data).raw : runModels(data, scenario, list.games);
	const run = { data, list, raw };
	runCache.set(scenario, run);
	return run;
}

export function computeWhatIf(data: WhatIfData, scenario: Scenario, options: WhatIfOptions): WhatIfResult {
	return assemble(data, reference(data), scenarioRun(data, scenario).raw, options);
}

// ── Starting from the published numbers ──

/** A model's own ranks, when every team has one. Two teams can share one (T-Rank does that for equal numbers). */
function ownRanks(ranks: (number | null)[] | undefined, n: number): Int32Array | null {
	if (!ranks || ranks.length !== n) return null;
	for (const r of ranks) if (typeof r !== 'number' || !Number.isInteger(r) || r < 1 || r > n) return null;
	return Int32Array.from(ranks as number[]);
}

/**
 * Published numbers are rounded, so teams tie that the model itself ranks apart (EvanMiya, to a
 * tenth, ties a third of them). Each tied team gets a hidden share of the rounding step, in the
 * model's own order, to add before ranking: with nothing changed the order is the model's, and a
 * team passes one it was tied with by gaining more than that share, not on any change at all.
 */
function tieOffsets(values: Float64Array, ranks: (number | null)[] | undefined, lowerIsBetter = false): Float64Array {
	const out = new Float64Array(values.length);
	if (!ranks) return out;
	const groups = new Map<number, number[]>();
	values.forEach((v, i) => {
		if (!Number.isFinite(v) || typeof ranks[i] !== 'number') return;
		const g = groups.get(v);
		if (g) g.push(i);
		else groups.set(v, [i]);
	});
	// the rounding step: the smallest gap between two different numbers
	const distinct = [...groups.keys()].sort((a, b) => a - b);
	let step = Infinity;
	for (let i = 1; i < distinct.length; i++) step = Math.min(step, distinct[i] - distinct[i - 1]);
	if (!Number.isFinite(step)) return out;
	for (const g of groups.values()) {
		if (g.length < 2) continue;
		g.sort((a, b) => (ranks[a] as number) - (ranks[b] as number));
		for (let from = 0; from < g.length; ) {
			// teams the model gives the same rank share a place
			let to = from;
			while (to + 1 < g.length && ranks[g[to + 1]] === ranks[g[from]]) to++;
			const share = step * (0.5 - ((from + to) / 2 + 0.5) / g.length) * (lowerIsBetter ? -1 : 1);
			for (let j = from; j <= to; j++) out[g[j]] = share;
			from = to + 1;
		}
	}
	return out;
}

const plus = (a: Float64Array, b: Float64Array) => Float64Array.from(a, (v, i) => v + b[i]);

/** A published model as the rankings page shows it, and what is needed to move it. */
interface Anchor {
	now: ModelTable;
	/** z-scores worked out here from `now`'s numbers. The saved ones in `now` can differ a little
	 *  (KenPom's come from unrounded ratings), so a scenario moves the saved one by the change in these */
	ownZ: { rating: Float64Array; off: Float64Array | null; def: Float64Array | null };
	/** tieOffsets for the rating, offense and defense */
	ties: { rating: Float64Array; off: Float64Array | null; def: Float64Array | null };
}

/** The saved z-score where there is one, else the one worked out here. */
const savedZ = (saved: (number | null)[] | undefined, own: Float64Array) =>
	saved ? Float64Array.from(own, (v, i) => (typeof saved[i] === 'number' && Number.isFinite(saved[i]) ? (saved[i] as number) : v)) : own;

function anchorModel(key: EfficiencyModelKey, pub: PublishedModel, refUnits: Units): Anchor {
	const n = refUnits.rating.length;
	const pubOff = nums(pub.off);
	const pubDef = nums(pub.def);
	const pubRating = nums(pub.rating);
	// A team the model hasn't published falls back to the recreation
	const now: Units = { off: new Float64Array(n), def: new Float64Array(n), rating: new Float64Array(n) };
	for (let i = 0; i < n; i++) {
		const has = Number.isFinite(pubOff[i]) && Number.isFinite(pubDef[i]) && Number.isFinite(pubRating[i]);
		now.off[i] = has ? pubOff[i] : refUnits.off[i];
		now.def[i] = has ? pubDef[i] : refUnits.def[i];
		now.rating[i] = has ? pubRating[i] : refUnits.rating[i];
	}
	const lowDef = DEF_LOWER_IS_BETTER[key];
	const ties = { rating: tieOffsets(now.rating, pub.rank), off: tieOffsets(now.off, pub.offRank), def: tieOffsets(now.def, pub.defRank, lowDef) };
	const ownZ = { rating: zScores(now.rating), off: zScores(now.off), def: zScores(now.def, lowDef) };
	return {
		now: {
			...now,
			rank: ownRanks(pub.rank, n) ?? rankOf(plus(now.rating, ties.rating)),
			offRank: ownRanks(pub.offRank, n) ?? rankOf(plus(now.off, ties.off)),
			defRank: ownRanks(pub.defRank, n) ?? rankOf(plus(now.def, ties.def), lowDef),
			z: savedZ(pub.z, ownZ.rating),
			offZ: savedZ(pub.offZ, ownZ.off),
			defZ: savedZ(pub.defZ, ownZ.def)
		},
		ownZ,
		ties
	};
}

/** NET publishes only a rank: each team starts at the recreation's score for its real rank. */
function anchorNet(pub: NonNullable<WhatIfData['published']['net']>, refScore: Float64Array): Anchor {
	const n = refScore.length;
	const sorted = Float64Array.from(refScore).sort().reverse();
	const score = Float64Array.from({ length: n }, (_, i) => {
		const r = pub.rank[i];
		return typeof r === 'number' && r >= 1 && r <= n ? sorted[r - 1] : refScore[i];
	});
	const rank = ownRanks(pub.rank, n) ?? rankOf(score);
	const ownZ = zScores(Float64Array.from(rank), true);
	return {
		now: { rating: score, rank, off: null, def: null, offRank: null, defRank: null, z: savedZ(pub.z, ownZ), offZ: null, defZ: null },
		ownZ: { rating: ownZ, off: null, def: null },
		ties: { rating: new Float64Array(n), off: null, def: null }
	};
}

function anchors(data: WhatIfData, ref: Reference): Record<ModelKey, Anchor | null> {
	const pub = data.published;
	return (ref.now.anchors ??= {
		kp: pub.kp ? anchorModel('kp', pub.kp, ref.units.kp) : null,
		em: pub.em ? anchorModel('em', pub.em, ref.units.em) : null,
		bt: pub.bt ? anchorModel('bt', pub.bt, ref.units.bt) : null,
		net: pub.net ? anchorNet(pub.net, ref.raw.net) : null
	});
}

const recreated = (ref: Reference): Record<ModelKey, ModelTable> =>
	(ref.now.recreated ??= { kp: table('kp', ref.units.kp), em: table('em', ref.units.em), bt: table('bt', ref.units.bt), net: netTable(ref.raw.net) });

/** Turns a run of the models into the page's numbers: published units, anchoring, ranks, composite. */
function assemble(data: WhatIfData, ref: Reference, raw: RawRun, options: WhatIfOptions): WhatIfResult {
	const unchanged = raw === ref.raw;
	const anchor = options.anchored ? anchors(data, ref) : null;
	// A saved z-score moves by the change in the one worked out here
	const moved = (a: Float64Array, own: Float64Array, next: Float64Array) => Float64Array.from(a, (z, i) => z + next[i] - own[i]);

	const models = {} as WhatIfResult['models'];

	for (const key of ['kp', 'em', 'bt'] as const) {
		const refUnits = ref.units[key];
		const a = anchor?.[key];
		if (!a) {
			const now = recreated(ref)[key];
			models[key] = { now, whatIf: unchanged ? now : table(key, toModelUnits(key, raw.eff[key])), anchored: false };
			continue;
		}
		if (unchanged) {
			models[key] = { now: a.now, whatIf: a.now, anchored: true };
			continue;
		}
		// Published number + the change the recreation predicts
		const scnUnits = toModelUnits(key, raw.eff[key]);
		const now = a.now;
		const n = now.rating.length;
		const next: Units = { off: new Float64Array(n), def: new Float64Array(n), rating: new Float64Array(n) };
		for (let i = 0; i < n; i++) {
			next.off[i] = now.off![i] + (scnUnits.off[i] - refUnits.off[i]);
			next.def[i] = now.def![i] + (scnUnits.def[i] - refUnits.def[i]);
			if (key === 'bt') {
				// Barthag is a 0-1 win probability: move it on the log-odds scale so it stays in range
				const clamp = (p: number) => Math.min(0.99999, Math.max(0.00001, p));
				next.rating[i] = sigmoid(logit(clamp(now.rating[i])) + logit(clamp(scnUnits.rating[i])) - logit(clamp(refUnits.rating[i])));
			} else next.rating[i] = now.rating[i] + (scnUnits.rating[i] - refUnits.rating[i]);
		}
		const lowDef = DEF_LOWER_IS_BETTER[key];
		models[key] = {
			now,
			whatIf: {
				...next,
				rank: rankOf(plus(next.rating, a.ties.rating)),
				offRank: rankOf(plus(next.off, a.ties.off!)),
				defRank: rankOf(plus(next.def, a.ties.def!), lowDef),
				z: moved(now.z, a.ownZ.rating, zScores(next.rating)),
				offZ: moved(now.offZ!, a.ownZ.off!, zScores(next.off)),
				defZ: moved(now.defZ!, a.ownZ.def!, zScores(next.def, lowDef))
			},
			anchored: true
		};
	}

	// NET, anchored: each team moves from its real rank's score by the change in its recreated score
	{
		const a = anchor?.net;
		if (!a) {
			const now = recreated(ref).net;
			models.net = { now, whatIf: unchanged ? now : netTable(raw.net), anchored: false };
		} else if (unchanged) models.net = { now: a.now, whatIf: a.now, anchored: true };
		else {
			const next = netTable(Float64Array.from(a.now.rating, (v, i) => v + (raw.net[i] - ref.raw.net[i])));
			models.net = { now: a.now, whatIf: { ...next, z: moved(a.now.z, a.ownZ.rating, next.z) }, anchored: true };
		}
	}

	const pick = (side: 'now' | 'whatIf') =>
		Object.fromEntries(MODEL_KEYS.map(k => [k, models[k]?.[side] ?? null])) as Record<ModelKey, ModelTable | null>;
	const sources = options.sources.filter(k => models[k]);
	const nowKey = `${options.anchored}|${MODEL_KEYS.filter(k => sources.includes(k)).join()}`;
	let now = ref.now.composites.get(nowKey);
	if (!now) ref.now.composites.set(nowKey, (now = composite(data, pick('now'), sources)));
	return {
		models,
		composite: { now, whatIf: unchanged ? now : composite(data, pick('whatIf'), sources), sources },
		gamesUsed: raw.gamesUsed
	};
}

// ── How much each game moved a team ──

export interface GameImpact {
	/** Composite: 0-100 rating points and places in the ranking. Positive: the game helped the team */
	composite: { rating: number; places: number };
	/** Per model, in its own rating units (NET: an internal score, so only its places mean anything) */
	models: Record<ModelKey, { rating: number; places: number } | null>;
}

/** One team's numbers in `withGame` minus its numbers in `without`. */
function impactBetween(data: WhatIfData, withGame: WhatIfResult, without: WhatIfResult, team: number): GameImpact {
	const models = {} as GameImpact['models'];
	for (const key of MODEL_KEYS) {
		const a = withGame.models[key]?.whatIf;
		const b = without.models[key]?.whatIf;
		models[key] = a && b ? { rating: a.rating[team] - b.rating[team], places: b.rank[team] - a.rank[team] } : null;
	}
	const a = withGame.composite.whatIf;
	const b = without.composite.whatIf;
	// 0-100 rating points (from the z-scores: the shown score is rounded to a tenth), or the raw
	// z-score when the scale is unknown
	const scale = data.ratingScale;
	const rating = (a.z[team] - b.z[team]) * (scale ? 100 / (scale.max - scale.min) : 1);
	return { composite: { rating, places: b.rank[team] - a.rank[team] }, models };
}

/**
 * How much each of a team's games moved it in the scenario: the team's what-if numbers minus what
 * they would be with that one game left out. So removing a game undoes exactly its impact.
 *
 * Returns the ids of the team's counted games and a function that works one out. Each takes a few
 * milliseconds (a re-run of all four models from the scenario's answer), so the page spreads them
 * over several frames rather than doing them all at once.
 */
export function gameImpacts(
	data: WhatIfData,
	scenario: Scenario,
	options: WhatIfOptions,
	team: number
): { ids: string[]; impactOf: (id: string) => GameImpact | null } {
	const run = scenarioRun(data, scenario);
	const ref = reference(data);
	const base = assemble(data, ref, run.raw, options);
	const index = new Map<string, number>();
	run.list.games.forEach((g, i) => {
		if (g.home === team || g.away === team) index.set(run.list.ids[i], i);
	});
	const weights = new Float64Array(run.list.games.length).fill(1);

	const impactOf = (id: string): GameImpact | null => {
		const i = index.get(id);
		if (i === undefined) return null;
		weights[i] = 0;
		const without = assemble(data, ref, runModels(data, scenario, run.list.games, { weights, start: run.raw }), options);
		weights[i] = 1;

		return impactBetween(data, base, without, team);
	};
	return { ids: [...index.keys()], impactOf };
}

// ── Games not played yet ──

/** How far a game's margin typically lands from what the ratings expect, in points */
const MARGIN_SD = 11;

const normalPdf = (z: number) => Math.exp((-z * z) / 2) / Math.sqrt(2 * Math.PI);

/** Standard normal CDF (Abramowitz & Stegun 7.1.26, good to about 1e-7) */
function normalCdf(z: number): number {
	const x = Math.abs(z) / Math.SQRT2;
	const t = 1 / (1 + 0.3275911 * x);
	const erf = 1 - ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) * t * Math.exp(-x * x);
	return z >= 0 ? 0.5 * (1 + erf) : 0.5 * (1 - erf);
}

/** Points the ratings expect each team to score (not rounded) */
export interface Projection {
	home: number;
	away: number;
}

const leagueAverage = new WeakMap<ModelTable, number>();

/**
 * The score the ratings expect for a game: each team's KenPom offense and defense as the result
 * shows them (per 100 possessions), the two teams' usual pace, and KenPom's home edge. null when
 * either team has no rating.
 */
export function projectGame(data: WhatIfData, result: WhatIfResult, g: { home: number; away: number; neutral: boolean }): Projection | null {
	const kp = result.models.kp?.whatIf;
	if (!kp?.off || !kp.def) return null;
	let avg = leagueAverage.get(kp);
	if (avg === undefined) {
		let sum = 0;
		let n = 0;
		for (let i = 0; i < kp.off.length; i++)
			if (Number.isFinite(kp.off[i]) && Number.isFinite(kp.def[i])) {
				sum += (kp.off[i] + kp.def[i]) / 2;
				n++;
			}
		leagueAverage.set(kp, (avg = n ? sum / n : NaN));
	}
	const poss = possessions(data);
	const pace = (poss.team[g.home] + poss.team[g.away]) / 2;
	const edge = g.neutral ? 0 : EFFICIENCY_MODELS.kp.settings.hca;
	const home = ((kp.off[g.home] + kp.def[g.away] - avg + edge) * pace) / 100;
	const away = ((kp.off[g.away] + kp.def[g.home] - avg - edge) * pace) / 100;
	return Number.isFinite(home) && Number.isFinite(away) ? { home, away } : null;
}

/** A projection as a final score (never a tie). */
export function projectedScore(p: Projection): { homePts: number; awayPts: number } {
	let homePts = Math.round(p.home);
	let awayPts = Math.round(p.away);
	if (homePts === awayPts) {
		if (p.home >= p.away) homePts++;
		else awayPts++;
	}
	return { homePts, awayPts };
}

/**
 * A typical final score if the given side wins: the projected combined score, and the average
 * margin among the games that side wins (margins land about MARGIN_SD points either side of the
 * projection). A favourite wins by about what was projected; an underdog wins a close one.
 */
export function typicalScore(p: Projection, homeWins: boolean): { homePts: number; awayPts: number } {
	const mu = (p.home - p.away) * (homeWins ? 1 : -1);
	const z = mu / MARGIN_SD;
	// pdf / cdf; far out in the tail the cdf is too small to compute, so use what the ratio tends to
	const ratio = z < -3.5 ? -z - 1 / z : normalPdf(z) / normalCdf(z);
	const margin = Math.max(1, Math.round(mu + MARGIN_SD * ratio));
	const total = Math.max(margin, Math.round(p.home + p.away));
	const winner = Math.round((total + margin) / 2);
	const loser = winner - margin;
	return homeWins ? { homePts: winner, awayPts: loser } : { homePts: loser, awayPts: winner };
}

/** What winning or losing a game not played yet would do to a team */
export interface OutcomePreview {
	win: GameImpact;
	loss: GameImpact;
}

/**
 * For each of a team's games that are not played and have no result set: how far a win and a loss
 * (by `typicalScore`) would move the team from where the scenario has it. Setting that result then
 * moves the team by exactly that much.
 *
 * Like `gameImpacts`, returns the game ids and a function that works one out (two re-runs of the
 * models), for the page to spread over several frames.
 */
export function outcomePreviews(
	data: WhatIfData,
	scenario: Scenario,
	options: WhatIfOptions,
	team: number
): { ids: string[]; previewOf: (id: string) => OutcomePreview | null } {
	const run = scenarioRun(data, scenario);
	const ref = reference(data);
	const base = assemble(data, ref, run.raw, options);
	const poss = possessions(data);

	// The scenario's games, then each candidate switched off (weight 0) until it is its turn
	const games = [...run.list.games];
	const index = new Map<string, number>();
	for (const g of data.upcoming) {
		if ((g.home !== team && g.away !== team) || scenario.future[g.id] || !gameCounts(data, scenario, g)) continue;
		index.set(g.id, games.length);
		games.push({ home: g.home, away: g.away, neutral: g.neutral, homePts: 1, awayPts: 0, poss: (poss.team[g.home] + poss.team[g.away]) / 2, day: dayNumber(g.date) });
	}
	const weights = new Float64Array(games.length).fill(1);
	for (const i of index.values()) weights[i] = 0;

	const previewOf = (id: string): OutcomePreview | null => {
		const i = index.get(id);
		if (i === undefined) return null;
		const game = games[i];
		const projection = projectGame(data, base, game);
		if (!projection) return null;
		const outcome = (teamWins: boolean): GameImpact => {
			const score = typicalScore(projection, teamWins === (game.home === team));
			game.homePts = score.homePts;
			game.awayPts = score.awayPts;
			weights[i] = 1;
			const played = assemble(data, ref, runModels(data, scenario, games, { weights, start: run.raw }), options);
			weights[i] = 0;
			return impactBetween(data, played, base, team);
		};
		return { win: outcome(true), loss: outcome(false) };
	};
	return { ids: [...index.keys()], previewOf };
}

// ── How close is the recreation? ──

export interface ModelAccuracy {
	/** Teams compared */
	teams: number;
	/** Spearman rank correlation between the recreation and the published order */
	rankCorrelation: number;
	/** Average number of places a team is off */
	averageMiss: number;
	/** Average miss among the published top 50 */
	top50Miss: number;
	/** Share of teams within 10 places */
	within10: number;
	/** Typical gap in the model's own rating units (null for NET, which has no rating) */
	ratingError: number | null;
}

/** Compares the recreation (default settings, no edits) with what each model actually published. */
export function recreationAccuracy(data: WhatIfData): Record<ModelKey, ModelAccuracy | null> {
	const ref = reference(data);
	const out = {} as Record<ModelKey, ModelAccuracy | null>;

	const compare = (mine: Int32Array, theirs: ArrayLike<number>, error: number | null): ModelAccuracy | null => {
		let teams = 0;
		let d2 = 0;
		let miss = 0;
		let top = 0;
		let topN = 0;
		let w10 = 0;
		for (let i = 0; i < mine.length; i++) {
			if (!Number.isFinite(theirs[i])) continue;
			const d = Math.abs(mine[i] - theirs[i]);
			teams++;
			d2 += d * d;
			miss += d;
			if (d <= 10) w10++;
			if (theirs[i] <= 50) {
				top += d;
				topN++;
			}
		}
		if (teams < 10) return null;
		return {
			teams,
			rankCorrelation: 1 - (6 * d2) / (teams * (teams * teams - 1)),
			averageMiss: miss / teams,
			top50Miss: topN ? top / topN : NaN,
			within10: w10 / teams,
			ratingError: error
		};
	};

	for (const key of ['kp', 'em', 'bt'] as const) {
		const pub = data.published[key];
		if (!pub) {
			out[key] = null;
			continue;
		}
		const theirs = nums(pub.rating);
		// rank among teams the model published, so a missing team doesn't shift everyone
		const mineRating = Float64Array.from(ref.units[key].rating, (v, i) => (Number.isFinite(theirs[i]) ? v : NaN));
		const theirRank = Float64Array.from(rankOf(theirs), (r, i) => (Number.isFinite(theirs[i]) ? r : NaN));
		let sq = 0;
		let c = 0;
		for (let i = 0; i < theirs.length; i++)
			if (Number.isFinite(theirs[i])) {
				sq += (mineRating[i] - theirs[i]) ** 2;
				c++;
			}
		out[key] = compare(rankOf(mineRating), theirRank, c ? Math.sqrt(sq / c) : null);
	}

	const net = data.published.net;
	out.net = net ? compare(rankOf(ref.raw.net), nums(net.rank), null) : null;
	return out;
}
