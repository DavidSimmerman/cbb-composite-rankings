'use client';

import { type Model, modelInfo, MODELS } from '@/app/components/models';
import TeamLogo from '@/components/TeamLogo';
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog';
import {
	gameCounts,
	projectedScore,
	projectGame,
	typicalScore,
	type GameImpact,
	type OutcomePreview,
	type Scenario,
	type WhatIfData,
	type WhatIfResult
} from '@/lib/whatif/whatif';
import { ArrowDownWideNarrow, ArrowLeftRight, ArrowRight, ChevronRight, RotateCcw, Trash2, X } from 'lucide-react';
import { useMemo, useState } from 'react';
import { cellRank, cellValue, formatCell, formatChange, shortDate } from './cells';
import { type AnyGame, changeCount, effectiveScore, withFuture, withoutEdit, withoutFuture, withRemoved, withScore } from './edits';
import { CARD, LABEL, RankMove, SMALL_BUTTON, TeamPicker } from './ui';

interface Props {
	data: WhatIfData;
	scenario: Scenario;
	update: (fn: (s: Scenario) => Scenario) => void;
	result: WhatIfResult;
	team: number;
	setTeam: (index: number) => void;
	records: { now: string[]; whatIf: string[] };
	/** How much each of the team's games moved it, by game id (null while the first pass runs) */
	impacts: Map<string, GameImpact> | null;
	/** What a win and a loss would do, for the team's games not played yet (null while the first pass runs) */
	previews: Map<string, OutcomePreview> | null;
}

type Impact = { rating: number; places: number };

/** A real game, one the user added, or one on the schedule that has not been played */
type Kind = 'played' | 'added' | 'upcoming';

// Decimals an impact is shown with (NET has no rating, only places)
const IMPACT_DECIMALS: Record<Model, number> = { comp: 2, kp: 2, em: 2, bt: 4, net: 0 };

const signed = (value: number, decimals: number) => `${value === 0 ? '' : value > 0 ? '+' : '−'}${Math.abs(value).toFixed(decimals)}`;

const impactFor = (impact: GameImpact | null | undefined, model: Model): Impact | null => (impact ? (model === 'comp' ? impact.composite : impact.models[model]) : null);

