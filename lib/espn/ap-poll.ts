import * as cheerio from 'cheerio';
import { PostgresService } from '../database';
import { ESPN_TO_TEAM_KEY } from './espn-team-ids';

const db = PostgresService.getInstance();

export interface ApPollTeam {
	rank: number;
	team_key: string;
}

// The AP-only page always carries the latest AP poll that has been released. The all-polls page shows
// an empty AP table in a week with no new AP poll yet, so it is only the fallback.
const AP_URLS = [
	'https://www.espn.com/mens-college-basketball/rankings/_/poll/1',
	'https://www.espn.com/mens-college-basketball/rankings'
];

/** A full poll has 25 teams (more with a tie for 25th). Fewer than this means the page had no poll. */
const MIN_TEAMS = 20;

/** The AP poll on one of ESPN's rankings pages, one entry per team. Tied teams share a rank: two
 *  teams at 8 are followed by 10, with nobody at 9. */
export function parseApPoll(html: string): ApPollTeam[] {
	const $ = cheerio.load(html);
	const teams: ApPollTeam[] = [];

	// The AP table by its title ("AP Top 25" or "AP Poll"), not its position: the page can list other polls
	const title = $('.Table__Title')
		.filter((_, el) => /^AP\b/i.test($(el).text().trim()))
		.first();

	let lastRank = NaN;
	title
		.closest('.rankings__table')
		.find('tbody tr')
		.each((_, tr) => {
			const shown = parseInt($(tr).find('.Table__TD').first().text());
			const rank = Number.isFinite(shown) ? shown : lastRank;
			lastRank = rank;

			const id = $(tr).find('a[href*="/id/"]').attr('href')?.match(/\/id\/([^/]+)/)?.[1];
			const team_key = id ? ESPN_TO_TEAM_KEY[id] : undefined;
			if (!Number.isFinite(rank) || !team_key || teams.some(t => t.team_key === team_key)) return;

			teams.push({ rank, team_key });
		});

	return teams;
}

export async function fetchApPoll(): Promise<ApPollTeam[]> {
	let teams: ApPollTeam[] = [];

	for (const url of AP_URLS) {
		const res = await fetch(url);
		teams = parseApPoll(await res.text());
		if (teams.length >= MIN_TEAMS) break;
	}

	return teams;
}

// The day's rows are replaced as a set, so a team that tied or dropped out never leaves a stale row.
// ON CONFLICT DO NOTHING only matters on a database that still has the old one-team-per-rank rule
// (scripts/migrations/2026-12-ap-rankings-ties.sql removes it): the poll still saves, less the tie.
const CLEAR_TODAY = `DELETE FROM ap_rankings WHERE date = CURRENT_DATE`;
const AP_QUERY = `
	INSERT INTO ap_rankings (team_key, rank, date)
	VALUES ($1, $2, CURRENT_DATE)
	ON CONFLICT DO NOTHING;
`;

export async function updateApPollRankings() {
	try {
		const teams = await fetchApPoll();

		// A page with no poll on it must not wipe the poll already stored
		if (teams.length < MIN_TEAMS) throw new Error(`only ${teams.length} teams found on ESPN's AP poll pages`);

		await db.transaction([
			{ query: CLEAR_TODAY },
			...teams.map(({ team_key, rank }) => ({ query: AP_QUERY, params: [team_key, rank] }))
		]);

		console.log(`RANKINGS FETCH: AP Poll rankings successfully updated (${teams.length} teams).`);
	} catch (err) {
		console.log(`AP POLL RANKINGS: Error while updating AP Poll rankings: ${err}`);
	}
}

export async function getApPollRankings() {
	const rankings: ApPollTeam[] = await db.query(`SELECT * FROM ap_rankings WHERE date = (SELECT MAX(date) FROM ap_rankings)`);
	return rankings;
}
