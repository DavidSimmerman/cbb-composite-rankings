'use client';

import { CARD, Segmented } from '@/app/custom-adjustments/components/ui';
import TeamLogo from '@/components/TeamLogo';
import type { BallotView, PickView, Standing, VoterPayload } from '@/lib/ap/types';
import { ArrowLeft } from 'lucide-react';
import Link from 'next/link';
import { useState } from 'react';
import LeanList from './LeanList';
import { CONFERENCE_NAMES, HIGH, HowBiased, HowScored, leanSentence, LOW, SeasonSelect, seasonName, Select, shortDate, spotName, spots, VerdictTag } from './shared';
import { ScoreChart, StandingStrip, StripScale, TeamStrip } from './strips';

type Span = 'season' | 'allTime';

function ScoreTile({ label, standing, all }: { label: string; standing: Standing | null; all: number[] }) {
	return (
		<div className={`${CARD} p-4`}>
			<div className="text-[12.5px] text-slate-400">{label}</div>
			{standing ? (
				<>
					<div className="mt-1 flex items-baseline gap-2.5">
						<span className="text-3xl font-semibold text-white">{standing.score.toFixed(1)}</span>
						<span className="text-[13px] text-slate-300">
							{standing.place} of {standing.of} voters
						</span>
					</div>
					<div className="mb-3 text-[12px] text-slate-500">{standing.ballots} ballots</div>
					<StandingStrip all={all} mine={standing.score} />
				</>
			) : (
				<div className="mt-2 text-[13px] text-slate-500">Not enough ballots for a score</div>
			)}
		</div>
	);
}

