// The rating engine behind the What-If tool: opponent-adjusted offensive and defensive efficiency
// solved from game results, the way KenPom and T-Rank describe their ratings. Pure functions with no
// imports, so the same code runs in the browser (instant what-ifs) and in Node (calibration).
//
// Every model is this one solver with different settings (lib/whatif/models.ts). A game gives each
// team two observations: points scored per 100 possessions (its offense against that opponent's
// defense) and points allowed. Each is corrected for the opponent's strength and the venue, and a
// team's rating is the weighted average of its corrected games, blended with a preseason rating
// that fades as games are played. Opponent strength depends on every other rating, so the
// calculation repeats until the numbers stop moving.

export interface EngineGame {
	/** Team indexes */
	home: number;
	away: number;
	neutral: boolean;
	homePts: number;
	awayPts: number;
	/** Possessions (one team's share; both teams get the same number) */
	poss: number;
	/** Day number (any fixed epoch); only differences matter */
	day: number;
}

export interface EfficiencySettings {
	/** How a game is corrected for the opponent: subtract its edge (KenPom) or divide by it (T-Rank) */
	mode: 'add' | 'mult';
	/** Home edge. add: points per 100 possessions. mult: fraction (0.014 = 1.4%). */
	hca: number;
	/** Recent games count fully for `full` days, then lose `rate` per day down to `floor` */
	recency: { full: number; rate: number; floor: number } | null;
	/**
	 * Preseason rating as extra "games" at the preseason number: weight = games × (1 - n/fade)^power,
	 * where n is the team's (weighted) games played; zero once n reaches fade. fade <= 0 never fades.
	 */
	prior: { games: number; fade: number; power: number } | null;
	/**
	 * Lopsided wins by a heavy favourite count less (T-Rank): once the margin passes `minMargin` the
	 * game loses weight in proportion to how far the win-probability gap exceeds `gap`, in full from
	 * `fullMargin` on.
	 */
	mismatch: { minMargin: number; fullMargin: number; gap: number; scale: number } | null;
	/** Game efficiency margin beyond this (points per 100) is compressed by `slope` (0 = hard cap) */
	marginCap: { cap: number; slope: number } | null;
	/** Every game's efficiency margin is multiplied by this (1 = as played) before the cap */
	marginScale: number;
	/** Extra "games" at the Division I average: keeps tiny samples from running away */
	ridge: number;
	/** Pythagorean exponent for the win-probability gap used by `mismatch` */
	pythExp: number;
}

export interface EfficiencyInput {
	teamCount: number;
	games: EngineGame[];
	/** Ratings are "as of" the end of this day (recency is measured back from it) */
	asOfDay: number;
	/**
	 * Preseason rating per team, as points per 100 possessions relative to the average team:
	 * offense above average is positive, and so is a defense that allows more than average
	 * (KenPom AdjO / AdjD minus their averages). NaN = no preseason rating for that team.
	 */
	priorOff?: Float64Array | number[];
	priorDef?: Float64Array | number[];
	/** Per-game weight multipliers (same order as games), e.g. to switch a game off */
	gameWeights?: Float64Array | number[];
	/**
	 * Ratings to start from instead of the preseason / average ones. The answer is the same; starting
	 * from the solution for nearly the same games (one game switched off) just gets there in a few passes.
	 */
	startOff?: Float64Array;
	startDef?: Float64Array;
}

export interface EfficiencyResult {
	/** Points scored / allowed per 100 possessions against an average team */
	off: Float64Array;
	def: Float64Array;
	/** Division I average points per 100 possessions in these games */
	avg: number;
	/** Weighted games each team has in the ratings */
	gamesPlayed: Float64Array;
	iterations: number;
}

const MAX_ITERATIONS = 400;
const TOLERANCE = 1e-4;

export function recencyWeight(age: number, r: EfficiencySettings['recency']): number {
	if (!r || age <= r.full) return 1;
	return Math.max(r.floor, 1 - (age - r.full) * r.rate);
}

export function barthag(off: number, def: number, exp = 11.5): number {
	const o = Math.pow(off, exp);
	return o / (o + Math.pow(def, exp));
}

/** Preseason weight in games for a team with `n` weighted games played. */
export function priorWeight(n: number, p: NonNullable<EfficiencySettings['prior']>): number {
	if (p.fade <= 0) return p.games;
	const left = 1 - n / p.fade;
	return left <= 0 ? 0 : p.games * Math.pow(left, p.power);
}

