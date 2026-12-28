'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';

const TABS = [
	{ href: '/ap-poll', label: 'Voters', match: (p: string) => p === '/ap-poll' || p.startsWith('/ap-poll/voters') },
	{ href: '/ap-poll/teams', label: 'Teams', match: (p: string) => p.startsWith('/ap-poll/teams') },
	{ href: '/ap-poll/recount', label: 'Recount', match: (p: string) => p.startsWith('/ap-poll/recount') },
	{ href: '/ap-poll/conferences', label: 'Conferences', match: (p: string) => p.startsWith('/ap-poll/conferences') }
];

export default function ApNav() {
	const pathname = usePathname();
	return (
		<div className="flex items-center justify-between gap-4">
			<div className="hidden lg:block text-2xl font-semibold text-white">AP Poll</div>
			<nav aria-label="AP Poll" className="flex w-full lg:w-auto rounded-xl border border-white/10 bg-white/[0.03] p-1 text-[13px]">
				{TABS.map(t => (
					<Link
						key={t.href}
						href={t.href}
						aria-current={t.match(pathname) ? 'page' : undefined}
						className={`flex-1 lg:flex-none text-center px-2 lg:px-4 py-1.5 rounded-lg transition-colors ${t.match(pathname) ? 'bg-white/10 text-white' : 'text-slate-400 hover:text-slate-200'}`}
					>
						{t.label}
					</Link>
				))}
			</nav>
		</div>
	);
}
