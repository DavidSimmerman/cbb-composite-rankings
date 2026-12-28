// Checks the tip-off times on the team page (Next game card and Schedule tab): ESPN lists them in
// Eastern. The server sends Eastern whatever its own zone; the browser then shows the visitor's zone, all year.
//
//   node scripts/check-tip-times.mts
import assert from 'node:assert/strict';
import { mock, test } from 'node:test';
import { fileURLToPath } from 'node:url';
import { createJiti } from 'jiti';
import { AppRouterContext } from 'next/dist/shared/lib/app-router-context.shared-runtime.js';
import { createElement, type ComponentType } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';

const root = fileURLToPath(new URL('..', import.meta.url));
const jiti = createJiti(import.meta.url, { alias: { '@': root }, jsx: { runtime: 'automatic' }, fsCache: false });
const load = async (path: string) => (await jiti.import(`${root}${path}`)) as Record<string, ComponentType<object>>;
const { RankingsProvider } = await load('app/context/RankingsContext.tsx');
const { TeamProfileProvider } = await load('app/context/TeamProfileContext.tsx');
const { default: TeamSchedule } = await load('app/[teamKey]/components/TeamSchedule.tsx');
const { tipTime } = (await load('lib/games/tip-time.ts')) as unknown as {
	tipTime: (date: string, time: string | undefined, local: boolean) => string;
};
const { default: OverviewTab } = await load('app/[teamKey]/components/OverviewTab.tsx');

/** The text a tab shows for a team whose only game is at this time. As the server sends it. */
function shown(Tab: ComponentType<object>, date: string, time: string | undefined) {
	const game = { game_id: '1', date, homeAway: 'home', opp: '150', time, is_live: false };
	const profile = {
		team_key: 'kentucky',
		team_name: 'Kentucky',
		season: 27,
		latest_season: 27,
		available_seasons: [27],
		ratings_history: {},
		full_ratings: {},
		season_snapshots: [],
		schedule: [game],
		march_analysis: null,
		stat_sections: [],
		team_data: null
	};
	const page = createElement(TeamProfileProvider, { profile } as object, createElement(Tab));
	return renderToStaticMarkup(
		createElement(AppRouterContext.Provider, { value: {} as never }, createElement(RankingsProvider, { initial: [] } as object, page))
	).replace(/<[^>]+>/g, '|');
}

const TIMES: [listed: string, shown: string][] = [
	['7:00 PM', '7:00 PM ET'],
	['12:00 PM', '12:00 PM ET'],
	['11:30 AM', '11:30 AM ET'],
	// The stored clock, used when ESPN can't be reached (some Node versions put a narrow space before PM)
	['7:00 PM EST', '7:00 PM ET'],
	['7:00\u202fPM EST', '7:00 PM ET'],
	['7:00 PM EDT', '7:00 PM ET'],
	['TBD', 'TBD'],
	['Canceled', 'Canceled'],
	['Postponed', 'Postponed']
];

for (const date of ['2027-01-09', '2027-03-20']) {
	for (const zone of ['UTC', 'America/New_York', 'America/Los_Angeles']) {
		test(`game on ${date}, clock in ${zone}`, () => {
			const realZone = process.env.TZ;
			process.env.TZ = zone;
			mock.timers.enable({ apis: ['Date'], now: new Date(`${date}T15:00:00Z`) });
			try {
				for (const [listed, expected] of TIMES) {
					const schedule = shown(TeamSchedule, date, listed);
					assert.ok(schedule.includes(`|${expected}|`), `Schedule tab, "${listed}": no "${expected}" in ${schedule.slice(-420)}`);
					const next = shown(OverviewTab, date, listed);
					assert.ok(next.includes(` · ${expected}|`), `Next game card, "${listed}": no "${expected}" in ${next.slice(0, 160)}`);
				}
				assert.ok(!/undefined| ET/.test(shown(TeamSchedule, date, undefined)), 'Schedule tab, no time listed');
			} finally {
				mock.timers.reset();
				if (realZone === undefined) delete process.env.TZ;
				else process.env.TZ = realZone;
			}
		});
	}
}

// What the browser switches to: [visitor's zone, game date, listed Eastern time, shown]
const LOCAL: [string, string, string, string][] = [
	['America/New_York', '2027-01-09', '7:00 PM', '7:00 PM ET'],
	['America/New_York', '2027-03-20', '7:00 PM', '7:00 PM ET'],
	['America/Chicago', '2027-01-09', '7:00 PM EST', '6:00 PM CT'],
	['America/Chicago', '2027-03-20', '7:00 PM ET', '6:00 PM CT'],
	['America/Los_Angeles', '2027-03-20', '7:00 PM EDT', '4:00 PM PT'],
	['America/Los_Angeles', '2027-01-09', '12:00 PM', '9:00 AM PT'],
	// Arizona and Hawaii don't change their clocks
	['America/Phoenix', '2027-01-09', '7:00 PM', '5:00 PM MST'],
	['America/Phoenix', '2027-03-20', '7:00 PM', '4:00 PM MST'],
	['Pacific/Honolulu', '2027-01-09', '12:00 AM', '7:00 PM HST (Fri)'],
	['Europe/London', '2027-01-09', '7:00 PM', '12:00 AM GMT (Sun)'],
	['Europe/Berlin', '2027-01-09', '1:00 PM', '7:00 PM GMT+1'],
	['America/Chicago', '2027-01-09', 'TBD', 'TBD'],
	['America/Chicago', '2027-01-09', 'Final/OT', 'Final/OT'],
	['America/Chicago', '2027-01-09', '2nd · 3:12', '2nd · 3:12'],
	['America/Chicago', '2027-01-09', 'Postponed', 'Postponed']
];
for (const [zone, date, listed, expected] of LOCAL) {
	test(`visitor in ${zone}, ${date} ${listed}`, () => {
		const realZone = process.env.TZ;
		process.env.TZ = zone;
		try {
			assert.equal(tipTime(date, listed, true), expected);
		} finally {
			if (realZone === undefined) delete process.env.TZ;
			else process.env.TZ = realZone;
		}
	});
}
