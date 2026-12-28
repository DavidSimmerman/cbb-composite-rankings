// Reads polls and ballots from College Poll Tracker (collegepolltracker.com), which republishes
// every AP voter's ballot each week. Two pages per poll: the poll (official points) and the grid
// (every ballot).
import * as cheerio from 'cheerio';
import { ESPN_TEAM_IDS } from '../espn/espn-team-ids';
import type { Poll } from './types';

const BASE = 'https://collegepolltracker.com/basketball';

export interface Ballot {
	voter: string;
	name: string;
	outlet: string;
	/** Best first; empty when no ballot was sent */
	teams: string[];
}

// Tracker names that don't turn into the site's key by rule
const TEAM_ALIASES: Record<string, string> = {
	uconn: 'connecticut',
	nc_st: 'nc_state',
	ole_miss: 'mississippi',
	pennsylvania: 'penn',
	mcneese_st: 'mcneese'
};
// The tracker has some voters under two spellings
const VOTER_ALIASES: Record<string, { voter: string; name: string }> = {
	'peter-rauterkaus': { voter: 'peter-rauterkus', name: 'Peter Rauterkus' }
};

/** Our team key for a tracker team name, or null when the site doesn't know the team. */
export function teamKey(name: string): string | null {
	const key = name
		.toLowerCase()
		.replace(/ state$/, ' st')
		.replace(/[.'’()]/g, '')
		.replace(/&/g, '')
		.replace(/[^a-z0-9]+/g, '_');
	const k = TEAM_ALIASES[key] ?? key;
	return k in ESPN_TEAM_IDS ? k : null;
}

async function page(path: string): Promise<string> {
	const res = await fetch(`${BASE}/${path}`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30_000), cache: 'no-store' });
	if (!res.ok) throw new Error(`${path}: HTTP ${res.status}`);
	// A poll it doesn't have redirects to another one
	if (!res.url.endsWith(path)) throw new Error(`${path}: not published`);
	return res.text();
}

const slugOf = (href: string | undefined) => href?.match(/\/basketball\/(?:team|pollster)\/([a-z0-9-]+)/)?.[1];

/** The poll itself: date and every team with votes, best first. */
export function parsePoll(html: string, week: string): Poll {
	const text = html.match(/AP Poll \(([A-Z][a-z]+)\.? (\d+), (\d{4})\)/);
	if (!text) throw new Error(`${week}: no poll date on the page`);
	const month = new Date(`${text[1].slice(0, 3)} 1, 2000 12:00 UTC`).getUTCMonth() + 1;
	const date = `${text[3]}-${String(month).padStart(2, '0')}-${text[2].padStart(2, '0')}`;
	const $ = cheerio.load(html);
	const official: Poll['official'] = [];
	$('.teamBar').each((_, el) => {
		const name = $(el).find('.teamName a').first().text().trim();
		const points = parseInt($(el).find('.teamPoints b').first().text().replace(/,/g, ''));
		if (name && points > 0) official.push([teamKey(name) ?? slugOf($(el).find('.teamName a').attr('href')) ?? name, points]);
	});
	if (official.length < 25) throw new Error(`${week}: only ${official.length} teams on the page`);
	official.sort((a, b) => b[1] - a[1]);
	return { week, date, official };
}

export function parseBallots(html: string): Ballot[] {
	const $ = cheerio.load(html);
	const out: Ballot[] = [];
	$('.gridRow').each((_, row) => {
		const link = $(row).find('.gridPollster a').first();
		const slug = slugOf(link.attr('href'));
		if (!slug) return;
		const teams = $(row)
			.find('img.gridTeamIcon')
			.map((_, img) => teamKey($(img).attr('title') ?? '') ?? $(img).parent().attr('class')?.match(/gi_([a-z0-9-]+)/)?.[1] ?? '')
			.get()
			.slice(0, 25);
		const alias = VOTER_ALIASES[slug];
		out.push({
			voter: alias?.voter ?? slug,
			name: alias?.name ?? link.text().trim(),
			outlet: $(row).find('.gridPollsterAffiliation').text().trim().replace('Ann Arobor', 'Ann Arbor'),
			teams
		});
	});
	return out;
}

/** The weeks the tracker lists for a season (four-digit start year), oldest first. */
export async function fetchWeeks(startYear: number): Promise<string[]> {
	const res = await fetch(`${BASE}/${startYear}/pre-season`, { headers: { 'User-Agent': 'Mozilla/5.0' }, signal: AbortSignal.timeout(30_000), cache: 'no-store' });
	if (!res.ok || !res.url.includes(`/${startYear}/`)) return [];
	const html = await res.text();
	return [...new Set([...html.matchAll(/<option value="(pre-season|week-\d+|final-rankings)"/g)].map(m => m[1]))].reverse();
}

export async function fetchPoll(startYear: number, week: string): Promise<{ poll: Poll; ballots: Ballot[] }> {
	const poll = parsePoll(await page(`${startYear}/${week}`), week);
	const ballots = parseBallots(await page(`grid/${startYear}/${week}`));
	return { poll, ballots };
}
