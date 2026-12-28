'use client';

import { CARD } from '@/app/custom-adjustments/components/ui';
import TeamLogo from '@/components/TeamLogo';
import type { TeamLean } from '@/lib/ap/types';
import Link from 'next/link';
import { BiasMeter, spots } from './shared';
import { GapStrip, StripScale } from './strips';

/** What they do, in words: the pattern first, the average last. */
function sentence(l: TeamLean, allTime: boolean): string {
	const [way, other] = l.up ? ['higher', 'lower'] : ['lower', 'higher'];
	const average = `${spots(l.gap)} ${l.gap > 0 ? 'higher' : 'lower'} on average`;
	const years = l.dots.filter(d => d.far).length;
	if (l.level === 'sneaky' || l.level === 'none') return `${way === 'higher' ? 'Higher' : 'Lower'} on ${l.same} of ${l.n} ballots, ${l.far ? `far ${way} on ${l.far}` : l.farOther ? '' : 'never far off'}${l.far && l.farOther ? ', ' : ''}${l.farOther ? `far ${other} on ${l.farOther}` : ''}. ${average}`;
	const far = `Far ${way} on ${l.far} of ${l.n} ballots${l.farOther ? `, far ${other} on ${l.farOther}` : ''}`;
	return `${far}${allTime && l.dots.length > 1 && years ? `, a pattern in ${years} of ${l.dots.length} seasons` : ''}. ${average}`;
}

/** Fans or haters: of a team (each row a voter), or a voter's own (each row a team). */
export default function LeanList({ title, list, allTime, names }: { title: string; list: TeamLean[]; allTime: boolean; names?: Record<string, string> }) {
	return (
		<div className={`${CARD} min-w-0 self-start`}>
			<h3 className="px-4 pb-1 pt-4 text-[15px] font-medium text-white">{title}</h3>
			<div className="divide-y divide-white/[0.06]">
				{list.map(l => (
					<Link key={names ? l.team : l.voter} href={names ? `/${l.team}?tab=ap` : `/ap-poll/voters/${l.voter}`} prefetch={false} className="block px-4 py-4 hover:bg-white/[0.03]">
						<span className="flex items-start justify-between gap-4">
							<span className="flex min-w-0 items-center gap-3">
								{names && <TeamLogo teamKey={l.team} size={60} className="size-7 shrink-0 object-contain" />}
								<span className="min-w-0">
									<span className="block truncate text-[14px] text-white">{names ? names[l.team] : l.name}</span>
									{!names && <span className="block truncate text-[12px] text-slate-500">{l.outlet}</span>}
								</span>
							</span>
							<BiasMeter score={l.score} up={l.up} level={l.level} />
						</span>
						<span className="mt-2 block text-[12.5px] text-slate-400">{sentence(l, allTime)}</span>
						<span className="mt-3 block">
							<GapStrip dots={l.dots} />
						</span>
					</Link>
				))}
				{list.length > 0 && (
					<div className="px-4 py-2.5">
						<StripScale edge={15} />
					</div>
				)}
				{list.length === 0 && <p className="px-4 py-5 text-[13px] text-slate-500">{names ? 'No team stands out.' : 'Nobody stands out.'}</p>}
			</div>
		</div>
	);
}
