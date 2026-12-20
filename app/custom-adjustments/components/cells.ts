// Reads one number out of a What-If result for a model / stat / team, and formats it the way the
// rankings table does.
import { lowerIsBetter, type Model, type Stat } from '@/app/components/models';
import type { WhatIfResult } from '@/lib/whatif/whatif';

export type Side = 'now' | 'whatIf';

export function cellRank(result: WhatIfResult, m: Model, s: Stat, side: Side, i: number): number | null {
	if (m === 'comp') {
		const c = result.composite[side];
		return (s === 'r' ? c.rank : s === 'o' ? c.offRank : c.defRank)[i];
	}
	const t = result.models[m]?.[side];
	const ranks = t ? (s === 'r' ? t.rank : s === 'o' ? t.offRank : t.defRank) : null;
	return ranks ? ranks[i] : null;
}

export function cellValue(result: WhatIfResult, m: Model, s: Stat, side: Side, i: number): number | null {
	let v: number | undefined;
	if (m === 'comp') {
		const c = result.composite[side];
		v = s === 'r' ? c.score[i] : s === 'o' ? c.per70Off?.[i] : c.per70Def?.[i];
	} else if (m !== 'net') {
		// NET publishes a rank only
		const t = result.models[m]?.[side];
		v = s === 'r' ? t?.rating[i] : s === 'o' ? t?.off?.[i] : t?.def?.[i];
	}
	return v != null && Number.isFinite(v) ? v : null;
}

export function decimalsFor(m: Model, s: Stat): number {
	if (m === 'bt' && s === 'r') return 4;
	return m === 'kp' ? 2 : 1;
}

export function formatCell(m: Model, s: Stat, v: number | null): string {
	return v == null ? '—' : v.toFixed(decimalsFor(m, s));
}

/** Signed change at the cell's precision; '' when it rounds to nothing. `good`: the change helps the team. */
export function formatChange(m: Model, s: Stat, now: number | null, next: number | null): { text: string; good: boolean } | null {
	if (now == null || next == null) return null;
	const d = decimalsFor(m, s);
	const diff = Number(next.toFixed(d)) - Number(now.toFixed(d));
	if (Math.abs(diff) < 0.5 / 10 ** d) return null;
	return { text: `${diff > 0 ? '+' : '−'}${Math.abs(diff).toFixed(d)}`, good: lowerIsBetter(m, s) ? diff < 0 : diff > 0 };
}

export function shortDate(iso: string): string {
	return new Date(`${iso}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
}

export function addDays(iso: string, days: number): string {
	return new Date(Date.parse(`${iso}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}
