'use client';

import { CARD, Toggle } from '@/app/custom-adjustments/components/ui';
import type { ConferencePayload } from '@/lib/ap/types';
import Link from 'next/link';
import { useState } from 'react';
import { CONFERENCE_NAMES, leanSentence, SeasonSelect, VerdictTag } from './shared';
import { StripScale, TeamStrip } from './strips';

type Voters = ConferencePayload['voters'];

export default function ConferenceLeans({ data }: { data: ConferencePayload }) {
	const [current, setCurrent] = useState(true);
	const [all, setAll] = useState(false);
	const allTime = data.season === null;
	const conf = CONFERENCE_NAMES[data.conference];
	const voters = allTime && current ? data.voters.filter(v => v.current) : data.voters;
	const fans = voters.filter(v => v.lean.verdict === 'favors' || v.lean.verdict === 'leans for');
	const against = voters.filter(v => v.lean.verdict === 'against' || v.lean.verdict === 'leans against').reverse();
	const even = voters.filter(v => v.lean.verdict === 'even');

	const list = (rows: Voters) => (
		<>
			{rows.map(v => (
				<Link
					key={v.id}
					href={`/ap-poll/voters/${v.id}${data.season !== null ? `?season=${data.season}` : ''}`}
					prefetch={false}
					className="grid gap-x-6 gap-y-2 border-b border-white/[0.06] py-3 hover:bg-white/[0.02] lg:grid-cols-[280px_minmax(0,1fr)] lg:items-center"
				>
					<span className="min-w-0">
						<span className="flex items-center gap-2.5">
							<span className="truncate text-[14px] text-white">{v.name}</span>
							<VerdictTag verdict={v.lean.verdict} score={v.lean.score} />
						</span>
						<span className="block truncate text-[12px] text-slate-500">{v.outlet}</span>
						<span className="block text-[12px] text-slate-400">{leanSentence(v.lean, allTime ? 'team seasons' : 'teams')}</span>
					</span>
					<TeamStrip teams={v.lean.teams} names={data.names} logos={!allTime} />
				</Link>
			))}
			<div className="grid gap-x-6 py-2 lg:grid-cols-[280px_minmax(0,1fr)]">
				<span className="hidden lg:block" />
				<StripScale />
			</div>
		</>
	);

	const section = (title: string, rows: Voters, none: string) => (
		<section>
			<h2 className="mb-2 text-[17px] font-medium text-white">
				{title} <span className="ml-1 text-[14px] font-normal text-slate-500">{rows.length}</span>
			</h2>
			<div className={`${CARD} px-4`}>{rows.length ? list(rows) : <p className="py-5 text-[13px] text-slate-500">{none}</p>}</div>
		</section>
	);

	return (
		<div className="space-y-5">
			<div className="flex flex-wrap items-center gap-2">
				<nav aria-label="Conference" className="flex max-w-full overflow-x-auto rounded-xl border border-white/10 bg-white/[0.03] p-1 text-[12.5px]">
					{data.conferences.map(c => (
						<Link
							key={c}
							href={`/ap-poll/conferences?conf=${c}${data.season === data.seasons[0] ? '' : `&season=${data.season ?? 'all'}`}`}
							scroll={false}
							prefetch={false}
							aria-current={c === data.conference ? 'true' : undefined}
							className={`whitespace-nowrap rounded-lg px-3 py-1.5 ${c === data.conference ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'}`}
						>
							{CONFERENCE_NAMES[c]}
						</Link>
					))}
				</nav>
				<SeasonSelect season={data.season} seasons={data.seasons} all params={{ conf: data.conference }} />
				{allTime && <Toggle label="Current voters only" checked={current} onChange={setCurrent} />}
			</div>
			<p className="max-w-3xl text-[13px] text-slate-400">
				Each {allTime ? 'dot is one team in one season' : 'logo is one team'}, placed by how far the voter ranks it from the other voters. To count as a lean, at least half of the {conf} teams have to sit on the same side, twice as many as on
				the other, and no single team counts for more than 3 spots. The number is how rare a lean that strong is, 0 to 100: 33 is 1 in 10, 67 is 1 in 100.
			</p>
			{section(`Rank the ${conf} higher`, fans, `Nobody ranks the ${conf} higher across the board.`)}
			{section(`Rank the ${conf} lower`, against, `Nobody ranks the ${conf} lower across the board.`)}
			{even.length > 0 && (
				<div>
					<button type="button" onClick={() => setAll(a => !a)} className="text-[13px] text-violet-300 cursor-pointer hover:text-violet-200">
						{all ? 'Hide' : 'Show'} the {even.length} voters with no clear lean
					</button>
					{all && <div className={`${CARD} mt-3 px-4`}>{list(even)}</div>}
				</div>
			)}
		</div>
	);
}
