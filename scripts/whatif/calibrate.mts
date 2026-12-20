// Tunes a what-if model's settings so its ratings track the published ones, and reports how close
// it gets. Data comes from prep.mts.
//
//   node --import tsx scripts/whatif/calibrate.mts bt            # score the current settings
//   node --import tsx scripts/whatif/calibrate.mts bt --fit      # search for better settings
//   node --import tsx scripts/whatif/calibrate.mts kp --fit --set '{"mode":"mult","hca":0.014}'
//
// The loss is the gap between the two sets of z-scores (rating, offense, defense), because the
// composite is built from z-scores: a constant offset or stretch in a model's units costs nothing.
import { barthag, solveEfficiency, type EfficiencySettings } from '../../lib/whatif/engine';
import { EFFICIENCY_MODELS, EM_UNIT, priorFor, type EfficiencyModelKey } from '../../lib/whatif/models';
import { gamesThrough, linearFit, loadSeason, nelderMead, rankFit, ranksOf, rmse } from './cal-lib.mjs';
import { dayNumber, type CalSeason } from './prep.mjs';

const args = process.argv.slice(2);
const model = args[0] as EfficiencyModelKey;
const fit = args.includes('--fit');
const setIdx = args.indexOf('--set');
const overrides = setIdx >= 0 ? JSON.parse(args[setIdx + 1]) : {};
const maxEvals = args.includes('--evals') ? Number(args[args.indexOf('--evals') + 1]) : 500;
const only = args.includes('--params') ? args[args.indexOf('--params') + 1].split(',') : null;

const seasons: Record<number, CalSeason> = { 2026: loadSeason(2026), 2027: loadSeason(2027) };

interface Sample {
	year: number;
	date: string;
	priorDate: string | null;
}

function everyNth(dates: string[], n: number, from: string, to = '9999'): string[] {
	return dates.filter(d => d >= from && d <= to).filter((_, i) => i % n === 0);
}

function samplesFor(m: EfficiencyModelKey): Sample[] {
	const out: Sample[] = [];
	for (const year of [2026, 2027]) {
		const pub = seasons[year].published[m];
		const dates = Object.keys(pub).sort();
		if (!dates.length) continue;
		// A snapshot taken before the first game is that model's preseason rating
		const firstGame = seasons[year].games[0].date;
		const priorDate = dates[0] <= firstGame ? dates[0] : null;
		// Without a preseason snapshot (2025-26 KenPom / EvanMiya only start Feb 1) only late dates
		// are usable, and only for models whose preseason has fully faded by then
		if (!priorDate && m === 'em') continue;
		const step = year === 2026 ? (m === 'bt' ? 9 : 6) : 4;
		const from = year === 2026 ? `2025-11-10` : `2026-11-05`;
		for (const date of everyNth(dates, step, from)) out.push({ year, date, priorDate });
	}
	return out;
}

function zscores(v: ArrayLike<number>, flip = false): number[] {
	let s = 0;
	let n = 0;
	for (let i = 0; i < v.length; i++)
		if (Number.isFinite(v[i])) {
			s += v[i];
			n++;
		}
	const mean = s / n;
	let q = 0;
	for (let i = 0; i < v.length; i++) if (Number.isFinite(v[i])) q += (v[i] - mean) ** 2;
	const sd = Math.sqrt(q / n);
	return Array.from(v, x => (Number.isFinite(x) ? ((x - mean) / sd) * (flip ? -1 : 1) : NaN));
}

interface Score {
	zRating: number;
	zOff: number;
	zDef: number;
	rho: number;
	meanMiss: number;
	top50Miss: number;
	within10: number;
	slope: number;
	rmseEm: number;
}

let priorScale = args.includes('--prior-scale') ? Number(args[args.indexOf('--prior-scale') + 1]) : EM_UNIT;

