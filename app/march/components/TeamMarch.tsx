'use client';

// One team's March profile: the March tab of its team page
import { ADJ, BAD, CHECKS_LONG, DONE, FACTORS, GOLD, GOOD, type MarchTeamView, oneIn, parts, pct, PRESEASON, PRESEASON_SHORT, PURPLE, ROUNDS, SCORE_NOTE, scoreWord, sgn, tierOf } from '@/lib/march/format';
import { ChevronRight, Trophy } from 'lucide-react';
import Link from 'next/link';
import { CARD, CardHead, LOGO, Mark, RULE, ScoreBadge } from './pieces';

/** Each adjustment bar runs to this many points a game either way */
const SPAN = 2;
const TILE = `${CARD} px-4 py-3.5`;
const TILE_LABEL = 'text-[13px] text-slate-300';
const TILE_NUMBER = 'mt-0.5 text-[30px] font-semibold leading-tight text-white';
const TILE_NOTE = 'text-[12.5px] text-slate-400';

export default function TeamMarch({ view }: { view: MarchTeamView }) {
	const { team, typical, bands } = view;
	const edge = parts(team);
	const total = +edge.reduce((a, b) => a + b, 0).toFixed(1);
	const reached = (w: number) => team.sim.filter(x => x.w >= w).length;
	const simStats: [number, string, boolean][] = [
		[reached(2), 'reached the Sweet 16', false],
		[reached(4), 'reached the Final Four', false],
		[reached(6), 'won it all', true]
	];
	const usual = (i: number) => typical[i] ?? 0;
	// Says the total is already counted, with the two numbers the team would have with no team adjusted.
	// Every team is adjusted, so a team's own small minus can come with a higher score: say so when it does.
	const moved = team.mk0 !== undefined ? team.mk - team.mk0 : 0;
	const others = moved * total < 0 ? " Other teams' adjustments move these too." : '';
	const counted =
		team.mk0 !== undefined && team.r0?.length
			? `Already counted. With no team adjusted, their March Score would ${team.mk0 === team.mk ? `still be ${team.mk}` : `be ${team.mk0}, not ${team.mk}`}, and their chance to win it all would ${pct(team.r0[6]) === pct(team.r[6]) ? `still be ${pct(team.r[6])}` : `be ${pct(team.r0[6])}, not ${pct(team.r[6])}`}.${others}`
			: 'Already counted in their March Score and their chances to reach each round.';

	return (
		<div className="space-y-3 tabular-nums">
			<div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 text-[13px]">
				<span className="text-slate-400">
					Projected <span className="font-medium text-white">{team.s} seed</span>, the average of the bracket forecasts on Bracket Matrix
				</span>
				<Link href="/march" className="inline-flex items-center gap-0.5 text-violet-300 hover:text-violet-200">
					Every tournament team
					<ChevronRight size={14} />
				</Link>
			</div>

			<div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
				<div className={TILE}>
					<div className={TILE_LABEL}>March Score · {team.s} seed</div>
					<div className="mt-1.5 flex items-baseline gap-2">
						<ScoreBadge v={team.mk} seed={team.s} big />
						<span className="text-[13px] text-slate-400">out of 100</span>
					</div>
					<div className={`mt-1.5 ${TILE_NOTE}`} title={SCORE_NOTE}>
						{scoreWord(team.mk, team.s)}
					</div>
				</div>
				<div className={TILE}>
					<div className={TILE_LABEL}>Win it all</div>
					<div className={TILE_NUMBER}>{pct(team.r[6])}</div>
					<div className={TILE_NOTE}>{oneIn(team.r[6])}</div>
				</div>
				<div className={TILE}>
					<div className={TILE_LABEL}>Reach the Final Four</div>
					<div className={TILE_NUMBER}>{pct(team.r[4])}</div>
					<div className={TILE_NOTE}>
						Typical {team.s} seed: {pct(usual(3))}
					</div>
				</div>
				<div className={TILE}>
					<div className={TILE_LABEL}>Champion Score</div>
					<div className={TILE_NUMBER}>
						{team.cs} <span className="text-[13px] font-normal text-slate-400">out of 100</span>
					</div>
					<div className={TILE_NOTE}>
						{tierOf(team.cs, bands)} · {team.marks.filter(Boolean).length} of 6 boxes checked
					</div>
				</div>
			</div>

			<div className="grid grid-cols-1 gap-3 lg:grid-cols-2">
				<section className={`${CARD} p-4 lg:col-span-2 lg:p-5`}>
					<div className="flex flex-col gap-0.5 lg:flex-row lg:items-baseline lg:justify-between">
						<h3 className="text-[15px] font-semibold text-white">{ADJ}</h3>
						<span className="text-[12.5px] text-slate-400">Four things our rankings miss, in points a game</span>
					</div>
					<div className="mt-2 flex flex-wrap gap-x-5 gap-y-1 text-[12.5px] text-slate-300">
						<span className="flex items-center gap-1.5">
							<i className="h-2.5 w-5 rounded-full" style={{ background: GOOD }} />
							Better than their ranking says
						</span>
						<span className="flex items-center gap-1.5">
							<i className="h-2.5 w-5 rounded-full" style={{ background: BAD }} />
							Worse than their ranking says
						</span>
						<span className="text-slate-400">Bars run to {SPAN} points either way</span>
					</div>
					<p className="mt-1.5 text-[12.5px] text-slate-400">Each one compares {team.n} with other teams ranked about as high, not with the average team. Today&apos;s numbers are read as they are, so this moves as they do.</p>
					<div className="mt-2">
						{FACTORS.map((f, i) => {
							const v = edge[i];
							return (
								<div key={f.k} className={`${RULE} flex flex-col gap-2 py-3 lg:grid lg:grid-cols-[190px_200px_48px_minmax(0,1fr)] lg:items-center lg:gap-5`}>
									<div className="flex items-center justify-between text-[14px] text-white">
										{f.n}
										<span className="font-semibold lg:hidden">{sgn(v)}</span>
									</div>
									<div className="relative h-3 rounded-full bg-white/[0.05]" title={`${f.n}: ${sgn(v)} points a game`}>
										<i className="absolute inset-y-0 rounded-full" style={{ background: v > 0 ? GOOD : BAD, [v > 0 ? 'left' : 'right']: '50%', width: `${Math.min(50, (Math.abs(v) / SPAN) * 50)}%` }} />
										<i className="absolute -inset-y-1 left-1/2 w-px bg-white/50" />
									</div>
									<span className="hidden text-right text-[15px] font-semibold text-white lg:block">{sgn(v)}</span>
									<p className="text-[13px] text-slate-400">{f.why(team, v)}</p>
								</div>
							);
						})}
					</div>
					<div className="mt-1 rounded-xl bg-white/[0.04] px-4 py-3">
						<div className="flex items-baseline justify-between gap-3">
							<span className="text-[14px] text-slate-200">Total today</span>
							<span className="shrink-0 whitespace-nowrap text-[18px] font-semibold text-white">
								{sgn(total)} <span className="text-[13px] font-normal text-slate-400">points a game</span>
							</span>
						</div>
						<p className="mt-0.5 text-[12.5px] text-slate-400">{counted}</p>
					</div>
				</section>

				<section className={`${CARD} p-4 lg:p-5`}>
					<h3 className="text-[15px] font-semibold text-white">Chance to reach each round</h3>
					<div className="mt-2 flex flex-wrap items-center gap-x-5 gap-y-1 text-[12.5px] text-slate-300">
						<span className="flex items-center gap-1.5">
							<i className="h-2.5 w-5 shrink-0 rounded-full" style={{ background: PURPLE }} />
							{team.n}
						</span>
						<span className="flex items-center gap-1.5">
							<i className="h-3.5 w-0.5 shrink-0 bg-white" />
							Typical {team.s} seed
						</span>
					</div>
					<p className="mt-1 text-[12.5px] text-slate-400">Typical: the average of our odds for past teams with that seed.</p>
					<div className="mt-3 flex items-end gap-3 text-[12.5px]">
						<span className="flex-1" />
						<span className="w-16 whitespace-nowrap text-right font-medium text-white">{team.n.length > 9 ? 'This team' : team.n}</span>
						<span className="w-16 whitespace-nowrap text-right text-slate-300">Typical</span>
					</div>
					<div className="mt-2">
						{ROUNDS.map((r, i) => (
							<div key={r} className={`${RULE} flex items-center gap-3 py-[11px] text-[14px]`} title={`${r}: ${pct(team.r[i + 1])}. Typical ${team.s} seed: ${pct(usual(i))}`}>
								<span className="w-[80px] shrink-0 whitespace-nowrap text-[13px] text-slate-200 lg:w-24 lg:text-[14px]">{r}</span>
								<div className="relative h-3 flex-1 rounded-full bg-white/[0.05]">
									<i className="absolute inset-y-0 left-0 rounded-full" style={{ width: `${team.r[i + 1] * 100}%`, background: PURPLE }} />
									<i className="absolute -inset-y-1 w-0.5 bg-white" style={{ left: `${usual(i) * 100}%` }} />
								</div>
								<span className="w-16 text-right font-semibold text-white">{pct(team.r[i + 1])}</span>
								<span className="w-16 text-right text-slate-400">{pct(usual(i))}</span>
							</div>
						))}
					</div>
				</section>

				<section className={`${CARD} p-4 lg:p-5`}>
					<CardHead title="Champion checklist" note="Six boxes nearly every champion since 2010 has checked." />
					<div className="mt-2">
						{CHECKS_LONG.map((m, i) => (
							<div key={m} className={`${RULE} flex items-center gap-3 py-2.5 text-[14px] ${team.marks[i] ? 'text-white' : 'text-slate-400'}`} title={i === 5 ? PRESEASON : undefined}>
								<Mark ok={!!team.marks[i]} size={17} />
								<span>
									{m}
									{i === 5 && <span className="block text-[12.5px] text-slate-400">{PRESEASON_SHORT}</span>}
								</span>
							</div>
						))}
					</div>
				</section>

				{team.sim.length > 0 && (
					<section className={`${CARD} p-4 lg:col-span-2 lg:p-5`}>
						<CardHead title="Past teams most like them" note={`The ${team.sim.length} tournament teams since 2010 most similar to ${team.n} in how good they were and how they played. Best finish first. Twelve teams is a small group: read it as a picture, not as odds.`} />
						<div className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-3 lg:gap-2.5">
							{simStats.map(([n, l, gold]) => {
								const c = gold ? GOLD : PURPLE;
								const tint = gold ? 16 : 8 + Math.round((n / team.sim.length) * 22);
								return (
									<div key={l} className="rounded-xl px-4 py-3.5" style={{ background: n ? `color-mix(in srgb, ${c} ${tint}%, transparent)` : 'rgba(255,255,255,0.035)' }}>
										<div className="flex items-baseline gap-2">
											<span className={`text-[28px] font-semibold leading-none lg:text-[36px] ${n ? 'text-white' : 'text-slate-400'}`}>{n}</span>
											<span className="text-[13.5px] text-slate-300">of {team.sim.length}</span>
											<span className={`ml-auto flex items-center gap-1.5 text-[14px] ${n ? 'text-white' : 'text-slate-400'}`}>
												{gold && <Trophy size={15} color={n ? GOLD : '#64748b'} className="shrink-0" />}
												{l}
											</span>
										</div>
										<div className="mt-3 flex gap-[3px]" title={`${n} of ${team.sim.length} ${l}`}>
											{team.sim.map((_, i) => (
												<i key={i} className={`block h-2 flex-1 rounded-full ${i < n ? '' : 'bg-white/[0.1]'}`} style={i < n ? { background: c } : undefined} />
											))}
										</div>
									</div>
								);
							})}
						</div>
						<div className="mt-3">
							{[6, 5, 4, 3, 2, 1, 0].map(w => {
								const group = team.sim.filter(x => x.w === w);
								if (!group.length) return null;
								return (
									<div key={w} className={`${RULE} py-2.5 lg:flex lg:items-center lg:gap-4`}>
										<div className="mb-1.5 flex items-center justify-between text-[14px] lg:mb-0 lg:w-48 lg:shrink-0">
											<span className="flex items-center gap-1.5 text-slate-100">
												{w === 6 && <Trophy size={15} color={GOLD} className="shrink-0" />}
												{DONE[w]}
											</span>
											<span className="font-semibold text-white">{group.length}</span>
										</div>
										<div className="flex flex-1 flex-wrap gap-2">
											{group.map(x => (
												<span
													key={`${x.y}${x.n}`}
													className="inline-flex items-center gap-2 rounded-xl py-1.5 pl-2 pr-3"
													style={{ background: w === 6 ? `color-mix(in srgb, ${GOLD} 22%, transparent)` : `rgba(139,92,246,${(0.16 + w * 0.08).toFixed(2)})` }}
												>
													{/* A past team: only its logo address is known, so not TeamLogo */}
													{x.logo && <img src={x.logo} alt="" loading="lazy" className={`size-[26px] ${LOGO}`} />}
													<span className="leading-tight">
														<span className="block text-[13.5px] text-white">{x.n}</span>
														<span className="block text-[11.5px] text-slate-300">
															{x.y} · {x.s} seed
														</span>
													</span>
												</span>
											))}
										</div>
									</div>
								);
							})}
						</div>
					</section>
				)}

			</div>
		</div>
	);
}
