'use client';

import { chipStyle, hasStat, type Model, MODELS, modelInfo, type Stat, statInfo, STATS } from '@/app/components/models';
import TeamLogo from '@/components/TeamLogo';
import type { WhatIfData, WhatIfResult } from '@/lib/whatif/whatif';
import { ArrowDown } from 'lucide-react';
import { useMemo, useState } from 'react';
import { cellRank, cellValue, formatCell, formatChange } from './cells';
import { RankMove, Segmented, Toggle } from './ui';

// Solid surface behind sticky cells (same as the rankings table)
const SURFACE = '#0c0d14';
const solidTint = (color: string, alpha: string) => ({ background: `linear-gradient(${color}${alpha}, ${color}${alpha}), ${SURFACE}` });

interface Props {
	data: WhatIfData;
	result: WhatIfResult;
	/** Nothing in the scenario differs from the real season */
	unchanged: boolean;
	/** Teams with an edited, removed or added game */
	touched: Set<number>;
	team: number;
	onPick: (index: number) => void;
	records: { now: string[]; whatIf: string[] };
	gamesTotal: number;
	/** Games counted that were never really played: added ones and results set for games to come */
	ownGames: number;
	/** Models built by the recreation alone, because the real one has published nothing */
	estimated: Model[];
	/** Start from the published ratings and add the predicted change, or show the recreation alone */
	anchored: boolean;
	setAnchored: (on: boolean) => void;
}

type Order = 'rank' | 'moves';

