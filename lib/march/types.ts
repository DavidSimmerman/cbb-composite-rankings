/**
 * What the March pages show. One payload for /march (Teams, Champion, Trends) and for a team's
 * March tab, built by getMarchData() in ./data.
 *
 * Units: the four things the rankings miss (`rost`, `poss`, `miss`, `blk`) and their sum
 * `adj` are in rating points (points per 100 possessions). The pages show points a game:
 * multiply by GAME (0.68).
 */
export const GAME = 0.68;

/** proven players, rebounding and turnovers, shot blocking, players out */
export type MarchFactorKey = 'rost' | 'poss' | 'blk' | 'miss';

/** A past tournament team that looked like this one. `w` = games won (0 lost first game ... 6 champion). */
export interface MarchSimilarTeam {
	y: number;
	n: string;
	s: number;
	w: number;
	logo: string | null;
}

/** A regular who missed the team's last game: name, minutes a game, points a game, games missed in a row. */
export interface MarchPlayerOut {
	n: string;
	m: number;
	p: number;
	g: number;
}

/** One of the seven players with the most minutes. `frm`: 'same' = here last season, a team name = transferred from there, null = new to college. */
export interface MarchPlayer {
	n: string;
	sh: number;
	frm: string | null;
}

export interface MarchTeam extends Record<MarchFactorKey, number> {
	/** team_key */
	k: string;
	n: string;
	/** Projected seed, and the average seed across the bracket forecasts */
	s: number;
	a: number;
	logo: string;
	conf: string;
	rec: string;
	/** Composite rating score, 0-100, as on the rankings page */
	sc: number;
	/** Sum of the four, rating points */
	adj: number;
	/** Rank in our rankings (KenPom, EvanMiya and BartTorvik combined) */
	now: number;
	/** Rank on the Rankings page (NET counted once it is out); `now` leaves NET out. Missing in older saved payloads */
	rk?: number;
	/** Rank of the players' record last season, among all teams; `rA` is that record, `cov` the share of minutes that have one */
	rostr: number;
	rA: number | null;
	cov: number;
	/** Offensive rebound %, defensive rebound %, opponents' turnover %, block %, each with its rank */
	orb: number;
	orbr: number;
	drb: number;
	drbr: number;
	ftov: number;
	ftovr: number;
	blkp: number;
	blkr: number;
	/** Offense and defense ranks among all teams */
	offr: number;
	defr: number;
	/** Rank in KenPom, EvanMiya, BartTorvik, NET (NET is shown, not used in the odds) */
	m: number[];
	out: MarchPlayerOut[];
	who: MarchPlayer[];
	/** AP rank now, and in the preseason poll */
	ap: number | null;
	appre: number | null;
	/** Rank of the players' record among the field, and whether the team is in the field's top 25 by preseason AP votes */
	rfr: number;
	pre25: boolean;
	/** Chance to reach each round: [in the field, Round of 32, Sweet 16, Elite 8, Final Four, title game, champion]. `r0` is the same without the four. */
	r: number[];
	r0: number[];
	/** Expected tournament wins, and the average for past teams with this seed */
	w: number;
	sw: number;
	/** March Score, 0-100: expected wins against past teams with the same seed */
	mk: number;
	/** The March Score the team would have without the four. Missing in older saved payloads */
	mk0?: number;
	/** Seed line the team's strength would earn */
	like: number;
	sim: MarchSimilarTeam[];
	/** Champion checklist, in the order of MarchData.champ.rules */
	marks: boolean[];
	/** Chance behind the Champion Score, and the score (0-100) */
	pc: number;
	cs: number;
}

/** One of the four: the seasons it got right for numbers read on the date `frm`, how much it usually moves a March game (points), and its record on the last date of the season. */
export interface MarchFactorRecord {
	seas: [number, boolean][];
	frm: string;
	size: number;
	late: { right: number; of: number; frm: string };
}

/** A champion rule: how many of the 16 champions passed, tournament teams that pass in a typical year, and each champion. */
export interface MarchRule {
	k?: string;
	n: string;
	champs: number;
	f4?: number;
	per: number;
	yrs: [number, boolean][];
}

export interface MarchData {
	/** Season as the rating tables store it (27 = 2026-27) */
	season?: number;
	/** Day of the newest game counted, and of the seed projections (YYYY-MM-DD), with how many bracket forecasts they average */
	asOf?: string;
	seedsAsOf?: string;
	seedSources?: number;
	teams: MarchTeam[];
	/** Typical chance to reach each round for a seed: hist[seed] = [Round of 32 ... champion] */
	hist: Record<string, number[]>;
	/** How teams marked up / marked down did in March (points a game), and the gap by season */
	rec: { up: number; dn: number; yrs: [number, number][] };
	fac: Record<MarchFactorKey, MarchFactorRecord>;
	/** Everything else that was tested: column name and points it swings a March game */
	tested: { c: string; p: number }[];
	champ: {
		rules: MarchRule[];
		tweets: MarchRule[];
		bands: { lo: number; hi: number; n: string; per: number; titles: number; f4?: number }[];
		past: { y: number; n: string; s: number; score: number; p?: number; marks: boolean[] }[];
		model?: { a: number; b: number; c: number };
	};
}
