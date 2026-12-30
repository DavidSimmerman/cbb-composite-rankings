import { readFile } from 'node:fs/promises';
import type { MarchData, MarchTeam } from './types';

/**
 * The March pages' data for the season in progress: built from the box scores, the rankings and
 * the projected field (./live.ts gathers them, ./build.ts does the work), kept in memory for ten
 * minutes. Once it has been built, a visitor never waits for it again: an old copy is served while
 * the new one is made.
 *
 * MARCH_FIXTURE=<file> reads a saved payload instead (for working on the pages without a database).
 */
const KEEP = 10 * 60_000;

let cached: { at: number; data: MarchData } | null = null;
let building: Promise<MarchData | null> | null = null;
let gettingReady = false;
/** When the last try came back empty with no earlier copy to serve: it is not tried again for half a minute, so a failure never slows every team page. */
let emptyAt = 0;
const RETRY = 30_000;

async function build(): Promise<MarchData | null> {
	try {
		if (process.env.MARCH_FIXTURE) return JSON.parse(await readFile(process.env.MARCH_FIXTURE, 'utf8')) as MarchData;
		const [live, { buildMarchData }] = await Promise.all([import('./live'), import('./build')]);
		try {
			const inputs = await live.loadMarchInputs();
			gettingReady = false;
			return buildMarchData(inputs);
		} catch (e) {
			if (!(e instanceof live.BoxScoresNotReady)) throw e;
			gettingReady = true;
			return null;
		}
	} catch (e) {
		console.error('[march] could not build the March data:', e);
		return null;
	}
}

/** True when the last try found the season's box scores still being read in (the first start of a season, about ten minutes). */
export const marchGettingReady = () => gettingReady && !cached;

function refresh(): Promise<MarchData | null> {
	building ??= build()
		.then(data => {
			// a failed build keeps the last good copy, and is tried again in a minute
			if (data) cached = { at: Date.now(), data };
			else if (cached) cached.at = Date.now() - KEEP + 60_000;
			else emptyAt = Date.now();
			return data;
		})
		.finally(() => (building = null));
	return building;
}

/** Everything the March pages show, or null when there is nothing to show yet. */
export async function getMarchData(): Promise<MarchData | null> {
	if (cached) {
		if (Date.now() - cached.at >= KEEP) void refresh();
		return cached.data;
	}
	if (!building && Date.now() - emptyAt < RETRY) return null;
	return refresh();
}

/** One team's entry, or null if it is not in the projected field. */
export async function getMarchTeam(teamKey: string): Promise<{ data: MarchData; team: MarchTeam } | null> {
	const data = await getMarchData();
	const team = data?.teams.find(t => t.k === teamKey);
	return data && team ? { data, team } : null;
}
