'use client';

import { CARD, Segmented, Toggle } from '@/app/custom-adjustments/components/ui';
import type { TeamLean, TeamPayload, TeamPoll } from '@/lib/ap/types';
import Link from 'next/link';
import { useState } from 'react';
import LeanList from './LeanList';
import { HowBiased, seasonName, Select, shortDate, spotName } from './shared';

export default function TeamVotes({ data }: { data: TeamPayload }) {
	const [index, setIndex] = useState(data.polls.length - 1);
	const [span, setSpan] = useState<'season' | 'allTime'>(data.polls.length ? 'season' : 'allTime');
	const [current, setCurrent] = useState(true);
	const listed = (list: TeamLean[]) => (span === 'allTime' && current ? list.filter(l => l.current) : list).slice(0, 10).filter((l, i) => i < 5 || l.level !== 'none');
	return (
		<div className="space-y-8 tabular-nums">
			{data.polls.length ? <Votes data={data} index={index} setIndex={setIndex} /> : <p className="text-[13.5px] text-slate-400">No AP votes in {seasonName(data.season)}.</p>}
			<section>
				<div className="mb-1 flex flex-wrap items-center gap-2">
					<h2 className="mr-auto text-[17px] font-medium text-white">Biggest fans and haters</h2>
					{span === 'allTime' && <Toggle label="Current voters only" checked={current} onChange={setCurrent} />}
					<Segmented
						value={span}
						onChange={setSpan}
						options={[
							{ key: 'season', label: seasonName(data.season) },
							{ key: 'allTime', label: 'All time' }
						]}
					/>
				</div>
				<div className="my-4">
					<HowBiased />
				</div>
				<div className="grid gap-4 lg:grid-cols-2">
					<LeanList title="Biggest fans" list={listed(data.fans[span])} allTime={span === 'allTime'} />
					<LeanList title="Biggest haters" list={listed(data.haters[span])} allTime={span === 'allTime'} />
				</div>
				<p className="mt-2 text-[12px] text-slate-500">{span === 'season' ? 'Each dot is one ballot. Colored dots are far from the other voters.' : 'Each dot is one season. Colored dots are seasons with a clear pattern.'}</p>
			</section>
		</div>
	);
}

function Votes({ data, index, setIndex }: { data: TeamPayload; index: number; setIndex: (i: number) => void }) {
	const [picked, setPicked] = useState<number | null>(null);
	const poll = data.polls[index];
	const first = poll.spots.findIndex(s => s.length > 0);
	// Until a bar is picked, show who has them highest
	const spot = picked !== null && poll.spots[picked].length ? picked : first;
	const total = poll.spots.reduce((n, s) => n + s.length, 0);
	const votes = total - poll.spots[25].length;
	const lowest = poll.spots.findLastIndex((s, i) => i < 25 && s.length > 0);
	return (
		<>
			<div className="flex flex-wrap items-center gap-x-4 gap-y-2">
				<Select
					label="Poll"
					value={String(index)}
					onChange={v => {
						setIndex(Number(v));
						setPicked(null);
					}}
					options={data.polls.map((p, i) => ({ key: String(i), label: `${p.label}, ${shortDate(p.date)}` })).reverse()}
				/>
				{data.since > 0 && (
					<span className="text-[12.5px] text-slate-400">
						No votes in the {data.since === 1 ? 'last poll' : `last ${data.since} polls`} of the season.
					</span>
				)}
				<Link href={`/ap-poll/recount?season=${data.season}&team=${data.team}`} className="text-[12.5px] text-violet-300 hover:text-violet-200 lg:ml-auto">
					Recount the poll without outliers
				</Link>
			</div>

			<dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				<Tile label="AP rank" value={poll.rank ? String(poll.rank) : 'Not ranked'} note={`${poll.points.toLocaleString()} points`} />
				<Tile label="On ballots" value={`${votes} of ${total}`} note={votes ? `Best ${spotName(first + 1)}, worst ${spotName(lowest + 1)}` : 'Nobody ranked them'} />
				<Tile label="Average spot" value={poll.average > 25 ? 'Outside 25' : poll.average.toFixed(1)} note="Left off counts as 26th" />
				<Tile
					label="Most voters have them"
					value={poll.range[0] === poll.range[1] ? spotName(poll.range[0]) : poll.range[1] > 25 ? `${spotName(poll.range[0])} or lower` : `${poll.range[0]} to ${poll.range[1]}`}
					note={agreement(poll)}
				/>
			</dl>

			<section>
				<h2 className="text-[17px] font-medium text-white">Where voters put them</h2>
				<p className="mb-4 text-[12.5px] text-slate-400">Pick a bar to see who voted there.</p>
				<Histogram poll={poll} spot={spot} onPick={setPicked} />
				<div className={`${CARD} mt-4 p-4`} aria-live="polite">
					<h3 className="mb-3 text-[14px] font-medium text-white">
						{spot === 25 ? 'Left them off' : `Voted them ${spotName(spot + 1)}`}
						<span className="ml-2 font-normal text-slate-500">
							{poll.spots[spot].length} {poll.spots[spot].length === 1 ? 'voter' : 'voters'}
						</span>
					</h3>
					<ul className="grid gap-x-8 gap-y-2.5 sm:grid-cols-2 lg:grid-cols-3">
						{poll.spots[spot].map(id => {
							const v = data.voters[id];
							return (
								<li key={id} className="min-w-0">
									<Link href={`/ap-poll/voters/${id}?season=${data.season}`} prefetch={false} className="group flex items-center justify-between gap-3">
										<span className="min-w-0">
											<span className="block truncate text-[13.5px] text-slate-100 group-hover:underline">{v.name}</span>
											<span className="block truncate text-[12px] text-slate-500">{v.outlet}</span>
										</span>
										{v.score !== null && <span className="text-[13px] text-slate-400">{v.score.toFixed(0)}</span>}
									</Link>
								</li>
							);
						})}
					</ul>
					<p className="mt-3 text-[11.5px] text-slate-500">The number is the voter&apos;s accuracy score for the season, out of 100.</p>
				</div>
			</section>
		</>
	);
}

