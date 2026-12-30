'use client';

import type { MarchListData } from '@/lib/march/format';
import { useRef, useState } from 'react';
import ChampionTab from './ChampionTab';
import { MARCH_TABS, type MarchTab } from './tabs';
import TeamsTab from './TeamsTab';
import TrendsTab from './TrendsTab';

// Tab name, page heading and the line under it
const TABS: Record<MarchTab, [string, string, string]> = {
	teams: ['Teams', 'Tournament odds', 'How far each team is likely to go.'],
	champion: ['Champion', 'Picking a champion', "Champion Score, 0 to 100: built from a team's chance to win it all and a six-item checklist nearly every past champion passed."],
	trends: ['Trends', 'What matters in March', 'Four things the rankings miss, and eleven that turn out not to matter.']
};

// The three /march tabs. The tab lives in the URL (?tab=champion) so it survives a reload and can be
// linked; switching only rewrites the URL, no server round trip.
export default function MarchClient({ data, initialTab, kicker }: { data: MarchListData; initialTab: MarchTab; kicker: string }) {
	const [tab, setTab] = useState<MarchTab>(initialTab);
	const top = useRef<HTMLDivElement>(null);

	function select(t: MarchTab) {
		setTab(t);
		const url = new URL(window.location.href);
		if (t === 'teams') url.searchParams.delete('tab');
		else url.searchParams.set('tab', t);
		window.history.replaceState(null, '', url.pathname + url.search);
		// A tab opened from a link far down the page should start at its top
		top.current?.closest('main')?.scrollTo({ top: 0 });
	}

	return (
		<div ref={top} className="space-y-5 lg:space-y-6">
			<div>
				<div className="text-[10.5px] font-medium uppercase tracking-[0.09em] text-violet-300">{kicker}</div>
				<h1 className="mt-1 text-[26px] font-semibold leading-tight text-white lg:text-[32px]">{TABS[tab][1]}</h1>
				<p className="text-[14px] text-slate-400">{TABS[tab][2]}</p>
				<div role="tablist" className="mt-4 flex gap-7 border-b border-white/[0.08]">
					{MARCH_TABS.map(t => (
						<button
							key={t}
							role="tab"
							aria-selected={tab === t}
							onClick={() => select(t)}
							className={`-mb-px cursor-pointer border-b-2 pb-2.5 text-[15px] transition-colors ${tab === t ? 'border-violet-400 font-medium text-white' : 'border-transparent text-slate-400 hover:text-slate-200'}`}
						>
							{TABS[t][0]}
						</button>
					))}
				</div>
			</div>
			{tab === 'teams' && <TeamsTab data={data} onTrends={() => select('trends')} />}
			{tab === 'champion' && <ChampionTab data={data} />}
			{tab === 'trends' && <TrendsTab data={data} />}
		</div>
	);
}