export default function VoterProfile({ data }: { data: VoterPayload }) {
	const sent = data.ballots.map((b, i) => (b.score === null ? -1 : i)).filter(i => i >= 0);
	const [index, setIndex] = useState(sent[sent.length - 1] ?? 0);
	const [span, setSpan] = useState<Span>('season');
	const [by, setBy] = useState<'poll' | 'season'>('poll');
	const ballot = data.ballots[index];
	const missed = data.ballots.length - sent.length;

	return (
		<div className="space-y-7">
			<div className="flex flex-wrap items-end justify-between gap-3">
				<div>
					<Link href="/ap-poll" className="mb-2 inline-flex items-center gap-1.5 text-[12.5px] text-slate-400 hover:text-white">
						<ArrowLeft className="size-3.5" />
						All voters
					</Link>
					<h1 className="text-2xl font-semibold text-white">{data.name}</h1>
					<p className="text-[13px] text-slate-400">{data.outlet}</p>
				</div>
				<SeasonSelect season={data.season} seasons={data.seasons} />
			</div>

			<div className="grid gap-3 lg:grid-cols-4">
				<div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-1">
					<ScoreTile label={`${seasonName(data.season)} accuracy`} standing={data.standing} all={data.others.season} />
					<ScoreTile label="All-time accuracy" standing={data.allTime} all={data.others.allTime} />
				</div>
				<div className={`${CARD} flex min-w-0 flex-col p-4 lg:col-span-3`}>
					<div className="mb-6 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
						<div>
							<h2 className="text-[14px] font-medium text-white">Accuracy score {by === 'poll' ? `for each ${seasonName(data.season)} ballot` : 'by season'}</h2>
							<p className="mt-0.5 flex flex-wrap items-center gap-x-4 text-[12px] text-slate-400">
								<span className="flex items-center gap-1.5">
									<i className="size-2.5 rounded-full bg-violet-300" /> {data.name}
								</span>
								<span className="flex items-center gap-1.5">
									<i className="h-0.5 w-4 bg-slate-400/60" /> Typical voter
								</span>
								{by === 'poll' && missed > 0 && <span>{missed} without a ballot</span>}
							</p>
						</div>
						{data.bySeason.length > 1 && (
							<Segmented
								value={by}
								onChange={setBy}
								options={[
									{ key: 'poll', label: 'By ballot' },
									{ key: 'season', label: 'By season' }
								]}
							/>
						)}
					</div>
					<div className="my-auto">
						<ScoreChart
							points={
								by === 'poll'
									? data.ballots.map((b, i) => ({ label: shortDate(b.date), score: b.score, typical: data.typical.polls[i] }))
									: data.bySeason.map((b, i) => ({ label: seasonName(b.season).slice(2), score: b.score, typical: data.typical.seasons[i] }))
							}
						/>
					</div>
				</div>
			</div>

			{ballot && ballot.score !== null && (
				<section>
					<div className="mb-3 flex flex-wrap items-center gap-3">
						<h2 className="text-[17px] font-medium text-white">Ballot</h2>
						<Select
							label="Poll"
							value={String(index)}
							onChange={v => setIndex(Number(v))}
							options={sent.map(i => ({ key: String(i), label: `${data.ballots[i].label}, ${shortDate(data.ballots[i].date)}: ${data.ballots[i].score!.toFixed(1)}` })).reverse()}
						/>
					</div>
					<Ballot ballot={ballot} score={ballot.score} season={data.season} names={data.names} />
				</section>
			)}

			<section>
				<div className="mb-3 flex flex-wrap items-center justify-between gap-3">
					<h2 className="text-[17px] font-medium text-white">Who they lean toward</h2>
					<Segmented
						value={span}
						onChange={setSpan}
						options={[
							{ key: 'season', label: seasonName(data.season) },
							{ key: 'allTime', label: 'All time' }
						]}
					/>
				</div>
				<div className="mb-4">
					<HowBiased />
				</div>
				<div className="grid gap-4 lg:grid-cols-2">
					<LeanList title="Biggest fan of" list={data.fanOf[span]} names={data.names} allTime={span === 'allTime'} />
					<LeanList title="Hardest on" list={data.hardOn[span]} names={data.names} allTime={span === 'allTime'} />
				</div>
				<p className="mt-2 text-[12px] text-slate-500">{span === 'season' ? 'Each dot is one ballot. Colored dots are far from the other voters.' : 'Each dot is one season. Colored dots are seasons with a clear pattern.'}</p>
			</section>

			<section>
				<h2 className="text-[17px] font-medium text-white">Conferences</h2>
				<p className="mb-3 max-w-3xl text-[12.5px] text-slate-400">
					Each {span === 'season' ? 'logo is one team' : 'dot is one team in one season'}, placed by how far this voter ranks it from the other voters. A lean needs at least half of the conference on the same side
					and twice as many teams there as on the other, so one favorite team is not enough.
				</p>
				<div className={`${CARD} divide-y divide-white/[0.06] px-4`}>
					{data.conferences[span].map(c => (
						<div key={c.conference} className="grid gap-x-6 gap-y-2 py-3 lg:grid-cols-[250px_minmax(0,1fr)] lg:items-center">
							<div>
								<div className="flex items-center gap-2.5">
									<Link href={`/ap-poll/conferences?conf=${c.conference}`} prefetch={false} className="text-[14px] text-white hover:underline">
										{CONFERENCE_NAMES[c.conference]}
									</Link>
									<VerdictTag verdict={c.verdict} score={c.score} />
								</div>
								<div className="mt-1 text-[12px] text-slate-400">{leanSentence(c, span === 'season' ? 'teams' : 'team seasons')}</div>
							</div>
							<TeamStrip teams={c.teams} names={data.names} logos={span === 'season'} />
						</div>
					))}
					{data.conferences[span].length ? (
						<div className="grid gap-x-6 py-2 lg:grid-cols-[250px_minmax(0,1fr)]">
							<span className="hidden lg:block" />
							<StripScale />
						</div>
					) : (
						<p className="py-5 text-[13px] text-slate-500">Not enough ballots to tell.</p>
					)}
				</div>
			</section>
			<HowScored />
		</div>
	);
}

/** What the gap means, by how rare it is. */
function judge(p: PickView): string {
	if (p.oneIn < 5 || Math.abs(p.gap) < 0.5) return 'In line';
	const way = p.gap > 0 ? 'high' : 'low';
	return p.oneIn < 20 ? `A bit ${way}` : p.oneIn < 100 ? `Very ${way}` : `Far too ${way}`;
}

const averageText = (x: number) => (x > 25 ? 'outside the top 25' : x.toFixed(1));

