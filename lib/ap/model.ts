// Every AP ballot since 2013-14, scored, with each voter's record on each team and conference. Built
// once from the database (about a second) and kept in memory; the pages in lib/ap/data.ts read from it.
import { PostgresService } from '../database';
import { getAllTeamData } from '../espn/espn-team-data';
import { buildScorer, type Scorer } from './accuracy';
import { ALL_TIME_BALLOTS, allTimeStrength, conferenceLean, SEASON_BALLOTS, seasonStrength, type TeamPick } from './leans';
import type { ConferenceLean, Poll } from './types';

const db = PostgresService.getInstance();
export const CONFERENCES = ['ACC', 'B10', 'B12', 'BE', 'SEC', 'P12'];

export interface ModelPoll extends Poll {
	season: number;
	label: string;
	ranks: Map<string, number>;
	ballots: Map<string, string[]>;
	/** Voters listed for this poll with no ballot */
	missed: Set<string>;
}

/** One voter on one team in one season. */
export interface TeamRecord {
	picks: (TeamPick & { poll: number })[];
	gap: number;
	strength: number;
}

/** Every strength seen, absolute and ascending: what lib/ap/leans.ts measures rarity against. */
interface Seen {
	season: number[];
	allTime: number[];
}

export interface VoterRecord {
	name: string;
	outlet: string;
	/** Poll index -> score */
	scores: Map<number, number>;
	/** Season -> team -> what they did with it */
	teams: Map<number, Map<string, TeamRecord>>;
}

export interface ApModel {
	polls: ModelPoll[];
	/** Seasons with weekly polls, newest first */
	seasons: number[];
	scorer: Scorer;
	voters: Map<string, VoterRecord>;
	seen: { teams: Seen; conferences: Seen };
	conferenceOf: (season: number, team: string) => string | undefined;
	teamName: (team: string) => string;
}

const weekLabel = (week: string) => (week === 'pre-season' ? 'Preseason' : week === 'final-rankings' ? 'Final' : week.replace('week-', 'Week '));

/** Published rank of the top 25; tied teams share the better one. */
function publishedRanks(poll: Poll): Map<string, number> {
	const out = new Map<string, number>();
	poll.official.forEach(([team, points], i) => {
		const tied = i > 0 && poll.official[i - 1][1] === points ? out.get(poll.official[i - 1][0]) : undefined;
		const rank = tied ?? i + 1;
		if (rank <= 25) out.set(team, rank);
	});
	return out;
}

interface Conferences {
	conferenceOf: ApModel['conferenceOf'];
}

/** A voter's teams in one conference, in one season or in all of them (each team-season counts once). */
export function voterConference(model: Conferences, voter: VoterRecord, conference: string, season: number | null, seen: number[] | null): ConferenceLean {
	const teams: ConferenceLean['teams'] = [];
	for (const [s, records] of voter.teams) {
		if (season !== null && s !== season) continue;
		for (const [team, r] of records) if (r.picks.length >= 2 && model.conferenceOf(s, team) === conference) teams.push({ team, season: s, gap: r.gap });
	}
	return conferenceLean(conference, teams, seen);
}

