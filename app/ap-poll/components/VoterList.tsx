'use client';

import type { Standing, VoterRow, VotersPayload } from '@/lib/ap/types';
import { ArrowDown, ArrowUp, ChevronRight, Search } from 'lucide-react';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { HowScored, SeasonSelect, shortDate } from './shared';
import { PollDots } from './strips';

type Sort = 'season' | 'allTime';

export default function VoterList({ data }: { data: VotersPayload }) {
	const [sort, setSort] = useState<Sort>('season');
	const [best, setBest] = useState(true);
	const [query, setQuery] = useState('');
	const latest = data.season === data.seasons[0];

	const rows = useMemo(() => {
		const q = query.trim().toLowerCase();
		return data.voters
			.filter(v => v[sort] && (!q || v.name.toLowerCase().includes(q) || v.outlet.toLowerCase().includes(q)))
			.sort((a, b) => (a[sort]!.place - b[sort]!.place) * (best ? 1 : -1));
	}, [data, sort, best, query]);

	function pick(next: Sort) {
		if (next === sort) setBest(b => !b);
		else setSort(next);
	}
	const Arrow = best ? ArrowDown : ArrowUp;
	const head = (key: Sort, label: string) => (
		<button type="button" onClick={() => pick(key)} className={`flex items-center justify-end gap-1 cursor-pointer whitespace-nowrap hover:text-white ${sort === key ? 'text-slate-200' : ''}`}>
			{sort === key && <Arrow className="size-3 shrink-0" />}
			{label}
		</button>
	);
	const cols = 'grid items-center gap-x-3 px-2 lg:gap-x-5 grid-cols-[26px_minmax(0,1fr)_76px_60px] lg:grid-cols-[32px_minmax(0,1fr)_220px_minmax(0,1.2fr)_90px_90px_64px_16px]';

	return (
		<div className="space-y-4">
			<HowScored />
			<div className="flex flex-wrap items-center gap-2">
				<SeasonSelect season={data.season} seasons={data.seasons} />
				<label className="flex h-[38px] flex-1 lg:flex-none lg:w-64 items-center gap-2 rounded-xl border border-white/10 bg-white/[0.03] px-3 text-[13px] focus-within:border-white/25">
					<Search className="size-3.5 shrink-0 text-slate-500" />
					<input
						value={query}
						onChange={e => setQuery(e.target.value)}
						placeholder="Find a voter or outlet"
						className="min-w-0 flex-1 bg-transparent outline-none text-slate-200 placeholder:text-slate-500"
					/>
				</label>
			</div>
			<div>
				<div className={`${cols} border-b border-white/10 pb-2 text-[11.5px] text-slate-500`}>
					<span />
					<span>Voter</span>
					<span className="hidden justify-between lg:flex">
						<span>0</span>
						<span>Each ballot&apos;s score</span>
						<span>100</span>
					</span>
					<span className="hidden lg:block">Costs them the most</span>
					{head('season', latest ? 'This season' : 'Season')}
					{head('allTime', 'All time')}
					<span className="hidden lg:block text-right">Ballots</span>
				</div>
				{rows.map(v => (
					<Row key={v.id} v={v} data={data} sort={sort} cols={cols} />
				))}
				{rows.length === 0 && <p className="py-8 text-[13px] text-slate-500">No voter matches that.</p>}
			</div>
			<p className="text-[12px] text-slate-500">An all-time score needs 20 ballots. Voters are not marked down for a poll they sent no ballot for.</p>
		</div>
	);
}

function Row({ v, data, sort, cols }: { v: VoterRow; data: VotersPayload; sort: Sort; cols: string }) {
	const past = v.season && data.season !== data.seasons[0];
	return (
		<Link href={`/ap-poll/voters/${v.id}${past ? `?season=${data.season}` : ''}`} prefetch={false} className={`${cols} border-b border-white/[0.05] py-3 hover:bg-white/[0.03]`}>
			<span className="text-[12.5px] text-slate-500">{v[sort]!.place}</span>
			<span className="min-w-0">
				<span className="block truncate text-[14px] text-white">{v.name}</span>
				<span className="block truncate text-[12px] text-slate-500">{v.outlet}</span>
			</span>
			<span className="hidden lg:block">
				<PollDots values={v.trend} labels={data.polls.map(p => shortDate(p.date))} />
			</span>
			<span className="hidden lg:flex min-w-0 items-center gap-2 text-[12.5px]">
				{v.worst && v.worst.cost >= 0.5 ? (
					<>
						<span className="truncate text-slate-300">{data.teams[v.worst.team]}</span>
						<span className="whitespace-nowrap text-slate-500">
							too {v.worst.gap > 0 ? 'high' : 'low'}, −{v.worst.cost.toFixed(1)} a ballot
						</span>
					</>
				) : (
					<span className="text-slate-600">{v.season ? 'Nothing stands out' : ''}</span>
				)}
			</span>
			<Score standing={v.season} className={`text-right text-[15px] ${sort === 'season' ? '' : 'opacity-60'}`} />
			<Score standing={v.allTime} className={`text-right text-[15px] ${sort === 'allTime' ? '' : 'opacity-60'}`} />
			<span className="hidden lg:block text-right text-[13px] text-slate-400">{v[sort]!.ballots}</span>
			<ChevronRight className="hidden lg:block size-4 text-slate-600" />
		</Link>
	);
}

function Score({ standing, className }: { standing: Standing | null; className: string }) {
	return <span className={`font-semibold ${standing ? 'text-white' : 'text-slate-600'} ${className}`}>{standing ? standing.score.toFixed(1) : '–'}</span>;
}
