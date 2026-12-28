'use client';

import TeamLogo from '@/components/TeamLogo';
import { HIGH, LOW, seasonName, spotName, spots } from './shared';

const GREY = '#64748b';

/** Gives each item (sorted by x) the lowest row where it doesn't touch its neighbour. */
function stack<T extends { x: number }>(items: T[], step: number): { rows: number; placed: (T & { row: number })[] } {
	const last: number[] = [];
	const placed = [...items]
		.sort((a, b) => a.x - b.x)
		.map(t => {
			let row = last.findIndex(x => t.x - x >= step);
			if (row < 0) row = last.push(-Infinity) - 1;
			last[row] = t.x;
			return { ...t, row };
		});
	return { rows: last.length, placed };
}

const place = (gap: number, edge: number) => 50 + (Math.max(-edge, Math.min(edge, gap)) / edge) * 47;
const against = (gap: number) => (Math.abs(gap) < 0.05 ? 'same as other voters' : `${spots(gap)} ${gap > 0 ? 'higher' : 'lower'} than other voters`);

/** Teams on one line: right of the middle = ranked higher than other voters do. Logos, or dots when there are many. */
export function TeamStrip({ teams, names, logos, edge = 8, maxRows = logos ? 6 : 5 }: { teams: { team: string; season: number; gap: number }[]; names: Record<string, string>; logos?: boolean; edge?: number; maxRows?: number }) {
	const { rows, placed } = stack(teams.map(t => ({ ...t, x: place(t.gap, edge) })), logos ? 7 : 2.6);
	const size = logos ? 20 : 8;
	const shown = Math.min(rows, maxRows);
	return (
		<span className="relative block w-full" style={{ height: shown * (size + 2) + 4 }}>
			<i className="absolute inset-y-0 left-1/2 w-px bg-white/25" />
			<i className="absolute bottom-0 inset-x-0 h-px bg-white/10" />
			{placed.map(t => (
				<span
					key={`${t.team}-${t.season}`}
					title={`${names[t.team] ?? t.team} (${seasonName(t.season)}): ${against(t.gap)}`}
					className="absolute -translate-x-1/2"
					style={{ left: `${t.x}%`, bottom: 3 + (t.row % shown) * (size + 2) }}
				>
					{logos ? <TeamLogo teamKey={t.team} size={40} className="size-5 object-contain" /> : <i className="block size-2 rounded-full" style={{ background: Math.abs(t.gap) < 0.5 ? GREY : t.gap > 0 ? HIGH : LOW }} />}
				</span>
			))}
		</span>
	);
}

/** One voter on one team: a dot per ballot, or per season. Coloured dots are far from the other voters. */
export function GapStrip({ dots }: { dots: { season: number; label: string; gap: number; far: boolean }[] }) {
	const { rows, placed } = stack(dots.map((d, i) => ({ ...d, i, x: place(d.gap, 15) })), 2.4);
	return (
		<span className="relative block w-full" style={{ height: Math.max(2, rows) * 11 + 4 }}>
			<i className="absolute inset-y-0 left-1/2 w-px bg-white/25" />
			<i className="absolute bottom-0 inset-x-0 h-px bg-white/10" />
			{placed.map(d => (
				<i
					key={d.i}
					title={`${seasonName(d.season)}, ${d.label}: ${against(d.gap)}`}
					className="absolute size-[9px] -translate-x-1/2 rounded-full"
					style={{ left: `${d.x}%`, bottom: 3 + d.row * 11, background: d.far ? (d.gap > 0 ? HIGH : LOW) : GREY }}
				/>
			))}
		</span>
	);
}

export function StripScale({ edge }: { edge?: number }) {
	return (
		<span className="flex justify-between text-[11px] text-slate-500">
			<span>{edge ? `${edge}+ spots lower` : 'Ranks them lower'}</span>
			<span>Same as others</span>
			<span>{edge ? `${edge}+ higher` : 'Ranks them higher'}</span>
		</span>
	);
}

/** Every voter's score as a grey dot on 0-100, with this one picked out. */
export function StandingStrip({ all, mine }: { all: number[]; mine: number }) {
	return (
		<span className="block">
			<span className="relative block h-5">
				<i className="absolute inset-x-0 top-1/2 h-px bg-white/10" />
				{all.map((s, i) => (
					<i key={i} className="absolute top-1/2 size-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-slate-400/30" style={{ left: `${s}%` }} />
				))}
				<i className="absolute top-1/2 size-3 -translate-x-1/2 -translate-y-1/2 rounded-full border-2 border-[#0a0b13] bg-violet-300" style={{ left: `${mine}%` }} />
			</span>
			<span className="flex justify-between text-[10.5px] text-slate-500">
				<span>0</span>
				<span>Every voter</span>
				<span>100</span>
			</span>
		</span>
	);
}

