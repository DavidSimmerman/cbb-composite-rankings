'use client';

import { MODELS } from '@/app/components/models';
import type { ModelKey } from '@/lib/whatif/models';
import { DEFAULT_SCENARIO, MODEL_KEYS, type Scenario, type WhatIfData } from '@/lib/whatif/whatif';
import { RotateCcw } from 'lucide-react';
import { useMemo } from 'react';
import { addDays } from './cells';
import { CARD, LABEL, Segmented, SMALL_BUTTON, Toggle } from './ui';

interface Props {
	data: WhatIfData;
	scenario: Scenario;
	update: (fn: (s: Scenario) => Scenario) => void;
	sources: ModelKey[];
	setSources: (sources: ModelKey[]) => void;
}

const MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];

export const settingsAreDefault = (s: Scenario) =>
	!s.from && !s.to && s.preseason && s.recency && s.venues.home && s.venues.neutral && s.conference === 'all';

export default function SettingsPanel({ data, scenario, update, sources, setSources }: Props) {
	const first = data.games[0]?.date ?? '';
	const last = data.games[data.games.length - 1]?.date ?? '';

	// Setting a start date drops the preseason rating, as BartTorvik's date filter does; clearing it brings it back
	const setRange = (from: string | null, to: string | null) =>
		update(s => ({ ...s, from, to, preseason: !!from === !!s.from ? s.preseason : !from }));

	const presets = useMemo(
		() => [
			{ label: 'Full season', from: null as string | null, to: null as string | null },
			...(last ? [{ label: 'Last 30 days', from: addDays(last, -29), to: null }, { label: 'Last 14 days', from: addDays(last, -13), to: null }] : [])
		],
		[last]
	);
	// One entry per month that has games: the list grows from two in December to five in March
	const months = useMemo(
		() =>
			[...new Set(data.games.map(g => g.date.slice(0, 7)))].map(ym => {
				const [y, m] = ym.split('-').map(Number);
				return { label: MONTHS[m - 1], from: `${ym}-01`, to: new Date(Date.UTC(y, m, 0)).toISOString().slice(0, 10) };
			}),
		[data]
	);
	const month = months.find(m => scenario.from === m.from && scenario.to === m.to)?.label ?? '';

	const chip = (on: boolean) =>
		`px-2 py-1.5 rounded-lg text-[12.5px] whitespace-nowrap cursor-pointer transition-colors ${on ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'}`;
	const dateInput = 'h-[38px] rounded-xl border border-white/10 bg-white/[0.03] px-2 text-[12.5px] text-slate-200 outline-none focus:border-white/25 [color-scheme:dark]';

	const toggleVenue = (key: 'home' | 'neutral') =>
		update(s => {
			const venues = { ...s.venues, [key]: !s.venues[key] };
			// never both off: switching the last one off switches the other on
			if (!venues.home && !venues.neutral) venues[key === 'home' ? 'neutral' : 'home'] = true;
			return { ...s, venues };
		});

	const toggleSource = (key: ModelKey) => {
		const next = sources.includes(key) ? sources.filter(k => k !== key) : MODEL_KEYS.filter(k => k === key || sources.includes(k));
		if (next.length) setSources(next);
	};

	const PRESEASON_HINT = "Each model starts the season leaning on its preseason rating and fades it out as games are played. Off: this season's games only.";
	const RECENCY_HINT = 'KenPom, EvanMiya and BartTorvik give older games less weight. Off: every game counts the same.';

	return (
		<div className={`${CARD} p-3 lg:px-4 lg:py-3 flex flex-wrap items-end gap-x-2.5 gap-y-3 lg:gap-y-2.5`}>
			<Group label="Games from">
				<div className="flex items-center gap-2">
					<input type="date" aria-label="From date" title="Only count games from this date" min={first} max={scenario.to ?? last} value={scenario.from ?? ''} onChange={e => setRange(e.target.value || null, scenario.to)} className={dateInput} />
					<span className="text-[12px] text-slate-500">to</span>
					<input type="date" aria-label="To date" title="Only count games up to this date" min={scenario.from ?? first} max={last} value={scenario.to ?? ''} onChange={e => setRange(scenario.from, e.target.value || null)} className={dateInput} />
				</div>
			</Group>
			<div className="flex flex-wrap items-center rounded-xl border border-white/10 bg-white/[0.03] p-1">
				{presets.map(p => (
					<button key={p.label} type="button" className={chip(scenario.from === p.from && scenario.to === p.to)} onClick={() => setRange(p.from, p.to)}>
						{p.label}
					</button>
				))}
				<select
					aria-label="One month only"
					value={month}
					onChange={e => {
						const m = months.find(x => x.label === e.target.value);
						setRange(m?.from ?? null, m?.to ?? null);
					}}
					className={`h-[30px] w-[84px] rounded-lg pl-2 pr-1 text-[12.5px] outline-none cursor-pointer [color-scheme:dark] ${month ? 'bg-white/10 text-white' : 'bg-transparent text-slate-400 hover:text-slate-200'}`}
				>
					<option value="">Month</option>
					{months.map(m => (
						<option key={m.from} value={m.label}>
							{m.label}
						</option>
					))}
				</select>
			</div>
			<Group label="Weighting">
				<div className="flex flex-wrap gap-2">
					<Toggle label="Preseason" checked={scenario.preseason} onChange={preseason => update(s => ({ ...s, preseason }))} hint={PRESEASON_HINT} />
					<Toggle label="Recency" checked={scenario.recency} onChange={recency => update(s => ({ ...s, recency }))} hint={RECENCY_HINT} />
				</div>
				{/* No hover on a phone, so the hints are spelled out */}
				<p className="lg:hidden mt-2 text-[11.5px] leading-relaxed text-slate-500">
					Preseason: {PRESEASON_HINT} Picking a start date switches it off.
					<br />
					Recency: {RECENCY_HINT}
				</p>
			</Group>
			<Group label="Where">
				<div className="inline-flex rounded-xl border border-white/10 bg-white/[0.03] p-1">
					<button type="button" aria-pressed={scenario.venues.home} title="Count games played at one team's home" className={chip(scenario.venues.home)} onClick={() => toggleVenue('home')}>
						Home / away
					</button>
					<button type="button" aria-pressed={scenario.venues.neutral} title="Count neutral-site games" className={chip(scenario.venues.neutral)} onClick={() => toggleVenue('neutral')}>
						Neutral
					</button>
				</div>
			</Group>
			<Group label="Opponents">
				<Segmented
					value={scenario.conference}
					onChange={conference => update(s => ({ ...s, conference }))}
					options={[
						{ key: 'all', label: 'All' },
						{ key: 'conference', label: 'Conference' },
						{ key: 'nonconference', label: 'Non-conference' }
					]}
				/>
			</Group>
			<Group label="Composite of">
				<div className="inline-flex items-center rounded-xl border border-white/10 bg-white/[0.03] p-1" title="Models that make up the composite">
					<span className="hidden lg:inline pl-2 pr-1 text-[11px] text-slate-500">Composite</span>
					{MODELS.filter(m => m.key !== 'comp').map(m => {
						const on = sources.includes(m.key as ModelKey);
						return (
							<button key={m.key} type="button" aria-pressed={on} className={`flex items-center gap-1.5 ${chip(on)}`} onClick={() => toggleSource(m.key as ModelKey)}>
								<span className={`size-1.5 rounded-full ${on ? '' : 'opacity-40'}`} style={{ background: m.color }} />
								{m.label}
							</button>
						);
					})}
				</div>
			</Group>
			{!settingsAreDefault(scenario) && (
				<button
					type="button"
					title="Reset settings"
					className={`${SMALL_BUTTON} h-[38px] px-3`}
					onClick={() => update(s => ({ ...DEFAULT_SCENARIO, edits: s.edits, added: s.added, future: s.future }))}
				>
					<RotateCcw className="size-3.5" /> <span className="lg:hidden">Reset settings</span>
				</button>
			)}
		</div>
	);
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
	return (
		<div className="w-full lg:w-auto">
			{/* Phones have the room for labels; on desktop the controls sit in one compact strip */}
			<div className={`${LABEL} mb-1.5 lg:hidden`}>{label}</div>
			{children}
		</div>
	);
}
