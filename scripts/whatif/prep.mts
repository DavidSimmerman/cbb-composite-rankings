// Builds the calibration dataset for the what-if models from the files in .whatif-cache
// (see fetch_site.py, fetch_espn.py and the BartTorvik downloads listed in scripts/whatif/README.md):
//
//   .whatif-cache/cal/<season>.json = { teams, conferences, games, published }
//
// Games come from BartTorvik's schedule file (every Division I game with its box score). Published
// ratings come from BartTorvik's daily archive (T-Rank) and cbbcomposite.com (KenPom, EvanMiya, NET).
//
//   node --import tsx scripts/whatif/prep.mts 2027
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

const CACHE = join(process.cwd(), '.whatif-cache');

export interface CalGame {
	date: string; // YYYY-MM-DD
	day: number; // days since 2000-01-01
	home: number;
	away: number;
	neutral: boolean;
	homePts: number;
	awayPts: number;
	poss: number;
	/** BartTorvik's own weight for the game (1 = full; lower for lopsided mismatches) */
	btWeight: number | null;
	ot: number;
}

export interface CalSeason {
	season: number;
	teams: string[];
	conferences: string[];
	games: CalGame[];
	/** published[model][date] = per-team arrays (NaN when missing), as of the end of `date`'s games */
	published: {
		bt: Record<string, { off: number[]; def: number[]; rating: number[] }>;
		kp: Record<string, { off: number[]; def: number[]; rating: number[] }>;
		em: Record<string, { off: number[]; def: number[]; rating: number[] }>;
		net: Record<string, { rank: number[] }>;
	};
}

export function parseCsv(text: string): string[][] {
	const rows: string[][] = [];
	let row: string[] = [];
	let field = '';
	let quoted = false;
	for (let i = 0; i < text.length; i++) {
		const c = text[i];
		if (quoted) {
			if (c === '"') {
				if (text[i + 1] === '"') {
					field += '"';
					i++;
				} else quoted = false;
			} else field += c;
		} else if (c === '"') quoted = true;
		else if (c === ',') {
			row.push(field);
			field = '';
		} else if (c === '\n') {
			row.push(field);
			rows.push(row);
			row = [];
			field = '';
		} else if (c !== '\r') field += c;
	}
	if (field || row.length) {
		row.push(field);
		rows.push(row);
	}
	return rows;
}

// BartTorvik name -> team_key, as lib/rankings/barttorvik.ts does
const BT_KEY_MAP: Record<string, string> = {
	mcneese_st: 'mcneese',
	cal_st_northridge: 'csun',
	nicholls_st: 'nicholls',
	southeast_missouri_st: 'southeast_missouri',
	siu_edwardsville: 'siue',
	umkc: 'kansas_city'
};
export function btKey(name: string): string {
	const k = name
		.toLowerCase()
		.replaceAll(' ', '_')
		.replaceAll(/[^a-z_]/g, '');
	return BT_KEY_MAP[k] ?? k;
}

export function dayNumber(iso: string): number {
	return Math.round(Date.parse(`${iso}T00:00:00Z`) / 86_400_000) - 10957;
}

function previousDay(iso: string): string {
	return new Date(Date.parse(`${iso}T12:00:00Z`) - 86_400_000).toISOString().slice(0, 10);
}

