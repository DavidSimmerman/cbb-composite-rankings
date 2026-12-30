'use client';

import TeamLogo from '@/components/TeamLogo';
import { CHECKS, CHECKS_LONG, D1_TEAMS, marchHref, type MarchListData, type MarchListTeam, pct, PRESEASON, PRESEASON_SHORT, PURPLE, QUOTED, TIERS } from '@/lib/march/format';
import type { MarchRule } from '@/lib/march/types';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useState } from 'react';
import { Boxes, CARD, CardHead, Help, LOGO, Mark, MICRO, PINNED, RULE } from './pieces';

const RULE_GRID = 'lg:grid lg:grid-cols-[minmax(0,1fr)_280px_150px_220px] lg:gap-5';
const COUNT = ['', 'one', 'two', 'three', 'four', 'five', 'six', 'seven', 'eight', 'nine', 'ten'];

function ScoreBar({ score, className = '' }: { score: number; className?: string }) {
	return (
		<div className={`h-2 rounded-full bg-white/[0.07] ${className}`} title={`Champion Score ${score} out of 100`}>
			<i className="block h-full rounded-full" style={{ width: `${score}%`, background: PURPLE }} />
		</div>
	);
}

export default function ChampionTab({ data }: { data: MarchListData }) {
	const router = useRouter();
	const { teams, champ } = data;
	const [shock, setShock] = useState(false);

	const sorted = [...teams].sort((a, b) => b.pc - a.pc);
	const tier = (i: number) => sorted.filter(t => t.cs >= champ.bands[i].lo && t.cs <= champ.bands[i].hi);
	const [top, mid, low] = [tier(0), tier(1), tier(2)];
	// "the last 16 champions", "2010 to 2026"
	const champs = champ.past.length;
	const years = champ.past.map(c => c.y);
	const [first, last] = [Math.min(...years), Math.max(...years)];
	const favLine = champ.bands[0].lo;
	const surprises = champ.past.filter(c => c.score < favLine).length;

	const tierHead = (i: number, sub: React.ReactNode, n: number) => (
		<div className="flex items-end justify-between gap-4">
			<div>
				<h3 className="text-[18px] font-semibold text-white">
					{TIERS[i]}{' '}
					<span className="text-[14px] font-normal text-slate-400">
						· {n} {n === 1 ? 'team' : 'teams'}
					</span>
				</h3>
				<p className="text-[13px] text-slate-400">{sub}</p>
				<p className="mt-0.5 text-[13px] text-slate-300 lg:hidden">
					<span className="font-semibold text-white">
						{champ.bands[i].titles} of the last {champs}
					</span>{' '}
					{champ.bands[i].titles === 1 ? 'champion was' : 'champions were'} in this group
				</p>
			</div>
			<div className="hidden shrink-0 text-right lg:block">
				<div className="text-[20px] font-semibold leading-tight text-white">
					{champ.bands[i].titles} of the last {champs}
				</div>
				<div className={MICRO}>{champ.bands[i].titles === 1 ? 'champion was' : 'champions were'} in this group</div>
			</div>
		</div>
	);

	const table = (list: MarchListTeam[]) => (
		<div className={`${CARD} relative overflow-hidden`}>
			<div className="overflow-x-auto">
				<table className="w-[766px] table-fixed border-separate border-spacing-0 text-[14px] lg:w-full lg:table-auto">
					<thead>
						<tr className="text-center text-[12.5px] text-slate-300">
							<th className={`${PINNED} w-[152px] py-2.5 pl-4 text-left font-normal lg:w-auto lg:pl-5`}>Seed and team</th>
							<th className="w-[72px] py-2.5 pl-1 text-left font-normal lg:w-auto lg:pl-2">Champion Score</th>
							<th className="w-[62px] py-2.5 pl-0 pr-3 text-right font-normal lg:w-auto lg:whitespace-nowrap lg:px-3">Win it all</th>
							{CHECKS.map((m, i) => (
								<th key={m} className={`w-[80px] px-1.5 py-2.5 font-normal leading-tight lg:w-auto ${i === 5 ? 'pr-5' : ''}`} title={i === 5 ? PRESEASON : CHECKS_LONG[i]}>
									{m}
								</th>
							))}
						</tr>
					</thead>
					<tbody>
						{list.map(t => (
							<tr
								key={t.k}
								onClick={e => {
									if (!(e.target as HTMLElement).closest('a')) router.push(marchHref(t.k));
								}}
								className="group cursor-pointer hover:bg-[#14151c]"
							>
								<td className={`${PINNED} ${RULE} py-2 pl-4 pr-2 group-hover:bg-[#14151c] lg:pl-5 lg:pr-3`}>
									<Link href={marchHref(t.k)} prefetch={false} className="flex items-center gap-2 lg:gap-2.5">
										<span className="w-4 shrink-0 text-center font-semibold text-slate-300 lg:w-5">{t.s}</span>
										<TeamLogo teamKey={t.k} size={48} className={`size-6 ${LOGO}`} />
										<span className="text-[14.5px] leading-tight text-white lg:whitespace-nowrap lg:leading-normal">{t.n}</span>
									</Link>
								</td>
								<td className={`${RULE} pl-1 lg:pl-2`}>
									<div className="flex items-center gap-1.5 lg:gap-2.5">
										<span className="w-6 text-right font-semibold text-white">{t.cs}</span>
										<ScoreBar score={t.cs} className="hidden w-24 lg:block" />
									</div>
								</td>
								<td className={`${RULE} pl-0 pr-3 text-right font-semibold text-white lg:px-3`}>{pct(t.r[6])}</td>
								{t.marks.map((ok, i) => (
									<td key={i} className={`${RULE} ${i === 5 ? 'pr-4' : ''}`} title={`${CHECKS_LONG[i]}: ${ok ? 'yes' : 'no'}`}>
										<div className="flex justify-center">
											<Mark ok={ok} />
										</div>
									</td>
								))}
							</tr>
						))}
					</tbody>
				</table>
			</div>
			<div className="pointer-events-none absolute inset-y-0 right-0 w-4 bg-gradient-to-l from-[#0c0d14] to-transparent lg:hidden" />
		</div>
	);

	// `used`: the six boxes of the checklist (how many teams pass this year is known); otherwise the popular rules we leave out
	const rules = (list: MarchRule[], used: boolean) =>
		list.map((r, i) => {
			const now = teams.filter(t => t.marks[i]).length;
			const typical = Math.round(r.per);
			return (
				<div key={i} className={`${RULE} flex flex-col gap-2 py-3 ${RULE_GRID} lg:items-center`}>
					<div className="text-[14px] text-white" title={used && i === 5 ? PRESEASON : undefined}>
						{(used ? CHECKS_LONG : QUOTED)[i] ?? r.n}
						{used && i === 5 && <span className="block text-[12.5px] text-slate-400">{PRESEASON_SHORT}</span>}
					</div>
					<Boxes yrs={r.yrs} yes="the champion passed" no="the champion did not pass" />
					<div className="text-[13px] text-slate-400 lg:hidden">
						<span className="font-semibold text-white">
							{r.champs} of {champs}
						</span>{' '}
						champions passed · {used ? `${now} teams pass this year, ${typical} in a typical year` : `${typical} teams pass in a typical year`}
					</div>
					<div className="hidden text-right text-[15px] font-semibold text-white lg:block">
						{r.champs} of {champs}
					</div>
					<div className="hidden text-right text-[13px] text-slate-300 lg:block">
						{used ? `${now} this year · ` : ''}
						{typical} in a typical year
					</div>
				</div>
			);
		});

	return (
		<>
			<div className="space-y-3">
				{tierHead(0, `Champion Score of ${favLine} or higher, out of 100. The score counts the checklist as well as the chance to win.`, top.length)}
				<div className={`grid grid-cols-1 gap-3 ${top.length >= 4 ? 'lg:grid-cols-4' : 'lg:grid-cols-3'}`}>
					{top.map(t => (
						<Link key={t.k} href={marchHref(t.k)} prefetch={false} className={`${CARD} block p-4 hover:border-white/20`}>
							<div className="flex items-center gap-3">
								<TeamLogo teamKey={t.k} size={80} className={`size-10 ${LOGO}`} />
								<div className="min-w-0">
									<div className="truncate text-[18px] font-semibold text-white">{t.n}</div>
									<div className="text-[12.5px] text-slate-400">
										{t.s} seed · {t.rec}
									</div>
								</div>
							</div>
							<div className={`${MICRO} mt-3.5`}>Champion Score</div>
							<div className="mt-1 flex items-baseline gap-1.5">
								<span className="text-[34px] font-semibold leading-none text-white">{t.cs}</span>
								<span className="text-[13px] text-slate-400">out of 100</span>
							</div>
							<ScoreBar score={t.cs} className="mt-2" />
							<div className={`${RULE} mt-3.5 flex items-baseline justify-between pt-3`}>
								<span className="text-[13px] text-slate-400">Chance to win it all</span>
								<span className="text-[17px] font-semibold text-white">{pct(t.r[6])}</span>
							</div>
							<div className={`${RULE} mt-3 grid grid-cols-2 gap-x-3 gap-y-1.5 pt-3 ${top.length > 3 ? 'lg:grid-cols-1' : ''}`}>
								{t.marks.map((ok, i) => (
									<div key={i} className={`flex items-center gap-1.5 text-[12.5px] ${ok ? 'text-slate-200' : 'text-slate-400'}`} title={i === 5 ? PRESEASON : CHECKS_LONG[i]}>
										<Mark ok={ok} size={14} />
										{CHECKS[i]}
									</div>
								))}
							</div>
						</Link>
					))}
				</div>
			</div>

			<div className="space-y-3">
				{tierHead(
					1,
					<>
						Champion Score from {champ.bands[1].lo} to {champ.bands[1].hi}, out of 100<span className="lg:hidden">. Swipe sideways for the checklist.</span>
					</>,
					mid.length
				)}
				{table(mid)}
			</div>

			<div className="space-y-3">
				{tierHead(2, `Champion Score under ${champ.bands[1].lo}, out of 100`, low.length)}
				{shock && table(low)}
				<button onClick={() => setShock(!shock)} className="cursor-pointer text-[13.5px] text-violet-300 hover:text-violet-200">
					{shock ? 'Hide them' : `Show these ${low.length} teams`}
				</button>
			</div>

			<section className={`${CARD} px-4 py-4 lg:px-5`}>
				<CardHead
					title="Rules you hear every March, checked"
					note={`Each box is a champion, from ${first} on the left to ${last} on the right (no tournament in 2020). A filled box means that champion passed the rule. A rule that most teams pass does not narrow anything down.`}
				/>
				<div className={`mt-3 hidden pb-2 text-[12.5px] text-slate-300 ${RULE_GRID}`}>
					<span>Rule</span>
					<span>
						Champions, {first} to {last}
					</span>
					<span className="text-right">Champions that passed</span>
					<span className="text-right">Tournament teams that pass</span>
				</div>
				<div className={`${MICRO.replace('text-slate-400', 'text-violet-300')} mt-4 pb-2 lg:mt-0`}>The champion checklist: six boxes that count in the score</div>
				{rules(champ.rules, true)}
				<div className={`${MICRO} mt-4 pb-2`}>Popular rules we do not use</div>
				{rules(champ.tweets, false)}
			</section>

			<section className={`${CARD} px-4 py-4 lg:px-5`}>
				<CardHead title={`How the last ${champs} champions scored`} note="Each champion's score on the morning their tournament began. Newest first." />
				<div className="mt-3 grid grid-cols-1 lg:grid-cols-4 lg:gap-2">
					{[...champ.past].reverse().map(c => {
						const fav = c.score >= favLine;
						const checked = c.marks.filter(Boolean).length;
						return (
							<div key={c.y} className={`${RULE} flex items-center gap-3 py-1.5 lg:rounded-xl lg:border-0 lg:bg-white/[0.035] lg:px-3 lg:py-2.5`}>
								<div
									className={`grid size-9 shrink-0 place-items-center rounded-lg text-[15px] font-semibold text-white lg:size-11 lg:text-[18px] ${fav ? '' : 'border border-slate-500/80'}`}
									style={fav ? { background: `color-mix(in srgb, ${PURPLE} 45%, transparent)` } : undefined}
									title={`Champion Score ${c.score}`}
								>
									{c.score}
								</div>
								<div className="min-w-0 flex-1">
									<div className="truncate text-[14px] text-white">{c.n}</div>
									<div className="hidden text-[12px] text-slate-400 lg:block">
										{c.y} · {c.s} seed · {checked} of 6 checked
									</div>
								</div>
								<div className="shrink-0 text-[12.5px] text-slate-400 lg:hidden">
									{c.y} · {c.s} seed · {checked} of 6
								</div>
							</div>
						);
					})}
				</div>
				<p className="mt-3 text-[12.5px] text-slate-400">
					Filled: a Champion Score of {favLine} or higher, a Favorite.
					{surprises > 0 && ` Outlined: the ${COUNT[surprises] ?? surprises} surprise ${surprises === 1 ? 'champion' : 'champions'}.`}
					<span className="lg:hidden"> The last number is how many of the six boxes they checked.</span>
				</p>
			</section>

			<Help title="How the Champion Score works">
				<p>
					It mixes two things: a team&apos;s <span className="font-medium text-white">chance to win it all</span>, and how many of the six <span className="font-medium text-white">checklist boxes</span> it checks. Nearly every champion since {first}{' '}
					checked all six.
				</p>
				<p>It runs from 0 to 100 and is not a percent. About 67 means a 1 in 10 chance to win it all, 33 means 1 in 100, and 0 means 1 in 1,000 or worse.</p>
				<p>Offense and defense are points scored and allowed per possession, adjusted for opponents, ranked among all {D1_TEAMS} teams. Our rankings are KenPom, EvanMiya and BartTorvik combined.</p>
				<p>
					<span className="font-medium text-white">Preseason rank:</span> {PRESEASON} The second part is there so a team that got its players cleared late is not left out.
				</p>
			</Help>
		</>
	);
}
