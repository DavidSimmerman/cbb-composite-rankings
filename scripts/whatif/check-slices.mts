// Checks the date filter and "no preseason" against BartTorvik's own date-filtered ratings
// (teamslicejson.php?year=2027&csv=1&type=All&begin=YYYYMMDD&end=YYYYMMDD saved in .whatif-cache/bart/slices).
//
//   node --import tsx scripts/whatif/check-slices.mts
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { barthag, solveEfficiency, type EfficiencySettings } from '../../lib/whatif/engine';
import { EFFICIENCY_MODELS } from '../../lib/whatif/models';
import { linearFit, loadSeason, rankFit, ranksOf } from './cal-lib.mjs';
import { btKey, dayNumber, parseCsv } from './prep.mjs';

const dir = join(process.cwd(), '.whatif-cache', 'bart', 'slices');
const season = loadSeason(2027);
const base = EFFICIENCY_MODELS.bt.settings;
const variants: Record<string, Partial<EfficiencySettings>> = {
	'no preseason': { prior: null, ridge: 0.5 },
	'no preseason, ridge 0': { prior: null, ridge: 0 },
	'no preseason, ridge 1': { prior: null, ridge: 1 },
	'no preseason, no recency': { prior: null, recency: null, ridge: 0.5 }
};
const iso = (d: string) => `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6, 8)}`;

for (const file of existsSync(dir) ? readdirSync(dir).sort() : []) {
	const m = file.match(/slice_(\d{8})_(\d{8})\.csv/);
	if (!m) continue;
	const [from, to] = [iso(m[1]), iso(m[2])];
	const pubOff = new Array<number>(season.teams.length).fill(NaN);
	const pubDef = [...pubOff];
	const pubRating = [...pubOff];
	for (const r of parseCsv(readFileSync(join(dir, file), 'utf8'))) {
		const i = season.teams.indexOf(btKey(r[0]));
		if (i < 0 || !(Number(r[6]) >= 3)) continue; // teams with fewer than 3 games in the range are noise on both sides
		pubOff[i] = Number(r[1]);
		pubDef[i] = Number(r[2]);
		pubRating[i] = Number(r[3]);
	}
	const games = season.games.filter(g => g.date >= from && g.date <= to);
	const lastGame = games.length ? games[games.length - 1].day : dayNumber(to);
	console.log(`${from} to ${to}: ${games.length} games, ${pubOff.filter(Number.isFinite).length} teams with 3+ games`);
	for (const [name, change] of Object.entries(variants)) {
		const res = solveEfficiency({ teamCount: season.teams.length, games, asOfDay: Math.min(dayNumber(to), lastGame) }, { ...base, ...change });
		const rating = Array.from(res.off, (o, i) => (Number.isFinite(pubRating[i]) ? barthag(o, res.def[i]) : NaN));
		const fit = rankFit(ranksOf(rating), ranksOf(pubRating));
		const em = Array.from(res.off, (o, i) => o - res.def[i]);
		const line = linearFit(pubOff.map((o, i) => o - pubDef[i]), em);
		console.log(
			`  ${name.padEnd(26)} rho ${fit.rho.toFixed(4)} miss ${fit.meanMiss.toFixed(1).padStart(4)} top50 ${fit.top50Miss.toFixed(1).padStart(4)} within10 ${(100 * fit.within10).toFixed(0)}% | margin slope ${line.slope.toFixed(3)} r ${line.r.toFixed(4)}`
		);
	}
}
