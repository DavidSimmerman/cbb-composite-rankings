'use client';

import { CARD, RankMove, Segmented, SMALL_BUTTON } from '@/app/custom-adjustments/components/ui';
import TeamLogo from '@/components/TeamLogo';
import type { RecountPayload } from '@/lib/ap/types';
import { ChevronDown, RotateCcw } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useMemo, useState, useTransition } from 'react';
import { countsVote, countsVoter, recount, type RecountRow, type RecountSettings, voteKey } from './recount';
import { LOW, SeasonSelect, Select, shortDate, spotName } from './shared';
import { VoteStrip } from './strips';

const OUTLIERS = [
	{ key: '0', label: 'None' },
	{ key: '100', label: 'Extreme' },
	{ key: '50', label: 'Far off' },
	{ key: '20', label: 'Any outlier' }
];
const NOTHING: RecountSettings = { outliers: 0, accuracy: 0, voters: {}, votes: {} };
const COLS = 'grid items-center gap-x-3 grid-cols-[28px_30px_minmax(0,1fr)_34px_16px] lg:grid-cols-[34px_40px_190px_44px_minmax(0,1fr)_70px_16px]';

export default function Recount({ data, openTeam }: { data: RecountPayload; openTeam?: string }) {
	const router = useRouter();
	const [pending, start] = useTransition();
	const [settings, setSettings] = useState<RecountSettings>({ ...NOTHING, outliers: 50 });
	const [open, setOpen] = useState<string | null>(openTeam ?? null);
	const [listed, setListed] = useState(false);
	const poll = data.polls.find(p => p.week === data.week)!;

	const rows = useMemo(() => recount(data, settings), [data, settings]);
	const counted = data.voters.filter(v => countsVoter(v, settings)).length;
	const droppedVotes = useMemo(
		() => data.voters.filter(v => countsVoter(v, settings)).reduce((n, v) => n + v.picks.filter(([team, , oneIn]) => !countsVote(v.id, team, oneIn, settings)).length, 0),
		[data, settings]
	);
	const top = rows.filter(r => r.after !== null);
	const next = rows.filter(r => r.after === null && (r.average > 0 || r.before !== null)).slice(0, 8);
	const moved = rows.filter(r => r.before !== r.after).length;
	const changed = settings.outliers || settings.accuracy || Object.keys(settings.voters).length || Object.keys(settings.votes).length;

	function flipVote(voter: string, team: string, now: boolean) {
		setSettings(s => ({ ...s, votes: { ...s.votes, [voteKey(voter, team)]: !now } }));
	}
	function goTo(week: string) {
		// Hand-picked votes belong to one poll
		setSettings(s => ({ ...s, votes: {} }));
		start(() => router.push(`/ap-poll/recount?season=${data.season}&poll=${week}`, { scroll: false }));
	}

	const row = (r: RecountRow) => (
		<div key={r.team} className="border-b border-white/[0.05]">
			<button type="button" onClick={() => setOpen(o => (o === r.team ? null : r.team))} aria-expanded={open === r.team} className={`${COLS} w-full cursor-pointer px-2 py-2.5 text-left text-[13.5px] hover:bg-white/[0.03]`}>
				<span className="text-[15px] font-semibold text-white">{r.after ?? <span className="text-[12px] font-normal text-slate-500">NR</span>}</span>
				<RankMove now={r.before ?? 26} next={r.after ?? 26} />
				<span className="flex min-w-0 items-center gap-2">
					<TeamLogo teamKey={r.team} size={50} className="size-6 shrink-0 object-contain" />
					<span className="truncate text-slate-100">{data.teams[r.team].name}</span>
				</span>
				<span className="text-center text-slate-400">{data.teams[r.team].rank ?? 'NR'}</span>
				<span className="hidden lg:block">
					<VoteStrip counts={r.counts} dropped={r.dropped} />
				</span>
				<span className="hidden text-right text-slate-300 lg:block">{r.average.toFixed(1)}</span>
				<ChevronDown className={`size-4 text-slate-500 transition-transform ${open === r.team ? 'rotate-180' : ''}`} />
			</button>
			{open === r.team && <Votes data={data} team={r.team} row={r} settings={settings} onFlip={flipVote} />}
		</div>
	);

	return (
		<div className="space-y-5">
			<p className="max-w-3xl text-[13px] text-slate-400">Count the poll again without some of the votes. A dropped vote counts for nobody: that team is averaged over the votes that are left.</p>
			<div className={`${CARD} grid gap-x-8 gap-y-5 p-4 lg:grid-cols-[auto_auto_minmax(0,1fr)]`}>
				<div>
					<div className="mb-2 text-[12px] text-slate-400">Poll</div>
					<div className={`flex gap-2 ${pending ? 'opacity-50' : ''}`}>
						<SeasonSelect season={data.season} seasons={data.seasons} />
						<Select label="Poll" value={data.week} onChange={goTo} options={data.polls.map(p => ({ key: p.week, label: `${p.label}, ${shortDate(p.date)}` })).reverse()} />
					</div>
				</div>
				<div className="min-w-0">
					<div className="mb-2 text-[12px] text-slate-400">Drop outlier votes</div>
					<Segmented value={String(settings.outliers)} onChange={k => setSettings(s => ({ ...s, outliers: Number(k) }))} options={OUTLIERS} />
					<div className="mt-1.5 text-[11.5px] text-slate-500">{settings.outliers ? `Votes so far out only 1 pick in ${settings.outliers} is` : 'Every vote counts'}</div>
				</div>
				<label className="block min-w-0">
					<span className="mb-2 flex justify-between text-[12px] text-slate-400">
						Lowest voter accuracy allowed
						<b className="font-semibold text-white">{settings.accuracy || 'Any'}</b>
					</span>
					<input
						type="range"
						min={0}
						max={95}
						step={5}
						value={settings.accuracy}
						onChange={e => setSettings(s => ({ ...s, accuracy: Number(e.target.value) }))}
						className="h-[38px] w-full cursor-pointer accent-violet-400"
					/>
				</label>
			</div>

			<div className="flex flex-wrap items-center gap-x-5 gap-y-2 text-[13px] text-slate-300">
				<span>
					<b className="font-semibold text-white">{moved}</b> {moved === 1 ? 'team moves' : 'teams move'}
				</span>
				<span>
					<b className="font-semibold text-white">{counted}</b> of {data.voters.length} voters counted
				</span>
				<span>
					<b className="font-semibold text-white">{droppedVotes}</b> of their votes dropped
				</span>
				<button type="button" onClick={() => setListed(l => !l)} aria-expanded={listed} className={SMALL_BUTTON}>
					Choose voters
					<ChevronDown className={`size-3.5 transition-transform ${listed ? 'rotate-180' : ''}`} />
				</button>
				{changed ? (
					<button type="button" onClick={() => setSettings(NOTHING)} className={SMALL_BUTTON}>
						<RotateCcw className="size-3" />
						Count every vote
					</button>
				) : null}
			</div>

			{listed && (
				<div className={`${CARD} p-4`}>
					<p className="mb-3 text-[12.5px] text-slate-400">Pick a voter to leave them out or bring them back. The number is their accuracy score for the season.</p>
					<div className="flex flex-wrap gap-2">
						{data.voters.map(v => {
							const on = countsVoter(v, settings);
							return <Chip key={v.id} on={on} label={v.name} note={v.score?.toFixed(0)} onClick={() => setSettings(s => ({ ...s, voters: { ...s.voters, [v.id]: !on } }))} />;
						})}
					</div>
				</div>
			)}

			<div>
				<div className={`${COLS} border-b border-white/10 px-2 pb-2 text-[11.5px] text-slate-500`}>
					<span>New</span>
					<span />
					<span>Team</span>
					<span className="text-center">AP</span>
					<span className="hidden justify-between lg:flex">
						<span>1st</span>
						<span>
							Votes by spot, dropped ones <span style={{ color: LOW }}>ringed</span>
						</span>
						<span>Left off</span>
					</span>
					<span className="hidden text-right lg:block">Avg points</span>
					<span />
				</div>
				{top.map(row)}
				{next.length > 0 && <div className="px-2 pb-2 pt-6 text-[12.5px] text-slate-400">Next in line</div>}
				{next.map(row)}
			</div>
			<p className="text-[12px] text-slate-500">
				Arrows compare with the poll as cast on {shortDate(poll.date)}. Points: 25 for 1st down to 1 for 25th, 0 for left off.
			</p>
		</div>
	);
}

