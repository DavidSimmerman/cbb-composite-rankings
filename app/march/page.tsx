import type { Metadata } from 'next';
import Header from '@/components/Header';
import { getMarchData, marchGettingReady } from '@/lib/march/data';
import { listData } from '@/lib/march/format';
import { getCurrentSeason, seasonLabel } from '@/lib/season';
import MarchClient from './components/MarchClient';
import { MARCH_TABS, type MarchTab } from './components/tabs';

export const dynamic = 'force-dynamic';

export const metadata: Metadata = {
	title: 'March Madness Odds — Every Team’s Tournament Chances, Champion Score and What Matters in March',
	description:
		'How far each projected NCAA tournament team is likely to go, which teams are stronger or weaker than their seed, a Champion Score for every team, and the four things the rankings miss. Built from KenPom, EvanMiya and BartTorvik combined.',
	openGraph: {
		title: 'March Madness Odds and Champion Score',
		description: 'Tournament chances for every projected team, a champion checklist, and what actually matters in March.'
	}
};

const shortDate = (date: string) => new Date(`${date.slice(0, 10)}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });

export default async function MarchPage({ searchParams }: { searchParams: Promise<{ tab?: string }> }) {
	const { tab } = await searchParams;
	const data = await getMarchData();
	const initialTab: MarchTab = MARCH_TABS.includes(tab as MarchTab) ? (tab as MarchTab) : 'teams';
	// "2026-27 · projected seeds: the average of 47 bracket forecasts (Bracket Matrix), Dec 26"
	const kicker = data
		? `${seasonLabel(data.season ?? getCurrentSeason())} · projected seeds: the average of ${data.seedSources ? `${data.seedSources} bracket forecasts` : 'the bracket forecasts'} (Bracket Matrix)${data.seedsAsOf ? `, ${shortDate(data.seedsAsOf)}` : ''}`
		: '';

	return (
		<div className="relative h-dvh flex flex-col overflow-hidden bg-[#07080f] text-slate-300 font-grotesk">
			<div className="pointer-events-none absolute -top-48 left-1/3 w-[700px] h-[300px] rounded-full bg-violet-500/[0.07] blur-[120px]" />
			<Header />
			<main className="relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
				<div className="mx-auto w-full max-w-[1240px] px-4 lg:px-6 py-4 lg:py-6 tabular-nums">
					{data && data.teams.length > 0 ? (
						<MarchClient data={listData(data)} initialTab={initialTab} kicker={kicker} />
					) : (
						<div className="py-16 text-center">
							<h1 className="text-[22px] font-semibold text-white">Tournament odds</h1>
							<p className="mt-1 text-[14px] text-slate-400">
								{marchGettingReady()
									? 'Reading in this season\u2019s box scores. Check back in about ten minutes.'
									: 'Nothing to show yet. This opens once there are enough projected brackets for seeds to mean something.'}
							</p>
						</div>
					)}
				</div>
			</main>
		</div>
	);
}
