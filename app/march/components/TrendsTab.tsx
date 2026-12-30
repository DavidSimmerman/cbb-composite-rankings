'use client';

import TeamLogo from '@/components/TeamLogo';
import { ADJ, FACTORS, game, marchHref, type MarchListData, type MarchListTeam, NOTHING, PURPLE, sgn, WATCH } from '@/lib/march/format';
import type { MarchFactorKey } from '@/lib/march/types';
import Link from 'next/link';
import { Boxes, CARD, CardHead, Delta, Help, LOGO, MICRO } from './pieces';

/** The "what matters" bars run from 0 to this many points */
const MAX = 1.5;

function TeamRow({ t, k }: { t: MarchListTeam; k: MarchFactorKey }) {
	// On the Players out card, a team with someone out shows who
	const who = k === 'miss' && t[k] < 0 ? t.out.map(o => o.n).join(', ') : '';
	return (
		<Link href={marchHref(t.k)} prefetch={false} className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1 hover:bg-white/[0.05]">
			<TeamLogo teamKey={t.k} size={44} className={`size-[22px] ${LOGO}`} />
			<span className="min-w-0 flex-1">
				<span className="block truncate text-[14px] text-white">
					{t.n} <span className="text-[12.5px] text-slate-400">{t.s} seed</span>
				</span>
				{who && <span className="block text-[12.5px] leading-snug text-slate-400">{who}</span>}
			</span>
			<Delta v={game(t[k])} />
		</Link>
	);
}

