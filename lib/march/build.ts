// Builds everything the March pages show from the season's box scores, the rankings, the projected
// field and the research results in ./static. A port of the research's export3.py ("today") and
// mock3.mts; scripts/march/README.md says how it is checked against them.
//
// No database or network here: ./live.ts gathers the inputs, this turns them into MarchData.
import { ESPN_TEAM_IDS } from '../espn/espn-team-ids';
import { factorRecords, factorValues, FACTORS, setInForce } from './factors';
import { teamFeatures, type PlayerGame, type TeamFeatures, type TeamGame } from './features';
import { round } from './num';
import { tournamentOdds } from './odds';
import { playedFor, rosterRecord, type RosterRecord } from './roster';
import { CHAMPION, HISTORY, MODEL, type PastTeam } from './static';
import type { MarchData, MarchFactorKey, MarchSimilarTeam, MarchTeam } from './types';

/** A team's row on the rankings page (getRankings), the columns used here */
export interface RankRow {
	team_key: string;
	team_name?: string;
	conference: string;
	record: string;
	kp_rating: number | null;
	kp_rating_rank: number | null;
	kp_offensive_rating: number | null;
	kp_defensive_rating: number | null;
	em_rating: number | null;
	bt_offensive_rating: number | null;
	bt_defensive_rating: number | null;
	net_rank: number | null;
	avg_zscore_rank?: number | null;
	avg_offensive_zscore_rank: number;
	avg_defensive_zscore_rank: number;
	rating_score: number | null;
	metadata?: { short_name?: string; name?: string; espn_id?: string | number } | null;
}

export interface MarchInputs {
	/** Season as the rating tables store it (27 = 2026-27) */
	season: number;
	/** Today, Eastern (YYYY-MM-DD): picks the dated weights */
	today: string;
	/** Both teams' rows of every finished game this season, and every player line */
	games: TeamGame[];
	players: PlayerGame[];
	rankings: RankRow[];
	/** The projected field: seed line and average seed across the bracket forecasts */
	seeds: { team_key: string; seed: number; avg_seed: number; team_name: string }[];
	/** BartTorvik adjusted tempo by team */
	tempo: Record<string, number>;
	/** AP rank now, and rank and points in the preseason poll, by team */
	ap: Record<string, number>;
	apPre: Record<string, { rank: number; points: number }>;
	seedsAsOf?: string;
	seedSources?: number;
}

const num = (v: unknown): number => (typeof v === 'number' && Number.isFinite(v) ? v : NaN);
const finite = (a: number[]) => a.filter(v => Number.isFinite(v));
const mean = (a: number[]) => a.reduce((x, y) => x + y, 0) / a.length;
const sd = (a: number[]) => {
	const m = mean(a);
	return Math.sqrt(mean(a.map(v => (v - m) ** 2)));
};
/** How far each value is from the average, in spreads; teams without a value stay NaN */
const zscores = (a: number[]) => {
	const ok = finite(a);
	const m = mean(ok);
	const s = sd(ok);
	return a.map(v => (v - m) / s);
};
/** Rank with the best first; ties share the average place, rounded down. `high`: bigger is better. */
const rankAverage = (a: number[], i: number, high = true) => {
	const better = a.filter(v => (high ? v > a[i] : v < a[i])).length;
	const tied = a.filter(v => v === a[i]).length;
	return Math.floor(better + (tied + 1) / 2);
};
/** Rank with the best first; ties share the best place */
const rankMin = (a: number[], v: number, high = true) => (Number.isFinite(v) ? 1 + a.filter(o => (high ? o > v : o < v)).length : 0);

const TEAM_KEY_OF = new Map(Object.entries(ESPN_TEAM_IDS as Record<string, string>).map(([key, id]) => [Number(id), key]));
const logoUrl = (espnId: string | number | undefined) => (espnId ? `https://a.espncdn.com/i/teamlogos/ncaa/500/${espnId}.png` : '');

// ── Our rankings: KenPom, EvanMiya and BartTorvik combined (the research's c3) ──

export interface Combined {
	/** Rating on KenPom's net-rating scale: the three models' spreads from average, averaged */
	rating: Map<string, number>;
	rank: Map<string, number>;
	emRank: Map<string, number>;
	btRank: Map<string, number>;
}

