/**
 * NCAA tournament odds from ratings alone: how likely each team in the field is to reach each round.
 * Works before the bracket is drawn: a team can meet anyone on the seed lines it would face.
 *
 * Tested on the 2010-2026 tournaments with ratings from the day each one began.
 */

export interface FieldTeam {
	key: string;
	seed: number;
	/** Average projected seed: decides who plays in the opening round. Defaults to the seed line. */
	avgSeed?: number;
	/** Points per 100 possessions better than an average team (KenPom's net rating scale) */
	rating: number;
}

export interface TeamOdds {
	key: string;
	/** Chance to reach: Round of 64, 32, Sweet 16, Elite 8, Final Four, final, and to win it all */
	reach: number[];
	/** Expected wins from the Round of 64 on */
	wins: number;
}

/** Win chance per rating point, as log-odds. Fitted on 1,005 tournament games. */
export const WIN_SLOPE = 0.1;

export const winChance = (ratingGap: number, slope = WIN_SLOPE) => 1 / (1 + Math.exp(-slope * ratingGap));

/** Seed pairs of a region in bracket order: neighbours meet in the Round of 32, and so on */
const POD = [[1, 16], [8, 9], [5, 12], [4, 13], [6, 11], [3, 14], [7, 10], [2, 15]];
const POD_OF_SEED = new Map(POD.flatMap((pair, i) => pair.map(seed => [seed, i] as const)));

export function tournamentOdds(field: FieldTeam[], slope = WIN_SLOPE): TeamOdds[] {
	const beats = (a: FieldTeam, b: FieldTeam) => winChance(a.rating - b.rating, slope);
	const pod = field.map(t => POD_OF_SEED.get(t.seed)!);

	// A line holding more than four teams plays the extra ones off: the weakest-seeded two per extra team
	const reach = field.map(() => [1]);
	for (let seed = 1; seed <= 16; seed++) {
		const line = field.map((t, i) => ({ t, i })).filter(x => x.t.seed === seed);
		const extra = line.length - 4;
		if (extra <= 0) continue;
		const playing = line
			.sort((a, b) => (b.t.avgSeed ?? seed) - (a.t.avgSeed ?? seed) || a.t.rating - b.t.rating)
			.slice(0, extra * 2);
		for (const { t, i } of playing) {
			const others = playing.filter(o => o.i !== i);
			reach[i][0] = others.reduce((sum, o) => sum + beats(t, o.t), 0) / others.length;
		}
	}

	for (let round = 1; round <= 6; round++) {
		const canMeet = (i: number, j: number) => {
			if (i === j) return false;
			if (round === 1) return pod[i] === pod[j] && field[i].seed !== field[j].seed;
			if (round > 4) return true; // Another region's winner
			return pod[i] >> (round - 1) === pod[j] >> (round - 1) && pod[i] >> (round - 2) !== pod[j] >> (round - 2);
		};
		const next = field.map((t, i) => {
			let weight = 0;
			let won = 0;
			field.forEach((o, j) => {
				if (!canMeet(i, j)) return;
				weight += reach[j][round - 1];
				won += reach[j][round - 1] * beats(t, o);
			});
			return weight > 0 ? (reach[i][round - 1] * won) / weight : 0;
		});
		// Exactly 32, 16, 8, 4, 2, then 1 team gets through (from the Final Four on, the weights above are approximate)
		const scale = 2 ** (6 - round) / next.reduce((a, b) => a + b, 0);
		next.forEach((p, i) => reach[i].push(Math.min(p * scale, reach[i][round - 1])));
	}

	return field.map((t, i) => ({ key: t.key, reach: reach[i], wins: reach[i].slice(1).reduce((a, b) => a + b, 0) }));
}
