import { BrowserContext } from 'playwright';
import { waitForSelectorRetries, calculateZScores, validateRankings } from './utils';
import { PostgresService } from '../database';
import { getCurrentSeason, getSeasonForDate } from '../season';
import { netTeamKey } from './net-teams';

const db = PostgresService.getInstance();

export interface NetRanking {
	id: string;
	date: string;
	team_key: string;
	rank: number;
	school: string;
	record: string;
	conf: string;
	road: string;
	neutral: string;
	home: string;
	non_div_i: string;
	prev: number;
	quad_1: string;
	q1_wins: number;
	quad_2: string;
	q2_wins: number;
	quad_3: string;
	q3_wins: number;
	quad_4: string;
	q4_wins: number;
	rank_zscore: number;
	created_at: string;
	updated_at: string;
}

export async function updateNet(browser: BrowserContext) {
	const NET_QUERY = `
		INSERT INTO net_rankings (
			team_key, school, rank, record, conf,
			road, neutral, home, non_div_i, prev,
			quad_1, quad_2, quad_3, quad_4,
			q1_wins, q2_wins, q3_wins, q4_wins,
			rank_zscore
		) VALUES (
			$1, $2, $3, $4, $5,
			$6, $7, $8, $9, $10,
			$11, $12, $13, $14,
			$15, $16, $17, $18,
			$19
		)
		ON CONFLICT (team_key, date) DO UPDATE SET
			school = EXCLUDED.school, rank = EXCLUDED.rank, record = EXCLUDED.record, conf = EXCLUDED.conf,
			road = EXCLUDED.road, neutral = EXCLUDED.neutral, home = EXCLUDED.home,
			non_div_i = EXCLUDED.non_div_i, prev = EXCLUDED.prev,
			quad_1 = EXCLUDED.quad_1, quad_2 = EXCLUDED.quad_2, quad_3 = EXCLUDED.quad_3, quad_4 = EXCLUDED.quad_4,
			q1_wins = EXCLUDED.q1_wins, q2_wins = EXCLUDED.q2_wins, q3_wins = EXCLUDED.q3_wins, q4_wins = EXCLUDED.q4_wins,
			rank_zscore = EXCLUDED.rank_zscore
	`;

	const teams = await fetchNetRankings(browser);

	validateRankings(teams, 'NET');

	await db.transaction(
		teams.map(team => ({
			query: NET_QUERY,
			params: [
				team.team_key,
				team.school,
				team.rank,
				team.record,
				team.conf,
				team.road,
				team.neutral,
				team.home,
				team.non_div_i,
				team.prev,
				team.quad_1,
				team.quad_2,
				team.quad_3,
				team.quad_4,
				team.q1_wins,
				team.q2_wins,
				team.q3_wins,
				team.q4_wins,
				team.rank_zscore
			]
		}))
	);

	console.log(`RANKINGS FETCH: NET rankings successfully updated.`);
}

const NET_COLUMNS = ['rank', 'school', 'record', 'conf', 'road', 'neutral', 'home', 'non_div_i', 'prev', 'quad_1', 'quad_2', 'quad_3', 'quad_4'];

/** Rows of the NCAA's NET table (header texts + cell texts) as net_rankings rows. */
export function parseNetTable(headers: string[], rows: string[][]): Record<string, string | number>[] {
	const columns = headers.map(h => h.trim().toLowerCase().replaceAll(' ', '_').replaceAll('-', '_'));
	const missing = NET_COLUMNS.filter(c => !columns.includes(c));
	if (missing.length) throw new Error(`NET columns not found: ${missing.join(', ')} (page has: ${columns.join(', ') || 'none'})`);

	const teams = rows
		.filter(cells => cells.length >= columns.length)
		.map(cells => {
			const team: Record<string, string | number> = {};
			columns.forEach((column, i) => {
				if (!NET_COLUMNS.includes(column)) return;
				team[column] = column === 'rank' || column === 'prev' ? parseInt(cells[i]) : cells[i];
			});
			for (const q of [1, 2, 3, 4]) team[`q${q}_wins`] = parseInt(String(team[`quad_${q}`]).split('-')[0]);
			team.team_key = netTeamKey(String(team.school));
			return team;
		});
	// Saving nothing would look like a successful update
	if (!teams.length) throw new Error(`NET table has no usable rows (${rows.length} rows, ${columns.length} columns)`);
	return teams;
}

export async function fetchNetRankings(browser: BrowserContext) {
	const startTime = new Date().getTime();

	const page = await browser.newPage();

	await page.goto('https://www.ncaa.com/rankings/basketball-men/d1/ncaa-mens-basketball-net-rankings');

	const attempts = await waitForSelectorRetries(page, 'tbody tr');

	// NCAA leaves last season's final NET up until the first release in December
	const throughText = await page.evaluate(() => document.body.innerText.match(/Through Games ([A-Za-z]+\.? \d{1,2},? \d{4})/)?.[1]);
	const throughDate = throughText ? new Date(throughText.replace('.', '')) : null;
	if (throughDate && !isNaN(throughDate.getTime()) && getSeasonForDate(throughDate) !== getCurrentSeason()) {
		await page.close();
		throw new Error(`NET is still showing last season (through games ${throughText}); first release is usually early December`);
	}

	// Header and cell text only; the rows are built below. The header cells used to wrap their text
	// in a <div> and the old selector asked for it ("th div"); NCAA now puts the text straight in the
	// <th>, which left every column unnamed and no NET saved. The page also clones the header into a
	// second, hidden <thead> for its sticky header, so only the first one is read.
	const table = await page.evaluate(() => ({
		headers: Array.from(document.querySelector('table thead')?.querySelectorAll('th') ?? []).map(th => th.textContent?.trim() ?? ''),
		rows: Array.from(document.querySelectorAll('table tbody tr')).map(tr =>
			Array.from(tr.querySelectorAll('td')).map(td => td.textContent?.trim() ?? '')
		)
	}));

	let teams = parseNetTable(table.headers, table.rows);

	await page.close();

	teams = calculateZScores(teams, [{ source: 'rank', flip: true }]);

	const took = Math.round((new Date().getTime() - startTime) / 10) / 100;

	console.log(`RANKINGS FETCH: NET rankings took ${took}s in ${attempts} attempt(s).`);

	return teams;
}
