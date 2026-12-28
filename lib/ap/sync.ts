// Fills ap_polls, ap_ballots and ap_voters: past seasons from the file in the repo (once), then each
// new poll from College Poll Tracker as it comes out.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { gunzipSync } from 'node:zlib';
import { PostgresService } from '../database';
import { getCurrentSeason, seasonFullYear } from '../season';
import { type Ballot, fetchPoll, fetchWeeks } from './tracker';
import type { Poll } from './types';

const db = PostgresService.getInstance();
const SEED = join(process.cwd(), 'scripts', 'data', 'ap-ballots.json.gz');

async function save(season: number, poll: Poll, ballots: Ballot[]) {
	await db.transaction([
		{
			query: `INSERT INTO ap_voters (voter, name, outlet)
				SELECT * FROM unnest($1::text[], $2::text[], $3::text[])
				ON CONFLICT (voter) DO UPDATE SET name = EXCLUDED.name, outlet = COALESCE(NULLIF(EXCLUDED.outlet, ''), ap_voters.outlet)`,
			params: [ballots.map(b => b.voter), ballots.map(b => b.name), ballots.map(b => b.outlet)]
		},
		{
			query: `INSERT INTO ap_ballots (season, week, voter, team_keys)
				SELECT $1, $2, v.voter, string_to_array(NULLIF(v.teams, ''), ',')
				FROM unnest($3::text[], $4::text[]) AS v(voter, teams)
				WHERE v.teams <> ''
				ON CONFLICT (season, week, voter) DO UPDATE SET team_keys = EXCLUDED.team_keys`,
			params: [season, poll.week, ballots.map(b => b.voter), ballots.map(b => b.teams.join(','))]
		},
		{
			query: `INSERT INTO ap_ballots (season, week, voter, team_keys)
				SELECT $1, $2, v, '{}' FROM unnest($3::text[]) AS v ON CONFLICT (season, week, voter) DO NOTHING`,
			params: [season, poll.week, ballots.filter(b => !b.teams.length).map(b => b.voter)]
		},
		{
			query: `INSERT INTO ap_polls (season, week, date, official) VALUES ($1, $2, $3, $4)
				ON CONFLICT (season, week) DO UPDATE SET date = EXCLUDED.date, official = EXCLUDED.official`,
			params: [season, poll.week, poll.date, JSON.stringify(poll.official)]
		}
	]);
}

async function loadSeed(have: Set<string>): Promise<number> {
	const seed: {
		teams: string[];
		voters: [string, string, string][];
		polls: { season: number; week: string; date: string; official: [number, number][]; ballots: [number, number[]][] }[];
	} = JSON.parse(gunzipSync(readFileSync(SEED)).toString());
	let added = 0;
	for (const p of seed.polls) {
		if (have.has(`${p.season}/${p.week}`)) continue;
		await save(
			p.season,
			{ week: p.week, date: p.date, official: p.official.map(([t, n]) => [seed.teams[t], n]) },
			p.ballots.map(([v, teams]) => ({ voter: seed.voters[v][0], name: seed.voters[v][1], outlet: seed.voters[v][2], teams: teams.map(t => seed.teams[t]) }))
		);
		added++;
	}
	return added;
}

let running: Promise<number> | null = null;

/** Adds every poll that is missing. Runs one at a time; a second call waits for the first. */
export function syncApBallots(): Promise<number> {
	running ??= run().finally(() => (running = null));
	return running;
}

async function run(): Promise<number> {
	const have = new Set((await db.query<{ season: number; week: string }>('SELECT season, week FROM ap_polls')).map(r => `${r.season}/${r.week}`));
	let added = 0;
	try {
		added = await loadSeed(have);
	} catch (e) {
		console.error('[ap ballots] could not load past seasons:', e);
	}

	const season = getCurrentSeason();
	const year = seasonFullYear(season) - 1;
	const now = await db.query<{ season: number; week: string }>('SELECT season, week FROM ap_polls WHERE season = $1 ORDER BY date', [season]);
	const latest = now.at(-1)?.week;
	const stored = new Set(now.map(r => r.week));
	for (const week of await fetchWeeks(year)) {
		// The newest poll is read again: late ballots and corrections show up during the week
		if (stored.has(week) && week !== latest) continue;
		try {
			const { poll, ballots } = await fetchPoll(year, week);
			// The poll can be up before its ballots are; it is picked up on a later run
			if (ballots.filter(b => b.teams.length).length < 30) continue;
			await save(season, poll, ballots);
			if (!stored.has(week)) added++;
		} catch (e) {
			console.error(`[ap ballots] ${year} ${week} failed:`, e);
		}
		await new Promise(resolve => setTimeout(resolve, 500));
	}
	console.log(`[ap ballots] added ${added} poll(s)`);
	return added;
}
