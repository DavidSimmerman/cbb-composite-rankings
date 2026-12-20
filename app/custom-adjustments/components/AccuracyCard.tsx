'use client';

import { MODELS } from '@/app/components/models';
import type { ModelKey } from '@/lib/whatif/models';
import type { ModelAccuracy, WhatIfData } from '@/lib/whatif/whatif';
import { shortDate } from './cells';
import { CARD, LABEL } from './ui';

/** How far each recreated model lands from what the real one published. */
export default function AccuracyCard({ data, accuracy }: { data: WhatIfData; accuracy: Record<ModelKey, ModelAccuracy | null> }) {
	const rows = MODELS.filter(m => m.key !== 'comp').map(m => ({ ...m, a: accuracy[m.key as ModelKey], date: data.published[m.key as ModelKey]?.date }));
	return (
		<div className={`${CARD} p-3 lg:p-4`}>
			<div className={LABEL}>How close the recreations are</div>
			<table className="mt-2 w-full text-[12.5px] tabular-nums">
				<thead>
					<tr className="text-[10.5px] text-slate-500">
						<th className="text-left font-medium pb-1.5">Model</th>
						<th className="text-right font-medium pb-1.5">Places off</th>
						<th className="text-right font-medium pb-1.5">Top 50</th>
						<th className="text-right font-medium pb-1.5">Within 10</th>
					</tr>
				</thead>
				<tbody>
					{rows.map(r => (
						<tr key={r.key} className="border-t border-white/[0.05]">
							<td className="py-1.5">
								<span className="inline-flex items-center gap-1.5 text-slate-200">
									<span className="size-1.5 rounded-full" style={{ background: r.color }} />
									{r.label}
								</span>
							</td>
							{r.a ? (
								<>
									<td className="text-right text-white">{r.a.averageMiss.toFixed(1)}</td>
									<td className="text-right text-slate-300">{r.a.top50Miss.toFixed(1)}</td>
									<td className="text-right text-slate-300">{Math.round(r.a.within10 * 100)}%</td>
								</>
							) : (
								<td colSpan={3} className="text-right text-slate-500">
									nothing published yet
								</td>
							)}
						</tr>
					))}
				</tbody>
			</table>
			<p className="mt-2.5 text-[11.5px] leading-relaxed text-slate-500">
				Average number of places a team sits from its real rank when each model is rebuilt from game results alone
				{data.published.kp ? ` (real rankings from ${shortDate(data.published.kp.date)})` : ''}. None of the four publishes its exact formula, so these are close
				copies, not the real thing. &ldquo;Published ratings&rdquo; mode hides most of this gap, because only the change comes from the copy.
			</p>
		</div>
	);
}
