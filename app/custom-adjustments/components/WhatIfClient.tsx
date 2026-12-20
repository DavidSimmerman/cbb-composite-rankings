'use client';

import type { Model } from '@/app/components/models';
import BrandLogo from '@/components/BrandLogo';
import { seasonLabel } from '@/lib/season';
import type { ModelKey } from '@/lib/whatif/models';
import {
	computeWhatIf,
	DEFAULT_SCENARIO,
	gameCounts,
	isDefaultScenario,
	MODEL_KEYS,
	publishedModels,
	recreationAccuracy,
	scenarioGames,
	unpackPayload,
	type Scenario,
	type WhatIfData,
	type WhatIfPayload
} from '@/lib/whatif/whatif';
import { RotateCcw } from 'lucide-react';
import { useDeferredValue, useEffect, useMemo, useState } from 'react';
import AccuracyCard from './AccuracyCard';
import { changeCount } from './edits';
import GamesPanel from './GamesPanel';
import ResultsTable from './ResultsTable';
import SettingsPanel, { settingsAreDefault } from './SettingsPanel';
import { Segmented, SMALL_BUTTON } from './ui';
import { useGameImpacts, useOutcomePreviews } from './useGameImpacts';

type Load = { data: WhatIfData } | { error: true } | null;

export default function WhatIfClient() {
	const [load, setLoad] = useState<Load>(null);
	const [attempt, setAttempt] = useState(0);

	useEffect(() => {
		let cancelled = false;
		fetch('/api/whatif')
			.then(r => {
				if (!r.ok) throw new Error(`custom adjustments data ${r.status}`);
				return r.json() as Promise<WhatIfPayload>;
			})
			.then(p => !cancelled && setLoad({ data: unpackPayload(p) }))
			.catch(() => !cancelled && setLoad({ error: true }));
		return () => {
			cancelled = true;
		};
	}, [attempt]);

	if (!load) {
		return (
			<div className="flex-1 grid place-items-center" aria-label="Loading games and ratings">
				<BrandLogo animated className="w-[min(340px,72vw)]" />
			</div>
		);
	}
	if ('error' in load) {
		return (
			<div className="flex-1 grid place-items-center px-6 text-center">
				<div>
					<p className="text-slate-300">The season&apos;s games could not be loaded.</p>
					<button
						type="button"
						className={`${SMALL_BUTTON} mt-3 h-9 px-4 text-[13px]`}
						onClick={() => {
							setLoad(null);
							setAttempt(a => a + 1);
						}}
					>
						Try again
					</button>
				</div>
			</div>
		);
	}
	if (load.data.games.length === 0) {
		return <div className="flex-1 grid place-items-center px-6 text-center text-slate-400">No games have been played yet this season. Check back after opening night.</div>;
	}
	return <Workspace data={load.data} />;
}

// ── What the browser remembers between visits ──

interface Saved {
	scenario: Scenario;
	anchored: boolean;
	/** Models picked for the composite; null: the ones the real composite uses (publishedModels) */
	sources: ModelKey[] | null;
	team: number;
}

const storageKey = (season: number) => `whatif:v1:${season}`;

function defaultTeam(data: WhatIfData): number {
	const ratings = data.published.kp?.rating;
	if (!ratings) return 0;
	let best = 0;
	ratings.forEach((r, i) => {
		if (r != null && r > (ratings[best] ?? -Infinity)) best = i;
	});
	return best;
}