export default function GamesPanel({ data, scenario, update, result, team, setTeam, records, impacts, previews }: Props) {
	const [impactModel, setImpactModel] = useState<Model>('comp');
	const [byImpact, setByImpact] = useState(false);
	// The game whose popup is open
	const [openId, setOpenId] = useState<string | null>(null);
	const t = data.teams[team];

	const games = useMemo(() => {
		const mine = (g: AnyGame) => g.home === team || g.away === team;
		const list: { game: AnyGame; kind: Kind; set: boolean }[] = [
			...data.games.filter(mine).map(game => ({ game, kind: 'played' as const, set: true })),
			...scenario.added.filter(mine).map(game => ({ game, kind: 'added' as const, set: true }))
		];
		return list.sort((a, b) => a.game.date.localeCompare(b.game.date));
	}, [data, scenario.added, team]);

	// Games still to be played, soonest first. One with a result set carries that score.
	const upcoming = useMemo(
		() =>
			data.upcoming
				.filter(g => g.home === team || g.away === team)
				.map(g => {
					const result = scenario.future[g.id];
					return { game: { ...g, homePts: result?.homePts ?? 0, awayPts: result?.awayPts ?? 0 } as AnyGame, kind: 'upcoming' as const, set: !!result };
				}),
		[data, scenario.future, team]
	);
	const counted = [...games, ...upcoming.filter(g => g.set)];

	const impactOf = (id: string): Impact | null => impactFor(impacts?.get(id), impactModel);
	// Bars are drawn against the team's biggest game, so the longest bar is always its biggest swing
	const impactMax = Math.max(0, ...counted.map(g => Math.abs(impactOf(g.game.id)?.rating ?? 0)));
	const shown = byImpact ? [...games].sort((a, b) => (impactOf(b.game.id)?.rating ?? -Infinity) - (impactOf(a.game.id)?.rating ?? -Infinity)) : games;
	const impactInfo = modelInfo(impactModel);
	// The places column only takes room when some game actually moved the team's rank (always for NET, which has no rating)
	const showPlaces = impactModel === 'net' || counted.some(g => (impactOf(g.game.id)?.places ?? 0) !== 0);

	const open = openId == null ? null : ([...games, ...upcoming].find(g => g.game.id === openId) ?? null);
	const opponentRank = (game: AnyGame) => cellRank(result, 'comp', 'r', 'whatIf', game.home === team ? game.away : game.home);

	return (
		<>
			<div className={`${CARD} p-3 lg:p-4`}>
				<TeamPicker teams={data.teams} onSelect={setTeam} placeholder="Pick a team to edit its games" />

				<div className="mt-4 flex items-center gap-3">
					<TeamLogo teamKey={t.key} size={80} className="size-10 shrink-0 object-contain" />
					<div className="min-w-0">
						<div className="text-white text-[17px] font-semibold leading-tight truncate">{t.name}</div>
						<div className="text-[12px] text-slate-500">
							{t.conf} · {records.now[team]}
							{records.whatIf[team] !== records.now[team] && <span className="text-violet-300"> → {records.whatIf[team]}</span>}
						</div>
					</div>
				</div>

				<ModelTiles result={result} team={team} className="mt-3" />
			</div>

			<div className={CARD}>
				<div className="px-3 lg:px-4 py-2.5">
					<span className={LABEL}>
						Games <span className="text-slate-600">· {games.length}</span>
					</span>
				</div>
				{/* Which model the impact bars are for, and the order of the list */}
				<div className="flex items-center gap-2 px-3 lg:px-4 pb-2 text-[11.5px]">
					<label className="flex items-center gap-1.5 text-slate-500">
						Impact on
						<span className="size-1.5 rounded-full" style={{ background: impactInfo.color }} />
						<select
							value={impactModel}
							onChange={e => setImpactModel(e.target.value as Model)}
							className="h-7 rounded-md border border-white/10 bg-white/[0.03] pl-1.5 pr-1 text-slate-200 outline-none cursor-pointer [color-scheme:dark]"
						>
							{MODELS.map(m => (
								<option key={m.key} value={m.key}>
									{m.label}
								</option>
							))}
						</select>
					</label>
					<button
						type="button"
						aria-pressed={byImpact}
						className={`${SMALL_BUTTON} ml-auto ${byImpact ? 'bg-white/10 text-white' : ''}`}
						onClick={() => setByImpact(b => !b)}
						title="Order the games from biggest boost to biggest hit"
					>
						<ArrowDownWideNarrow className="size-3" /> Biggest boost first
					</button>
				</div>
				<p className="px-3 lg:px-4 pb-2.5 text-[11px] leading-snug text-slate-500">
					How much each game raised or lowered {t.name}&apos;s {impactInfo.label} {impactModel === 'net' ? 'rank' : 'rating'}. Removing the game undoes exactly that much. Tap a game to change it.
				</p>
				<ul>
					{shown.map(({ game, kind }) => (
						<GameRow
							key={game.id}
							data={data}
							game={game}
							kind={kind}
							team={team}
							scenario={scenario}
							opponentRank={opponentRank(game)}
							onOpen={() => setOpenId(game.id)}
							impact={impactOf(game.id)}
							impactPending={impacts == null}
							impactMax={impactMax}
							impactModel={impactModel}
							showPlaces={showPlaces}
						/>
					))}
					{games.length === 0 && <li className="px-4 py-6 text-center text-[13px] text-slate-500 border-t border-white/[0.05]">No finished games yet.</li>}
				</ul>
			</div>

			{upcoming.length > 0 && (
				<div className={CARD}>
					<div className="px-3 lg:px-4 pt-2.5">
						<span className={LABEL}>
							Upcoming <span className="text-slate-600">· {upcoming.length}</span>
						</span>
					</div>
					<p className="px-3 lg:px-4 pt-1.5 pb-2.5 text-[11px] leading-snug text-slate-500">
						Games not played yet. Each shows what a win or a loss would do to {t.name}&apos;s {impactInfo.label} {impactModel === 'net' ? 'rank' : 'rating'}. Tap a game to set its result.
					</p>
					<ul>
						{upcoming.map(({ game, kind, set }) =>
							set ? (
								<GameRow
									key={game.id}
									data={data}
									game={game}
									kind={kind}
									team={team}
									scenario={scenario}
									opponentRank={opponentRank(game)}
									onOpen={() => setOpenId(game.id)}
									impact={impactOf(game.id)}
									impactPending={impacts == null}
									impactMax={impactMax}
									impactModel={impactModel}
									showPlaces={showPlaces}
								/>
							) : (
								<UpcomingRow
									key={game.id}
									data={data}
									game={game}
									team={team}
									scenario={scenario}
									result={result}
									opponentRank={opponentRank(game)}
									onOpen={() => setOpenId(game.id)}
									preview={previews?.get(game.id) ?? null}
									previewPending={previews == null}
									model={impactModel}
								/>
							)
						)}
					</ul>
				</div>
			)}

			<Changes data={data} scenario={scenario} update={update} setTeam={setTeam} />

			{open && (
				<GameDialog
					data={data}
					game={open.game}
					kind={open.kind}
					set={open.set}
					team={team}
					scenario={scenario}
					update={update}
					result={result}
					impact={impacts?.get(open.game.id) ?? null}
					preview={previews?.get(open.game.id) ?? null}
					setTeam={setTeam}
					onClose={() => setOpenId(null)}
				/>
			)}
		</>
	);
}

