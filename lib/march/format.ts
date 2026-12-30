/**
 * Words, colours and number formats of the March pages (/march and a team's March tab).
 * Safe to import from client components: no database, no Node APIs.
 */
import type { CSSProperties } from 'react';
import { GAME, type MarchData, type MarchFactorKey, type MarchTeam } from './types';

/** A team as the /march lists need it: the parts only a team's own page shows are left out of the page payload. */
export type MarchListTeam = Omit<MarchTeam, 'sim' | 'who' | 'r0'>;
export type MarchListData = Omit<MarchData, 'teams'> & { teams: MarchListTeam[] };
/** What a team's March tab needs: the team and the typical chances for its seed. */
export interface MarchTeamView {
	team: MarchTeam;
	typical: number[];
	bands: { lo: number; hi: number }[];
}

export function listData(data: MarchData): MarchListData {
	return {
		season: data.season,
		asOf: data.asOf,
		seedsAsOf: data.seedsAsOf,
		seedSources: data.seedSources,
		teams: data.teams.map(t => {
			const rest: Partial<MarchTeam> = { ...t };
			delete rest.sim;
			delete rest.who;
			delete rest.r0;
			return rest as MarchListTeam;
		}),
		hist: data.hist,
		rec: data.rec,
		fac: data.fac,
		tested: data.tested,
		champ: data.champ
	};
}

export function teamView(data: MarchData, team: MarchTeam): MarchTeamView {
	return { team, typical: data.hist[String(team.s)] ?? [], bands: data.champ.bands.map(b => ({ lo: b.lo, hi: b.hi })) };
}

/** The sum of the four things the rankings miss, as the pages call it (David, Dec 30 2026); ADJ_SHORT where a column is narrow. */
export const ADJ = 'Playstyle adjustment';
export const ADJ_SHORT = 'Playstyle';

/** Division I teams, for "out of 365 teams" */
export const D1_TEAMS = 365;

export const ROUNDS = ['Round of 32', 'Sweet 16', 'Elite 8', 'Final Four', 'Title game', 'Win it all'];
export const DONE = ['Lost in first round', 'Lost in Round of 32', 'Lost in Sweet 16', 'Lost in Elite 8', 'Lost in Final Four', 'Lost in title game', 'Won it all'];
/** The champion checklist: six boxes nearly every champion since 2010 checked. Short for columns, long for rows. */
export const CHECKS = ['1, 2 or 3 seed', 'Top 6 in our rankings', 'Top 25 offense', 'Top 40 defense', 'AP top 10', 'Preseason rank'];
export const CHECKS_LONG = ['A 1, 2 or 3 seed', 'Top 6 in our rankings', 'Top 25 offense in the country', 'Top 40 defense in the country', 'Top 10 in the AP poll', 'Preseason rank'];
/** "Preseason rank" in a few words, shown under the label where there is room. */
export const PRESEASON_SHORT = 'Preseason top 25, or one of the 16 most proven rosters';
/** What "Preseason rank" means, for tooltips and the help box. */
export const PRESEASON = 'One of the 25 tournament teams with the most preseason AP votes, or a team whose players were one of the 16 best groups in the country last season.';
/** Popular rules that are not in the score, in the order the data has them. */
export const QUOTED = ['Top 20 offense and top 40 defense', 'Preseason AP top 25 on its own', 'Top 40 offense and top 40 defense', 'A 1 seed', 'Won its conference tournament', 'Came in hot: played better than expected in its last 10 games', 'From a power conference'];
/** Champion Score groups, best first. */
export const TIERS = ['Favorites', 'Contenders', 'Long shots'];

/** Good and bad: the site's own green and red. Every use also carries a sign, a tick or cross, or the number itself. */
export const GOOD = '#4ade80';
export const BAD = '#f87171';
export const GOLD = '#fbbf24';
/** The colour of our own rankings (the composite) */
export const PURPLE = '#a78bfa';

