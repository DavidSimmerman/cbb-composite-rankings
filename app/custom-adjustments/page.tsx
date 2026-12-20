import Header from '@/components/Header';
import WhatIfClient from './components/WhatIfClient';

export const metadata = {
	title: 'Custom Adjustments',
	description:
		'Change the result of any game, drop it, or narrow the dates, and see where KenPom, EvanMiya, BartTorvik, NET and the composite would rank every team.'
};

export default function WhatIfPage() {
	return (
		<div className="relative h-dvh flex flex-col overflow-hidden bg-[#07080f] text-slate-300 font-grotesk">
			<div className="pointer-events-none absolute -top-48 left-1/3 w-[700px] h-[300px] rounded-full bg-violet-500/[0.07] blur-[120px]" />
			<Header />
			<WhatIfClient />
		</div>
	);
}