/** Where a team stands in each model: the adjusted rank, and what it was if it moved. */
function ModelTiles({ result, team, className = '' }: { result: WhatIfResult; team: number; className?: string }) {
	// Room for "was" and the change only once something has moved
	const anyChange = MODELS.some(
		m =>
			cellRank(result, m.key, 'r', 'now', team) !== cellRank(result, m.key, 'r', 'whatIf', team) ||
			formatChange(m.key, 'r', cellValue(result, m.key, 'r', 'now', team), cellValue(result, m.key, 'r', 'whatIf', team)) != null
	);
	return (
		<div className={`grid grid-cols-5 gap-1.5 ${className}`}>
			{MODELS.map(m => {
				const now = cellRank(result, m.key, 'r', 'now', team);
				const next = cellRank(result, m.key, 'r', 'whatIf', team);
				const value = cellValue(result, m.key, 'r', 'whatIf', team);
				const change = formatChange(m.key, 'r', cellValue(result, m.key, 'r', 'now', team), value);
				return (
					<div key={m.key} className="rounded-lg border border-white/[0.07] bg-white/[0.02] px-0.5 py-2 text-center tabular-nums">
						<div className="text-[10px] font-medium truncate" style={{ color: m.color }}>
							{m.label}
						</div>
						<div className="mt-1 text-white text-[18px] font-semibold leading-none">{next == null ? '—' : `#${next}`}</div>
						{anyChange && (
							<>
								<div className="mt-1 flex h-3.5 items-center justify-center">
									<RankMove now={now} next={next} />
								</div>
								<div className="h-3 text-[10px] leading-none text-slate-500">{now != null && next != null && now !== next ? `was ${now}` : ''}</div>
							</>
						)}
						<div className="mt-1.5 h-[11px] text-[11px] leading-none text-slate-300">{m.key === 'net' ? '' : formatCell(m.key, 'r', value)}</div>
						{anyChange && <div className={`mt-1 h-2.5 text-[10px] leading-none ${change ? (change.good ? 'text-emerald-400' : 'text-rose-400') : ''}`}>{change?.text ?? ''}</div>}
					</div>
				);
			})}
		</div>
	);
}

/** A game from one team's side: scores with the scenario's edit applied, and what state it is in. */
function gameView(data: WhatIfData, scenario: Scenario, game: AnyGame, team: number, kind: Kind) {
	const isHome = game.home === team;
	const score = effectiveScore(scenario, game);
	const mine = isHome ? score.homePts : score.awayPts;
	const theirs = isHome ? score.awayPts : score.homePts;
	const realMine = isHome ? game.homePts : game.awayPts;
	const realTheirs = isHome ? game.awayPts : game.homePts;
	return {
		isHome,
		opp: isHome ? game.away : game.home,
		mine,
		theirs,
		realMine,
		realTheirs,
		removed: score.removed,
		changed: kind === 'played' && !score.removed && (mine !== realMine || theirs !== realTheirs),
		counts: gameCounts(data, scenario, game)
	};
}

function ResultText({ mine, theirs, strike }: { mine: number; theirs: number; strike?: boolean }) {
	return (
		<span className={strike ? 'line-through text-slate-600' : 'text-slate-200'}>
			<span className={`font-semibold ${strike ? '' : mine > theirs ? 'text-emerald-400' : 'text-rose-400'}`}>{mine > theirs ? 'W' : 'L'}</span> {mine}-{theirs}
		</span>
	);
}

function StateTags({ kind, removed, changed, counts }: { kind: Kind; removed: boolean; changed: boolean; counts: boolean }) {
	return (
		<>
			{kind === 'added' && <Tag tone="violet">Added</Tag>}
			{kind === 'upcoming' && <Tag tone="violet">Your pick</Tag>}
			{removed && <Tag tone="rose">Removed</Tag>}
			{changed && <Tag tone="violet">Changed</Tag>}
			{!counts && <Tag tone="slate">Outside your filters</Tag>}
		</>
	);
}