function score(sample: Sample, s: EfficiencySettings): Score {
	const season = seasons[sample.year];
	const pub = season.published[model];
	const p = pub[sample.date];
	const prior = sample.priorDate ? priorFor(model, pub[sample.priorDate], priorScale) : null;
	const res = solveEfficiency(
		{
			teamCount: season.teams.length,
			games: gamesThrough(season, sample.date),
			asOfDay: dayNumber(sample.date),
			priorOff: prior?.off,
			priorDef: prior?.def
		},
		s
	);
	const em = Array.from(res.off, (o, i) => o - res.def[i]);
	const rating = model === 'bt' ? Array.from(res.off, (o, i) => barthag(o, res.def[i], s.pythExp)) : em;
	// EvanMiya publishes offense and defense as points better than average (defense: higher is better)
	const pubOff = p.off;
	const pubDef = model === 'em' ? p.def.map(d => -d) : p.def;
	const pubEm = pubOff.map((o, i) => o - pubDef[i]);
	const ranks = rankFit(ranksOf(rating), ranksOf(p.rating));
	const line = linearFit(pubEm, em);
	return {
		zRating: rmse(zscores(rating), zscores(p.rating)),
		zOff: rmse(zscores(res.off), zscores(pubOff)),
		zDef: rmse(zscores(res.def), zscores(pubDef)),
		rho: ranks.rho,
		meanMiss: ranks.meanMiss,
		top50Miss: ranks.top50Miss,
		within10: ranks.within10,
		slope: line.slope,
		// in the model's own units, after lining the two averages up
		rmseEm: rmse(
			em.map(v => v / (model === 'em' ? line.slope : 1)),
			pubEm.map(v => v - (model === 'em' ? 0 : 0))
		)
	};
}

function loss(samples: Sample[], s: EfficiencySettings): number {
	let total = 0;
	for (const sample of samples) {
		const r = score(sample, s);
		total += r.zRating + 0.35 * (r.zOff + r.zDef);
	}
	return total / samples.length;
}

// ── Parameters the search may move ──

interface Param {
	name: string;
	get: (s: EfficiencySettings) => number;
	set: (s: EfficiencySettings, v: number) => void;
	step: number;
	min: number;
	max: number;
}

const clone = (s: EfficiencySettings): EfficiencySettings => structuredClone(s);

function paramsFor(s: EfficiencySettings): Param[] {
	const list: Param[] = [
		{ name: 'hca', get: x => x.hca, set: (x, v) => (x.hca = v), step: s.mode === 'add' ? 0.4 : 0.004, min: 0, max: s.mode === 'add' ? 5 : 0.05 },
		{ name: 'marginScale', get: x => x.marginScale, set: (x, v) => (x.marginScale = v), step: 0.05, min: 0.5, max: 1.2 }
	];
	if (s.marginCap)
		list.push(
			{ name: 'cap', get: x => x.marginCap!.cap, set: (x, v) => (x.marginCap!.cap = v), step: 5, min: 5, max: 80 },
			{ name: 'capSlope', get: x => x.marginCap!.slope, set: (x, v) => (x.marginCap!.slope = v), step: 0.15, min: 0, max: 1 }
		);
	if (s.prior)
		list.push(
			{ name: 'priorGames', get: x => x.prior!.games, set: (x, v) => (x.prior!.games = v), step: 2, min: 0.2, max: 60 },
			{ name: 'priorFade', get: x => x.prior!.fade, set: (x, v) => (x.prior!.fade = v), step: 3, min: 4, max: 60 },
			{ name: 'priorPower', get: x => x.prior!.power, set: (x, v) => (x.prior!.power = v), step: 0.3, min: 0.1, max: 4 }
		);
	if (s.recency)
		list.push(
			{ name: 'recFull', get: x => x.recency!.full, set: (x, v) => (x.recency!.full = v), step: 8, min: 0, max: 120 },
			{ name: 'recRate', get: x => x.recency!.rate, set: (x, v) => (x.recency!.rate = v), step: 0.004, min: 0, max: 0.05 },
			{ name: 'recFloor', get: x => x.recency!.floor, set: (x, v) => (x.recency!.floor = v), step: 0.1, min: 0.05, max: 1 }
		);
	if (s.mismatch)
		list.push(
			{ name: 'misGap', get: x => x.mismatch!.gap, set: (x, v) => (x.mismatch!.gap = v), step: 0.1, min: 0, max: 0.95 },
			{ name: 'misScale', get: x => x.mismatch!.scale, set: (x, v) => (x.mismatch!.scale = v), step: 0.4, min: 0, max: 6 }
		);
	list.push({ name: 'ridge', get: x => x.ridge, set: (x, v) => (x.ridge = v), step: 0.2, min: 0, max: 5 });
	if (model === 'em') list.push({ name: 'priorScale', get: () => priorScale, set: (_, v) => (priorScale = v), step: 0.1, min: 0.5, max: 1.6 });
	return only ? list.filter(p => only.includes(p.name)) : list;
}

