import Header from '@/components/Header';
import type { ReactNode } from 'react';
import ApNav from './components/ApNav';

export default function ApPollLayout({ children }: { children: ReactNode }) {
	return (
		<div className="relative h-dvh flex flex-col overflow-hidden bg-[#07080f] text-slate-300 font-grotesk">
			<div className="pointer-events-none absolute -top-48 left-1/3 w-[700px] h-[300px] rounded-full bg-violet-500/[0.07] blur-[120px]" />
			<Header />
			<main className="relative flex-1 min-h-0 overflow-y-auto overflow-x-hidden">
				<div className="mx-auto w-full max-w-[1240px] px-4 lg:px-6 py-4 lg:py-6 space-y-5 tabular-nums">
					<ApNav />
					{children}
				</div>
			</main>
		</div>
	);
}