export function combineRatings(rows: RankRow[]): Combined {
	const kp = rows.map(r => num(r.kp_rating));
	const em = rows.map(r => num(r.em_rating));
	const bt = rows.map(r => num(r.bt_offensive_rating) - num(r.bt_defensive_rating));
	const z = [zscores(kp), zscores(em), zscores(bt)];
	const scale = sd(finite(kp));
	const rating = rows.map((_, i) => mean(finite(z.map(col => col[i]))) * scale);
	const order = rows.map((_, i) => i).sort((a, b) => rating[b] - rating[a]);
	return {
		rating: new Map(rows.map((r, i) => [r.team_key, rating[i]])),
		rank: new Map(order.map((i, place) => [rows[i].team_key, place + 1])),
		emRank: new Map(rows.map((r, i) => [r.team_key, rankAverage(em, i)])),
		btRank: new Map(rows.map((r, i) => [r.team_key, rankAverage(bt, i)]))
	};
}

// ── Past tournaments: what each seed usually does, and the teams to compare against ──

interface Past {
	/** Expected wins of every past team with a seed, from the same odds the page uses */
	wins: Record<number, number[]>;
	/** Typical chance to reach each round for a seed: [Round of 32 ... champion] */
	reach: Record<string, number[]>;
	/** Each past team with its offense and defense against that year's field, and its rating against that year's top eight seed lines */
	teams: (PastTeam & { oc: number; dc: number; rc: number })[];
}

let past: Past | null = null;

function pastTournaments(): Past {
	if (past) return past;
	const wins: Record<number, number[]> = {};
	const reaches: Record<number, number[][]> = {};
	const teams: Past['teams'] = [];
	for (const y of [...new Set(HISTORY.map(h => h.y))]) {
		const field = HISTORY.filter(h => h.y === y);
		const odds = tournamentOdds(field.map((h, i) => ({ key: String(i), seed: h.s, rating: h.r })));
		const o = mean(field.map(h => h.o));
		const d = mean(field.map(h => h.d));
		const top8 = mean(field.filter(h => h.s <= 8).map(h => h.r));
		field.forEach((h, i) => {
			(wins[h.s] ??= []).push(odds[i].wins);
			(reaches[h.s] ??= []).push(odds[i].reach);
			teams.push({ ...h, oc: h.o - o, dc: h.d - d, rc: h.r - top8 });
		});
	}
	const reach = Object.fromEntries(
		Object.entries(reaches).map(([seed, list]) => [seed, [1, 2, 3, 4, 5, 6].map(j => +mean(list.map(r => r[j])).toFixed(4))])
	);
	return (past = { wins, reach, teams });
}