function agreement(poll: TeamPoll): string {
	const width = poll.range[1] - poll.range[0];
	return width <= 3 ? 'Voters agree' : width <= 7 ? 'Some disagreement' : 'Voters are split';
}

function Tile({ label, value, note }: { label: string; value: string; note: string }) {
	return (
		<div className={`${CARD} p-3.5`}>
			<dt className="text-[12px] text-slate-400">{label}</dt>
			<dd className="mt-0.5 text-xl font-semibold text-white">{value}</dd>
			<dd className="text-[12px] text-slate-500">{note}</dd>
		</div>
	);
}

function Histogram({ poll, spot, onPick }: { poll: TeamPoll; spot: number; onPick: (i: number) => void }) {
	const most = Math.max(...poll.spots.map(s => s.length));
	return (
		<div className="flex gap-[2px] lg:gap-1" role="group" aria-label="Votes at each spot">
			{poll.spots.map((voters, i) => {
				const on = i === spot;
				return (
					<button
						key={i}
						type="button"
						disabled={!voters.length}
						onClick={() => onPick(i)}
						aria-pressed={on}
						aria-label={`${spotName(i + 1)}: ${voters.length} ${voters.length === 1 ? 'voter' : 'voters'}`}
						className={`group flex min-w-0 flex-col items-center cursor-pointer disabled:cursor-default ${i === 25 ? 'ml-1 lg:ml-3 flex-[1.6]' : 'flex-1'}`}
					>
						<span className="flex h-44 w-full flex-col items-center justify-end">
							<span className={`mb-1 text-[10.5px] lg:text-[12px] ${on ? 'text-white' : 'text-slate-400'}`}>{voters.length || ''}</span>
							<span
								className={`w-full max-w-9 rounded-t-[4px] transition-colors ${on ? 'bg-violet-300' : 'bg-violet-400/50 group-hover:bg-violet-400/80'}`}
								style={{ height: voters.length ? `${Math.max(3, (voters.length / most) * 85)}%` : 0 }}
							/>
						</span>
						<span className="h-px w-full bg-white/15" />
						<span className={`mt-1.5 text-[9.5px] lg:text-[12px] ${on ? 'text-white' : i + 1 === poll.rank ? 'text-violet-300' : 'text-slate-500'}`}>{i === 25 ? 'Off' : i + 1}</span>
						{i + 1 === poll.rank && <span className="text-[9px] lg:text-[10.5px] text-violet-300">AP</span>}
					</button>
				);
			})}
		</div>
	);
}