export function solveEfficiency(input: EfficiencyInput, s: EfficiencySettings): EfficiencyResult {
	const { teamCount: n, games, asOfDay, priorOff, priorDef, gameWeights, startOff, startDef } = input;
	const g = games.length;

	// Per-game observations: points per 100 possessions for each side
	const ppH = new Float64Array(g);
	const ppA = new Float64Array(g);
	const base = new Float64Array(g); // weight before the mismatch discount
	let pts = 0;
	let poss = 0;
	for (let i = 0; i < g; i++) {
		const gm = games[i];
		let h = (100 * gm.homePts) / gm.poss;
		let a = (100 * gm.awayPts) / gm.poss;
		if (s.marginScale !== 1 || s.marginCap) {
			const m = h - a;
			let kept = Math.abs(m) * s.marginScale;
			if (s.marginCap && kept > s.marginCap.cap) kept = s.marginCap.cap + (kept - s.marginCap.cap) * s.marginCap.slope;
			const cut = (Math.abs(m) - kept) / 2;
			h -= Math.sign(m) * cut;
			a += Math.sign(m) * cut;
		}
		ppH[i] = h;
		ppA[i] = a;
		const w = recencyWeight(asOfDay - gm.day, s.recency) * (gameWeights ? gameWeights[i] : 1);
		base[i] = w;
		pts += w * (gm.homePts + gm.awayPts);
		poss += w * 2 * gm.poss;
	}
	const avg = poss > 0 ? (100 * pts) / poss : 100;

	const hasPrior = (i: number) =>
		!!s.prior && !!priorOff && !!priorDef && Number.isFinite(priorOff[i]) && Number.isFinite(priorDef[i]);

	const off = new Float64Array(n);
	const def = new Float64Array(n);
	for (let i = 0; i < n; i++) {
		off[i] = startOff ? startOff[i] : hasPrior(i) ? avg + priorOff![i] : avg;
		def[i] = startDef ? startDef[i] : hasPrior(i) ? avg + priorDef![i] : avg;
	}

	const prevOff = new Float64Array(n);
	const prevDef = new Float64Array(n);
	const sumO = new Float64Array(n);
	const sumD = new Float64Array(n);
	const wSum = new Float64Array(n);
	const weight = new Float64Array(g);
	const add = s.mode === 'add';
	const up = add ? s.hca : 1 + s.hca;
	const down = add ? -s.hca : 1 - s.hca;
	const neutralLoc = add ? 0 : 1;

	let iterations = 0;
	for (; iterations < MAX_ITERATIONS; iterations++) {
		// Mismatch discount uses the current ratings, so it is refreshed each pass
		for (let i = 0; i < g; i++) {
			let w = base[i];
			if (w > 0 && s.mismatch) {
				const gm = games[i];
				const margin = Math.abs(gm.homePts - gm.awayPts);
				if (margin > s.mismatch.minMargin) {
					const bh = barthag(off[gm.home], def[gm.home], s.pythExp);
					const ba = barthag(off[gm.away], def[gm.away], s.pythExp);
					const favouriteWon = bh > ba === gm.homePts > gm.awayPts;
					const gap = Math.abs(bh - ba) - s.mismatch.gap;
					if (favouriteWon && gap > 0) {
						const span = s.mismatch.fullMargin - s.mismatch.minMargin;
						const ramp = span > 0 ? Math.min(1, (margin - s.mismatch.minMargin) / span) : 1;
						w *= Math.max(0, 1 - Math.min(1, gap * s.mismatch.scale) * ramp);
					}
				}
			}
			weight[i] = w;
		}

		// Offenses from the current defenses, then defenses from the new offenses. Alternating like
		// this settles far faster than updating both from the previous pass.
		prevOff.set(off);
		prevDef.set(def);
		for (let side = 0; side < 2; side++) {
			const sum = side === 0 ? sumO : sumD;
			sum.fill(0);
			wSum.fill(0);
			for (let i = 0; i < g; i++) {
				const w = weight[i];
				if (w <= 0) continue;
				const gm = games[i];
				const h = gm.home;
				const a = gm.away;
				const locH = gm.neutral ? neutralLoc : up; // applied to the home offense
				const locA = gm.neutral ? neutralLoc : down; // applied to the away offense
				if (side === 0) {
					if (add) {
						sum[h] += w * (ppH[i] - (def[a] - avg) - locH);
						sum[a] += w * (ppA[i] - (def[h] - avg) - locA);
					} else {
						sum[h] += (w * ppH[i] * avg) / (def[a] * locH);
						sum[a] += (w * ppA[i] * avg) / (def[h] * locA);
					}
				} else if (add) {
					sum[a] += w * (ppH[i] - (off[h] - avg) - locH);
					sum[h] += w * (ppA[i] - (off[a] - avg) - locA);
				} else {
					sum[a] += (w * ppH[i] * avg) / (off[h] * locH);
					sum[h] += (w * ppA[i] * avg) / (off[a] * locA);
				}
				wSum[h] += w;
				wSum[a] += w;
			}
			const target = side === 0 ? off : def;
			const prior = side === 0 ? priorOff : priorDef;
			for (let i = 0; i < n; i++) {
				const k = hasPrior(i) ? priorWeight(wSum[i], s.prior!) : 0;
				const total = wSum[i] + k + s.ridge;
				if (total <= 0) continue;
				target[i] = (sum[i] + (k > 0 ? k * (avg + prior![i]) : 0) + s.ridge * avg) / total;
			}
		}

		// Offense and defense levels can trade off against each other without changing any game's
		// expected score (raise every offense, lower every defense). Pin that by keeping the two
		// averages equal, which is also how the published ratings come out.
		let mo = 0;
		let md = 0;
		for (let i = 0; i < n; i++) {
			mo += off[i];
			md += def[i];
		}
		mo /= n;
		md /= n;
		if (add) {
			const shift = (md - mo) / 2;
			for (let i = 0; i < n; i++) {
				off[i] += shift;
				def[i] -= shift;
			}
		} else if (mo > 0 && md > 0) {
			const scale = Math.sqrt(md / mo);
			for (let i = 0; i < n; i++) {
				off[i] *= scale;
				def[i] /= scale;
			}
		}
		// Settled once a whole pass (level pin included) moves no rating
		let change = 0;
		for (let i = 0; i < n; i++) change = Math.max(change, Math.abs(off[i] - prevOff[i]), Math.abs(def[i] - prevDef[i]));
		if (change < TOLERANCE) break;
	}

	return { off, def, avg, gamesPlayed: wSum, iterations };
}

