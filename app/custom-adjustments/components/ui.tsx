'use client';

import TeamLogo from '@/components/TeamLogo';
import type { WhatIfTeam } from '@/lib/whatif/whatif';
import Fuse from 'fuse.js';
import { ArrowDown, ArrowUp, Search } from 'lucide-react';
import { useMemo, useState } from 'react';

export const CARD = 'rounded-xl border border-white/10 bg-white/[0.02]';
export const LABEL = 'text-[11px] uppercase tracking-wider text-slate-500';
export const SMALL_BUTTON =
	'inline-flex items-center gap-1 rounded-md border border-white/10 px-2 py-1 text-[11.5px] text-slate-300 cursor-pointer transition-colors hover:bg-white/[0.07] hover:text-white disabled:cursor-not-allowed disabled:opacity-40';

export function Segmented<T extends string>({
	options,
	value,
	onChange,
	stretch
}: {
	options: { key: T; label: string }[];
	value: T;
	onChange: (key: T) => void;
	stretch?: boolean;
}) {
	return (
		<div className={`rounded-xl border border-white/10 bg-white/[0.03] p-1 text-[12.5px] ${stretch ? 'flex w-full' : 'inline-flex'}`}>
			{options.map(o => (
				<button
					key={o.key}
					type="button"
					onClick={() => onChange(o.key)}
					aria-pressed={value === o.key}
					className={`px-3 py-1.5 rounded-lg whitespace-nowrap cursor-pointer transition-colors ${stretch ? 'flex-1' : ''} ${value === o.key ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'}`}
				>
					{o.label}
				</button>
			))}
		</div>
	);
}

export function Toggle({ checked, onChange, label, hint }: { checked: boolean; onChange: (on: boolean) => void; label: string; hint?: string }) {
	return (
		<button
			type="button"
			role="switch"
			aria-checked={checked}
			title={hint}
			onClick={() => onChange(!checked)}
			className="flex items-center gap-2.5 h-[38px] rounded-xl border border-white/10 bg-white/[0.03] pl-2.5 pr-3 text-[12.5px] cursor-pointer whitespace-nowrap"
		>
			<span className={`relative h-[18px] w-8 shrink-0 rounded-full transition-colors ${checked ? 'bg-violet-400' : 'bg-white/15'}`}>
				<span className={`absolute top-0.5 size-3.5 rounded-full bg-white transition-all ${checked ? 'left-4' : 'left-0.5'}`} />
			</span>
			<span className={checked ? 'text-white' : 'text-slate-400'}>{label}</span>
		</button>
	);
}

/** Places moved: up arrow in green for a better rank, down arrow in red for a worse one. */
export function RankMove({ now, next, className = '' }: { now: number | null; next: number | null; className?: string }) {
	const d = now != null && next != null ? now - next : 0;
	if (!d) return <span className={className} />;
	const Icon = d > 0 ? ArrowUp : ArrowDown;
	return (
		<span className={`inline-flex items-center text-[11px] font-medium ${d > 0 ? 'text-emerald-400' : 'text-rose-400'} ${className}`}>
			<Icon className="size-[11px]" />
			{Math.abs(d)}
		</span>
	);
}

/** Team search box with a results list underneath. */
export function TeamPicker({
	teams,
	onSelect,
	placeholder,
	exclude
}: {
	teams: WhatIfTeam[];
	onSelect: (index: number) => void;
	placeholder: string;
	exclude?: number | null;
}) {
	const [query, setQuery] = useState('');
	const [open, setOpen] = useState(false);
	const [cursor, setCursor] = useState(0);
	const fuse = useMemo(() => new Fuse(teams.map((t, index) => ({ ...t, index })), { keys: ['name'], threshold: 0.3 }), [teams]);
	const results = useMemo(
		() => (query.trim() ? fuse.search(query, { limit: 9 }).map(r => r.item).filter(t => t.index !== exclude).slice(0, 8) : []),
		[fuse, query, exclude]
	);

	function pick(index: number) {
		onSelect(index);
		setQuery('');
		setOpen(false);
	}

	return (
		<div className="relative">
			<div className="flex items-center gap-2 h-9 px-3 rounded-full border border-white/10 bg-white/[0.03] text-[13px] focus-within:border-white/25">
				<Search className="size-3.5 shrink-0 text-slate-500" />
				<input
					value={query}
					placeholder={placeholder}
					onChange={e => {
						setQuery(e.target.value);
						setCursor(0);
						setOpen(true);
					}}
					onFocus={() => setOpen(true)}
					onBlur={() => setTimeout(() => setOpen(false), 150)}
					onKeyDown={e => {
						if (e.key === 'ArrowDown') {
							e.preventDefault();
							setCursor(c => Math.min(c + 1, results.length - 1));
						} else if (e.key === 'ArrowUp') {
							e.preventDefault();
							setCursor(c => Math.max(c - 1, 0));
						} else if (e.key === 'Enter' && results[cursor]) {
							e.preventDefault();
							pick(results[cursor].index);
						} else if (e.key === 'Escape') setOpen(false);
					}}
					className="flex-1 min-w-0 bg-transparent outline-none text-slate-200 placeholder:text-slate-500"
				/>
			</div>
			{open && results.length > 0 && (
				<div className="absolute z-40 mt-1.5 w-full max-h-72 overflow-y-auto rounded-xl border border-white/10 bg-[#0c0d16] p-1 shadow-xl">
					{results.map((t, i) => (
						<button
							key={t.key}
							type="button"
							onMouseDown={e => e.preventDefault()}
							onClick={() => pick(t.index)}
							className={`flex w-full items-center gap-2 rounded-lg px-2 py-1.5 text-[13px] text-slate-200 cursor-pointer hover:bg-white/10 ${i === cursor ? 'bg-white/10' : ''}`}
						>
							<TeamLogo teamKey={t.key} size={40} className="size-5 object-contain" />
							{t.name}
							<span className="ml-auto text-[11px] text-slate-500">{t.conf}</span>
						</button>
					))}
				</div>
			)}
		</div>
	);
}