function loadSaved(data: WhatIfData): Saved {
	const fresh: Saved = { scenario: DEFAULT_SCENARIO, anchored: true, sources: null, team: defaultTeam(data) };
	try {
		const raw = JSON.parse(localStorage.getItem(storageKey(data.season)) ?? 'null') as (Partial<Saved> & { teamKey?: string; v?: number }) | null;
		if (!raw?.scenario) return fresh;
		const ids = new Set(data.games.map(g => g.id));
		const unplayed = new Set(data.upcoming.map(g => g.id));
		const n = data.teams.length;
		const s = { ...DEFAULT_SCENARIO, ...raw.scenario };
		const scenario: Scenario = {
			...s,
			venues: { ...DEFAULT_SCENARIO.venues, ...s.venues },
			// games and teams can change between visits: keep only what still exists
			edits: Object.fromEntries(Object.entries(s.edits ?? {}).filter(([id]) => ids.has(id))),
			added: (s.added ?? []).filter(g => g.home >= 0 && g.home < n && g.away >= 0 && g.away < n && g.home !== g.away),
			// a result set for a game that has since been played (or dropped from the schedule) is let go
			future: Object.fromEntries(Object.entries(s.future ?? {}).filter(([id]) => unplayed.has(id)))
		};
		// Before v2 the list was always saved, so all four meant "nothing picked"
		const picked = Array.isArray(raw.sources) && (raw.v === 2 || raw.sources.length < MODEL_KEYS.length) ? MODEL_KEYS.filter(k => raw.sources!.includes(k)) : [];
		const team = data.teams.findIndex(t => t.key === raw.teamKey);
		return { scenario, anchored: raw.anchored !== false, sources: picked.length ? picked : null, team: team >= 0 ? team : fresh.team };
	} catch {
		return fresh;
	}
}

function recordsOf(teamCount: number, games: { home: number; away: number; homePts: number; awayPts: number }[]): string[] {
	const wins = new Int32Array(teamCount);
	const losses = new Int32Array(teamCount);
	for (const g of games) {
		const homeWon = g.homePts > g.awayPts;
		(homeWon ? wins : losses)[g.home]++;
		(homeWon ? losses : wins)[g.away]++;
	}
	return Array.from(wins, (w, i) => `${w}-${losses[i]}`);
}

type Tab = 'games' | 'settings' | 'rankings';

