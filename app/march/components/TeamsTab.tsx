'use client';

import TeamLogo from '@/components/TeamLogo';
import { ADJ, ADJ_SHORT, game, heat, marchHref, type MarchListData, type MarchListTeam, pct, ROUNDS, SCORE_NOTE, scoreTone } from '@/lib/march/format';
import { ArrowDown } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { CARD, CardHead, Delta, Help, LOGO, PINNED, RULE, ScoreBadge } from './pieces';

/** seed, March Score, playstyle adjustment, or a round (1 = Round of 32 ... 6 = win it all) */
type Sort = 'seed' | 'm' | 'adj' | 1 | 2 | 3 | 4 | 5 | 6;
const SHORT = 16;
const BETWEEN = [1, 2, 3, 4, 5] as const;

function Spot({ title, note, list, kind }: { title: string; note: string; list: MarchListTeam[]; kind: 'title' | 'score' }) {
	return (
		<section className={`${CARD} p-4`}>
			<h3 className="text-[15px] font-semibold text-white">{title}</h3>
			<p className="text-[12.5px] text-slate-400 lg:min-h-[38px]">{note}</p>
			<div className="-mx-2 mt-2 space-y-0.5">
				{list.map(t => (
					<Link key={t.k} href={marchHref(t.k)} prefetch={false} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 hover:bg-white/[0.05]">
						<TeamLogo teamKey={t.k} size={56} className={`size-7 ${LOGO}`} />
						<span className="min-w-0 flex-1">
							<span className="block truncate text-[15px] text-white">{t.n}</span>
							<span className="block text-[12px] text-slate-400">{t.s} seed</span>
						</span>
						{kind === 'title' ? <span className="text-[20px] font-semibold text-white">{pct(t.r[6])}</span> : <ScoreBadge v={t.mk} seed={t.s} />}
					</Link>
				))}
			</div>
		</section>
	);
}

