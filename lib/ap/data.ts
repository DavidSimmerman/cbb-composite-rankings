// What each AP poll page shows, cut from the in-memory model (lib/ap/model.ts). Server only.
import { OFF } from './accuracy';
import { ALL_TIME_BALLOTS, allTimeStrength, biasLevel, biasScore, FAR, isBiased, rarityScore, SEASON_BALLOTS, type TeamPick } from './leans';
import { type ApModel, CONFERENCES, getApModel, type ModelPoll, type TeamRecord, voterConference, type VoterRecord } from './model';
import type { ConferencePayload, RecountPayload, Standing, TeamLean, TeamListPayload, TeamPayload, VoterPayload, VoterRow, VotersPayload } from './types';

/** Fewest ballots for an all-time score */
const SCORED_BALLOTS = 20;
const LISTED = 10;

const mean = (xs: number[]) => xs.reduce((a, b) => a + b, 0) / xs.length;
const round = (x: number, d = 10) => Math.round(x * d) / d;
const median = (xs: number[]) => [...xs].sort((a, b) => a - b)[xs.length >> 1] ?? 0;

const pickSeason = (m: ApModel, season?: number) => (season !== undefined && m.seasons.includes(season) ? season : m.seasons[0]);
const pollsOf = (m: ApModel, season: number) => m.polls.map((poll, i) => ({ poll, i })).filter(p => p.poll.season === season);
const ref = (p: ModelPoll) => ({ label: p.label, date: p.date });

/** Everyone's place for a season (null = all of them), best score first. */
function standings(m: ApModel, season: number | null): Map<string, Standing> {
	const polls = season === null ? m.polls.length : pollsOf(m, season).length;
	const least = season === null ? SCORED_BALLOTS : Math.max(1, Math.ceil(polls / 3));
	const rows: { id: string; score: number; ballots: number }[] = [];
	for (const [id, v] of m.voters) {
		const scores = [...v.scores].filter(([i]) => season === null || m.polls[i].season === season).map(([, s]) => s);
		if (scores.length >= least) rows.push({ id, score: mean(scores), ballots: scores.length });
	}
	rows.sort((a, b) => b.score - a.score);
	return new Map(rows.map((r, i) => [r.id, { score: round(r.score), place: i + 1, of: rows.length, ballots: r.ballots }]));
}

const isCurrent = (m: ApModel, v: VoterRecord) => v.teams.has(m.seasons[0]);

/** One voter on one team: in a season, or across all of them. */
function teamLean(m: ApModel, id: string, v: VoterRecord, team: string, season: number | null): TeamLean | null {
	const records: { season: number; r: TeamRecord }[] = [];
	for (const [s, teams] of v.teams) {
		const r = season === null || s === season ? teams.get(team) : undefined;
		if (r) records.push({ season: s, r });
	}
	const picks = records.flatMap(({ r }) => r.picks);
	const n = picks.length;
	if (n < (season === null ? ALL_TIME_BALLOTS : SEASON_BALLOTS)) return null;
	const strength = season === null ? allTimeStrength(records.map(({ r }) => ({ strength: r.strength, n: r.picks.length }))) : records[0].r.strength;
	const score = biasScore(strength, season === null ? m.seen.teams.allTime : m.seen.teams.season, picks);
	const gap = picks.reduce((a, p) => a + p.gap, 0) / n;
	const level = biasLevel(score, picks, season === null ? ALL_TIME_BALLOTS : 6);
	const up = isBiased(score) ? strength > 0 : gap > 0;
	const way = (p: TeamPick) => p.gap !== 0 && p.gap > 0 === up;
	const far = picks.filter(p => p.cost >= FAR);
	return {
		voter: id,
		name: v.name,
		outlet: v.outlet,
		team,
		up,
		score: round(score, 1),
		level,
		gap: round(gap),
		n,
		same: picks.filter(way).length,
		far: far.filter(way).length,
		farOther: far.filter(p => !way(p)).length,
		dots:
			season === null
				? records
						.map(({ season: s, r }) => ({ season: s, label: `${r.picks.length} ballots`, gap: round(r.gap), far: r.picks.length >= SEASON_BALLOTS && r.strength > 0 === up && isBiased(rarityScore(r.strength, m.seen.teams.season)) }))
						.sort((a, b) => a.season - b.season)
				: records[0].r.picks.map(p => ({ season, label: m.polls[p.poll].label, gap: round(p.gap), far: p.cost >= FAR })),
		current: isCurrent(m, v)
	};
}