/** Rating points -> points a game, one decimal */
export const game = (x: number) => +(x * GAME).toFixed(1);
export const sgn = (v: number, d = 1) => (v > 0 ? '+' : v < 0 ? '−' : '') + Math.abs(v).toFixed(d);
export const pct = (x: number) => (x < 0.001 ? '<0.1' : x < 0.0995 ? (x * 100).toFixed(1) : (x * 100).toFixed(0)) + '%';
export const th = (n: number) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'));
/** 'Favorite' / 'Contender' / 'Long shot' for a Champion Score */
export const tierOf = (score: number, bands: { lo: number; hi: number }[]) => {
	const i = bands.findIndex(b => score >= b.lo && score <= b.hi);
	return (TIERS[i] ?? TIERS[TIERS.length - 1]).replace(/s$/, '');
};
/** Heat cell behind a chance: brighter is likelier. */
export const heat = (x: number): CSSProperties => ({ background: `rgba(139,92,246,${(0.05 + Math.sqrt(x) * 0.6).toFixed(2)})` });
/** March Score badge: red below 40, grey in the middle, green above 60. */
export const scoreTone = (m: number): CSSProperties => {
	if (m >= 60) return { background: `rgba(74,222,128,${(0.16 + ((m - 60) / 40) * 0.34).toFixed(2)})` };
	if (m <= 40) return { background: `rgba(248,113,113,${(0.16 + ((40 - m) / 40) * 0.34).toFixed(2)})` };
	return { background: 'rgba(148,163,184,0.22)' };
};
export const scoreWord = (m: number, s: number) =>
	m >= 80 ? `Much stronger than a typical ${s} seed` : m >= 60 ? `Stronger than a typical ${s} seed` : m > 40 ? `About a typical ${s} seed` : m > 20 ? `Weaker than a typical ${s} seed` : `Much weaker than a typical ${s} seed`;
/** The one thing readers get wrong about the March Score. */
export const SCORE_NOTE = 'It only compares a team with others on the same seed: a 6 seed at 90 is not better than a 1 seed at 50.';

/** Top players by minutes: who is back, who transferred in, who is new. */
const lineup = (t: MarchTeam) => {
	const back = t.who.filter(w => w.frm === 'same').length;
	const tr = t.who.filter(w => w.frm && w.frm !== 'same');
	const fresh = t.who.filter(w => !w.frm).length;
	const from = [...new Set(tr.map(w => w.frm))].map(f => {
		const n = tr.filter(w => w.frm === f).length;
		return n > 1 ? `${f} (${n})` : f;
	});
	return `Their top ${t.who.length} players: ${back} back from last season, ${tr.length} ${tr.length === 1 ? 'transfer' : 'transfers'}${from.length ? ` (from ${from.join(', ')})` : ''}, ${fresh} new to college.`;
};
/** What one of the four means for this team, in a few words. v is points a game as shown. */
const lean = (v: number, up: string, down: string, flat: string) => (v >= 0.2 ? up : v <= -0.2 ? down : flat);
/** Each of the four is measured against the usual for teams ranked where this one is, so the sentence has to say so: 71st in blocks is a minus for the top team. */
const LEVEL = 'teams ranked this high';
const usual = (v: number) => lean(v, `Better than usual for ${LEVEL}.`, `Below the usual for ${LEVEL}.`, `About the usual for ${LEVEL}.`);

export interface MarchFactor {
	k: MarchFactorKey;
	n: string;
	what: string;
	/** Headings of its two team lists on the Trends tab */
	up: string;
	dn: string;
	/** The sentence on a team's March tab. v is the factor in points a game as shown. */
	why: (t: MarchTeam, v: number) => string;
}

/**
 * The four things the rankings miss, in the order they are shown. Each is read from today's numbers as they are:
 * no sentence may say what a team will do later in the season (David, Dec 30 2026).
 */