function isoFromBart(mdY: string): string {
	const [m, d, y] = mdY.split('/').map(Number);
	return `20${String(y).padStart(2, '0')}-${String(m).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

function build(seasonYear: number): CalSeason {
	const season = seasonYear % 100;

	// Teams: every team in BartTorvik's daily archive for the season
	const tmPath = join(CACHE, 'bart', `${seasonYear}_team_results_daily.csv`);
	const tm = existsSync(tmPath) ? parseCsv(readFileSync(tmPath, 'utf8')) : [];
	const header = tm[0] ?? [];
	const col = (name: string) => header.indexOf(name);

	const skedRows = parseCsv(readFileSync(join(CACHE, 'bart', `${seasonYear}_super_sked.csv`), 'utf8'));

	const teamSet = new Map<string, string>(); // key -> conference
	if (tm.length) for (const r of tm.slice(1)) if (r[col('team')]) teamSet.set(btKey(r[col('team')]), r[col('conf')]);
	else {
		// no archive: teams that play at least 10 games against each other
		const counts = new Map<string, number>();
		for (const r of skedRows) for (const t of [r[8], r[14]]) counts.set(btKey(t), (counts.get(btKey(t)) ?? 0) + 1);
		for (const [k, c] of counts) if (c >= 15) teamSet.set(k, '');
	}
	const teams = [...teamSet.keys()].sort();
	const index = new Map(teams.map((t, i) => [t, i]));
	const conferences = teams.map(t => teamSet.get(t) ?? '');

	// Games
	const games: CalGame[] = [];
	let skipped = 0;
	for (const r of skedRows) {
		if (r.length < 51 || r[23] !== '1') continue; // not played
		const t1 = index.get(btKey(r[8]));
		const t2 = index.get(btKey(r[14]));
		if (t1 === undefined || t2 === undefined) {
			skipped++;
			continue;
		}
		let box: (number | string)[];
		try {
			box = JSON.parse(r[50].replaceAll("'", '"'));
		} catch {
			// names with apostrophes ("Saint Mary's") break the quote swap; numbers still parse
			box = r[50]
				.slice(1, -1)
				.split(', ')
				.map(v => (Number.isFinite(Number(v)) ? Number(v) : v));
		}
		const num = (i: number) => Number(box[i]);
		// box: date, minutes, t1, t2, then per team FGM FGA 3PM 3PA FTM FTA ORB DRB REB AST STL BLK TO PF PTS
		const possOf = (o: number) => num(o + 1) - num(o + 6) + num(o + 12) + 0.475 * num(o + 5);
		const poss = (possOf(4) + possOf(19)) / 2;
		const t1Pts = Number(r[27]);
		const t2Pts = Number(r[28]);
		if (!(poss > 30) || !Number.isFinite(t1Pts) || !Number.isFinite(t2Pts)) {
			skipped++;
			continue;
		}
		const neutral = r[3].includes(' vs. ');
		const date = isoFromBart(r[1]);
		// team1 is the visitor in "A at B"
		games.push({
			date,
			day: dayNumber(date),
			home: t2,
			away: t1,
			neutral,
			homePts: t2Pts,
			awayPts: t1Pts,
			poss,
			btWeight: r[39] === '' ? null : Number(r[39]),
			ot: Number(r[51]) || 0
		});
	}
	games.sort((a, b) => a.day - b.day);

	const blank = () => new Array<number>(teams.length).fill(NaN);
	const published: CalSeason['published'] = { bt: {}, kp: {}, em: {}, net: {} };

	if (tm.length) {
		for (const r of tm.slice(1)) {
			const raw = r[col('date')];
			if (!raw) continue;
			const date = `${raw.slice(0, 4)}-${raw.slice(4, 6)}-${raw.slice(6, 8)}`;
			const i = index.get(btKey(r[col('team')]))!;
			const day = (published.bt[date] ??= { off: blank(), def: blank(), rating: blank() });
			day.off[i] = Number(r[col('adjoe')]);
			day.def[i] = Number(r[col('adjde')]);
			day.rating[i] = Number(r[col('barthag')]);
		}
	}

	const siteDir = join(CACHE, 'site', 'teams');
	const unknown: string[] = [];
	for (const file of existsSync(siteDir) ? readdirSync(siteDir) : []) {
		const key = file.replace(/\.json$/, '');
		const i = index.get(key);
		if (i === undefined) {
			unknown.push(key);
			continue;
		}
		const { history } = JSON.parse(readFileSync(join(siteDir, file), 'utf8')) as {
			history: Record<string, Record<string, number>>;
		};
		for (const [scraped, h] of Object.entries(history)) {
			if (h.season !== season) continue;
			// The site's row for a day is scraped that day, so it holds games through the day before
			const date = previousDay(scraped);
			if (h.kp_rating !== undefined) {
				const d = (published.kp[date] ??= { off: blank(), def: blank(), rating: blank() });
				d.off[i] = h.kp_offensive_rating;
				d.def[i] = h.kp_defensive_rating;
				d.rating[i] = h.kp_rating;
			}
			if (h.em_rating !== undefined) {
				const d = (published.em[date] ??= { off: blank(), def: blank(), rating: blank() });
				d.off[i] = h.em_offensive_rating;
				d.def[i] = h.em_defensive_rating;
				d.rating[i] = h.em_rating;
			}
			if (h.net_rank !== undefined) {
				const d = (published.net[date] ??= { rank: blank() });
				d.rank[i] = h.net_rank;
			}
		}
	}

	// This season's NET straight from ncaa.com (parse_net.mts), keyed by its "through games" date
	const netPath = join(CACHE, 'net', `${seasonYear}.json`);
	if (existsSync(netPath)) {
		const net = JSON.parse(readFileSync(netPath, 'utf8')) as Record<string, Record<string, number>>;
		for (const [date, ranks] of Object.entries(net)) {
			const d = (published.net[date] ??= { rank: blank() });
			for (const [key, rank] of Object.entries(ranks)) {
				const i = index.get(key);
				if (i !== undefined) d.rank[i] = rank;
			}
		}
	}

	console.log(
		`${seasonYear}: ${teams.length} teams, ${games.length} games (${skipped} skipped: non-D1 or no box score), ` +
			`${games[0]?.date} to ${games.at(-1)?.date}; published days bt ${Object.keys(published.bt).length}, ` +
			`kp ${Object.keys(published.kp).length}, em ${Object.keys(published.em).length}, net ${Object.keys(published.net).length}` +
			(unknown.length ? `; site teams not in BartTorvik: ${unknown.join(', ')}` : '')
	);
	return { season, teams, conferences, games, published };
}

if (process.argv[1]?.endsWith('prep.mts')) {
	mkdirSync(join(CACHE, 'cal'), { recursive: true });
	for (const arg of process.argv.slice(2)) {
		const year = Number(arg);
		writeFileSync(join(CACHE, 'cal', `${year}.json`), JSON.stringify(build(year)));
	}
}
