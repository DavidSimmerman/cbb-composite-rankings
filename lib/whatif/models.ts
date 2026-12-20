// Settings that make the engine (lib/whatif/engine.ts) behave like each published model. The method
// notes are what each author has published; the numbers were tuned against the published ratings by
// scripts/whatif/calibrate.mts (see scripts/whatif/README.md for how close each one gets).
import type { EfficiencySettings, ResultsSettings } from './engine';

export type EfficiencyModelKey = 'kp' | 'bt' | 'em';
export type ModelKey = EfficiencyModelKey | 'net';

export interface EfficiencyModel {
	key: EfficiencyModelKey;
	name: string;
	settings: EfficiencySettings;
}

export const EFFICIENCY_MODELS: Record<EfficiencyModelKey, EfficiencyModel> = {
	// KenPom: additive opponent adjustment, recent games weighted a little more, big margins
	// compressed, expected blowouts of weak teams discounted, preseason rating phased out over
	// roughly the first 28 games.
	kp: {
		key: 'kp',
		name: 'KenPom',
		settings: {
			mode: 'add',
			hca: 2.08,
			recency: { full: 14.3, rate: 0.00226, floor: 0.716 },
			prior: { games: 7.15, fade: 28.1, power: 1.32 },
			mismatch: { minMargin: 10, fullMargin: 20, gap: 0, scale: 0.75 },
			marginCap: { cap: 42.2, slope: 0.515 },
			marginScale: 1.013,
			ridge: 0.05,
			pythExp: 11.5
		}
	},
	// T-Rank: multiplicative adjustment, 1.3% home edge, games older than 40 days lose 1% a day down
	// to about 60%, lopsided wins over much weaker teams count less, preseason gone after about 15
	// games. (Bart publishes 1.4%, 40 days / 1% / 60% and 13 "adjusted" games; the search landed on
	// nearly the same numbers on its own.) His play-by-play "GameScript" input can't be rebuilt from
	// box scores, which is most of what is left over.
	bt: {
		key: 'bt',
		name: 'BartTorvik',
		settings: {
			mode: 'mult',
			hca: 0.01304,
			recency: { full: 39.9, rate: 0.00972, floor: 0.571 },
			prior: { games: 15.94, fade: 15.28, power: 1.355 },
			mismatch: { minMargin: 10, fullMargin: 20, gap: 0.332, scale: 1.323 },
			marginCap: { cap: 16.9, slope: 0.804 },
			marginScale: 0.936,
			ridge: 0,
			pythExp: 11.5
		}
	},
	// EvanMiya: built from player ratings we can't see, so this is the closest team-level stand-in:
	// the same adjusted efficiency with a heavier preseason rating that fades slowly and never quite
	// leaves (about 14% of the weight after 33 games; he says "about 15%" by season's end).
	em: {
		key: 'em',
		name: 'EvanMiya',
		settings: {
			mode: 'add',
			hca: 2.675,
			recency: { full: 1.26, rate: 0.00677, floor: 0.697 },
			prior: { games: 9.89, fade: 38.55, power: 0.316 },
			mismatch: null,
			marginCap: { cap: 33.19, slope: 0.649 },
			marginScale: 1.089,
			ridge: 0.015,
			pythExp: 11.5
		}
	}
};

export interface NetSettings {
	/** Adjusted net efficiency: no preseason, no recency (the NCAA counts every game the same) */
	efficiency: EfficiencySettings;
	/** The results-only half (wins and losses, opponent quality and venue; no margin) */
	results: ResultsSettings;
	/** Share of the blend that comes from results; the rest is efficiency */
	resultsWeight: number;
}

// NET: the NCAA says it is a results-based Team Value Index plus adjusted net efficiency and keeps
// the formula private. This blends the two ingredients so the order matches the published list.
export const NET_MODEL: NetSettings = {
	efficiency: {
		mode: 'add',
		hca: 2.397,
		recency: null,
		prior: null,
		mismatch: null,
		marginCap: { cap: 64.4, slope: 0.757 },
		marginScale: 1,
		ridge: 0.845,
		pythExp: 11.5
	},
	results: { hca: 0.607, ridge: 1.48 },
	resultsWeight: 0.205
};

function zOf(values: ArrayLike<number>): Float64Array {
	let sum = 0;
	for (let i = 0; i < values.length; i++) sum += values[i];
	const mean = sum / values.length;
	let sq = 0;
	for (let i = 0; i < values.length; i++) sq += (values[i] - mean) ** 2;
	const sd = Math.sqrt(sq / values.length) || 1;
	return Float64Array.from(values, v => (v - mean) / sd);
}

/** The NET stand-in score (higher is better): z-scored efficiency margin blended with z-scored results. */
export function netScore(eff: { off: Float64Array; def: Float64Array }, results: Float64Array, s: NetSettings): Float64Array {
	const zEff = zOf(Float64Array.from(eff.off, (o, i) => o - eff.def[i]));
	const zRes = zOf(results);
	return Float64Array.from(zEff, (z, i) => (1 - s.resultsWeight) * z + s.resultsWeight * zRes[i]);
}

/** A model's published ratings for every team (same order as the team list) */
export interface PublishedRatings {
	/** KenPom AdjO, T-Rank AdjOE, EvanMiya O-Rate */
	off: ArrayLike<number | null>;
	/** KenPom AdjD, T-Rank AdjDE, EvanMiya D-Rate */
	def: ArrayLike<number | null>;
}

function centered(values: ArrayLike<number | null>, scale: number): Float64Array {
	let sum = 0;
	let n = 0;
	for (let i = 0; i < values.length; i++) {
		const v = values[i];
		if (typeof v === 'number' && Number.isFinite(v)) {
			sum += v;
			n++;
		}
	}
	const mean = n ? sum / n : 0;
	return Float64Array.from({ length: values.length }, (_, i) => {
		const v = values[i];
		return typeof v === 'number' && Number.isFinite(v) ? (v - mean) * scale : NaN;
	});
}

/**
 * A model's preseason ratings in the engine's terms: points per 100 possessions relative to the
 * average team (see EfficiencyInput.priorOff). EvanMiya's defense counts up for good defenses, so
 * it is flipped, and its units are stretched by `emScale` to match efficiency points.
 */
export function priorFor(model: EfficiencyModelKey, preseason: PublishedRatings, emScale = EM_UNIT): { off: Float64Array; def: Float64Array } {
	if (model === 'em') return { off: centered(preseason.off, emScale), def: centered(preseason.def, -emScale) };
	return { off: centered(preseason.off, 1), def: centered(preseason.def, 1) };
}

/** Efficiency points per EvanMiya rating point (fitted; his scale runs a little wider) */
export const EM_UNIT = 0.93;