export const FACTORS: MarchFactor[] = [
	{
		k: 'rost',
		n: 'Proven players',
		up: 'Biggest boost',
		dn: 'Biggest hit',
		what: "How good a team's players were last season, wherever they played. Teams whose players have done it before play better in March than their ranking says.",
		why: (t, v) =>
			`${lineup(t)} Going by last season, the ones who played college basketball were the ${th(t.rostr)} best group in the country, and the team is ${th(t.rk ?? t.now)} in the rankings now. ${lean(v, 'A roster more proven than its ranking: teams like that have played better in March than their ranking said.', 'A roster less proven than its ranking: teams like that have played a little worse in March than their ranking said.', 'About as proven as their ranking says.')}`
	},
	{
		k: 'poss',
		n: 'Rebounding and turnovers',
		up: 'Biggest boost',
		dn: 'Biggest hit',
		what: 'Teams that win the rebounding and turnover battle get extra shots. They play better in March than their ranking says.',
		why: (t, v) => `${th(t.orbr)} in offensive rebounding, ${th(t.drbr)} in defensive rebounding and ${th(t.ftovr)} in forcing turnovers, out of ${D1_TEAMS} teams. ${usual(v)}`
	},
	{
		k: 'blk',
		n: 'Shot blocking',
		up: 'Biggest boost',
		dn: 'Biggest hit',
		what: 'Teams that block a lot of shots play a little better in March than their ranking says.',
		why: (t, v) => `They block ${t.blkp}% of opponents' shots, ${th(t.blkr)} of ${D1_TEAMS} teams. ${usual(v)}`
	},
	{
		k: 'miss',
		n: 'Players out',
		up: 'Biggest boost',
		dn: 'Biggest hit',
		what: 'The rankings cannot see who is out. This counts regulars who missed the last game, and whether the best players have been on the floor more or less in the last three games.',
		why: (t, v) =>
			t.out.length
				? `${t.out.map(o => o.n).join(' and ')} missed the last game. This comes off when they are back.`
				: lean(
						v,
						`Nobody is out, and their best players have been on the floor more lately than is usual for ${LEVEL}.`,
						`Nobody is out, but their best players have been on the floor less in the last three games than is usual for ${LEVEL}.`,
						'Nobody is out.'
					)
	}
];

/** The four as shown (points a game, one decimal, in FACTORS order), nudged so they add up to the total shown. */
export const parts = (t: Pick<MarchTeam, MarchFactorKey | 'adj'>) => {
	const x = FACTORS.map(f => t[f.k] * GAME * 10);
	const r = x.map(Math.round);
	let d = Math.round(t.adj * GAME * 10) - r.reduce((a, b) => a + b, 0);
	while (d !== 0) {
		const sg = Math.sign(d);
		let bi = -1;
		let bv = -9;
		x.forEach((v, i) => {
			const res = (v - r[i]) * sg;
			if (Math.abs(v) > 1e-6 && res > bv) {
				bv = res;
				bi = i;
			}
		});
		if (bi < 0) break;
		r[bi] += sg;
		d -= sg;
	}
	return r.map(v => v / 10);
};

/** Tested and found not to matter: name, and its column in MarchData.tested */
export const NOTHING: [string, string][] = [
	['Win streak', 'streak'],
	['Tournament experience', 'texp'],
	['Older players', 'exp'],
	['Free throw shooting', 'ft'],
	['Record against top teams', 'biggame'],
	['Height', 'height'],
	['Record away from home', 'offhome'],
	['Fast or slow pace', 'tempo'],
	['Relying on one star', 'star'],
	['Deep bench', 'depth'],
	['Record in close games', 'close']
];
export const WATCH: [string, string][] = [
	['Taking lots of threes', 'Helped in every test, but by too little to be sure.'],
	['Rankings that disagree', 'When KenPom, EvanMiya and BartTorvik disagree on a team, it did a little worse in past tournaments.'],
	['Recruiting talent', 'A small plus. Mostly the same thing as proven players.'],
	['Travel', 'Teams playing within 150 miles of home did a little better. We cannot know until Selection Sunday.'],
	['Preseason rankings', 'Not part of the playstyle adjustment: proven players does that job and only counts players who actually play. A preseason top 25 spot still counts on the champion checklist.'],
	['Three-point shooting', 'Good shooting is already in the rankings, and it adds nothing on top. A hot streak is not marked down: today\'s numbers are read as they are.']
];

/** A chance as odds: 0.02 -> 'About 1 in 50'. */
export const oneIn = (x: number) => {
	if (x < 0.001) return 'Less than 1 in 1,000';
	const n = 1 / x;
	const step = n < 20 ? 1 : n < 100 ? 5 : n < 500 ? 25 : 100;
	return `About 1 in ${(Math.round(n / step) * step).toLocaleString('en-US')}`;
};

/** A team's March tab */
export const marchHref = (teamKey: string) => `/${teamKey}?tab=march`;
