'use client';

import type { BiasLevel, ConferenceLean, Verdict } from '@/lib/ap/types';
import { ChevronDown } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useTransition, type ReactNode } from 'react';

// Ranks a team higher than the other voters / lower. Checked for colour blindness on the dark canvas.
export const HIGH = '#5b9cf6';
export const LOW = '#e0813a';

export const CONFERENCE_NAMES: Record<string, string> = { ACC: 'ACC', B10: 'Big Ten', B12: 'Big 12', BE: 'Big East', SEC: 'SEC', P12: 'Pac-12' };

export const seasonName = (s: number) => `20${String(s - 1).padStart(2, '0')}-${String(s).padStart(2, '0')}`;
export const shortDate = (date: string) => new Date(`${date}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
const ordinal = (n: number) => {
	const tens = n % 100;
	return `${n}${tens > 10 && tens < 14 ? 'th' : (['th', 'st', 'nd', 'rd'][n % 10] ?? 'th')}`;
};
export const spotName = (pos: number) => (pos > 25 ? 'Not ranked' : ordinal(pos));
export const spots = (x: number) => `${Math.abs(x).toFixed(1)} ${Math.abs(x).toFixed(1) === '1.0' ? 'spot' : 'spots'}`;

export function Select({ value, onChange, options, label }: { value: string; onChange: (v: string) => void; options: { key: string; label: string }[]; label: string }) {
	return (
		<label className="relative inline-flex items-center">
			<select
				aria-label={label}
				value={value}
				onChange={e => onChange(e.target.value)}
				className="appearance-none h-[38px] max-w-[260px] rounded-xl border border-white/10 bg-[#0d0f18] pl-3 pr-8 text-[12.5px] text-slate-200 cursor-pointer"
			>
				{options.map(o => (
					<option key={o.key} value={o.key}>
						{o.label}
					</option>
				))}
			</select>
			<ChevronDown className="pointer-events-none absolute right-2.5 size-3.5 text-slate-500" />
		</label>
	);
}

/** Season picker that lives in the address, so a view can be shared. */
export function SeasonSelect({ season, seasons, all, params = {} }: { season: number | null; seasons: number[]; all?: boolean; params?: Record<string, string> }) {
	const router = useRouter();
	const pathname = usePathname();
	const [pending, start] = useTransition();
	return (
		<span className={pending ? 'opacity-50' : ''}>
			<Select
				label="Season"
				value={season === null ? 'all' : String(season)}
				onChange={v => start(() => router.push(`${pathname}?${new URLSearchParams({ ...params, season: v })}`, { scroll: false }))}
				options={[...(all ? [{ key: 'all', label: 'All seasons' }] : []), ...seasons.map(s => ({ key: String(s), label: seasonName(s) }))]}
			/>
		</span>
	);
}

const VERDICT: Record<Verdict, string> = { favors: 'Favors', 'leans for': 'Leans for', even: 'No clear lean', 'leans against': 'Leans against', against: 'Against' };

export function VerdictTag({ verdict, score }: { verdict: Verdict; score: number }) {
	const color = verdict === 'even' ? null : verdict === 'favors' || verdict === 'leans for' ? HIGH : LOW;
	const strong = verdict === 'favors' || verdict === 'against';
	return (
		<span
			className={`inline-block whitespace-nowrap rounded-md px-2 py-0.5 text-[12px] ${color ? 'text-white' : 'bg-white/[0.05] text-slate-400'}`}
			style={color ? { background: `${color}${strong ? '8c' : '40'}` } : undefined}
		>
			{VERDICT[verdict]}
			{color && <b className="ml-1.5 font-semibold">{Math.round(score)}</b>}
		</span>
	);
}

/** "Higher on 6 of 8 teams, lower on 1" */
export function leanSentence(l: ConferenceLean, unit = 'teams') {
	const up = l.strength >= 0;
	const [main, other] = up ? [l.higher, l.lower] : [l.lower, l.higher];
	return `${up ? 'Higher' : 'Lower'} on ${main} of ${l.teams.length} ${unit}, ${up ? 'lower' : 'higher'} on ${other}`;
}

const LEVEL: Record<BiasLevel, string> = { none: 'No real bias', sneaky: 'Sneaky', slight: 'Slight', clear: 'Clear', strong: 'Strong', extreme: 'Extreme' };

/** How strong a bias is on the 0-100 scale every team and voter shares. */
export function BiasMeter({ score, up, level }: { score: number; up: boolean; level?: BiasLevel }) {
	const faint = level === 'none' || level === 'sneaky' || score < 17;
	return (
		<span className="block w-32 shrink-0">
			<span className="flex items-baseline justify-between gap-2 text-[12px]">
				<span className={faint ? 'text-slate-400' : 'font-medium text-white'}>{level && LEVEL[level]}</span>
				<span className={`text-[14px] font-semibold ${faint ? 'text-slate-400' : 'text-white'}`}>{Math.round(score)}</span>
			</span>
			<span className="relative mt-1 block h-1.5 overflow-hidden rounded-full bg-white/[0.08]">
				<i className="block h-full rounded-full" style={{ width: `${score}%`, background: up ? HIGH : LOW, opacity: faint ? 0.45 : 1 }} />
			</span>
		</span>
	);
}

function How({ title, line, points }: { title: string; line: string; points: [string, string][] }) {
	return (
		<details className="group rounded-xl border border-white/10 bg-white/[0.02] text-[13px]">
			<summary className="flex cursor-pointer list-none items-center gap-2 px-4 py-3 text-slate-300">
				<span>
					<b className="font-medium text-white">{title}:</b> {line}
				</span>
				<ChevronDown className="ml-auto size-4 shrink-0 text-slate-500 transition-transform group-open:rotate-180" />
			</summary>
			<div className="grid gap-x-8 gap-y-4 border-t border-white/[0.06] px-4 py-4 text-slate-400 lg:grid-cols-3">
				{points.map(([head, text]) => (
					<p key={head}>
						<b className="block font-medium text-slate-200">{head}</b>
						{text}
					</p>
				))}
			</div>
		</details>
	);
}

export const HowScored = () => (
	<How
		title="Accuracy score"
		line="100 means a ballot that matches how everyone else voted. Each pick takes points off for how rare a miss that size is."
		points={[
			['Rare misses cost the most', 'Each pick is compared with every AP pick since 2014. A miss seen 1 time in 10 costs 1 point, 1 in 100 costs 8, and 1 in 1,000 costs 27, the most one pick can.'],
			['Split teams cost less', 'When voters are all over the place on a team, being far from the average is normal, so it costs little. When everyone agrees, the same gap costs a lot.'],
			['One wild pick costs more than many small ones', 'A ballot with every team a spot or two off still scores about 98. A perfect ballot with one team 10 spots too high drops to about 75.']
		]}
	/>
);

export const HowBiased = () => (
	<How
		title="Bias score"
		line="0 to 100, on one scale for every voter and every team since 2014. 33 is where real bias starts."
		points={[
			['What the numbers mean', '33 is a bias only 1 in 10 voter and team pairs reach (slight), 50 is 1 in 30 (clear), 67 is 1 in 100 (strong), and 83 is 1 in 300 (extreme).'],
			['Far-off votes count, small ones barely', 'It adds up how far out of line each vote was. One wild ballot is not a bias, and going far both ways cancels out. A few years of big gaps still show after years of normal votes.'],
			['Sneaky', 'Almost never far off, but on the same side at least 8 times in 10. A steady nudge worth knowing about, not a big deal.']
		]}
	/>
);

export function Empty({ children }: { children: ReactNode }) {
	return <p className="py-16 text-center text-[14px] text-slate-400">{children}</p>;
}