/** The start of a game's row: the date, home or away, and the opponent. */
function Opponent({ data, game, isHome, opp, rank }: { data: WhatIfData; game: AnyGame; isHome: boolean; opp: number; rank: number | null }) {
	return (
		<>
			<span className="w-11 shrink-0 text-[11px] text-slate-500">{shortDate(game.date)}</span>
			<span className="w-4 shrink-0 text-[11px] text-slate-500">{game.neutral || isHome ? 'vs' : 'at'}</span>
			<span className="flex items-center gap-1.5 min-w-0">
				<TeamLogo teamKey={data.teams[opp].key} size={40} className="size-[18px] shrink-0 object-contain" />
				<span className="truncate text-white text-[13px] font-medium">{data.teams[opp].name}</span>
				{rank != null && <span className="text-[10.5px] text-slate-500">#{rank}</span>}
				{game.neutral && <span className="text-[10px] text-slate-500">(N)</span>}
			</span>
		</>
	);
}

/** One game in the list: who, the score, its impact. Tapping it opens the popup to change it. */
function GameRow({
	data,
	game,
	kind,
	team,
	scenario,
	opponentRank,
	onOpen,
	impact,
	impactPending,
	impactMax,
	impactModel,
	showPlaces
}: {
	data: WhatIfData;
	game: AnyGame;
	kind: Kind;
	team: number;
	scenario: Scenario;
	opponentRank: number | null;
	onOpen: () => void;
	impact: Impact | null;
	/** Impacts are still being worked out: hold the bar's place so rows don't jump when they land */
	impactPending: boolean;
	impactMax: number;
	impactModel: Model;
	showPlaces: boolean;
}) {
	const v = gameView(data, scenario, game, team, kind);
	const live = !v.removed && v.counts;
	const tagged = kind !== 'played' || v.removed || v.changed || !v.counts;

	return (
		<li className="border-t border-white/[0.05]">
			<button type="button" onClick={onOpen} className="block w-full px-3 lg:px-4 py-2.5 text-left cursor-pointer hover:bg-white/[0.03]">
				<div className={`flex items-center gap-2 ${live ? '' : 'opacity-45'}`}>
					<Opponent data={data} game={game} isHome={v.isHome} opp={v.opp} rank={opponentRank} />
					<span className="ml-auto flex shrink-0 items-center gap-2 text-[13px] tabular-nums">
						{v.changed && <ResultText mine={v.realMine} theirs={v.realTheirs} strike />}
						<ResultText mine={v.mine} theirs={v.theirs} strike={v.removed} />
						<ChevronRight className="size-3.5 text-slate-600" />
					</span>
				</div>
				{live && (impact || impactPending) && <ImpactLine impact={impact} max={impactMax} model={impactModel} showPlaces={showPlaces} />}
				{tagged && (
					<div className="mt-2 flex flex-wrap gap-1.5">
						<StateTags kind={kind} removed={v.removed} changed={v.changed} counts={v.counts} />
					</div>
				)}
			</button>
		</li>
	);
}

/** What one outcome would do: the change in rating, and places gained or lost. */
function OutcomeText({ impact, model }: { impact: Impact | null; model: Model }) {
	if (!impact) return <span className="text-slate-600">…</span>;
	const decimals = IMPACT_DECIMALS[model];
	const value = Number(impact.rating.toFixed(decimals));
	const flat = model === 'net' ? impact.places === 0 : value === 0;
	const up = model === 'net' ? impact.places > 0 : value > 0;
	return (
		<span className="inline-flex items-center gap-1.5">
			{model !== 'net' && <span className={`font-medium ${flat ? 'text-slate-500' : up ? 'text-emerald-400' : 'text-rose-400'}`}>{signed(value, decimals)}</span>}
			{/* a fixed slot, so the numbers line up whether or not the rank moved */}
			{(model !== 'net' || impact.places !== 0) && (
				<span className="inline-flex w-7 shrink-0">
					<RankMove now={impact.places} next={0} />
				</span>
			)}
			{model === 'net' && impact.places === 0 && <span className="text-slate-500">same rank</span>}
		</span>
	);
}

/** A game not played yet with no result set: who, what the ratings expect, and what a win or a loss would do. */
function UpcomingRow({
	data,
	game,
	team,
	scenario,
	result,
	opponentRank,
	onOpen,
	preview,
	previewPending,
	model
}: {
	data: WhatIfData;
	game: AnyGame;
	team: number;
	scenario: Scenario;
	result: WhatIfResult;
	opponentRank: number | null;
	onOpen: () => void;
	preview: OutcomePreview | null;
	/** Previews are still being worked out: hold the line's place so rows don't jump when they land */
	previewPending: boolean;
	model: Model;
}) {
	const isHome = game.home === team;
	const projection = projectGame(data, result, game);
	const score = projection ? projectedScore(projection) : null;
	const mine = score ? (isHome ? score.homePts : score.awayPts) : 0;
	const theirs = score ? (isHome ? score.awayPts : score.homePts) : 0;
	const counts = gameCounts(data, scenario, game);

	return (
		<li className="border-t border-white/[0.05]">
			<button type="button" onClick={onOpen} className="block w-full px-3 lg:px-4 py-2.5 text-left cursor-pointer hover:bg-white/[0.03]">
				<div className={`flex items-center gap-2 ${counts ? '' : 'opacity-45'}`}>
					<Opponent data={data} game={game} isHome={isHome} opp={isHome ? game.away : game.home} rank={opponentRank} />
					<span className="ml-auto flex shrink-0 items-center gap-2 text-[12px] tabular-nums text-slate-500">
						{score && (
							<span title="The score the ratings expect">
								Proj {mine > theirs ? 'W' : 'L'} {mine}-{theirs}
							</span>
						)}
						<ChevronRight className="size-3.5 text-slate-600" />
					</span>
				</div>
				{counts && (preview || previewPending) && (
					<div className="mt-2 flex h-4 items-center gap-4 pl-[68px] text-[11.5px] tabular-nums">
						<span className="inline-flex items-center gap-1.5">
							<span className="text-slate-500">Win</span>
							<OutcomeText impact={impactFor(preview?.win, model)} model={model} />
						</span>
						<span className="inline-flex items-center gap-1.5">
							<span className="text-slate-500">Loss</span>
							<OutcomeText impact={impactFor(preview?.loss, model)} model={model} />
						</span>
					</div>
				)}
				{!counts && (
					<div className="mt-2 flex flex-wrap gap-1.5">
						<Tag tone="slate">Outside your filters</Tag>
					</div>
				)}
			</button>
		</li>
	);
}

/**
 * The popup for one game: change the score, flip it, remove it, and see what the game did. For a
 * game not played yet: pick the winner (then adjust the score), and see what each outcome would do.
 */
function GameDialog({
	data,
	game,
	kind,
	set,
	team,
	scenario,
	update,
	result,
	impact,
	preview,
	setTeam,
	onClose
}: {
	data: WhatIfData;
	game: AnyGame;
	kind: Kind;
	/** false: a game not played yet that has no result set */
	set: boolean;
	team: number;
	scenario: Scenario;
	update: Props['update'];
	result: WhatIfResult;
	impact: GameImpact | null;
	preview: OutcomePreview | null;
	setTeam: (index: number) => void;
	onClose: () => void;
}) {
	const v = gameView(data, scenario, game, team, kind);
	const added = kind === 'added';
	const me = data.teams[team];
	const them = data.teams[v.opp];
	const setScore = (minePts: number, theirPts: number) => {
		const homePts = v.isHome ? minePts : theirPts;
		const awayPts = v.isHome ? theirPts : minePts;
		update(s => (kind === 'upcoming' ? withFuture(s, game.id, homePts, awayPts) : withScore(s, game, homePts, awayPts, added)));
	};
	// What the ratings expect, for a game with no result yet
	const projection = set ? null : projectGame(data, result, game);
	const expected = projection ? projectedScore(projection) : null;
	const where = game.neutral ? 'Neutral site' : v.isHome ? `At ${me.name}` : `At ${them.name}`;
	const longDate = new Date(`${game.date}T12:00:00Z`).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', timeZone: 'UTC' });

	return (
		<Dialog open onOpenChange={isOpen => !isOpen && onClose()}>
			<DialogContent
				aria-describedby={undefined}
				// Focus the popup itself, not the first score box: that would open the keyboard on a phone
				onOpenAutoFocus={e => {
					e.preventDefault();
					(e.target as HTMLElement | null)?.focus();
				}}
				className="font-grotesk flex flex-col gap-0 p-0 rounded-xl border-white/10 bg-[#0c0d16] text-slate-300 sm:max-w-md max-h-[90dvh] overflow-hidden"
			>
				<div className="shrink-0 px-4 pt-4 pb-3 border-b border-white/[0.06]">
					<DialogTitle className="flex items-center gap-2 pr-8 text-[16px] font-semibold text-white leading-tight">
						<TeamLogo teamKey={me.key} size={50} className="size-6 shrink-0 object-contain" />
						<span className="truncate">{me.name}</span>
						<span className="text-[12px] font-normal text-slate-500">{game.neutral || v.isHome ? 'vs' : 'at'}</span>
						<TeamLogo teamKey={them.key} size={50} className="size-6 shrink-0 object-contain" />
						<span className="truncate">{them.name}</span>
					</DialogTitle>
					<div className="mt-2 flex flex-wrap items-center gap-x-2.5 gap-y-1.5 text-[12.5px] tabular-nums">
						<span className="text-slate-500">
							{longDate} · {where}
						</span>
						{v.changed && <ResultText mine={v.realMine} theirs={v.realTheirs} strike />}
						{set ? (
							<>
								<ResultText mine={v.mine} theirs={v.theirs} strike={v.removed} />
								<StateTags kind={kind} removed={v.removed} changed={v.changed} counts={v.counts} />
							</>
						) : (
							<>
								<Tag tone="slate">Not played yet</Tag>
								{!v.counts && <Tag tone="slate">Outside your filters</Tag>}
							</>
						)}
					</div>
				</div>

				<div className="flex-1 min-h-0 overflow-y-auto px-4 py-4 space-y-5">
					{!set ? (
						<div>
							<div className={LABEL}>Set the result</div>
							<div className="mt-2 grid grid-cols-2 gap-2">
								{[true, false].map(teamWins => {
									const winner = teamWins ? me : them;
									const homeWins = teamWins === v.isHome;
									const score = projection ? typicalScore(projection, homeWins) : { homePts: homeWins ? 75 : 70, awayPts: homeWins ? 70 : 75 };
									return (
										<button
											key={winner.key}
											type="button"
											onClick={() => update(s => withFuture(s, game.id, score.homePts, score.awayPts))}
											className="min-w-0 rounded-lg border border-white/10 bg-white/[0.03] px-3 py-2.5 text-left cursor-pointer transition-colors hover:border-violet-400/50 hover:bg-white/[0.07]"
										>
											<span className="flex items-center gap-1.5 text-[13px] font-medium text-white">
												<TeamLogo teamKey={winner.key} size={40} className="size-[18px] shrink-0 object-contain" />
												<span className="truncate">{winner.name}</span>
											</span>
											<span className="mt-1 block text-[12px] text-slate-400 tabular-nums">
												wins {Math.max(score.homePts, score.awayPts)}-{Math.min(score.homePts, score.awayPts)}
											</span>
										</button>
									);
								})}
							</div>
							<p className="mt-2 text-[11px] leading-snug text-slate-500">
								{expected &&
									`The ratings expect ${expected.homePts > expected.awayPts === v.isHome ? me.name : them.name} ${Math.max(expected.homePts, expected.awayPts)}, ${
										expected.homePts > expected.awayPts === v.isHome ? them.name : me.name
									} ${Math.min(expected.homePts, expected.awayPts)}. `}
								Each button uses a typical score for that winner. You can change the score after you pick.
							</p>
						</div>
					) : v.removed ? (
						<div className="flex items-center justify-between gap-3 rounded-lg border border-white/10 bg-white/[0.03] p-3 text-[13px]">
							<span>This game is left out of the ratings.</span>
							<button type="button" className={`${SMALL_BUTTON} h-8 shrink-0 px-2.5`} onClick={() => update(s => withoutEdit(s, game.id))}>
								<RotateCcw className="size-3" /> Put it back
							</button>
						</div>
					) : (
						<div>
							<ScoreEditor teamName={me.name} oppName={them.name} mine={v.mine} theirs={v.theirs} onChange={setScore} />
							<div className="mt-3 flex flex-wrap gap-1.5">
								<button type="button" className={`${SMALL_BUTTON} h-8 px-2.5`} onClick={() => setScore(v.theirs, v.mine)}>
									<ArrowLeftRight className="size-3" /> Flip result
								</button>
								{kind === 'upcoming' ? (
									<button type="button" className={`${SMALL_BUTTON} h-8 px-2.5`} onClick={() => update(s => withoutFuture(s, game.id))}>
										<RotateCcw className="size-3" /> Clear this result
									</button>
								) : (
									<button
										type="button"
										className={`${SMALL_BUTTON} h-8 px-2.5`}
										onClick={() => {
											if (added) onClose(); // a deleted added game has nothing left to show
											update(s => withRemoved(s, game.id, added));
										}}
									>
										<Trash2 className="size-3" /> {added ? 'Delete this game' : 'Remove this game'}
									</button>
								)}
								{v.changed && (
									<button type="button" className={`${SMALL_BUTTON} h-8 px-2.5`} onClick={() => update(s => withoutEdit(s, game.id))}>
										<RotateCcw className="size-3" /> Back to the real score
									</button>
								)}
							</div>
						</div>
					)}

					{!set && v.counts && (
						<div>
							<div className={LABEL}>What this game could do to {me.name}</div>
							<table className="mt-1.5 w-full text-[12.5px] tabular-nums">
								<thead>
									<tr className="text-[10.5px] text-slate-500">
										<th />
										<th className="pb-1 text-right font-normal">With a win</th>
										<th className="pb-1 text-right font-normal">With a loss</th>
									</tr>
								</thead>
								<tbody>
									{MODELS.map(m => (
										<tr key={m.key} className="border-t border-white/[0.05]">
											<td className="py-1.5">
												<span className="inline-flex items-center gap-1.5 text-slate-200">
													<span className="size-1.5 rounded-full" style={{ background: m.color }} />
													{m.label}
												</span>
											</td>
											<td className="w-[104px] text-right">
												<OutcomeText impact={impactFor(preview?.win, m.key)} model={m.key} />
											</td>
											<td className="w-[104px] text-right">
												<OutcomeText impact={impactFor(preview?.loss, m.key)} model={m.key} />
											</td>
										</tr>
									))}
								</tbody>
							</table>
							<p className="mt-1.5 text-[11px] leading-snug text-slate-500">Change in rating and places gained or lost, by the typical scores above.</p>
						</div>
					)}

					{set && !v.removed && v.counts && (
						<div>
							<div className={LABEL}>{kind === 'upcoming' ? `What this result would do to ${me.name}` : `What this game did to ${me.name}`}</div>
							<table className="mt-1.5 w-full text-[12.5px] tabular-nums">
								<tbody>
									{MODELS.map(m => {
										const row = impactFor(impact, m.key);
										const d = IMPACT_DECIMALS[m.key];
										const shownValue = row ? Number(row.rating.toFixed(d)) : 0;
										return (
											<tr key={m.key} className="border-t border-white/[0.05]">
												<td className="py-1.5">
													<span className="inline-flex items-center gap-1.5 text-slate-200">
														<span className="size-1.5 rounded-full" style={{ background: m.color }} />
														{m.label}
													</span>
												</td>
												<td className={`text-right font-medium ${!row || m.key === 'net' || shownValue === 0 ? 'text-slate-500' : shownValue > 0 ? 'text-emerald-400' : 'text-rose-400'}`}>
													{!row ? '…' : m.key === 'net' ? '' : signed(shownValue, d)}
												</td>
												<td className="w-24 text-right text-[11.5px] text-slate-500">
													{row && (row.places === 0 ? 'same rank' : <RankMove now={row.places} next={0} className="justify-end" />)}
													{row && row.places !== 0 && <span className="ml-1">{Math.abs(row.places) === 1 ? 'place' : 'places'}</span>}
												</td>
											</tr>
										);
									})}
								</tbody>
							</table>
							<p className="mt-1.5 text-[11px] leading-snug text-slate-500">
								{kind === 'upcoming'
									? 'Rating with this result minus rating without the game. Clearing the result undoes exactly this.'
									: 'Rating with this game minus rating without it. Removing the game undoes exactly this.'}
							</p>
						</div>
					)}

					<div>
						<div className={LABEL}>Where {me.name} stands</div>
						<ModelTiles result={result} team={team} className="mt-2" />
					</div>
				</div>

				<div className="shrink-0 flex items-center gap-2 px-4 py-3 border-t border-white/[0.06]">
					<button
						type="button"
						className={`${SMALL_BUTTON} h-9 px-3 min-w-0`}
						onClick={() => {
							setTeam(v.opp);
							onClose();
						}}
					>
						<span className="truncate">{them.name}&apos;s games</span> <ArrowRight className="size-3 shrink-0" />
					</button>
					<button type="button" onClick={onClose} className="ml-auto h-9 shrink-0 rounded-lg bg-violet-500/80 px-5 text-[13px] font-medium text-white cursor-pointer transition-colors hover:bg-violet-500">
						Done
					</button>
				</div>
			</DialogContent>
		</Dialog>
	);
}

/** A bar from the middle: right and green for a game that helped, left and red for one that hurt. */
function ImpactLine({ impact, max, model, showPlaces }: { impact: Impact | null; max: number; model: Model; showPlaces: boolean }) {
	const decimals = IMPACT_DECIMALS[model];
	const shownValue = impact ? Number(impact.rating.toFixed(decimals)) : 0;
	const up = !!impact && impact.rating > 0;
	const flat = !impact || (model === 'net' ? impact.places === 0 : shownValue === 0);
	const tone = flat ? 'text-slate-500' : up ? 'text-emerald-400' : 'text-rose-400';
	const width = impact && max > 0 ? `${Math.max(1.5, (Math.abs(impact.rating) / max) * 50)}%` : '0%';
	const places = !impact
		? undefined
		: impact.places === 0
			? 'Because of this game: no change in rank'
			: `Because of this game: ${Math.abs(impact.places)} ${Math.abs(impact.places) === 1 ? 'place' : 'places'} ${impact.places > 0 ? 'higher' : 'lower'}`;
	return (
		<div className="mt-2 flex items-center gap-2" title={places}>
			<div className="relative h-1.5 flex-1 rounded-full bg-white/[0.06]">
				<span className="absolute inset-y-[-2px] left-1/2 w-px bg-white/20" />
				{impact && <span className={`absolute inset-y-0 rounded-full ${up ? 'left-1/2 bg-emerald-400' : 'right-1/2 bg-rose-400'}`} style={{ width }} />}
			</div>
			{showPlaces && (
				<span className="flex w-8 shrink-0 justify-end">
					<RankMove now={impact?.places ?? 0} next={0} />
				</span>
			)}
			{model !== 'net' && (
				<span className={`w-[50px] shrink-0 text-right text-[11.5px] font-medium tabular-nums ${tone}`}>
					{impact ? `${shownValue === 0 ? '' : up ? '+' : '−'}${Math.abs(shownValue).toFixed(decimals)}` : ''}
				</span>
			)}
		</div>
	);
}

function Tag({ tone, children }: { tone: 'violet' | 'rose' | 'slate'; children: React.ReactNode }) {
	const tones = { violet: 'bg-violet-400/15 text-violet-300', rose: 'bg-rose-400/15 text-rose-300', slate: 'bg-white/[0.06] text-slate-400' };
	return <span className={`rounded-md px-1.5 py-1 text-[10.5px] font-medium leading-none ${tones[tone]}`}>{children}</span>;
}

const MAX_MARGIN = 40;
const validScore = (a: number, b: number) => Number.isInteger(a) && Number.isInteger(b) && a >= 0 && b >= 0 && a <= 250 && b <= 250 && a !== b;

/** Type both scores, or drag the margin. Every valid change applies straight away. */
function ScoreEditor({
	teamName,
	oppName,
	mine,
	theirs,
	onChange
}: {
	teamName: string;
	oppName: string;
	mine: number;
	theirs: number;
	onChange: (mine: number, theirs: number) => void;
}) {
	// What's being typed, while it isn't a score that can be applied (blank, or a tie)
	const [draft, setDraft] = useState<{ mine: string; theirs: string } | null>(null);
	const shown = draft ?? { mine: String(mine), theirs: String(theirs) };
	const margin = mine - theirs;

	function type(next: { mine: string; theirs: string }) {
		const a = Number(next.mine);
		const b = Number(next.theirs);
		if (next.mine.trim() !== '' && next.theirs.trim() !== '' && validScore(a, b)) {
			setDraft(null);
			onChange(a, b);
		} else setDraft(next);
	}

	// Keep the combined score, move the gap
	function drag(m: number) {
		if (m === 0) m = margin > 0 ? -1 : 1;
		const total = mine + theirs;
		let a = Math.round((total + m) / 2);
		let b = a - m;
		if (b < 0) [a, b] = [m, 0];
		if (a < 0) [a, b] = [0, -m];
		setDraft(null);
		onChange(a, b);
	}

	const input = 'mt-1 w-full h-9 rounded-lg border border-white/10 bg-white/[0.04] px-2.5 text-[15px] text-white tabular-nums outline-none focus:border-violet-400/60';
	return (
		<div>
			<div className="flex items-end gap-2">
				<label className="flex-1 min-w-0 text-[11px] text-slate-400">
					<span className="block truncate">{teamName}</span>
					<input type="number" inputMode="numeric" min={0} max={250} value={shown.mine} onChange={e => type({ ...shown, mine: e.target.value })} className={input} />
				</label>
				<span className="pb-2 text-slate-600">–</span>
				<label className="flex-1 min-w-0 text-[11px] text-slate-400">
					<span className="block truncate">{oppName}</span>
					<input type="number" inputMode="numeric" min={0} max={250} value={shown.theirs} onChange={e => type({ ...shown, theirs: e.target.value })} className={input} />
				</label>
			</div>
			{draft && <div className="mt-1.5 text-[11px] text-rose-300">Enter two different scores (a game can&apos;t end tied).</div>}
			<input
				type="range"
				aria-label="Margin"
				min={-MAX_MARGIN}
				max={MAX_MARGIN}
				step={1}
				value={Math.max(-MAX_MARGIN, Math.min(MAX_MARGIN, margin))}
				onChange={e => drag(Number(e.target.value))}
				className="mt-3 w-full accent-violet-400 cursor-pointer"
			/>
			<div className="flex justify-between text-[10.5px] text-slate-500">
				<span>loses by {MAX_MARGIN}</span>
				<span className="text-slate-300">
					{margin > 0 ? teamName : oppName} by {Math.abs(margin)}
				</span>
				<span>wins by {MAX_MARGIN}</span>
			</div>
		</div>
	);
}

/** Every change in the scenario, each with its own undo. */
function Changes({ data, scenario, update, setTeam }: { data: WhatIfData; scenario: Scenario; update: Props['update']; setTeam: (index: number) => void }) {
	const byId = useMemo(() => new Map(data.games.map(g => [g.id, g])), [data]);
	const upcomingById = useMemo(() => new Map(data.upcoming.map(g => [g.id, g])), [data]);
	if (changeCount(scenario) === 0) return null;
	const name = (i: number) => data.teams[i].name;
	const line = (awayPts: number, homePts: number, g: { home: number; away: number }) =>
		awayPts > homePts ? `${name(g.away)} ${awayPts}, ${name(g.home)} ${homePts}` : `${name(g.home)} ${homePts}, ${name(g.away)} ${awayPts}`;

	const items: { id: string; team: number; label: string; text: string; was?: string; undo: () => void }[] = [];
	for (const [id, edit] of Object.entries(scenario.edits)) {
		const g = byId.get(id);
		if (!g) continue;
		items.push({
			id,
			team: g.home,
			label: edit.type === 'remove' ? 'Removed' : 'Changed',
			text: edit.type === 'remove' ? line(g.awayPts, g.homePts, g) : line(edit.awayPts, edit.homePts, g),
			was: edit.type === 'score' ? line(g.awayPts, g.homePts, g) : undefined,
			undo: () => update(s => withoutEdit(s, id))
		});
	}
	for (const g of scenario.added)
		items.push({ id: g.id, team: g.home, label: 'Added', text: line(g.awayPts, g.homePts, g), undo: () => update(s => withRemoved(s, g.id, true)) });
	for (const [id, set] of Object.entries(scenario.future)) {
		const g = upcomingById.get(id);
		if (g) items.push({ id, team: g.home, label: 'Your pick', text: line(set.awayPts, set.homePts, g), undo: () => update(s => withoutFuture(s, id)) });
	}

	return (
		<div className={CARD}>
			<div className="flex items-center justify-between px-3 lg:px-4 py-2.5">
				<span className={LABEL}>
					Your changes <span className="text-slate-600">· {items.length}</span>
				</span>
				<button type="button" className={SMALL_BUTTON} onClick={() => update(s => ({ ...s, edits: {}, added: [], future: {} }))}>
					<RotateCcw className="size-3" /> Undo all
				</button>
			</div>
			<ul>
				{items.map(item => (
					<li key={item.id} className="flex items-center gap-2 px-3 lg:px-4 py-2 border-t border-white/[0.05] text-[12.5px]">
						<button type="button" onClick={() => setTeam(item.team)} className="min-w-0 flex-1 text-left cursor-pointer">
							<span className={`mr-1.5 text-[10.5px] font-medium ${item.label === 'Removed' ? 'text-rose-300' : 'text-violet-300'}`}>{item.label}</span>
							<span className={item.label === 'Removed' ? 'text-slate-400 line-through' : 'text-slate-200'}>{item.text}</span>
							{item.was && <span className="block text-[11px] text-slate-500">was {item.was}</span>}
						</button>
						<button type="button" aria-label="Undo this change" title="Undo this change" className={`${SMALL_BUTTON} px-1.5`} onClick={item.undo}>
							<X className="size-3" />
						</button>
					</li>
				))}
			</ul>
		</div>
	);
}