function Chip({ on, label, note, onClick }: { on: boolean; label: string; note?: string; onClick: () => void }) {
	return (
		<button
			type="button"
			aria-pressed={on}
			onClick={onClick}
			className={`inline-flex cursor-pointer items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12.5px] transition-colors ${on ? 'border-white/10 bg-white/[0.05] text-slate-200 hover:bg-white/10' : 'border-dashed text-slate-500 line-through hover:text-slate-300'}`}
			style={on ? undefined : { borderColor: `${LOW}99` }}
		>
			{label}
			{note && <span className="text-[11.5px] text-slate-500">{note}</span>}
		</button>
	);
}

/** Who voted for the team where; picking a voter drops or restores that one vote. */
function Votes({ data, team, row, settings, onFlip }: { data: RecountPayload; team: string; row: RecountRow; settings: RecountSettings; onFlip: (voter: string, team: string, now: boolean) => void }) {
	const at = new Map<number, { id: string; name: string; on: boolean; voterOut: boolean; score: number | null }[]>();
	for (const v of data.voters) {
		const [, pos, oneIn] = v.picks.find(([t]) => t === team) ?? [team, 26, 1];
		const voterOut = !countsVoter(v, settings);
		const vote = { id: v.id, name: v.name, on: !voterOut && countsVote(v.id, team, oneIn, settings), voterOut, score: v.score };
		at.set(pos, [...(at.get(pos) ?? []), vote]);
	}
	return (
		<div className="space-y-3 px-2 pb-5 pt-2">
			<div className="lg:hidden">
				<VoteStrip counts={row.counts} dropped={row.dropped} />
				<div className="mt-1 flex justify-between text-[11px] text-slate-500">
					<span>1st</span>
					<span>Left off</span>
				</div>
			</div>
			<p className="text-[12.5px] text-slate-400">
				Pick a vote to drop it or bring it back.{' '}
				<Link href={`/${team}?tab=ap`} className="text-violet-300 hover:text-violet-200">
					All {data.teams[team].name} votes
				</Link>
			</p>
			{[...at]
				.sort(([a], [b]) => a - b)
				.map(([pos, votes]) => (
					<div key={pos} className="grid grid-cols-[72px_minmax(0,1fr)] gap-3">
						<span className="pt-1.5 text-[13px] text-slate-300">{pos > 25 ? 'Left off' : spotName(pos)}</span>
						<div className="flex flex-wrap gap-1.5">
							{votes.map(v =>
								v.voterOut ? (
									<span key={v.id} title="This voter is left out" className="inline-flex items-center rounded-lg border border-dashed border-white/10 px-2.5 py-1.5 text-[12.5px] text-slate-600 line-through">
										{v.name}
									</span>
								) : (
									<Chip key={v.id} on={v.on} label={v.name} note={v.score?.toFixed(0)} onClick={() => onFlip(v.id, team, v.on)} />
								)
							)}
						</div>
					</div>
				))}
		</div>
	);
}