/** Strongest first; then the sneaky ones, then whoever is furthest off on average. */
const order = (a: TeamLean, b: TeamLean) => {
	const tier = (l: TeamLean) => (l.level === 'none' ? 0 : l.level === 'sneaky' ? 1 : 2);
	return tier(b) - tier(a) || (tier(a) === 2 ? b.score - a.score : 0) || Math.abs(b.gap) - Math.abs(a.gap);
};
/** The biased ones, topped up to a few so the page can show how little there is. */
const strongest = (xs: TeamLean[], up: boolean, most: number) =>
	xs
		.filter(l => l.up === up && (l.level !== 'none' || Math.abs(l.gap) >= 0.5))
		.sort(order)
		.filter((l, i) => i < most && (l.level !== 'none' || i < 5));

/** The middle 80% of spots. */
function middle(spots: number[]): [number, number] {
	const s = [...spots].sort((a, b) => a - b);
	return [s[Math.floor((s.length - 1) * 0.1)], s[Math.ceil((s.length - 1) * 0.9)]];
}
const spotsFor = (poll: ModelPoll, team: string, except?: string) => {
	const out: number[] = [];
	for (const [id, teams] of poll.ballots) if (id !== except) out.push(teams.indexOf(team) + 1 || OFF);
	return out;
};

export async function getVotersPayload(wanted?: number): Promise<VotersPayload | null> {
	const m = await getApModel();
	if (!m) return null;
	const season = pickSeason(m, wanted);
	const polls = pollsOf(m, season);
	const now = standings(m, season);
	const ever = standings(m, null);
	const teams: Record<string, string> = {};
	const voters: VoterRow[] = [];
	for (const [id, v] of m.voters) {
		if (!now.has(id) && !(season === m.seasons[0] && ever.has(id))) continue;
		let worst: VoterRow['worst'] = null;
		for (const [team, r] of v.teams.get(season) ?? []) {
			const cost = r.picks.reduce((a, p) => a + p.cost, 0);
			// The side that cost the most, which one wild ballot can put opposite the average
			if (!worst || cost > worst.cost) worst = { team, gap: r.picks.reduce((a, p) => a + Math.sign(p.gap) * p.cost, 0), cost };
		}
		if (worst) {
			teams[worst.team] = m.teamName(worst.team);
			const sent = polls.filter(({ i }) => v.scores.has(i)).length;
			worst = { team: worst.team, gap: round(worst.gap), cost: round(worst.cost / sent) };
		}
		voters.push({
			id,
			name: v.name,
			outlet: v.outlet,
			season: now.get(id) ?? null,
			allTime: ever.get(id) ?? null,
			trend: polls.map(({ i }) => { const s = v.scores.get(i); return s === undefined ? null : round(s); }),
			worst
		});
	}
	return { season, seasons: m.seasons, polls: polls.map(p => ref(p.poll)), teams, voters };
}

export async function getTeamListPayload(): Promise<TeamListPayload | null> {
	const m = await getApModel();
	if (!m) return null;
	const poll = m.polls[m.polls.length - 1];
	const seen = new Set<string>();
	for (const p of m.polls) for (const teams of p.ballots.values()) for (const t of teams) if (t) seen.add(t);
	const now = poll.official.map(([team]) => {
		const spots = spotsFor(poll, team);
		const average = mean(spots);
		return {
			team,
			rank: poll.ranks.get(team) ?? null,
			average: round(average),
			range: middle(spots),
			spots: Array.from({ length: OFF }, (_, i) => spots.filter(s => s === i + 1).length)
		};
	});
	return {
		date: poll.date,
		ballots: poll.ballots.size,
		now,
		all: [...seen].map(team => ({ team, name: m.teamName(team) })).sort((a, b) => a.name.localeCompare(b.name))
	};
}