// ── Results-based rating (the NET's "team value" half) ──

export interface ResultsSettings {
	/** Home edge in rating points (logistic scale) */
	hca: number;
	/** Extra "games" split evenly between a win and a loss against an average team */
	ridge: number;
}

/**
 * Bradley-Terry strength from wins and losses only: the rating that best explains who beat whom,
 * with beating good teams away from home worth the most. Margin of victory is ignored.
 */
export function solveResults(
	teamCount: number,
	games: EngineGame[],
	s: ResultsSettings,
	gameWeights?: Float64Array | number[],
	/** Ratings to start from (see EfficiencyInput.startOff) */
	start?: Float64Array
): Float64Array {
	const r = start ? Float64Array.from(start) : new Float64Array(teamCount);
	const grad = new Float64Array(teamCount);
	const hess = new Float64Array(teamCount);
	for (let it = 0; it < 200; it++) {
		grad.fill(0);
		hess.fill(0);
		for (let i = 0; i < games.length; i++) {
			const w = gameWeights ? gameWeights[i] : 1;
			if (w <= 0) continue;
			const gm = games[i];
			const p = 1 / (1 + Math.exp(-(r[gm.home] - r[gm.away] + (gm.neutral ? 0 : s.hca))));
			const y = gm.homePts > gm.awayPts ? 1 : 0;
			grad[gm.home] += w * (y - p);
			grad[gm.away] -= w * (y - p);
			hess[gm.home] += w * p * (1 - p);
			hess[gm.away] += w * p * (1 - p);
		}
		let change = 0;
		for (let t = 0; t < teamCount; t++) {
			// ridge: half a win and half a loss against a 0-rated team, `ridge` times over
			const p0 = 1 / (1 + Math.exp(-r[t]));
			const gT = grad[t] + s.ridge * (0.5 - p0);
			const hT = hess[t] + s.ridge * p0 * (1 - p0);
			if (hT <= 0) continue;
			const step = Math.max(-1, Math.min(1, gT / hT)) * 0.7;
			r[t] += step;
			change = Math.max(change, Math.abs(step));
		}
		if (change < 1e-6) break;
	}
	return r;
}