// A past team's logo: its name as the history file spells it ("Michigan St.", "Miami FL") -> team key -> ESPN id
const NAME_FIX: Record<string, string> = {
	'North Carolina St.': 'nc_state',
	'Arkansas Little Rock': 'little_rock',
	'McNeese St.': 'mcneese',
	'College of Charleston': 'charleston',
	'LIU Brooklyn': 'liu',
	'Louisiana Lafayette': 'louisiana',
	'SIU Edwardsville': 'siue',
	'St. Francis PA': 'saint_francis'
};
const pastLogo = (name: string) => {
	const key = NAME_FIX[name] ?? name.toLowerCase().replace(/[.'&]/g, '').replace(/\s+/g, '_');
	const id = (ESPN_TEAM_IDS as Record<string, string>)[key];
	return id ? logoUrl(id) : null;
};

// ── Every team's numbers, then the field ──

/** A team in the field before the odds: export3.py's `field` row, rounded the same way */
type FieldRow = Omit<MarchTeam, 'ap' | 'appre' | 'rfr' | 'pre25' | 'adj' | 'r' | 'r0' | 'w' | 'sw' | 'mk' | 'mk0' | 'like' | 'sim' | 'marks' | 'pc' | 'cs'> & {
	/** Rating on our rankings, offense, defense, and tempo in spreads within the field */
	c: number;
	o: number;
	d: number;
	t: number;
};

export interface TeamNumbers {
	key: string;
	features: TeamFeatures;
	roster: RosterRecord | null;
	factors: Record<MarchFactorKey, number>;
	/** The rating a team with this roster record usually has */
	rosterRating: number;
}

/** Features, roster record and the four values for every Division I team with enough games */
export function allTeamNumbers(inputs: MarchInputs, combined = combineRatings(inputs.rankings)): Map<string, TeamNumbers> {
	const set = setInForce(inputs.today);
	const out = new Map<string, TeamNumbers>();
	for (const [teamId, features] of teamFeatures(inputs.games, inputs.players)) {
		const key = TEAM_KEY_OF.get(teamId);
		if (!key) continue;
		const roster = rosterRecord(teamId, features.players);
		const values = { ...(features as unknown as Record<string, number>), rA: roster?.rA, rB: roster?.rB };
		out.set(key, {
			key,
			features,
			roster,
			factors: factorValues(values, combined.rating.get(key) ?? NaN, roster?.cov, set),
			rosterRating: roster ? set.rimp[0] + set.rimp[1] * roster.rA + set.rimp[2] * roster.rB : NaN
		});
	}
	return out;
}

export function buildMarchData(inputs: MarchInputs): MarchData | null {
	const set = setInForce(inputs.today);
	const combined = combineRatings(inputs.rankings);
	const numbers = allTeamNumbers(inputs, combined);
	const all = [...numbers.values()];
	const rankRow = new Map(inputs.rankings.map(r => [r.team_key, r]));

	// The field: Bracket Matrix's teams that are on the rankings, best seed first
	const entries = inputs.seeds
		.filter(s => {
			if (rankRow.has(s.team_key)) return true;
			console.warn(`March: no ratings for bracket team "${s.team_name}" (${s.team_key}), left out`);
			return false;
		})
		.sort((a, b) => a.seed - b.seed || a.avg_seed - b.avg_seed);
	if (entries.length < 16) return null;

	const tempos = finite(entries.map(e => num(inputs.tempo[e.team_key])));
	const tempoMean = tempos.length ? mean(tempos) : 0;
	const tempoSd = tempos.length ? sd(tempos) : 1;

	const col = (f: (t: TeamNumbers) => number) => finite(all.map(f));
	const stats = {
		orb: col(t => t.features.orb),
		drb: col(t => t.features.drb),
		ftov: col(t => t.features.ftov),
		blk: col(t => t.features.blk)
	};
	const rosterRatings = all.map(t => t.rosterRating);

	const field: FieldRow[] = entries.map(e => {
		const r = rankRow.get(e.team_key)!;
		const t = numbers.get(e.team_key);
		const f = t?.features;
		const espnId = r.metadata?.espn_id ?? (ESPN_TEAM_IDS as Record<string, string>)[e.team_key];
		const tempo = num(inputs.tempo[e.team_key]);
		const net = num(r.net_rank);
		return {
			k: e.team_key,
			n: r.metadata?.short_name ?? r.metadata?.name ?? r.team_name ?? e.team_name,
			s: e.seed,
			a: e.avg_seed,
			logo: logoUrl(espnId),
			conf: r.conference,
			rec: r.record,
			sc: r.rating_score ?? 0,
			c: round(combined.rating.get(e.team_key) ?? NaN, 2),
			...(Object.fromEntries(FACTORS.map(g => [g, round(t?.factors[g] ?? 0, 2)])) as Record<MarchFactorKey, number>),
			now: combined.rank.get(e.team_key) ?? 0,
			rk: r.avg_zscore_rank ?? undefined,
			// teams without a roster record rank after those with one
			rostr: t && Number.isFinite(t.rosterRating) ? rankAverage(finite(rosterRatings), finite(rosterRatings).indexOf(t.rosterRating)) : all.length,
			rA: t?.roster ? round(t.roster.rA, 2) : null,
			cov: round(t?.roster?.cov ?? NaN, 2),
			orb: round(num(f?.orb) * 100, 1),
			orbr: rankMin(stats.orb, num(f?.orb)),
			drb: round(num(f?.drb) * 100, 1),
			drbr: rankMin(stats.drb, num(f?.drb)),
			ftov: round(num(f?.ftov) * 100, 1),
			ftovr: rankMin(stats.ftov, num(f?.ftov)),
			blkp: round(num(f?.blk) * 100, 1),
			blkr: rankMin(stats.blk, num(f?.blk)),
			offr: r.avg_offensive_zscore_rank,
			defr: r.avg_defensive_zscore_rank,
			// NET is null until its first release of the season
			m: [r.kp_rating_rank, combined.emRank.get(e.team_key), combined.btRank.get(e.team_key), Number.isFinite(net) && net ? net : null] as number[],
			o: mean(finite([num(r.kp_offensive_rating), num(r.bt_offensive_rating)])),
			d: mean(finite([num(r.kp_defensive_rating), num(r.bt_defensive_rating)])),
			t: Number.isFinite(tempo) && tempoSd ? round((tempo - tempoMean) / tempoSd, 3) : 0,
			out: f?.out ?? [],
			who: (f?.who ?? []).map(p => ({ n: p.n, sh: p.sh, frm: playedFor(p.athleteId, f!.teamId) }))
		};
	});

	return {
		season: inputs.season,
		asOf: inputs.games.reduce((latest, g) => (g.date > latest ? g.date : latest), ''),
		seedsAsOf: inputs.seedsAsOf,
		seedSources: inputs.seedSources,
		teams: scoreField(field, inputs),
		hist: pastTournaments().reach,
		rec: set.rec,
		fac: factorRecords(set),
		tested: MODEL.tested,
		champ: CHAMPION
	};
}

// ── Odds, March Score, Champion Score, similar teams (the research's mock3.mts) ──

function scoreField(field: FieldRow[], inputs: MarchInputs): MarchTeam[] {
	const { wins: pastWins, teams: pastTeams } = pastTournaments();
	const adj = (f: FieldRow) => FACTORS.reduce((a, g) => a + f[g], 0);
	const run = (rating: (f: FieldRow) => number) =>
		tournamentOdds(
			field.map(f => ({ key: f.k, seed: f.s, avgSeed: f.a, rating: rating(f) })),
			MODEL.slope
		);
	const withFour = run(f => f.c + adj(f));
	const ratingOnly = run(f => f.c);

	const o = mean(field.map(f => f.o));
	const d = mean(field.map(f => f.d));
	// Ratings in December run higher than in March, so a team is matched on its rating against the top 8 seed lines, not the raw number
	const top8 = mean(field.filter(f => f.s <= 8).map(f => f.c + adj(f)));
	// The seed line each team's strength would earn: the field's seed lines dealt out in order of strength
	const order = [...field].sort((a, b) => b.c + adj(b) - a.c - adj(a)).map(f => f.k);
	const lines = field.map(f => f.s).sort((a, b) => a - b);

	// Champion checklist. "Preseason rank": in the field's top 25 by preseason AP points, or one of its 16 best roster records.
	const prePoints = (f: FieldRow) => inputs.apPre[f.k]?.points ?? 0;
	const preCut = field.map(prePoints).sort((a, b) => b - a)[24] ?? 0;
	const records = field.map(f => f.rA ?? -99).sort((a, b) => b - a);
	const recordCut = records[15] ?? Infinity;
	const pre25 = (f: FieldRow) => preCut > 0 && prePoints(f) >= preCut;
	const marks = field.map(f => [
		f.s <= 3,
		f.now <= 6,
		f.offr <= 25,
		f.defr <= 40,
		(inputs.ap[f.k] ?? 99) <= 10,
		pre25(f) || (f.rA ?? -99) >= recordCut
	]);

	// Champion Score: title chance from the odds and the number of checklist marks, shared out over the field
	const logit = (p: number) => Math.log(Math.max(p, 1e-5) / (1 - Math.min(p, 1 - 1e-5)));
	const { a, b, c } = CHAMPION.model;
	const raw = field.map((_, i) => 1 / (1 + Math.exp(-(a + b * logit(withFour[i].reach[6]) + c * marks[i].filter(Boolean).length))));
	const total = raw.reduce((x, y) => x + y, 0);

	return field.map((f, i) => {
		const pastSeed = pastWins[f.s] ?? [];
		const wins = withFour[i].wins;
		const marchScore = (w: number) => Math.round((100 * (pastSeed.filter(v => v < w).length + 0.5)) / (pastSeed.length + 1));
		const pc = raw[i] / total;
		const strength = f.c + adj(f) - top8;
		const sim: MarchSimilarTeam[] = pastTeams
			.map(h => ({
				h,
				gap:
					1.5 * ((h.rc - strength) / 4) ** 2 +
					((h.oc - (f.o - o)) / 4) ** 2 +
					((h.dc - (f.d - d)) / 4) ** 2 +
					0.2 * (h.t - f.t) ** 2 +
					((h.rost - f.rost) / 1.2) ** 2 +
					((h.poss - f.poss) / 1.2) ** 2
			}))
			.sort((x, y) => x.gap - y.gap)
			.slice(0, 12)
			.map(({ h }) => ({ y: h.y, n: h.n, s: h.s, w: h.w, logo: pastLogo(h.n) }));
		// eslint-disable-next-line @typescript-eslint/no-unused-vars -- the page gets everything but these four
		const { o: _o, d: _d, t: _t, c: _c, ...shown } = f;
		return {
			...shown,
			ap: inputs.ap[f.k] ?? null,
			appre: inputs.apPre[f.k]?.rank ?? null,
			rfr: records.indexOf(f.rA ?? -99) + 1,
			pre25: pre25(f),
			adj: +adj(f).toFixed(2),
			r: withFour[i].reach.map(v => +v.toFixed(4)),
			r0: ratingOnly[i].reach.map(v => +v.toFixed(4)),
			w: +wins.toFixed(2),
			sw: pastSeed.length ? +mean(pastSeed).toFixed(2) : 0,
			// March Score: where the team's expected wins fall among past teams with the same seed
			mk: marchScore(wins),
			mk0: marchScore(ratingOnly[i].wins),
			like: lines[order.indexOf(f.k)],
			sim,
			marks: marks[i],
			pc: +pc.toFixed(4),
			cs: Math.round(Math.max(0, Math.min(100, 100 * (1 + Math.log10(pc) / 3))))
		};
	});
}