export async function getTeamPayload(team: string, wanted?: number): Promise<TeamPayload | null> {
	const m = await getApModel();
	if (!m) return null;
	const has = (p: ModelPoll) => p.official.some(([t]) => t === team) || [...p.ballots.values()].some(b => b.includes(team));
	const voted = new Set(m.polls.filter(has).map(p => p.season));
	const seasons = m.seasons.filter(s => voted.has(s));
	if (!seasons.length) return null;
	// Exactly the season asked for: it can have no votes while others do
	const season = wanted ?? seasons[0];

	const now = standings(m, season);
	const voters: TeamPayload['voters'] = {};
	const inSeason = pollsOf(m, season);
	const polls = inSeason
		.filter(({ poll }) => has(poll))
		.map(({ poll }) => {
			const spots: string[][] = Array.from({ length: OFF }, () => []);
			for (const [id, teams] of poll.ballots) {
				spots[(teams.indexOf(team) + 1 || OFF) - 1].push(id);
				const v = m.voters.get(id);
				voters[id] ??= { name: v?.name ?? id, outlet: v?.outlet ?? '', score: now.get(id)?.score ?? null };
			}
			const all = spotsFor(poll, team);
			return {
				...ref(poll),
				rank: poll.ranks.get(team) ?? null,
				points: poll.official.find(([t]) => t === team)?.[1] ?? 0,
				average: round(mean(all)),
				range: middle(all),
				spots
			};
		});

	const leans = { season: [] as TeamLean[], allTime: [] as TeamLean[] };
	for (const [id, v] of m.voters) {
		const s = teamLean(m, id, v, team, season);
		const a = teamLean(m, id, v, team, null);
		if (s) leans.season.push(s);
		if (a) leans.allTime.push(a);
	}
	// All-time holds two lists, so the page can switch between everyone and current voters
	const both = (up: boolean) => [...new Set([...strongest(leans.allTime, up, LISTED), ...strongest(leans.allTime.filter(l => l.current), up, LISTED)])].sort(order);
	return {
		team,
		name: m.teamName(team),
		season,
		seasons,
		polls,
		since: inSeason.length - 1 - inSeason.findLastIndex(({ poll }) => has(poll)),
		voters,
		fans: { season: strongest(leans.season, true, LISTED), allTime: both(true) },
		haters: { season: strongest(leans.season, false, LISTED), allTime: both(false) }
	};
}

export async function getVoterPayload(id: string, wanted?: number): Promise<VoterPayload | null> {
	const m = await getApModel();
	const v = m?.voters.get(id);
	if (!m || !v) return null;
	const seasons = m.seasons.filter(s => v.teams.has(s));
	if (!seasons.length) return null;
	const season = wanted !== undefined && seasons.includes(wanted) ? wanted : seasons[0];
	const now = standings(m, season);
	const ever = standings(m, null);
	const names: Record<string, string> = {};
	const named = (team: string) => (names[team] ??= m.teamName(team));

	const listed = pollsOf(m, season).filter(({ poll }) => poll.ballots.has(id) || poll.missed.has(id));
	const ballots = listed.map(({ poll, i }) => {
			const score = v.scores.get(i);
			if (score === undefined) return { ...ref(poll), score: null };
			const picks = m.scorer.picks(i, id).map(p => {
				named(p.team);
				return {
					team: p.team,
					pos: p.pos,
					rank: poll.ranks.get(p.team) ?? null,
					others: round(p.others),
					range: middle(spotsFor(poll, p.team, id)),
					gap: round(p.gap),
					oneIn: Math.round(1 / p.odds),
					cost: round(p.cost)
				};
			});
			return { ...ref(poll), score: round(score), picks: picks.sort((a, b) => a.pos - b.pos || a.others - b.others) };
		});

	const leansFor = (s: number | null) => {
		const teams = new Set<string>();
		for (const [x, records] of v.teams) if (s === null || x === s) for (const t of records.keys()) teams.add(t);
		const list = [...teams].map(t => teamLean(m, id, v, t, s)).filter((l): l is TeamLean => l !== null);
		const fan = strongest(list, true, 8);
		const hard = strongest(list, false, 8);
		for (const l of [...fan, ...hard]) named(l.team);
		return { fan, hard };
	};
	const conferencesFor = (s: number | null) =>
		CONFERENCES.map(c => voterConference(m, v, c, s, s === null ? m.seen.conferences.allTime : m.seen.conferences.season))
			.filter(c => c.teams.length >= 3)
			.map(c => { c.teams.forEach(t => named(t.team)); return tidy(c); });
	const inSeason = leansFor(season);
	const allTime = leansFor(null);

	return {
		id,
		name: v.name,
		outlet: v.outlet,
		season,
		seasons,
		names,
		standing: now.get(id) ?? null,
		allTime: ever.get(id) ?? null,
		others: { season: [...now.values()].map(s => s.score), allTime: [...ever.values()].map(s => s.score) },
		typical: {
			polls: listed.map(({ i }) => round(median([...m.voters.values()].flatMap(x => x.scores.get(i) ?? [])))),
			seasons: [...seasons].reverse().map(s => median([...standings(m, s).values()].map(x => x.score)))
		},
		ballots,
		bySeason: [...seasons].reverse().map(s => ({ season: s, score: round(mean([...v.scores].filter(([i]) => m.polls[i].season === s).map(([, x]) => x))) })),
		fanOf: { season: inSeason.fan, allTime: allTime.fan },
		hardOn: { season: inSeason.hard, allTime: allTime.hard },
		conferences: { season: conferencesFor(season), allTime: conferencesFor(null) }
	};
}