/** One dot per poll on 0-100; the latest is the bright one. */
export function PollDots({ values, labels }: { values: (number | null)[]; labels: string[] }) {
	const latest = values.findLastIndex(v => v !== null);
	return (
		<span className="relative block h-5 w-full">
			<i className="absolute inset-x-0 top-1/2 h-px bg-white/10" />
			{values.map((v, i) =>
				v === null ? null : (
					<i
						key={i}
						title={`${labels[i]}: ${v.toFixed(1)}`}
						className={`absolute top-1/2 -translate-x-1/2 -translate-y-1/2 rounded-full ${i === latest ? 'z-10 size-2.5 bg-violet-300' : 'size-2 bg-violet-400/45'}`}
						style={{ left: `${v}%` }}
					/>
				)
			)}
		</span>
	);
}

/** Scores over time with their values, on a labelled 0-100 scale. The dash is the typical voter. */
export function ScoreChart({ points }: { points: { label: string; score: number | null; typical: number }[] }) {
	// Room for about one label per 40 px of phone
	const every = Math.ceil(points.length / 9);
	return (
		<div className="flex gap-2">
			<div className="relative h-36 w-6 shrink-0 text-right text-[10.5px] text-slate-500">
				{[100, 50, 0].map(v => (
					<span key={v} className="absolute right-0 translate-y-1/2" style={{ bottom: `${v}%` }}>
						{v}
					</span>
				))}
			</div>
			<div className="min-w-0 flex-1">
				<div className="relative flex h-36">
					{[0, 50, 100].map(v => (
						<i key={v} className="absolute inset-x-0 h-px bg-white/[0.08]" style={{ bottom: `${v}%` }} />
					))}
					{points.map((p, i) => (
						<div key={i} className="relative min-w-0 max-w-24 flex-1" title={`${p.label}: ${p.score === null ? 'no ballot' : p.score.toFixed(1)}, typical voter ${p.typical.toFixed(1)}`}>
							<i className="absolute left-1/2 h-0.5 w-4 max-w-full -translate-x-1/2 bg-slate-400/60" style={{ bottom: `${p.typical}%` }} />
							{p.score !== null && (
								<>
									<i className="absolute left-1/2 size-2.5 -translate-x-1/2 translate-y-1/2 rounded-full bg-violet-300" style={{ bottom: `${p.score}%` }} />
									<span
										className={`absolute left-1/2 -translate-x-1/2 text-[11px] text-white ${(points.length - 1 - i) % every ? 'hidden lg:block' : ''}`}
										style={p.score > 14 && p.score < p.typical ? { top: `calc(${100 - p.score}% + 8px)` } : { bottom: `calc(${p.score}% + 8px)` }}
									>
										{Math.round(p.score)}
									</span>
								</>
							)}
						</div>
					))}
				</div>
				<div className="mt-2 flex text-[10.5px] text-slate-500">
					{points.map((p, i) => (
						<span key={i} className={`flex min-w-0 max-w-24 flex-1 justify-center whitespace-nowrap ${(points.length - 1 - i) % every ? 'invisible' : ''}`}>
							{p.label}
						</span>
					))}
				</div>
			</div>
		</div>
	);
}

/** Votes at 1st ... 25th and left off, darker = more. Dropped votes are ringed. */
export function VoteStrip({ counts, dropped, mark }: { counts: number[]; dropped?: number[]; mark?: number | null }) {
	const most = Math.max(...counts, 1);
	return (
		<span className="flex h-6 w-full gap-px">
			{counts.map((n, i) => {
				const out = dropped?.[i] ?? 0;
				return (
					<span
						key={i}
						title={`${spotName(i + 1)}: ${n} ${n === 1 ? 'vote' : 'votes'}${out ? `, ${out} dropped` : ''}`}
						className={`relative flex min-w-0 flex-1 items-center justify-center rounded-[3px] ${i === 25 ? 'ml-1' : ''}`}
						style={{
							background: n ? `rgba(167,139,250,${0.2 + 0.8 * (n / most)})` : 'rgba(255,255,255,0.03)',
							boxShadow: out ? `inset 0 0 0 1.5px ${LOW}` : undefined
						}}
					>
						{mark === i + 1 && <i className="absolute -bottom-1 h-0.5 w-full rounded-full bg-white/80" />}
					</span>
				);
			})}
		</span>
	);
}
