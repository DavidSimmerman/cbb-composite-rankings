// Shared pieces of the what-if calibration scripts: loading a season built by prep.mts, scoring a
// recreated rating against the published one, and a small Nelder-Mead optimiser.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import type { EngineGame } from '../../lib/whatif/engine';
import type { CalSeason } from './prep.mjs';
import { dayNumber } from './prep.mjs';

export function loadSeason(year: number): CalSeason {
	return JSON.parse(readFileSync(join(process.cwd(), '.whatif-cache', 'cal', `${year}.json`), 'utf8'));
}

export function gamesThrough(season: CalSeason, date: string): EngineGame[] {
	const day = dayNumber(date);
	return season.games.filter(g => g.day <= day);
}

export function rmse(a: ArrayLike<number>, b: ArrayLike<number>): number {
	let s = 0;
	let n = 0;
	for (let i = 0; i < a.length; i++) {
		if (!Number.isFinite(a[i]) || !Number.isFinite(b[i])) continue;
		s += (a[i] - b[i]) ** 2;
		n++;
	}
	return n ? Math.sqrt(s / n) : NaN;
}

/** Ranks (1 = highest value); NaN stays NaN */
export function ranksOf(values: ArrayLike<number>, lowerIsBetter = false): number[] {
	const idx = Array.from(values, (v, i) => i).filter(i => Number.isFinite(values[i]));
	idx.sort((x, y) => (lowerIsBetter ? values[x] - values[y] : values[y] - values[x]));
	const out = new Array<number>(values.length).fill(NaN);
	idx.forEach((i, r) => (out[i] = r + 1));
	return out;
}

export interface RankFit {
	/** Spearman rank correlation */
	rho: number;
	/** Average places a team is off */
	meanMiss: number;
	/** Share of teams within 5 / 10 places */
	within5: number;
	within10: number;
	/** Average miss among the published top 50 */
	top50Miss: number;
	maxMiss: number;
}

export function rankFit(mine: number[], theirs: number[]): RankFit {
	let n = 0;
	let d2 = 0;
	let miss = 0;
	let w5 = 0;
	let w10 = 0;
	let top = 0;
	let topN = 0;
	let max = 0;
	for (let i = 0; i < mine.length; i++) {
		if (!Number.isFinite(mine[i]) || !Number.isFinite(theirs[i])) continue;
		const d = Math.abs(mine[i] - theirs[i]);
		n++;
		d2 += d * d;
		miss += d;
		if (d <= 5) w5++;
		if (d <= 10) w10++;
		if (theirs[i] <= 50) {
			top += d;
			topN++;
		}
		max = Math.max(max, d);
	}
	return {
		rho: 1 - (6 * d2) / (n * (n * n - 1)),
		meanMiss: miss / n,
		within5: w5 / n,
		within10: w10 / n,
		top50Miss: topN ? top / topN : NaN,
		maxMiss: max
	};
}

/** Least-squares slope and intercept of y on x */
export function linearFit(x: ArrayLike<number>, y: ArrayLike<number>): { slope: number; intercept: number; r: number } {
	let n = 0;
	let sx = 0;
	let sy = 0;
	let sxx = 0;
	let sxy = 0;
	let syy = 0;
	for (let i = 0; i < x.length; i++) {
		if (!Number.isFinite(x[i]) || !Number.isFinite(y[i])) continue;
		n++;
		sx += x[i];
		sy += y[i];
		sxx += x[i] * x[i];
		sxy += x[i] * y[i];
		syy += y[i] * y[i];
	}
	const slope = (n * sxy - sx * sy) / (n * sxx - sx * sx);
	const intercept = (sy - slope * sx) / n;
	const r = (n * sxy - sx * sy) / Math.sqrt((n * sxx - sx * sx) * (n * syy - sy * sy));
	return { slope, intercept, r };
}

export function mean(a: ArrayLike<number>): number {
	let s = 0;
	let n = 0;
	for (let i = 0; i < a.length; i++)
		if (Number.isFinite(a[i])) {
			s += a[i];
			n++;
		}
	return n ? s / n : NaN;
}

/** Nelder-Mead minimiser. `x0` is the start, `step` the initial simplex size per dimension. */
export function nelderMead(
	f: (x: number[]) => number,
	x0: number[],
	step: number[],
	opts: { maxEvals?: number; tol?: number; log?: (evals: number, best: number, x: number[]) => void } = {}
): { x: number[]; value: number; evals: number } {
	const n = x0.length;
	const maxEvals = opts.maxEvals ?? 400;
	const tol = opts.tol ?? 1e-5;
	let evals = 0;
	const call = (x: number[]) => {
		evals++;
		return f(x);
	};
	let simplex = [x0, ...x0.map((_, i) => x0.map((v, j) => (i === j ? v + step[j] : v)))].map(x => ({ x, v: call(x) }));
	while (evals < maxEvals) {
		simplex.sort((a, b) => a.v - b.v);
		if (opts.log && evals % 20 < n + 1) opts.log(evals, simplex[0].v, simplex[0].x);
		if (Math.abs(simplex[n].v - simplex[0].v) < tol) break;
		const centroid = x0.map((_, j) => simplex.slice(0, n).reduce((s, p) => s + p.x[j], 0) / n);
		const worst = simplex[n];
		const at = (t: number) => centroid.map((c, j) => c + t * (worst.x[j] - c));
		const xr = at(-1);
		const vr = call(xr);
		if (vr < simplex[0].v) {
			const xe = at(-2);
			const ve = call(xe);
			simplex[n] = ve < vr ? { x: xe, v: ve } : { x: xr, v: vr };
		} else if (vr < simplex[n - 1].v) {
			simplex[n] = { x: xr, v: vr };
		} else {
			const xc = at(vr < worst.v ? -0.5 : 0.5);
			const vc = call(xc);
			if (vc < Math.min(vr, worst.v)) simplex[n] = { x: xc, v: vc };
			else {
				const best = simplex[0];
				simplex = simplex.map((p, i) => {
					if (i === 0) return p;
					const x = p.x.map((v, j) => best.x[j] + 0.5 * (v - best.x[j]));
					return { x, v: call(x) };
				});
			}
		}
	}
	simplex.sort((a, b) => a.v - b.v);
	return { x: simplex[0].x, value: simplex[0].v, evals };
}