export default function TeamsTab({ data, onTrends }: { data: MarchListData; onTrends: () => void }) {
	const router = useRouter();
	const { teams } = data;
	const [sort, setSort] = useState<Sort>('seed');
	const [all, setAll] = useState(false);

	const val = (t: MarchListTeam) => (sort === 'seed' ? -t.a : sort === 'm' ? t.mk : sort === 'adj' ? t.adj : t.r[sort]);
	const rows = [...teams].sort((a, b) => val(b) - val(a)).slice(0, all ? teams.length : SHORT);
	const favs = [...teams].sort((a, b) => b.r[6] - a.r[6]).slice(0, 3);
	const top8 = teams.filter(t => t.s <= 8);
	const strong = [...top8].sort((a, b) => b.mk - a.mk).slice(0, 3);
	const weak = [...top8].sort((a, b) => a.mk - b.mk).slice(0, 3);

	// Column heading that sorts. `show` hides one of the two "Win it all" columns: first on a phone, last on desktop.
	const head = (k: Sort, label: string, tip: string, note?: React.ReactNode, show = '') => (
		<th key={`${k}${show}`} className={`w-[58px] px-1 pb-2.5 align-top font-normal lg:w-auto ${show}`} title={tip}>
			<button onClick={() => setSort(k)} className={`inline-flex cursor-pointer items-center gap-0.5 leading-tight lg:whitespace-nowrap lg:leading-normal ${sort === k ? 'text-white' : 'hover:text-slate-200'}`}>
				{label}
				{sort === k && <ArrowDown size={12} className="shrink-0" />}
			</button>
			{note && <div className="text-[11px] leading-tight text-slate-400 lg:whitespace-nowrap lg:leading-normal">{note}</div>}
		</th>
	);
	const chance = (t: MarchListTeam, c: number, cls = '') => (
		<td key={`${c}${cls}`} className={`${RULE} p-[3px] ${cls}`}>
			<div className="grid h-9 place-items-center rounded-lg text-[13.5px] text-white lg:min-w-[70px]" style={heat(t.r[c])} title={`${ROUNDS[c - 1]}: ${pct(t.r[c])}`}>
				{pct(t.r[c])}
			</div>
		</td>
	);
	const reach = (c: number) => (c === 6 ? 'Chance to ' : 'Chance to reach the ') + ROUNDS[c - 1].toLowerCase();

	return (
		<>
			<div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
				<Spot title="Most likely champions" note="Chance to win it all." list={favs} kind="title" />
				<Spot title="Stronger than their seed" note="March Score: how strong a team is for its seed, on a 0 to 100 scale. 50 is typical." list={strong} kind="score" />
				<Spot title="Weaker than their seed" note="The lowest March Scores among teams seeded 1 to 8." list={weak} kind="score" />
			</div>

			<section className={`${CARD} overflow-hidden`}>
				<div className="px-4 pb-3 pt-4 lg:px-5">
					<CardHead
						title="Every team's chances"
						note={
							<>
								Chance to reach each round. <span className="lg:hidden">Swipe sideways for every round.</span>
								<span className="hidden lg:inline">Click a column to sort, or a team to open it.</span>
							</>
						}
					/>
					<div className="mt-2.5 space-y-1 text-[12.5px] text-slate-300">
						<p>
							<span className="font-medium text-white">March Score</span>: how strong a team is for its seed, playstyle adjustment included, on a 0 to 100 scale (not a percent). 50 is a typical team on that seed; higher means more likely to go further than that seed usually does. {SCORE_NOTE}
						</p>
						<p>
							<span className="font-medium text-white">{ADJ}</span>: points a game better (+) or worse (−) than our rankings say, from four things the rankings miss. Our rankings are KenPom, EvanMiya and BartTorvik combined.
						</p>
						<p className="flex flex-wrap gap-x-5 gap-y-1 pt-0.5">
							{(
								[
									[90, 'Green: stronger, or better'],
									[10, 'Red: weaker, or worse'],
									[50, 'Grey: about typical']
								] as const
							).map(([m, l]) => (
								<span key={m} className="flex items-center gap-1.5">
									<i className="size-3 rounded" style={scoreTone(m)} />
									{l}
								</span>
							))}
						</p>
					</div>
				</div>
				<div className="relative">
					<div className="overflow-x-auto">
						<table className="w-[634px] table-fixed border-separate border-spacing-0 text-[14px] lg:w-full lg:table-auto">
							<thead>
								<tr className="text-center text-[12.5px] text-slate-300">
									<th className={`${PINNED} w-[170px] pb-2.5 pl-4 text-left align-top font-normal lg:w-auto lg:pl-5`}>
										<button onClick={() => setSort('seed')} className={`inline-flex cursor-pointer items-center gap-0.5 ${sort === 'seed' ? 'text-white' : 'hover:text-slate-200'}`}>
											Seed and team
											{sort === 'seed' && <ArrowDown size={12} className="shrink-0" />}
										</button>
									</th>
									{/* On a phone the title odds come first: only one round fits beside the team without swiping */}
									{head(6, ROUNDS[5], 'Chance to win it all', undefined, 'lg:hidden')}
									{head(
										'm',
										'March Score',
										`0 to 100. 50 is a typical team on that seed. ${SCORE_NOTE}`,
										<>
											<span className="lg:hidden">for&nbsp;seed</span>
											<span className="hidden lg:inline">for their seed</span>
										</>
									)}
									{head('adj', ADJ_SHORT, `${ADJ}: points a game better or worse than their ranking says`, 'points a game')}
									{BETWEEN.map(c => head(c, ROUNDS[c - 1], reach(c)))}
									{head(6, ROUNDS[5], reach(6), undefined, 'hidden lg:table-cell')}
								</tr>
							</thead>
							<tbody>
								{rows.map(t => (
									<tr
										key={t.k}
										onClick={e => {
											if (!(e.target as HTMLElement).closest('a')) router.push(marchHref(t.k));
										}}
										className="group cursor-pointer hover:bg-[#14151c]"
									>
										<td className={`${PINNED} ${RULE} py-1.5 pl-4 pr-2 group-hover:bg-[#14151c] lg:pl-5 lg:pr-3`}>
											<Link href={marchHref(t.k)} prefetch={false} className="flex items-center gap-2 lg:gap-2.5">
												<span className="w-5 shrink-0 text-center text-[14px] font-semibold text-slate-300">{t.s}</span>
												<TeamLogo teamKey={t.k} size={48} className={`size-6 ${LOGO}`} />
												<span className="lg:flex lg:items-baseline lg:gap-2">
													<span className="block text-[14.5px] leading-tight text-white lg:whitespace-nowrap lg:leading-normal">{t.n}</span>
													<span className="block text-[12px] text-slate-400">{t.rec}</span>
												</span>
											</Link>
										</td>
										{chance(t, 6, 'lg:hidden')}
										<td className={`${RULE} text-center`}>
											<ScoreBadge v={t.mk} seed={t.s} />
										</td>
										<td className={`${RULE} text-center`}>
											<Delta v={game(t.adj)} title={`${ADJ}, points a game`} />
										</td>
										{BETWEEN.map(c => chance(t, c, c === 5 ? 'pr-4 lg:pr-[3px]' : ''))}
										{chance(t, 6, 'hidden lg:table-cell lg:pr-4')}
									</tr>
								))}
							</tbody>
						</table>
					</div>
					<div className="pointer-events-none absolute inset-y-0 right-0 w-4 bg-gradient-to-l from-[#0c0d14] to-transparent lg:hidden" />
				</div>
				<div className={`${RULE} px-4 py-3 lg:px-5`}>
					<button onClick={() => setAll(!all)} className="cursor-pointer text-[13.5px] text-violet-300 hover:text-violet-200">
						{all ? 'Show fewer' : `Show all ${teams.length} teams`}
					</button>
					{teams.length > 68 && <span className="ml-3 text-[12.5px] text-slate-400">The tournament grows to {teams.length} teams this season.</span>}
				</div>
			</section>

			<Help>
				<p>
					<span className="font-medium text-white">March Score</span> runs from 0 to 100 and says how strong a team is for its seed, measured against past teams given the same seed. It counts the playstyle adjustment, but mostly it is how good the team is: a 1 seed that is weak for a 1 seed scores low even with a plus. 50 is a typical one, and it is a scale, not a percent. {SCORE_NOTE} A low score on a 1 seed
					means weak for a 1 seed, not a bad team.
				</p>
				<p>
					<span className="font-medium text-white">{ADJ}</span> is how many points a game better or worse than its ranking a team looks today. It reads today&apos;s numbers as they are and does not guess how they will change, so it moves as they do. It comes from{' '}
					<button onClick={onTrends} className="cursor-pointer text-violet-300 hover:text-violet-200">
						four things the rankings miss
					</button>
					: proven players, rebounding and turnovers, shot blocking, and players out.
				</p>
				<p>
					<span className="font-medium text-white">The chances</span> start from our rankings (KenPom, EvanMiya and BartTorvik combined), add the playstyle adjustment, and work through the projected bracket game by game. Seeds are the average of{' '}
					{data.seedSources ? `${data.seedSources} bracket forecasts` : 'the bracket forecasts'} collected by Bracket Matrix, so they will change.
				</p>
			</Help>
		</>
	);
}