export default function ResultsTable({ data, result, unchanged, touched, team, onPick, records, gamesTotal, ownGames, estimated, anchored, setAnchored }: Props) {
	const [stat, setStat] = useState<Stat>('r');
	const [sortModel, setSortModel] = useState<Model>('comp');
	const [order, setOrder] = useState<Order>('rank');
	const [movedOnly, setMovedOnly] = useState(false);
	const model = hasStat(sortModel, stat) ? sortModel : 'comp';

	const rows = useMemo(() => {
		const n = data.teams.length;
		const all = Array.from({ length: n }, (_, i) => {
			const now = cellRank(result, model, stat, 'now', i);
			const next = cellRank(result, model, stat, 'whatIf', i);
			const moved = MODELS.some(m => hasStat(m.key, stat) && cellRank(result, m.key, stat, 'now', i) !== cellRank(result, m.key, stat, 'whatIf', i));
			return { i, rank: next ?? n + 1, move: now != null && next != null ? now - next : 0, moved };
		});
		const list = movedOnly ? all.filter(r => r.moved) : all;
		return list.sort((a, b) => (order === 'moves' ? Math.abs(b.move) - Math.abs(a.move) : 0) || a.rank - b.rank);
	}, [data, result, model, stat, order, movedOnly]);

	// The biggest climbs and drops in the model the table is sorted by
	const movers = useMemo(() => {
		const moved = rows.filter(r => r.move !== 0);
		const up = [...moved].filter(r => r.move > 0).sort((a, b) => b.move - a.move || a.rank - b.rank).slice(0, 4);
		const down = [...moved].filter(r => r.move < 0).sort((a, b) => a.move - b.move || a.rank - b.rank).slice(0, 4);
		return { up, down };
	}, [rows]);

	const info = modelInfo(model);
	const th = 'sticky z-20 font-medium border-b border-white/[0.06]';

	return (
		<div className="flex-1 min-h-0 flex flex-col">
			<div className="px-4 lg:px-0 pb-3 flex flex-wrap items-center gap-2 lg:gap-3">
				<Segmented value={stat} onChange={setStat} options={STATS.map(s => ({ key: s.key, label: s.label }))} />
				<Segmented
					value={order}
					onChange={setOrder}
					options={[
						{ key: 'rank', label: 'By rank' },
						{ key: 'moves', label: 'Biggest moves' }
					]}
				/>
				<Toggle label="Moved only" checked={movedOnly} onChange={setMovedOnly} hint="Only teams whose rank changed in at least one model" />
				<div className="lg:ml-auto" title="Published + change: each team starts at its real rating and the recreated models supply only the change your scenario causes. Recreated: every number comes from the recreated models.">
					<Segmented
						value={anchored ? 'published' : 'recreated'}
						onChange={key => setAnchored(key === 'published')}
						options={[
							{ key: 'published', label: 'Published + change' },
							{ key: 'recreated', label: 'Recreated' }
						]}
					/>
				</div>
			</div>

			{(movers.up.length > 0 || movers.down.length > 0) && (
				<div className="px-4 lg:px-0 pb-3 flex gap-2 overflow-x-auto text-[12px] whitespace-nowrap">
					{[...movers.up, ...movers.down].map(r => (
						<button
							key={r.i}
							type="button"
							onClick={() => onPick(r.i)}
							className="shrink-0 flex items-center gap-1.5 rounded-lg border border-white/10 bg-white/[0.03] pl-2 pr-2.5 py-1.5 cursor-pointer hover:bg-white/[0.07]"
						>
							<TeamLogo teamKey={data.teams[r.i].key} size={40} className="size-4 object-contain" />
							<span className="text-slate-200">{data.teams[r.i].name}</span>
							<span className="text-slate-500 tabular-nums">#{r.rank}</span>
							<RankMove now={r.rank + r.move} next={r.rank} />
						</button>
					))}
				</div>
			)}

			<div className="relative flex-1 min-h-0 flex flex-col lg:rounded-xl border-y lg:border border-white/10 bg-white/[0.02] overflow-hidden">
				<div className="flex-1 min-h-0 overflow-auto overscroll-none">
					<table className="w-full text-[12.5px] lg:text-[13px] tabular-nums whitespace-nowrap border-separate border-spacing-0">
						<thead>
							<tr className="text-[10.5px] lg:text-[11px]">
								<th rowSpan={2} className={`${th} top-0 left-0 z-30 text-left pl-3 lg:pl-4 pr-3 text-[10px] lg:text-[11px] uppercase tracking-wider text-slate-500 shadow-[1px_0_0_rgba(255,255,255,0.06)]`} style={{ background: SURFACE }}>
									<div className="flex items-center gap-2 lg:gap-2.5">
										<span className="w-6 lg:w-8 shrink-0">#</span>
										Team
									</div>
								</th>
								<th rowSpan={2} className={`${th} top-0 px-2.5 text-center text-[10px] lg:text-[11px] uppercase tracking-wider text-slate-500`} style={{ background: SURFACE }}>
									W-L
								</th>
								{MODELS.map(m => {
									const sortable = hasStat(m.key, stat);
									return (
										<th key={m.key} colSpan={m.key === 'net' ? 1 : 2} className={`${th} top-0 h-8 px-2.5 text-center border-l border-b-0`} style={{ ...solidTint(m.color, '14'), color: m.color }}>
											<button
												type="button"
												disabled={!sortable}
												onClick={() => setSortModel(m.key)}
												title={sortable ? `Sort by ${m.label}` : undefined}
												className={`inline-flex items-center gap-1 cursor-pointer disabled:cursor-default ${model === m.key ? 'font-semibold' : 'font-medium opacity-75 hover:opacity-100'}`}
											>
												{m.label}
												{estimated.includes(m.key) && <span className="rounded bg-white/10 px-1 text-[9px] uppercase tracking-wider text-slate-300">est.</span>}
												{model === m.key && <ArrowDown className="size-[11px]" />}
											</button>
										</th>
									);
								})}
							</tr>
							<tr className="text-[10px] lg:text-[10.5px] uppercase tracking-wider">
								{MODELS.map(m => (
									<SubHeads key={m.key} model={m.key} color={m.color} stat={stat} className={`${th} top-8`} />
								))}
							</tr>
						</thead>
						<tbody>
							{rows.map(r => {
								const t = data.teams[r.i];
								const selected = r.i === team;
								const bg = selected ? '#16152a' : SURFACE;
								return (
									<tr key={t.key} onClick={() => onPick(r.i)} className="group h-[42px] cursor-pointer">
										<td className="sticky left-0 z-10 pl-3 lg:pl-4 pr-3 border-b border-white/[0.05] shadow-[1px_0_0_rgba(255,255,255,0.06)] group-hover:brightness-125" style={{ background: bg }}>
											<div className="flex items-center gap-2 lg:gap-2.5">
												<span className="w-6 lg:w-8 shrink-0 text-[12px] lg:text-[14px] font-semibold text-slate-300">{r.rank}</span>
												<TeamLogo teamKey={t.key} size={50} className="size-[18px] lg:size-[22px] shrink-0 object-contain" />
												<span className="text-white font-medium text-[13px] truncate max-w-[118px] lg:max-w-[150px] 2xl:max-w-[190px] group-hover:underline" title={t.name}>{t.name}</span>
												<span className="hidden lg:inline text-[11px] text-slate-500">{t.conf}</span>
												{touched.has(r.i) && <span className="size-1.5 shrink-0 rounded-full bg-violet-400" title="Has a changed game" />}
											</div>
										</td>
										<td className={`px-2.5 text-center border-b border-white/[0.05] ${records.whatIf[r.i] !== records.now[r.i] ? 'text-violet-300' : 'text-slate-400'}`} style={selected ? { background: bg } : undefined}>
											{records.whatIf[r.i]}
										</td>
										{MODELS.map(m => (
											<ModelCells key={m.key} result={result} model={m.key} color={m.color} stat={stat} i={r.i} bg={selected ? bg : undefined} />
										))}
									</tr>
								);
							})}
						</tbody>
					</table>
					{rows.length === 0 && (
						<div className="px-6 py-12 text-center text-[13px] text-slate-500">
							{unchanged ? 'Nothing has moved yet. Change a game or a setting and the teams that move show up here.' : `No team changed rank in ${statInfo(stat).label.toLowerCase()}.`}
						</div>
					)}
				</div>
				<div className="shrink-0 px-3 lg:px-4 py-2 border-t border-white/[0.06] text-[11px] text-slate-500">
					{rows.length} teams · {(result.gamesUsed - ownGames).toLocaleString()}
					{result.gamesUsed - ownGames !== gamesTotal && ` of ${gamesTotal.toLocaleString()}`} games counted
					{ownGames > 0 && ` + ${ownGames} of your own`} · sorted by <span style={{ color: info.color }}>{info.label}</span>{' '}
					{statInfo(stat).label.toLowerCase()}
					{order === 'moves' ? ', biggest moves first' : ''} · arrows: places gained or lost against today
					{anchored ? '' : ' (recreated)'}
				</div>
			</div>
		</div>
	);
}