function Ballot({ ballot, score, season, names }: { ballot: BallotView; score: number; season: number; names: Record<string, string> }) {
	const ranked = ballot.picks.filter(p => p.pos <= 25);
	const left = ballot.picks.filter(p => p.pos > 25);
	const costly = ballot.picks
		.filter(p => p.cost >= 1)
		.sort((a, b) => b.cost - a.cost)
		.slice(0, 3);
	return (
		<div className="space-y-4">
			<p className="text-[13.5px] text-slate-300">
				<b className="font-semibold text-white">Scored {score.toFixed(1)}.</b>{' '}
				{costly.length
					? `Biggest misses: ${costly.map(p => `${names[p.team]} ${p.pos > 25 ? 'left off' : spotName(p.pos)} when others averaged ${averageText(p.others)} (−${p.cost.toFixed(1)})`).join('; ')}.`
					: 'No pick on it was unusual.'}
			</p>
			<div className={`${CARD} p-4`}>
				<div className="mb-3 text-[12.5px] text-slate-400">The whole ballot at a glance: each logo is placed by how far this pick is from the other voters.</div>
				<TeamStrip teams={ballot.picks.map(p => ({ team: p.team, season, gap: p.gap }))} names={names} logos edge={12} maxRows={12} />
				<div className="mt-2">
					<StripScale edge={12} />
				</div>
			</div>
			<table className="w-full text-[13px]">
				<thead>
					<tr className="border-b border-white/10 text-left text-[11.5px] text-slate-500">
						<th className="w-9 py-2 font-normal">Pick</th>
						<th className="font-normal">Team</th>
						<th className="w-12 text-center font-normal">AP</th>
						<th className="hidden w-[34%] font-normal lg:table-cell">Where the others had them</th>
						<th className="hidden font-normal sm:table-cell">Against the others</th>
						<th className="hidden text-right font-normal lg:table-cell">How rare</th>
						<th className="w-14 text-right font-normal">Points</th>
					</tr>
				</thead>
				<tbody>
					{ranked.map(p => (
						<PickRow key={p.team} p={p} names={names} />
					))}
					{left.length > 0 && (
						<tr>
							<td colSpan={7} className="pb-1 pt-5 text-[12px] text-slate-400">
								Left off this ballot
							</td>
						</tr>
					)}
					{left.map(p => (
						<PickRow key={p.team} p={p} names={names} />
					))}
				</tbody>
			</table>
			<p className="hidden text-[12px] text-slate-500 lg:block">
				The bar covers the middle 80% of the other ballots, from 1st on the left to not ranked on the right. The line is this voter&apos;s pick. A wide bar means voters are split on that team.
			</p>
		</div>
	);
}

function PickRow({ p, names }: { p: PickView; names: Record<string, string> }) {
	const word = judge(p);
	const color = p.gap > 0 ? HIGH : LOW;
	const at = (pos: number) => ((pos - 1) / 25) * 100;
	return (
		<tr className="h-11 border-b border-white/[0.05]">
			<td className="font-semibold text-white">{p.pos > 25 ? '–' : p.pos}</td>
			<td>
				<Link href={`/${p.team}?tab=ap`} prefetch={false} className="flex items-center gap-2 hover:underline">
					<TeamLogo teamKey={p.team} size={40} className="size-5 shrink-0 object-contain" />
					<span className="min-w-0">
						<span className="block text-slate-100">{names[p.team]}</span>
						<span className="block text-[11.5px] text-slate-500 sm:hidden">{word === 'In line' ? word : `${word}, ${spots(p.gap)}`}</span>
					</span>
				</Link>
			</td>
			<td className="text-center text-slate-300">{p.rank ?? 'NR'}</td>
			<td className="hidden pr-8 lg:table-cell">
				<span className="relative block h-5" title={`Others averaged ${averageText(p.others)}; most had them ${spotName(p.range[0])} to ${spotName(p.range[1])}`}>
					<i className="absolute inset-x-0 top-1/2 h-px bg-white/10" />
					<i
						className="absolute top-1/2 h-2 -translate-x-1 -translate-y-1/2 rounded-full bg-slate-500/60"
						style={{ left: `${at(p.range[0])}%`, width: `calc(${at(p.range[1]) - at(p.range[0])}% + 8px)` }}
					/>
					<i className="absolute inset-y-0 w-[3px] -translate-x-1/2 rounded-full" style={{ left: `${at(p.pos)}%`, background: word === 'In line' ? '#e2e8f0' : color }} />
				</span>
			</td>
			<td className="hidden sm:table-cell">
				{word === 'In line' ? (
					<span className="text-slate-500">In line</span>
				) : (
					<span className="text-slate-200">
						{word} <span className="text-slate-500">({spots(p.gap)})</span>
					</span>
				)}
			</td>
			<td className="hidden text-right text-slate-400 lg:table-cell">{p.oneIn < 5 ? 'Common' : `1 in ${p.oneIn.toLocaleString()}`}</td>
			<td className={`text-right ${p.cost >= 1 ? 'font-semibold text-white' : 'text-slate-500'}`}>{p.cost >= 0.05 ? `−${p.cost.toFixed(1)}` : '0'}</td>
		</tr>
	);
}