const tidy = <T extends { teams: { gap: number }[]; score: number }>(c: T): T => ({ ...c, score: round(c.score, 1), teams: c.teams.map(t => ({ ...t, gap: round(t.gap) })) });

export async function getConferencePayload(wanted?: string, season?: number | null): Promise<ConferencePayload | null> {
	const m = await getApModel();
	if (!m) return null;
	const span = season === null ? null : pickSeason(m, season);
	const listed = standings(m, span);
	const names: Record<string, string> = {};
	const seen = span === null ? m.seen.conferences.allTime : m.seen.conferences.season;
	const leansIn = (c: string) => [...listed.keys()].map(id => ({ id, v: m.voters.get(id)!, lean: voterConference(m, m.voters.get(id)!, c, span, seen) })).filter(x => x.lean.teams.length >= 3);
	const conferences = CONFERENCES.filter(c => leansIn(c).length > 0);
	const conference = wanted && conferences.includes(wanted) ? wanted : (conferences[0] ?? 'ACC');
	const voters = leansIn(conference)
		.sort((a, b) => b.lean.strength - a.lean.strength)
		.map(({ id, v, lean }) => {
			for (const t of lean.teams) names[t.team] ??= m.teamName(t.team);
			return { id, name: v.name, outlet: v.outlet, current: isCurrent(m, v), lean: tidy(lean) };
		});
	return { conference, conferences, season: span, seasons: m.seasons, names, voters };
}

export async function getRecountPayload(wanted?: number, week?: string): Promise<RecountPayload | null> {
	const m = await getApModel();
	if (!m) return null;
	const season = pickSeason(m, wanted);
	const polls = pollsOf(m, season);
	const { poll, i } = polls.find(p => p.poll.week === week) ?? polls[polls.length - 1];
	const now = standings(m, season);
	const teams: RecountPayload['teams'] = {};
	const voters = [...poll.ballots.keys()].map(id => ({
		id,
		name: m.voters.get(id)?.name ?? id,
		outlet: m.voters.get(id)?.outlet ?? '',
		score: now.get(id)?.score ?? null,
		picks: m.scorer.picks(i, id).map(p => {
			teams[p.team] ??= { name: m.teamName(p.team), rank: poll.ranks.get(p.team) ?? null };
			return [p.team, p.pos, Math.round(1 / p.odds)] as [string, number, number];
		})
	}));
	voters.sort((a, b) => (b.score ?? -1) - (a.score ?? -1));
	return { season, seasons: m.seasons, polls: polls.map(p => ({ ...ref(p.poll), week: p.poll.week })), week: poll.week, teams, voters };
}