async function build(): Promise<ApModel | null> {
	const [pollRows, ballotRows, people, confRows, teamData] = await Promise.all([
		db.query<Poll & { season: number }>('SELECT season, week, date, official FROM ap_polls ORDER BY date'),
		db.query<{ season: number; week: string; voter: string; team_keys: string[] }>('SELECT season, week, voter, team_keys FROM ap_ballots'),
		db.query<{ voter: string; name: string; outlet: string }>('SELECT voter, name, outlet FROM ap_voters'),
		db.query<{ season: number; team_key: string; conference: string }>(
			'SELECT DISTINCT ON (season, team_key) season, team_key, conference FROM kenpom_rankings WHERE season >= 14 ORDER BY season, team_key, date DESC'
		),
		getAllTeamData()
	]);
	if (!pollRows.length) return null;

	const polls: ModelPoll[] = pollRows.map(p => ({ ...p, label: weekLabel(p.week), ranks: publishedRanks(p), ballots: new Map(), missed: new Set() }));
	const byKey = new Map(polls.map(p => [`${p.season}/${p.week}`, p]));
	for (const b of ballotRows) {
		const poll = byKey.get(`${b.season}/${b.week}`);
		if (!poll) continue;
		if (b.team_keys.length) poll.ballots.set(b.voter, b.team_keys);
		else poll.missed.add(b.voter);
	}
	// Many empty ballots at once means the source never got them, not that the voters skipped it
	for (const p of polls) if (p.missed.size > p.ballots.size * 0.15) p.missed.clear();

	const scorer = buildScorer(polls);
	const names = new Map(people.map(p => [p.voter, p]));
	const voters = new Map<string, VoterRecord>();
	polls.forEach((poll, i) => {
		for (const id of poll.ballots.keys()) {
			const picks = scorer.picks(i, id);
			if (!picks.length) continue;
			let v = voters.get(id);
			if (!v) voters.set(id, (v = { name: names.get(id)?.name ?? id, outlet: names.get(id)?.outlet ?? '', scores: new Map(), teams: new Map() }));
			v.scores.set(i, scorer.score(picks));
			let season = v.teams.get(poll.season);
			if (!season) v.teams.set(poll.season, (season = new Map()));
			for (const p of picks) {
				let r = season.get(p.team);
				if (!r) season.set(p.team, (r = { picks: [], gap: 0, strength: 0 }));
				r.picks.push({ poll: i, gap: p.gap, cost: p.cost });
			}
		}
	});

	const conf = new Map(confRows.map(r => [`${r.season}/${r.team_key}`, r.conference]));
	const conferenceOf = (season: number, team: string) => conf.get(`${season}/${team}`);
	const counts = new Map<number, number>();
	for (const p of polls) counts.set(p.season, (counts.get(p.season) ?? 0) + 1);
	const seasons = [...counts].filter(([, n]) => n > 1).map(([s]) => s).sort((a, b) => b - a);

	const teamsSeen: Seen = { season: [], allTime: [] };
	for (const v of voters.values()) {
		const byTeam = new Map<string, { strength: number; n: number }[]>();
		for (const records of v.teams.values())
			for (const [team, r] of records) {
				const n = r.picks.length;
				r.gap = r.picks.reduce((a, p) => a + p.gap, 0) / n;
				r.strength = seasonStrength(r.picks);
				if (n >= SEASON_BALLOTS) teamsSeen.season.push(Math.abs(r.strength));
				const list = byTeam.get(team);
				if (list) list.push({ strength: r.strength, n });
				else byTeam.set(team, [{ strength: r.strength, n }]);
			}
		for (const list of byTeam.values()) if (list.reduce((a, s) => a + s.n, 0) >= ALL_TIME_BALLOTS) teamsSeen.allTime.push(Math.abs(allTimeStrength(list)));
	}

	const strengths: Seen = { season: [], allTime: [] };
	for (const v of voters.values())
		for (const c of CONFERENCES) {
			for (const s of v.teams.keys()) {
				const lean = voterConference({ conferenceOf }, v, c, s, null);
				if (lean.teams.length >= 3) strengths.season.push(Math.abs(lean.strength));
			}
			const lean = voterConference({ conferenceOf }, v, c, null, null);
			if (v.scores.size >= 20 && lean.teams.length >= 3) strengths.allTime.push(Math.abs(lean.strength));
		}
	for (const list of [teamsSeen.season, teamsSeen.allTime, strengths.season, strengths.allTime]) list.sort((a, b) => a - b);

	return {
		polls,
		seasons,
		scorer,
		voters,
		seen: { teams: teamsSeen, conferences: strengths },
		conferenceOf,
		teamName: team => teamData[team]?.short_name || teamData[team]?.school || team
	};
}

// Ballots change once a week. A stale model is still served while the new one is built.
const TTL_MS = 10 * 60 * 1000;
let model: Promise<ApModel | null> | null = null;
let builtAt = 0;
let refreshing = false;

export function getApModel(): Promise<ApModel | null> {
	if (!model) {
		builtAt = Date.now();
		model = build().catch(e => {
			model = null;
			throw e;
		});
		// Nothing loaded yet (first start): look again on the next visit
		model.then(m => { if (!m) model = null; }, () => {});
	} else if (Date.now() - builtAt > TTL_MS && !refreshing) {
		refreshing = true;
		build()
			.then(m => {
				if (m) model = Promise.resolve(m);
				builtAt = Date.now();
			})
			.catch(e => console.error('[ap model] refresh failed:', e))
			.finally(() => (refreshing = false));
	}
	return model;
}
