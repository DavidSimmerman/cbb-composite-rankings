// Bias: what a voter does to a team or a conference over and over, from the gaps lib/ap/accuracy.ts
// measures on each ballot. Pure.
//
// Averages hide it: always one spot low and ten spots low every few years can average the same. So a
// team bias is built from what each pick cost (its rarity), in the direction it went:
//   season    costs too high minus costs too low, per ballot. Misses in both directions cancel, and
//             so does a single wild ballot: a bias needs a pattern
//   all time  the seasons combined so the strong ones count most (root mean square), one direction
//             against the other. A few bad years still show after many normal ones
// The 0-100 score is how rare that strength is among every voter and team since 2013-14, on the same
// scale for every team: 1 in 10 = 33, 1 in 100 = 67, 1 in 1,000 = 100.
import type { BiasLevel, ConferenceLean, Verdict } from './types';

export interface TeamPick {
	gap: number;
	cost: number;
}

/** Closer than this to the other voters is no lean at all */
const EVEN = 0.5;
/** A pick this costly (1 in 10 or rarer) is far from the other voters */
export const FAR = 1;
/** One team can move a conference by this many spots at most, so a single favorite is not a bias */
const TEAM_CAP = 3;
/** Fewest ballots for a season bias and an all-time one */
export const SEASON_BALLOTS = 3;
export const ALL_TIME_BALLOTS = 10;

/** A season's bias toward (+) or against (-) a team. */
export function seasonStrength(picks: TeamPick[]): number {
	let sum = 0;
	let biggest = 0;
	for (const p of picks) {
		const signed = Math.sign(p.gap) * p.cost;
		sum += signed;
		if (Math.abs(signed) > Math.abs(biggest)) biggest = signed;
	}
	const rest = sum - biggest;
	if (sum * rest <= 0) return 0;
	return (Math.sign(sum) * Math.min(Math.abs(sum), 2 * Math.abs(rest))) / (picks.length + 2);
}

export function allTimeStrength(seasons: { strength: number; n: number }[]): number {
	let up = 0;
	let down = 0;
	let n = 0;
	for (const s of seasons) {
		if (s.strength > 0) up += s.n * s.strength ** 2;
		else down += s.n * s.strength ** 2;
		n += s.n;
	}
	return n ? Math.sqrt(up / n) - Math.sqrt(down / n) : 0;
}

/** Rarity on a 0-100 scale, against every strength seen (absolute values, ascending). */
export function rarityScore(strength: number, seen: number[]): number {
	const x = Math.abs(strength);
	if (!x || !seen.length) return 0;
	let lo = 0;
	let hi = seen.length;
	while (lo < hi) {
		const mid = (lo + hi) >> 1;
		if (seen[mid] < x - 1e-9) lo = mid + 1;
		else hi = mid;
	}
	return Math.min(100, (100 * Math.log10(seen.length / Math.max(1, seen.length - lo))) / 3);
}

/** 1 in 10, 1 in 30, 1 in 100 and 1 in 300. */
const SLIGHT = 100 / 3;
const CLEAR = 50;
const STRONG = 200 / 3;
const EXTREME = 83;
/** 1 in 3.3, for conferences only */
const LEAN = 17.4;

export function biasLevel(score: number, picks: TeamPick[], least: number): BiasLevel {
	if (score >= EXTREME) return 'extreme';
	if (score >= STRONG) return 'strong';
	if (score >= CLEAR) return 'clear';
	if (score >= SLIGHT) return 'slight';
	// Never far off, but nearly always on the same side
	const mean = picks.reduce((a, p) => a + p.gap, 0) / picks.length;
	const same = picks.filter(p => p.gap * mean > 0).length;
	const farOther = picks.filter(p => p.cost >= FAR && p.gap * mean < 0).length;
	return picks.length >= least && Math.abs(mean) >= EVEN && same >= picks.length * 0.8 && farOther <= picks.length * 0.05 ? 'sneaky' : 'none';
}
export const isBiased = (score: number) => score >= SLIGHT;

/** Far off both ways is erratic, not biased: that stays below the first level. */
export function biasScore(strength: number, seen: number[], picks: TeamPick[]): number {
	const score = rarityScore(strength, seen);
	const far = picks.filter(p => p.cost >= FAR);
	const same = far.filter(p => p.gap * strength > 0).length;
	return same >= 2 * (far.length - same) ? score : Math.min(score, SLIGHT - 1);
}

export function conferenceLean(conference: string, teams: ConferenceLean['teams'], seen: number[] | null): ConferenceLean {
	const gaps = teams.map(t => t.gap);
	const higher = gaps.filter(g => g >= EVEN).length;
	const lower = gaps.filter(g => g <= -EVEN).length;
	const strength = gaps.reduce((sum, g) => sum + Math.max(-TEAM_CAP, Math.min(TEAM_CAP, g)), 0) / (gaps.length + 2);

	// A lean needs most of the teams to go the same way, not only a big number
	const [same, other] = strength > 0 ? [higher, lower] : [lower, higher];
	const broad = gaps.length >= 3 && same >= 3 && same >= gaps.length / 2 && same >= other * 2;
	const score = seen && broad ? rarityScore(strength, seen) : 0;
	const verdict: Verdict = score < LEAN ? 'even' : score >= SLIGHT ? (strength > 0 ? 'favors' : 'against') : strength > 0 ? 'leans for' : 'leans against';
	return { conference, verdict, score, higher, lower, teams: [...teams].sort((a, b) => b.gap - a.gap), strength };
}
