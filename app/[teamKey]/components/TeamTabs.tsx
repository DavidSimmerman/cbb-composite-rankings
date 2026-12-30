'use client';

import { useTeamProfile } from '@/app/context/TeamProfileContext';
import type { MarchTeamView } from '@/lib/march/format';
import { useEffect, useRef, useState } from 'react';
import ApTab from './ApTab';
import MarchProfile, { marchState } from './MarchProfile';
import OverviewTab from './OverviewTab';
import StatsTab from './StatsTab';
import TeamHistory from './TeamHistory';
import { type Tab, TABS } from './tabs';
import TeamSchedule from './TeamSchedule';
import { useTeamView } from './useTeamView';

const LABELS: Record<Tab, string> = {
	overview: 'Overview',
	stats: 'Stats',
	schedule: 'Schedule',
	history: 'History',
	ap: 'AP Votes',
	march: 'March'
};

// Tab bar (underlined in the team's colour) and the open tab. The tab lives in the URL (?tab=stats)
// so it survives a reload and can be linked; switching only rewrites the URL, no server round trip.
// `march`: the team's March numbers, or null when it is not in the projected field (or this is a past season).
export default function TeamTabs({ initialTab, march }: { initialTab: Tab; march: MarchTeamView | null }) {
	const profile = useTeamProfile();
	const { tone } = useTeamView();
	const tabs = TABS.filter(t => t !== 'march' || marchState(profile, march) !== 'hidden');
	const [tab, setTab] = useState<Tab>(tabs.includes(initialTab) ? initialTab : 'overview');

	// On a phone the bar is wider than the screen: keep the open tab in sight (March is the last one)
	const bar = useRef<HTMLDivElement>(null);
	useEffect(() => {
		const el = bar.current;
		const open = el?.querySelector<HTMLElement>('[aria-selected="true"]');
		if (!el || !open) return;
		const right = open.offsetLeft + open.offsetWidth;
		if (right > el.scrollLeft + el.clientWidth) el.scrollLeft = right - el.clientWidth + 8;
		else if (open.offsetLeft < el.scrollLeft) el.scrollLeft = open.offsetLeft - 8;
	}, [tab]);

	function select(t: Tab) {
		setTab(t);
		const url = new URL(window.location.href);
		if (t === 'overview') url.searchParams.delete('tab');
		else url.searchParams.set('tab', t);
		window.history.replaceState(null, '', url.pathname + url.search);
	}

	return (
		<>
			<div className="sticky top-0 z-30 mt-4 lg:mt-5">
				{/* The bar's shade and bottom line run the full width of the window: on a screen wider than the page column they used to stop at the column's edge */}
				<div aria-hidden className="pointer-events-none absolute inset-y-0 left-1/2 w-screen -translate-x-1/2 border-b border-white/[0.07] bg-[#07080f]/85 backdrop-blur-md" />
				<div
					ref={bar}
					role="tablist"
					className="relative flex gap-0.5 lg:gap-1 overflow-x-auto border-b border-transparent px-2 lg:px-6 text-[13px] lg:text-[13.5px]"
				>
					{tabs.map(t => (
						<button
							key={t}
							role="tab"
							aria-selected={tab === t}
							onClick={() => select(t)}
							className={`shrink-0 px-3 lg:px-3.5 py-2.5 -mb-px border-b-2 cursor-pointer transition-colors ${tab === t ? 'text-white' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
							style={tab === t ? { borderColor: tone } : undefined}
						>
							{LABELS[t]}
						</button>
					))}
				</div>
			</div>
			<div className={tab === 'schedule' ? 'py-4 lg:p-6' : 'p-4 lg:p-6'}>
				{tab === 'overview' && <OverviewTab />}
				{tab === 'stats' && <StatsTab />}
				{tab === 'schedule' && <TeamSchedule />}
				{tab === 'history' && <TeamHistory />}
				{tab === 'ap' && <ApTab />}
				{tab === 'march' && <MarchProfile march={march} />}
			</div>
		</>
	);
}