function Workspace({ data }: { data: WhatIfData }) {
	// Rendered in the browser only (after the fetch), so reading localStorage here is safe
	const [initial] = useState(() => loadSaved(data));
	const [scenario, setScenario] = useState(initial.scenario);
	const [anchored, setAnchored] = useState(initial.anchored);
	const [pickedSources, setPickedSources] = useState(initial.sources);
	const sources = useMemo(() => pickedSources ?? publishedModels(data), [pickedSources, data]);
	const [team, setTeam] = useState(initial.team);
	const [tab, setTab] = useState<Tab>('games');

	useEffect(() => {
		try {
			localStorage.setItem(storageKey(data.season), JSON.stringify({ v: 2, scenario, anchored, sources: pickedSources, teamKey: data.teams[team]?.key }));
		} catch {
			// private browsing: nothing is remembered, everything still works
		}
	}, [data, scenario, anchored, pickedSources, team]);

	// The models re-run a beat behind typing and slider drags, so the controls stay smooth
	const liveScenario = useDeferredValue(scenario);
	const result = useMemo(() => computeWhatIf(data, liveScenario, { anchored, sources }), [data, liveScenario, anchored, sources]);
	const impacts = useGameImpacts(data, liveScenario, anchored, sources, team);
	const previews = useOutcomePreviews(data, liveScenario, anchored, sources, team);
	const accuracy = useMemo(() => recreationAccuracy(data), [data]);
	const records = useMemo(
		() => ({ now: recordsOf(data.teams.length, data.games), whatIf: recordsOf(data.teams.length, scenarioGames(data, liveScenario)) }),
		[data, liveScenario]
	);
	const touched = useMemo(() => {
		const set = new Set<number>();
		const byId = new Map(data.games.map(g => [g.id, g]));
		for (const g of [...Object.keys(scenario.edits).map(id => byId.get(id)), ...scenario.added, ...data.upcoming.filter(u => scenario.future[u.id])]) {
			if (!g) continue;
			set.add(g.home);
			set.add(g.away);
		}
		return set;
	}, [data, scenario.edits, scenario.added, scenario.future]);
	// Games in the run that were never really played: added ones and results set for games to come
	const ownGames = useMemo(
		() =>
			liveScenario.added.filter(g => gameCounts(data, liveScenario, g)).length +
			data.upcoming.filter(g => liveScenario.future[g.id] && gameCounts(data, liveScenario, g)).length,
		[data, liveScenario]
	);

	// A model with nothing published this season is shown from the recreation alone
	const estimated = useMemo(() => (anchored ? MODEL_KEYS.filter(k => result.models[k] && !result.models[k]!.anchored) : []) as Model[], [anchored, result]);

	const changes = changeCount(scenario);
	const unchanged = isDefaultScenario(scenario);
	// The composite is the real one only while it is made of the models the real one uses
	const realComposite = sources.join() === publishedModels(data).join();
	const pickTeam = (index: number) => {
		setTeam(index);
		setTab('games');
	};

	const summary = [
		changes ? `${changes} game ${changes === 1 ? 'change' : 'changes'}` : null,
		settingsAreDefault(scenario) && realComposite ? null : 'custom settings'
	].filter(Boolean);

	return (
		<div className="relative flex-1 min-h-0 flex flex-col">
			<div className="px-4 lg:px-6 pt-1 lg:pt-6 pb-2 lg:pb-4 flex items-end justify-between gap-4">
				<div>
					<div className="hidden lg:block text-[12px] text-violet-300/80 font-medium tracking-wide">{seasonLabel(data.season)} · recreated models</div>
					<h1 className="sr-only lg:not-sr-only text-[30px] font-semibold tracking-tight text-white leading-tight lg:mt-1">Custom Adjustments</h1>
					<p className="hidden lg:block mt-1 text-[13px] text-slate-400">
						Flip a result, change a score, drop a game, set a game that hasn&apos;t been played or narrow the dates, and see where each model would rank every team.
					</p>
				</div>
				<div className="flex w-full lg:w-auto items-center justify-between lg:justify-end gap-3 text-[12px]">
					<span className={unchanged && realComposite ? 'text-slate-500' : 'text-violet-300'}>{unchanged && realComposite ? 'Showing the real season' : summary.join(' · ')}</span>
					<button
						type="button"
						className={`${SMALL_BUTTON} h-8 px-2.5`}
						disabled={unchanged && realComposite}
						onClick={() => {
							setScenario(DEFAULT_SCENARIO);
							setPickedSources(null);
						}}
					>
						<RotateCcw className="size-3" /> Start over
					</button>
				</div>
			</div>

			{/* Phones: one panel at a time */}
			<div className="lg:hidden px-4 pb-3">
				<Segmented
					stretch
					value={tab}
					onChange={setTab}
					options={[
						{ key: 'games', label: 'Games' },
						{ key: 'settings', label: 'Settings' },
						{ key: 'rankings', label: 'Rankings' }
					]}
				/>
			</div>

			<div className="flex-1 min-h-0 flex lg:gap-4 lg:px-6 lg:pb-6">
				<aside className={`${tab === 'games' ? 'flex' : 'hidden'} lg:flex flex-col gap-3 w-full lg:w-[360px] xl:w-[390px] shrink-0 min-h-0 overflow-y-auto px-4 lg:px-0 pb-4 lg:pb-0`}>
					<GamesPanel
						data={data}
						scenario={scenario}
						update={setScenario}
						result={result}
						team={team}
						setTeam={setTeam}
						records={records}
						impacts={impacts}
						previews={previews}
					/>
					<div className="hidden lg:block">
						<AccuracyCard data={data} accuracy={accuracy} />
					</div>
				</aside>

				<section className={`${tab === 'games' ? 'hidden' : 'flex'} lg:flex flex-col flex-1 min-w-0 min-h-0`}>
					<div className={`${tab === 'settings' ? 'flex' : 'hidden'} lg:block flex-col gap-3 min-h-0 overflow-y-auto lg:overflow-visible px-4 lg:px-0 pb-4 lg:pb-3`}>
						<SettingsPanel data={data} scenario={scenario} update={setScenario} sources={sources} setSources={setPickedSources} />
						<div className="lg:hidden">
							<AccuracyCard data={data} accuracy={accuracy} />
						</div>
					</div>
					<div className={`${tab === 'rankings' ? 'flex' : 'hidden'} lg:flex flex-col flex-1 min-h-0`}>
						<ResultsTable
							data={data}
							result={result}
							unchanged={unchanged}
							touched={touched}
							team={team}
							onPick={pickTeam}
							records={records}
							gamesTotal={data.games.length}
							ownGames={ownGames}
							estimated={estimated}
							anchored={anchored}
							setAnchored={setAnchored}
						/>
					</div>
				</section>
			</div>
		</div>
	);
}