function SubHeads({ model, color, stat, className }: { model: Model; color: string; stat: Stat; className: string }) {
	const style = { ...solidTint(color, '0d'), color };
	return (
		<>
			<th className={`${className} px-2.5 py-1.5 text-center border-l opacity-90`} style={style}>
				Rank
			</th>
			{model !== 'net' && (
				<th className={`${className} px-2.5 py-1.5 text-center opacity-90`} style={style}>
					{statInfo(stat).short}
				</th>
			)}
		</>
	);
}

function ModelCells({ result, model, color, stat, i, bg }: { result: WhatIfResult; model: Model; color: string; stat: Stat; i: number; bg?: string }) {
	const cell = 'border-b border-white/[0.05]';
	const style = bg ? { background: bg } : undefined;
	if (!hasStat(model, stat)) {
		return (
			<td className={`${cell} border-l border-l-white/[0.04] px-2.5 text-center text-slate-700`} style={style}>
				—
			</td>
		);
	}
	const now = cellRank(result, model, stat, 'now', i);
	const next = cellRank(result, model, stat, 'whatIf', i);
	const value = cellValue(result, model, stat, 'whatIf', i);
	const change = formatChange(model, stat, cellValue(result, model, stat, 'now', i), value);
	return (
		<>
			<td className={`${cell} border-l border-l-white/[0.04] pl-2.5 pr-1`} style={style} title={now != null && next != null && now !== next ? `Today #${now}, adjusted #${next}` : undefined}>
				<div className="flex items-center gap-1.5">
					{next == null ? (
						<span className="min-w-7 text-center text-slate-600">—</span>
					) : (
						<span className="inline-block min-w-7 rounded-md px-1 text-center text-[11px] font-medium" style={chipStyle(color)}>
							{next}
						</span>
					)}
					<RankMove now={now} next={next} className="w-[26px]" />
				</div>
			</td>
			{model !== 'net' && (
				<td className={`${cell} pl-1.5 pr-2.5 text-right`} style={style}>
					<div className="leading-tight text-slate-200">{formatCell(model, stat, value)}</div>
					{change && <div className={`text-[10px] leading-tight ${change.good ? 'text-emerald-400' : 'text-rose-400'}`}>{change.text}</div>}
				</td>
			)}
		</>
	);
}
