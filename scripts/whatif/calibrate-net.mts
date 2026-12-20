// Tunes the NET recreation. The NCAA publishes only the rank and two ingredients: adjusted net
// efficiency and a results-based "Team Value Index". This searches for the blend of the engine's
// adjusted efficiency and a wins-only rating whose order best matches the published NET.
//
//   node --import tsx scripts/whatif/calibrate-net.mts            # score the current settings
//   node --import tsx scripts/whatif/calibrate-net.mts --fit
import { solveEfficiency, solveResults } from '../../lib/whatif/engine';
import { NET_MODEL, netScore, type NetSettings } from '../../lib/whatif/models';
import { gamesThrough, loadSeason, nelderMead, rankFit, ranksOf } from './cal-lib.mjs';
import { dayNumber, type CalSeason } from './prep.mjs';

const fit = process.argv.includes('--fit');
const seasons: Record<number, CalSeason> = { 2026: loadSeason(2026), 2027: loadSeason(2027) };

const samples: { year: number; date: string }[] = [];
for (const year of [2026, 2027]) {
	const dates = Object.keys(seasons[year].published.net).sort();
	const step = year === 2026 ? 5 : 1;
	dates.filter((_, i) => i % step === 0).forEach(date => samples.push({ year, date }));
}

function run(sample: { year: number; date: string }, s: NetSettings) {
	const season = seasons[sample.year];
	const games = gamesThrough(season, sample.date);
	const eff = solveEfficiency({ teamCount: season.teams.length, games, asOfDay: dayNumber(sample.date) }, s.efficiency);
	const results = solveResults(season.teams.length, games, s.results);
	const score = netScore(eff, results, s);
	return rankFit(ranksOf(Array.from(score)), season.published.net[sample.date].rank);
}

function loss(s: NetSettings): number {
	let total = 0;
	for (const sample of samples) {
		const r = run(sample, s);
		total += (1 - r.rho) * 100 + r.top50Miss / 20;
	}
	return total / samples.length;
}

let best: NetSettings = structuredClone(NET_MODEL);
if (fit) {
	const get = (s: NetSettings) => [s.resultsWeight, s.results.hca, s.results.ridge, s.efficiency.hca, s.efficiency.ridge, s.efficiency.marginCap?.cap ?? 60, s.efficiency.marginCap?.slope ?? 1];
	const apply = (x: number[]): NetSettings => {
		const s = structuredClone(NET_MODEL);
		s.resultsWeight = Math.min(0.95, Math.max(0, x[0]));
		s.results.hca = Math.min(2, Math.max(0, x[1]));
		s.results.ridge = Math.min(10, Math.max(0.05, x[2]));
		s.efficiency.hca = Math.max(0, x[3]);
		s.efficiency.ridge = Math.min(5, Math.max(0, x[4]));
		s.efficiency.marginCap = { cap: Math.max(5, x[5]), slope: Math.min(1, Math.max(0, x[6])) };
		return s;
	};
	const t0 = Date.now();
	const result = nelderMead(x => loss(apply(x)), get(best), [0.15, 0.3, 0.5, best.efficiency.mode === 'add' ? 0.5 : 0.005, 0.3, 10, 0.2], {
		maxEvals: 500,
		tol: 1e-6,
		log: (evals, v) => process.stdout.write(`  ${evals} evals, loss ${v.toFixed(5)} (${Math.round((Date.now() - t0) / 1000)}s)\n`)
	});
	best = apply(result.x);
	console.log(`loss ${loss(NET_MODEL).toFixed(5)} -> ${result.value.toFixed(5)}`);
	console.log('settings:', JSON.stringify(best));
}

console.log('date        games |  rho    miss top50 within5 within10 max');
let rho = 0;
let miss = 0;
let top = 0;
for (const sample of samples) {
	const r = run(sample, best);
	rho += r.rho;
	miss += r.meanMiss;
	top += r.top50Miss;
	console.log(
		`${sample.date}  ${String(gamesThrough(seasons[sample.year], sample.date).length).padStart(5)} | ${r.rho.toFixed(4)} ${r.meanMiss.toFixed(1).padStart(4)} ${r.top50Miss.toFixed(1).padStart(4)}   ${(100 * r.within5).toFixed(0)}%     ${(100 * r.within10).toFixed(0)}%     ${r.maxMiss}`
	);
}
console.log(`average            | ${(rho / samples.length).toFixed(4)} ${(miss / samples.length).toFixed(1).padStart(4)} ${(top / samples.length).toFixed(1).padStart(4)}`);
console.log(`loss ${loss(best).toFixed(5)}`);
