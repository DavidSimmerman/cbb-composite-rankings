'use client';

import type { ModelKey } from '@/lib/whatif/models';
import { gameImpacts, outcomePreviews, type GameImpact, type OutcomePreview, type Scenario, type WhatIfData } from '@/lib/whatif/whatif';
import { useCallback, useEffect, useState } from 'react';

// Each game's impact is a re-run of all four models (about 5 ms). They are worked out a few at a
// time between frames so typing and the margin slider never wait on them.
const SLICE_MS = 8;

interface Job<T> {
	ids: string[];
	get: (id: string) => T | null;
}

/** Works a job out in slices. null until the first pass has finished. */
function useSliced<T>(start: () => Job<T>, team: number): Map<string, T> | null {
	const [done, setDone] = useState<{ team: number; values: Map<string, T> } | null>(null);

	useEffect(() => {
		let cancelled = false;
		let timer: ReturnType<typeof setTimeout>;
		let job: Job<T> | null = null;
		let next = 0;
		const values = new Map<string, T>();

		const slice = () => {
			if (cancelled) return;
			job ??= start();
			const started = performance.now();
			while (next < job.ids.length && performance.now() - started < SLICE_MS) {
				const id = job.ids[next++];
				const value = job.get(id);
				if (value) values.set(id, value);
			}
			if (next < job.ids.length) timer = setTimeout(slice, 0);
			else setDone({ team, values });
		};
		timer = setTimeout(slice, 0);
		return () => {
			cancelled = true;
			clearTimeout(timer);
		};
	}, [start, team]);

	// The last finished pass stays up while the next one runs, unless it was for another team
	return done && done.team === team ? done.values : null;
}

/** Impact of each of the team's games, by game id. null until the first pass has finished. */
export function useGameImpacts(data: WhatIfData, scenario: Scenario, anchored: boolean, sources: ModelKey[], team: number): Map<string, GameImpact> | null {
	const start = useCallback(() => {
		const job = gameImpacts(data, scenario, { anchored, sources }, team);
		return { ids: job.ids, get: job.impactOf };
	}, [data, scenario, anchored, sources, team]);
	return useSliced(start, team);
}

/** What a win and a loss would do, for each of the team's games not played yet with no result set. */
export function useOutcomePreviews(data: WhatIfData, scenario: Scenario, anchored: boolean, sources: ModelKey[], team: number): Map<string, OutcomePreview> | null {
	const start = useCallback(() => {
		const job = outcomePreviews(data, scenario, { anchored, sources }, team);
		return { ids: job.ids, get: job.previewOf };
	}, [data, scenario, anchored, sources, team]);
	return useSliced(start, team);
}
