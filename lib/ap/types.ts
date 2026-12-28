// Shapes shared by the AP poll pages' server code and their client components.

/** A published poll: teams best first with their points, others receiving votes included. */
export interface Poll {
	week: string;
	date: string;
	official: [teamKey: string, points: number][];
}

export interface PollRef {
	label: string;
	date: string;
}

/** A score with its place among the voters listed for the same span. */
export interface Standing {
	score: number;
	place: number;
	of: number;
	ballots: number;
}

export interface VoterRow {
	id: string;
	name: string;
	outlet: string;
	season: Standing | null;
	allTime: Standing | null;
	/** Score per poll of the season; null = no ballot */
	trend: (number | null)[];
	/** The team that cost them most this season */
	worst: { team: string; gap: number; cost: number } | null;
}

export interface VotersPayload {
	season: number;
	seasons: number[];
	polls: PollRef[];
	teams: Record<string, string>;
	voters: VoterRow[];
}

/** `sneaky`: never far off, but nearly always on the same side */
export type BiasLevel = 'none' | 'sneaky' | 'slight' | 'clear' | 'strong' | 'extreme';

/** How one voter treats one team against the other voters. Positive = ranks it higher. */
export interface TeamLean {
	voter: string;
	name: string;
	outlet: string;
	team: string;
	up: boolean;
	/** How rare a bias this strong is, 0-100, the same scale for every team (lib/ap/leans.ts) */
	score: number;
	level: BiasLevel;
	/** Average spots above (+) or below (-) the other voters */
	gap: number;
	/** Ballots compared, how many went the same way, and how many were far off each way */
	n: number;
	same: number;
	far: number;
	farOther: number;
	/** A season's ballots, or all-time each season's average. `far` = far off / a biased season */
	dots: { season: number; label: string; gap: number; far: boolean }[];
	/** Has a ballot in the latest poll season */
	current: boolean;
}

export interface TeamPoll extends PollRef {
	/** Published rank, null outside the top 25 */
	rank: number | null;
	points: number;
	/** Average spot, left off counted as 26th */
	average: number;
	/** The middle 80% of ballots */
	range: [number, number];
	/** Voter ids at each spot: index 0 = 1st ... 24 = 25th, 25 = left off */
	spots: string[][];
}

export interface TeamPayload {
	team: string;
	name: string;
	season: number;
	seasons: number[];
	/** Polls of the season with a vote for the team */
	polls: TeamPoll[];
	/** Later polls of the season without one */
	since: number;
	voters: Record<string, { name: string; outlet: string; score: number | null }>;
	fans: { season: TeamLean[]; allTime: TeamLean[] };
	haters: { season: TeamLean[]; allTime: TeamLean[] };
}

export interface TeamListPayload {
	date: string;
	ballots: number;
	/** Every team with a vote in the latest poll. `spots`: votes at 1st ... 25th, then left off */
	now: { team: string; rank: number | null; average: number; range: [number, number]; spots: number[] }[];
	/** Every team with a vote in any poll */
	all: { team: string; name: string }[];
}

export interface PickView {
	team: string;
	/** 1-25, or 26 when left off */
	pos: number;
	/** Published rank, null outside the top 25 */
	rank: number | null;
	/** Average spot on the other ballots, and the middle 80% of them */
	others: number;
	range: [number, number];
	gap: number;
	/** One pick in this many is at least this far out */
	oneIn: number;
	cost: number;
}

export interface BallotView extends PollRef {
	score: number;
	picks: PickView[];
}

export type Verdict = 'favors' | 'leans for' | 'even' | 'leans against' | 'against';

/** How one voter treats a conference. Each team counts once, however far out it is. */
export interface ConferenceLean {
	conference: string;
	verdict: Verdict;
	/** How rare a lean this strong is, 0-100; 0 when the teams don't go the same way */
	score: number;
	/** Teams ranked higher / lower than other voters do by at least half a spot, of all compared */
	higher: number;
	lower: number;
	teams: { team: string; season: number; gap: number }[];
	strength: number;
}

export interface VoterPayload {
	id: string;
	name: string;
	outlet: string;
	season: number;
	/** Seasons this voter has ballots in */
	seasons: number[];
	names: Record<string, string>;
	standing: Standing | null;
	allTime: Standing | null;
	/** Every voter's score, for scale */
	others: { season: number[]; allTime: number[] };
	/** The middle voter's score, by poll and by season */
	typical: { polls: number[]; seasons: number[] };
	ballots: (BallotView | (PollRef & { score: null }))[];
	bySeason: { season: number; score: number }[];
	fanOf: { season: TeamLean[]; allTime: TeamLean[] };
	hardOn: { season: TeamLean[]; allTime: TeamLean[] };
	conferences: { season: ConferenceLean[]; allTime: ConferenceLean[] };
}

export interface ConferencePayload {
	conference: string;
	conferences: string[];
	/** null = all seasons */
	season: number | null;
	seasons: number[];
	names: Record<string, string>;
	voters: { id: string; name: string; outlet: string; current: boolean; lean: ConferenceLean }[];
}

/** One poll's ballots, to count again without some of them. */
export interface RecountPayload {
	season: number;
	seasons: number[];
	polls: (PollRef & { week: string })[];
	week: string;
	/** Published rank; null outside the top 25 */
	teams: Record<string, { name: string; rank: number | null }>;
	/** Best accuracy first. `score`: the season's accuracy, null with too few ballots */
	voters: {
		id: string;
		name: string;
		outlet: string;
		score: number | null;
		/** Team, spot (26 = left off), and one pick in how many is this far out */
		picks: [team: string, pos: number, oneIn: number][];
	}[];
}
