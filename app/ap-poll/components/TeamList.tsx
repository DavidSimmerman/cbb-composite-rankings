'use client';

import { Segmented } from '@/app/custom-adjustments/components/ui';
import TeamLogo from '@/components/TeamLogo';
import type { TeamListPayload } from '@/lib/ap/types';
import { ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Select, shortDate, spotName } from './shared';
import { VoteStrip } from './strips';

export default function TeamList({ data }: { data: TeamListPayload }) {
	const [order, setOrder] = useState<'rank' | 'split'>('rank');
	const router = useRouter();
	const names = new Map(data.all.map(t => [t.team, t.name]));
	const width = (t: { range: [number, number] }) => t.range[1] - t.range[0];
	const rows = order === 'rank' ? data.now : [...data.now].sort((a, b) => width(b) - width(a));
	const cols = 'grid items-center gap-x-3 px-2 lg:gap-x-5 grid-cols-[26px_minmax(0,1fr)_minmax(0,1.2fr)_46px] lg:grid-cols-[40px_220px_minmax(0,1fr)_170px_90px_16px]';
	return (
		<div className="space-y-4">
			<div className="flex flex-wrap items-center gap-2">
				<Segmented
					value={order}
					onChange={setOrder}
					options={[
						{ key: 'rank', label: 'By rank' },
						{ key: 'split', label: 'Most split' }
					]}
				/>
				<Select
					label="Any team"
					value=""
					onChange={t => t && router.push(`/${t}?tab=ap`)}
					options={[{ key: '', label: 'Any team since 2014' }, ...data.all.map(t => ({ key: t.team, label: t.name }))]}
				/>
				<p className="w-full lg:w-auto lg:ml-auto text-[12.5px] text-slate-400">Pick a team to see who voted where. Poll of {shortDate(data.date)}.</p>
			</div>
			<div>
				<div className={`${cols} border-b border-white/10 pb-2 text-[11.5px] text-slate-500`}>
					<span>AP</span>
					<span>Team</span>
					<span className="flex justify-between">
						<span>1st</span>
						<span>Off</span>
					</span>
					<span className="hidden lg:block">Most voters</span>
					<span className="text-right">Ballots</span>
				</div>
				{rows.map(t => (
					<Link key={t.team} href={`/${t.team}?tab=ap`} prefetch={false} className={`${cols} h-12 border-b border-white/[0.05] text-[13.5px] hover:bg-white/[0.03]`}>
						<span className="font-semibold text-white">{t.rank ?? <span className="font-normal text-slate-500">NR</span>}</span>
						<span className="flex min-w-0 items-center gap-2">
							<TeamLogo teamKey={t.team} size={50} className="size-6 shrink-0 object-contain" />
							<span className="truncate text-slate-100">{names.get(t.team) ?? t.team}</span>
						</span>
						<VoteStrip counts={t.spots} mark={t.rank} />
						<span className="hidden lg:block text-[12.5px] text-slate-400">{t.range[0] === t.range[1] ? spotName(t.range[0]) : `${spotName(t.range[0])} to ${spotName(t.range[1]).toLowerCase()}`}</span>
						<span className="text-right text-[13px] text-slate-300">
							{data.ballots - t.spots[25]}/{data.ballots}
						</span>
						<ChevronRight className="hidden lg:block size-4 text-slate-600" />
					</Link>
				))}
			</div>
			<p className="text-[12px] text-slate-500">Each box is a spot, 1st to 25th and then left off. Brighter means more votes, and the white line marks the AP rank. The range covers the middle 80% of ballots.</p>
		</div>
	);
}
