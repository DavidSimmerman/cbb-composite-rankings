// Counts one poll again without some of its votes. Pure; runs in the browser.
import type { RecountPayload } from '@/lib/ap/types';

export interface RecountSettings {
	/** Drop votes at least this rare (1 in N); 0 keeps them all */
	outliers: number;
	/** Leave out voters whose season score is below this */
	accuracy: number;
	/** Voters and votes switched by hand: true = counted, false = not */
	voters: Record<string, boolean>;
	votes: Record<string, boolean>;
}

export interface RecountRow {
	team: string;
	/** In the poll as cast, and in this count; null outside the top 25 */
	before: number | null;
	after: number | null;
	/** Average points (25 for 1st ... 0 for left off) among the votes counted */
	average: number;
	counts: number[];
	dropped: number[];
}

export const voteKey = (voter: string, team: string) => `${voter}/${team}`;
export const countsVoter = (v: RecountPayload['voters'][number], s: RecountSettings) => s.voters[v.id] ?? !(v.score !== null && v.score < s.accuracy);
export const countsVote = (voter: string, team: string, oneIn: number, s: RecountSettings) => s.votes[voteKey(voter, team)] ?? !(s.outliers && oneIn >= s.outliers);

/** Ranks by average points per counted vote: with every vote in, the same order as total points. */
export function recount(data: RecountPayload, settings: RecountSettings): RecountRow[] {
	const rows = new Map(Object.keys(data.teams).map(team => [team, { all: 0, sum: 0, votes: 0, counts: new Array<number>(26).fill(0), dropped: new Array<number>(26).fill(0) }]));
	for (const v of data.voters) {
		const voterIn = countsVoter(v, settings);
		const mine = new Map(v.picks.map(([team, pos, oneIn]) => [team, { pos, oneIn }]));
		for (const [team, r] of rows) {
			// Teams on almost no ballots are not listed on the others: those left them off
			const { pos, oneIn } = mine.get(team) ?? { pos: 26, oneIn: 1 };
			r.all += 26 - pos;
			if (voterIn && countsVote(v.id, team, oneIn, settings)) {
				r.sum += 26 - pos;
				r.votes++;
				r.counts[pos - 1]++;
			} else r.dropped[pos - 1]++;
		}
	}
	const list = [...rows].map(([team, r]) => ({ team, all: r.all, average: r.votes ? r.sum / r.votes : 0, counts: r.counts, dropped: r.dropped }));
	const ranks = (value: (x: (typeof list)[number]) => number) => {
		const sorted = list.map(value).sort((a, b) => b - a);
		return (x: (typeof list)[number]) => {
			const rank = value(x) > 0 ? sorted.findIndex(y => y - value(x) < 1e-9) + 1 : 99;
			return rank <= 25 ? rank : null;
		};
	};
	const before = ranks(x => x.all);
	const after = ranks(x => x.average);
	return list
		.map(x => ({ team: x.team, before: before(x), after: after(x), average: x.average, counts: x.counts, dropped: x.dropped }))
		.sort((a, b) => b.average - a.average);
}
