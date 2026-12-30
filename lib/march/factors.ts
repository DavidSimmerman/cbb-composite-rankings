// The four things our rankings miss, as rating points for one team. A port of `adj` in the
// research's snaprec.py / export3.py.
//
// The rule (David, Dec 30 2026: "you are trying to project the rest of the season ... Fans will
// understand numbers can change"): a team's numbers today are read as they are, at what such
// numbers are worth in March. Nothing is shrunk for being early in the season, nothing waits for a
// date, and nothing is projected forward. Past tournament teams are read the same way, so a team
// today and a past team are measured alike.
//
// For each feature: how far the team is from what a team of its rating has today (the rating
// line), in today's spreads, times what one spread is worth in a March game (the Mar 12 weights),
// in rating points. Then:
//   - proven players counts by the share of minutes that have a record (full at 55%)
//   - proven players counts half on our own rankings, which already rate teams by their players
//
// Dates. The spreads and rating lines were measured on six dates (Dec 28, Jan 15, Jan 31, Feb 15,
// Mar 1, Mar 12). The set in force is the latest one whose date has come; before Dec 28 the Dec 28
// set is used. Each set also carries how the rule did for numbers read on that date.
import { MODEL, type DatedSet } from './static';
import type { MarchData, MarchFactorKey } from './types';

export const FACTORS = Object.keys(MODEL.groups) as MarchFactorKey[];

/** Places a month-and-day in the season: August to December come before January */
const inSeason = (md: number) => (md >= 800 ? md - 1200 : md);

/** The dated set in force on a day (YYYY-MM-DD, Eastern) */
export function setInForce(day: string): DatedSet {
	const today = inSeason(Number(day.slice(5, 7)) * 100 + Number(day.slice(8, 10)));
	let set = MODEL.dates[0];
	for (const d of MODEL.dates) if (inSeason(d.md) <= today) set = d;
	return set;
}

const clip01 = (v: number) => Math.min(1, Math.max(0, v));

/**
 * One team's four values in rating points. `features` holds the team's value for each name in
 * MODEL.cs (missing or NaN = nothing known, counts as typical); `rating` is the team's rating on
 * our rankings; `cov` the share of its minutes played by players with a record last season.
 */
export function factorValues(
	features: Record<string, number | null | undefined>,
	rating: number,
	cov: number | null | undefined,
	set: DatedSet
): Record<MarchFactorKey, number> {
	const { cs, w } = MODEL;
	// what a point of rating is worth in a March game, once the features that rise with rating are counted
	const perPoint = w[0] + cs.reduce((a, c, j) => a + (w[2 + j] / set.sd[j]) * set.line[c][0], 0);

	const out = {} as Record<MarchFactorKey, number>;
	for (const g of FACTORS) {
		let v = 0;
		if (!Number.isFinite(rating)) {
			out[g] = 0;
			continue;
		}
		for (const c of MODEL.groups[g]) {
			const j = cs.indexOf(c);
			const value = features[c];
			if (typeof value !== 'number' || !Number.isFinite(value)) continue;
			v += ((w[2 + j] / set.sd[j]) * (value - (set.line[c][0] * rating + set.line[c][1]))) / perPoint;
		}
		if (g === 'rost') v *= clip01((typeof cov === 'number' && Number.isFinite(cov) ? cov : 0.55) / 0.55);
		out[g] = v * (MODEL.comp[g] ?? 1);
	}
	return out;
}

/** Each group's record for the Trends page: the seasons it got right for numbers read on the date in force, its usual size, and its record on the last date */
export function factorRecords(set: DatedSet): MarchData['fac'] {
	const last = MODEL.dates[MODEL.dates.length - 1];
	return Object.fromEntries(
		FACTORS.map(g => [
			g,
			{
				seas: set.seas[g],
				frm: set.name,
				size: MODEL.size[g] * (MODEL.comp[g] ?? 1),
				late: { right: last.seas[g].filter(s => s[1]).length, of: last.seas[g].length, frm: last.name }
			}
		])
	) as MarchData['fac'];
}
