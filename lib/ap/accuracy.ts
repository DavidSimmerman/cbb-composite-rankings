// The accuracy score and everything built from it. Pure: no database, no imports beyond types.
//
// Each pick is compared with the other voters' ballots in the same poll:
//   gap    how many spots higher (+) or lower (-) than the others' average, a team left off
//          counting as 26th
//   spread how much the others disagree about that team, steadied by how much voters have usually
//          disagreed about teams in that part of the poll
//   odds   how rare a gap that size is, for that spread, among every pick since 2013-14
// A pick costs more the rarer it is, and the cost grows fast (log10 of the odds, cubed): 1 in 10
// costs 1 point, 1 in 100 costs 8, and 1 in 1,000 or rarer costs 27. So a split over a team nobody
// agrees on is nearly free, and one wild pick costs more than a ballot full of near misses.
// A ballot scores 100 minus what its picks cost.

export const OFF = 26;
/** The most one pick can cost: 1 in 1,000 */
const RAREST = 3;
export const costOf = (odds: number) => Math.min(RAREST, Math.log10(1 / odds)) ** 3;
/** Other voters needed to outweigh the usual spread for that part of the poll */
const STEADY = 12;
/** Nobody is marked down for a spread tighter than this many spots */
const MIN_SPREAD = 1.5;
/** A team counts for voters who left it off once this share of ballots has it */
const NOTABLE = 0.1;

export interface PollInput {
	/** Voter -> teams, best first ('' = unknown slot). Only ballots that were sent. */
	ballots: Map<string, string[]>;
}

export interface Pick {
	team: string;
	/** 1-25, or 26 when left off */
	pos: number;
	others: number;
	gap: number;
	/** Share of all picks at least this far out: 0.01 = 1 in 100 */
	odds: number;
	cost: number;
}

interface TeamTally {
	sum: number;
	squares: number;
	votes: number;
}

export interface Scorer {
	/** One ballot's picks, the teams it left off included */
	picks: (poll: number, voter: string) => Pick[];
	score: (picks: Pick[]) => number;
	/** How rare a normalized gap is */
	odds: (z: number) => number;
	picksCompared: number;
}

function tally(poll: PollInput): Map<string, TeamTally> {
	const out = new Map<string, TeamTally>();
	const n = poll.ballots.size;
	for (const teams of poll.ballots.values())
		teams.forEach((t, i) => {
			if (!t) return;
			let row = out.get(t);
			// Everyone starts at "left off"; each vote replaces one of those
			if (!row) out.set(t, (row = { sum: n * OFF, squares: n * OFF * OFF, votes: 0 }));
			row.sum += i + 1 - OFF;
			row.squares += (i + 1) ** 2 - OFF ** 2;
			row.votes++;
		});
	return out;
}

/** Reads every poll once to learn how much voters usually disagree and how rare each gap is. */
export function buildScorer(polls: PollInput[]): Scorer {
	const tallies = polls.map(tally);

	// Usual spread by average position, in one-spot steps
	const spreadSum = new Array<number>(OFF + 1).fill(0);
	const spreadCount = new Array<number>(OFF + 1).fill(0);
	tallies.forEach((teams, i) => {
		const n = polls[i].ballots.size;
		for (const t of teams.values()) {
			if (n < 10 || t.votes < n * NOTABLE) continue;
			const mean = t.sum / n;
			const bin = Math.round(mean);
			spreadSum[bin] += Math.max(0, t.squares / n - mean * mean);
			spreadCount[bin]++;
		}
	});
	const usual = spreadSum.map((s, i) => (spreadCount[i] ? s / spreadCount[i] : MIN_SPREAD ** 2));

	const compare = (poll: number, team: string, pos: number) => {
		const n = polls[poll].ballots.size - 1;
		const t = tallies[poll].get(team)!;
		const others = (t.sum - pos) / n;
		const variance = Math.max(0, (t.squares - pos * pos) / n - others * others);
		const spread = Math.max(MIN_SPREAD, Math.sqrt((variance * n + usual[Math.round(others)] * STEADY) / (n + STEADY)));
		return { others, gap: others - pos, z: Math.abs(others - pos) / spread };
	};
	const teamsOf = (poll: number, voter: string): [string, number][] => {
		const ballot = polls[poll].ballots.get(voter);
		if (!ballot || polls[poll].ballots.size < 10) return [];
		const out: [string, number][] = [];
		const mine = new Set<string>();
		ballot.forEach((t, i) => {
			if (!t) return;
			mine.add(t);
			out.push([t, i + 1]);
		});
		const floor = polls[poll].ballots.size * NOTABLE;
		// A slot the source lost could be any team, so nothing is called left off
		if (!ballot.includes('')) for (const [t, row] of tallies[poll]) if (row.votes >= floor && !mine.has(t)) out.push([t, OFF]);
		return out;
	};

	const all: number[] = [];
	polls.forEach((p, i) => {
		for (const voter of p.ballots.keys()) for (const [team, pos] of teamsOf(i, voter)) all.push(compare(i, team, pos).z);
	});
	const sorted = Float64Array.from(all).sort();
	const odds = (z: number) => {
		let lo = 0;
		let hi = sorted.length;
		while (lo < hi) {
			const mid = (lo + hi) >> 1;
			if (sorted[mid] < z - 1e-9) lo = mid + 1;
			else hi = mid;
		}
		return Math.max(1, sorted.length - lo) / Math.max(1, sorted.length);
	};

	return {
		odds,
		picksCompared: sorted.length,
		score: picks => Math.max(0, 100 - picks.reduce((sum, p) => sum + p.cost, 0)),
		picks: (poll, voter) =>
			teamsOf(poll, voter).map(([team, pos]) => {
				const { others, gap, z } = compare(poll, team, pos);
				const p = odds(z);
				return { team, pos, others, gap, odds: p, cost: costOf(p) };
			})
	};
}
