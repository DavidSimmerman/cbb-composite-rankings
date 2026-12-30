'use client';

// Small pieces shared by the /march tabs and a team's March tab
import { BAD, GOOD, PURPLE, scoreTone, scoreWord, sgn } from '@/lib/march/format';
import { Check, ChevronDown, X } from 'lucide-react';
import type { ReactNode } from 'react';

/** Cards here are solid, not see-through: the pinned team column of a wide table has to match its card exactly. */
export const CARD = 'rounded-xl border border-white/10 bg-[#0c0d14]';
export const PINNED = 'sticky left-0 z-10 bg-[#0c0d14]';
export const MICRO = 'text-[11.5px] font-medium uppercase tracking-[0.08em] text-slate-400';
export const RULE = 'border-t border-white/[0.06]';
/** A thin light edge, so a dark logo (LSU, TCU) still shows on the dark page */
export const LOGO = 'shrink-0 object-contain [filter:drop-shadow(0_0_1px_rgba(255,255,255,.75))_drop-shadow(0_0_1px_rgba(255,255,255,.45))]';

/** March Score, 0-100: green above 60, grey in the middle, red below 40 */
export function ScoreBadge({ v, seed, big }: { v: number; seed: number; big?: boolean }) {
	return (
		<span
			className={`inline-grid place-items-center rounded-lg font-semibold text-white ${big ? 'h-11 min-w-14 px-2 text-[24px]' : 'h-7 min-w-10 px-1.5 text-[14px]'}`}
			style={scoreTone(v)}
			title={`March Score ${v}: ${scoreWord(v, seed)}`}
		>
			{v}
		</span>
	);
}

/** Points a game. The sign says which way; the colour repeats it, stronger for bigger numbers. */
export function Delta({ v, title }: { v: number; title?: string }) {
	const c = v > 0 ? GOOD : v < 0 ? BAD : '#64748b';
	const mix = Math.round(10 + Math.min(1, Math.abs(v) / 1.5) * 34);
	return (
		<span
			className="inline-flex h-7 min-w-[52px] items-center justify-center rounded-lg px-2 text-[13.5px] font-medium text-white"
			style={{ background: `color-mix(in srgb, ${c} ${mix}%, transparent)` }}
			title={title}
		>
			{sgn(v)}
		</span>
	);
}

/** One box a season, oldest on the left: filled = yes, outlined = no */
export function Boxes({ yrs, yes, no }: { yrs: [number, boolean][]; yes: string; no: string }) {
	return (
		<div className="flex gap-[3px]">
			{yrs.map(([y, ok]) => (
				<i key={y} className={`block h-5 flex-1 rounded-[4px] ${ok ? '' : 'border border-slate-500/80'}`} style={ok ? { background: PURPLE } : undefined} title={`${y}: ${ok ? yes : no}`} />
			))}
		</div>
	);
}

/** A tick or a cross */
export function Mark({ ok, size = 15 }: { ok: boolean; size?: number }) {
	return ok ? <Check size={size} color={GOOD} strokeWidth={3} className="shrink-0" /> : <X size={size} color={BAD} strokeWidth={2.5} className="shrink-0" />;
}

/** The explanation under a tab, closed until asked for */
export function Help({ title = 'How to read this', children }: { title?: string; children: ReactNode }) {
	return (
		<details className="group rounded-xl border border-white/10 bg-white/[0.02] px-4 py-3">
			<summary className="flex cursor-pointer list-none items-center justify-between text-[13.5px] text-slate-200 [&::-webkit-details-marker]:hidden">
				{title}
				<ChevronDown size={16} className="text-slate-400 transition group-open:rotate-180" />
			</summary>
			<div className="mt-3 space-y-2 text-[13.5px] leading-relaxed text-slate-300">{children}</div>
		</details>
	);
}

/** Card heading with its one-line note */
export function CardHead({ title, note }: { title: string; note?: ReactNode }) {
	return (
		<>
			<h3 className="text-[15px] font-semibold text-white">{title}</h3>
			{note && <p className="text-[12.5px] text-slate-400">{note}</p>}
		</>
	);
}