// ── Run ──

const start = { ...clone(EFFICIENCY_MODELS[model].settings), ...overrides } as EfficiencySettings;
const samples = samplesFor(model);
console.log(`${model}: ${samples.length} sample days (${samples.filter(s => s.year === 2026).length} in 2025-26, ${samples.filter(s => s.year === 2027).length} in 2026-27)`);

let best = start;
if (fit) {
	const params = paramsFor(start);
	const apply = (x: number[]) => {
		const s = clone(start);
		params.forEach((p, i) => p.set(s, Math.min(p.max, Math.max(p.min, x[i]))));
		return s;
	};
	const penalty = (x: number[]) => params.reduce((sum, p, i) => sum + Math.max(0, p.min - x[i], x[i] - p.max) / p.step, 0);
	const t0 = Date.now();
	const result = nelderMead(x => loss(samples, apply(x)) + 0.01 * penalty(x), params.map(p => p.get(start)), params.map(p => p.step), {
		maxEvals,
		tol: 1e-6,
		log: (evals, v) => process.stdout.write(`  ${evals} evals, loss ${v.toFixed(5)} (${Math.round((Date.now() - t0) / 1000)}s)\n`)
	});
	best = apply(result.x);
	console.log(`start loss ${loss(samples, start).toFixed(5)} -> ${result.value.toFixed(5)} in ${result.evals} evals`);
	console.log('settings:', JSON.stringify(best), model === 'em' ? `priorScale ${priorScale}` : '');
}

console.log('date        games  z-rating z-off z-def |  rho    miss top50 within10 | slope  rmse(units)');
const rows: Score[] = [];
for (const sample of samples) {
	const r = score(sample, best);
	rows.push(r);
	console.log(
		`${sample.date}  ${String(gamesThrough(seasons[sample.year], sample.date).length).padStart(5)}  ${r.zRating.toFixed(3)}    ${r.zOff.toFixed(3)} ${r.zDef.toFixed(3)} | ` +
			`${r.rho.toFixed(4)} ${r.meanMiss.toFixed(1).padStart(4)} ${r.top50Miss.toFixed(1).padStart(4)}   ${(100 * r.within10).toFixed(0)}%    | ${r.slope.toFixed(3)}  ${r.rmseEm.toFixed(2)}`
	);
}
const avgOf = (k: keyof Score) => rows.reduce((s, r) => s + r[k], 0) / rows.length;
console.log(
	`average            ${avgOf('zRating').toFixed(3)}    ${avgOf('zOff').toFixed(3)} ${avgOf('zDef').toFixed(3)} | ${avgOf('rho').toFixed(4)} ${avgOf('meanMiss').toFixed(1).padStart(4)} ${avgOf('top50Miss').toFixed(1).padStart(4)}   ${(100 * avgOf('within10')).toFixed(0)}%    | ${avgOf('slope').toFixed(3)}  ${avgOf('rmseEm').toFixed(2)}`
);
console.log(`loss ${loss(samples, best).toFixed(5)}`);