export default function TrendsTab({ data }: { data: MarchListData }) {
	const { teams, rec, fac } = data;
	const tested = Object.fromEntries(data.tested.map(x => [x.c, x.p]));

	const extremes = (k: MarchFactorKey) => {
		const s = [...teams].sort((a, b) => b[k] - a[k]);
		return [s.slice(0, 3), s.slice(-3).reverse()];
	};
	const bars = [...FACTORS.map(f => ({ n: f.n, p: fac[f.k].size, on: true })), ...NOTHING.map(([n, c]) => ({ n, p: Math.abs(tested[c] ?? 0), on: false }))].sort((a, b) => b.p - a.p);
	const tiles: [string, string, string][] = [
		['How teams marked up then played', sgn(rec.up), 'points a game in March, against what their ranking said'],
		['How teams marked down then played', sgn(rec.dn), 'points a game in March, against what their ranking said'],
		['Right in', `${rec.yrs.filter(y => y[1] > 0).length} of ${rec.yrs.length}`, 'seasons: the teams marked up did better than the teams marked down']
	];
	const years = fac.rost.seas.map(y => y[0]);
	/** The date of past seasons the records are read on: the latest of the six test dates that has come */
	const asOf = fac.rost.frm;

	return (
		<>
			<div>
				<div className="grid grid-cols-1 gap-3 lg:grid-cols-3">
					{tiles.map(([l, v, n]) => (
						<div key={l} className={`${CARD} px-4 py-3.5`}>
							<div className="text-[13px] text-slate-300">{l}</div>
							<div className="mt-0.5 text-[30px] font-semibold leading-tight text-white">{v}</div>
							<div className="text-[12.5px] text-slate-400">{n}</div>
						</div>
					))}
				</div>
				<p className="mt-2.5 text-[12.5px] text-slate-400">
					Each season&apos;s 75 best teams, as they stood on {asOf}: the 15 marked up the most against the 15 marked down the most, in every game they played in March. For scale, playing at home is worth about 3 points a game.
				</p>
			</div>

			<div>
				<h3 className="text-[18px] font-semibold text-white">Four things the rankings miss</h3>
				<p className="text-[13px] text-slate-400">
					Added together they make a team&apos;s {ADJ.toLowerCase()}. Today&apos;s numbers are read as they are: nothing is held back for being early in the season, and nothing guesses how a team will change. Each box is a season, {years[0]} to{' '}
					{years[years.length - 1]} (no tournament in 2020). A filled box is a season it got right going by {asOf} numbers: the teams it marked up played better in March than the teams it marked down. The number beside a team is points a game.
				</p>
			</div>

			{FACTORS.map(f => {
				const [up, dn] = extremes(f.k);
				const seasons = fac[f.k].seas;
				const right = seasons.filter(v => v[1]).length;
				const late = fac[f.k].late;
				// say so when the early record is a toss-up and the late one is not
				const coinFlip = right <= seasons.length * 0.6 && late.frm !== asOf && late.right > right;
				return (
					<section key={f.k} className={`${CARD} flex flex-col gap-4 p-4 lg:grid lg:grid-cols-[minmax(0,1fr)_290px_290px] lg:gap-7 lg:p-5`}>
						<div>
							<h4 className="text-[16px] font-semibold text-white">{f.n}</h4>
							<p className="mt-1 text-[13.5px] text-slate-300">{f.what}</p>
							<div className="mb-1.5 mt-4 flex flex-wrap items-baseline gap-x-2">
								<span className="whitespace-nowrap text-[20px] font-semibold text-white">
									{right} of {seasons.length}
								</span>
								<span className="text-[13px] text-slate-400">seasons it got right, going by {asOf} numbers</span>
							</div>
							<Boxes yrs={seasons} yes="got it right" no="got it wrong" />
							{coinFlip && (
								<p className="mt-2 text-[12.5px] text-slate-400">
									No better than a coin flip this early. Going by {late.frm} numbers it got {late.right} of {late.of} right.
								</p>
							)}
						</div>
						<div>
							<div className={`${MICRO} mb-1.5 px-2`}>{f.up}</div>
							{up.map(t => (
								<TeamRow key={t.k} t={t} k={f.k} />
							))}
						</div>
						<div>
							<div className={`${MICRO} mb-1.5 px-2`}>{f.dn}</div>
							{dn.map(t => (
								<TeamRow key={t.k} t={t} k={f.k} />
							))}
						</div>
					</section>
				);
			})}

			<section className={`${CARD} p-4 lg:p-5`}>
				<CardHead title="What matters, and what doesn't" note={`How many points each one swings a typical March game. Bars run from 0 to ${MAX} points.`} />
				<div className="mt-2.5 flex flex-wrap gap-x-5 gap-y-1 text-[12.5px] text-slate-300">
					<span className="flex items-center gap-1.5">
						<i className="h-2.5 w-5 rounded-full" style={{ background: PURPLE }} />
						One of the four
					</span>
					<span className="flex items-center gap-1.5">
						<i className="h-2.5 w-5 rounded-full bg-slate-500" />
						Tested: does not matter
					</span>
				</div>
				<div className="mt-3 lg:columns-2 lg:gap-x-12">
					{bars.map(l => (
						<div key={l.n} className="mb-1.5 flex min-h-7 break-inside-avoid items-center gap-3 py-0.5 text-[13.5px]" title={`${l.n}: ${l.p.toFixed(1)} points`}>
							<span className={`w-36 shrink-0 leading-tight lg:w-48 lg:truncate lg:leading-normal ${l.on ? 'font-medium text-white' : 'text-slate-300'}`}>{l.n}</span>
							<div className="h-2.5 flex-1 rounded-full bg-white/[0.05]">
								<i className="block h-full rounded-full" style={{ minWidth: 4, width: `${Math.min(100, (l.p / MAX) * 100)}%`, background: l.on ? PURPLE : '#64748b' }} />
							</div>
							<span className={`w-8 text-right ${l.on ? 'font-semibold text-white' : 'text-slate-300'}`}>{l.p.toFixed(1)}</span>
						</div>
					))}
				</div>
				<p className="mt-3 text-[12.5px] text-slate-400">Grey bars: anything under about 0.3 points is too small to be sure it is real.</p>
			</section>

			<section className={`${CARD} p-4 lg:p-5`}>
				<CardHead title="Still watching" note="Small or unproven so far. Not part of the odds." />
				<div className="mt-3 grid grid-cols-1 gap-2 lg:grid-cols-3">
					{WATCH.map(([n, d]) => (
						<div key={n} className="rounded-xl bg-white/[0.035] px-3.5 py-3">
							<div className="text-[14px] text-white">{n}</div>
							<p className="mt-0.5 text-[13px] text-slate-400">{d}</p>
						</div>
					))}
				</div>
			</section>

			<Help title="How this was tested">
				<p>We tested about 100 things on every game since {years[0]}, and never graded one on the same games it learned from.</p>
				<p>The numbers at the top take each team as it stood on {asOf} of that season and check every game it played in March. Tournament games alone are too few to prove anything.</p>
				<p>The four are read from today&apos;s numbers as they are, at what such numbers have been worth in March. Early in the season a team&apos;s numbers move more, so its adjustment does too. The boxes show how each one has done going by numbers this early.</p>
			</Help>
		</>
	);
}
