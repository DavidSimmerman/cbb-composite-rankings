// Proven players: how good the players now on the floor were last season. A port of the
// research's roster.py. Each player with a record last season (100+ minutes for one team whose
// final rating is known) brings two numbers, weighted by his share of this season's minutes:
//   rA: the final KenPom rating of the team he played for
//   rB: his own play against that team's average (game score per 40 minutes)
// `cov` is the share of this season's minutes played by such players, `tr` the share played by
// those who were at another school.
import type { PlayerSeason } from './features';
import { playerRecords } from './static';

export interface RosterRecord {
	rA: number;
	rB: number;
	cov: number;
	tr: number;
}

export function rosterRecord(teamId: number, players: PlayerSeason[]): RosterRecord | null {
	const { last, teams } = playerRecords();
	const total = players.reduce((a, p) => a + p.minutes, 0);
	if (!total) return null;

	let cov = 0;
	let level = 0;
	let own = 0;
	let tr = 0;
	for (const p of players) {
		const was = last.get(p.athleteId);
		const team = was && teams.get(was.team);
		if (!was || !team || team.rating === null) continue;
		const share = p.minutes / total;
		cov += share;
		level += share * team.rating;
		own += share * (was.gs / was.mn - team.gs / team.mn) * 40;
		if (was.team !== teamId) tr += share;
	}
	return cov > 0 ? { rA: level / cov, rB: own / cov, cov, tr } : null;
}

/** Where a player was last season: 'same', the other school's name, or null for a player with no record (new to college, or barely played) */
export function playedFor(athleteId: number, teamId: number): string | null {
	const { last, teams } = playerRecords();
	const was = last.get(athleteId);
	if (!was) return null;
	return was.team === teamId ? 'same' : (teams.get(was.team)?.name ?? 'another school');
}
