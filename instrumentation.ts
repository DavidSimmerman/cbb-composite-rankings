export async function register() {
	if (process.env.NEXT_RUNTIME === 'nodejs') {
		// Bring the database schema up to date before anything uses it (scripts/migrations/*.sql)
		const { runMigrations } = await import('./lib/migrations');
		await runMigrations();

		const cron = await import('node-cron');
		const { updateRankings } = await import('./lib/rankings/rankings');

		cron.schedule('0 0,2,6,12,14,17,19,20,21,22,23 * * *', () => {
			updateRankings(['kenpom', 'evanmiya', 'barttorvik', 'net']);
		});

		cron.schedule('0 15,16 * * 0,6', () => {
			updateRankings(['kenpom', 'evanmiya', 'barttorvik', 'net']);
		});

		const { updateApPollRankings } = await import('./lib/espn/ap-poll');

		cron.schedule('0 14,15,16,17 * * 1', () => {
			updateApPollRankings();
		});

		// Every voter's ballot (AP poll page). The first start loads the past seasons; after that, new
		// polls come out Monday around noon Eastern and the ballots follow during the day.
		const { syncApBallots } = await import('./lib/ap/sync');
		const syncBallots = () => syncApBallots().catch(e => console.error('[ap ballots] failed:', e));
		setTimeout(syncBallots, 20_000);
		cron.schedule('15 * * * 1', syncBallots);
		cron.schedule('15 7 * * 0,2-6', syncBallots);

		const { updateEspnStats } = await import('./lib/espn/espn-stats');

		cron.schedule('0 6 * * *', () => {
			updateEspnStats();
		});

		const { saveScoreboardGames, refreshSlate } = await import('./lib/espn/scoreboard');

		// Current betting lines and pre-game model predictions for today's and tomorrow's games
		// (Eastern dates), so every game has a prediction saved before it tips off
		cron.schedule('20 * * * *', async () => {
			const etDate = (offsetDays: number) => {
				const d = new Date(Date.now() + offsetDays * 86_400_000);
				return d.toLocaleDateString('en-CA', { timeZone: 'America/New_York' }).replace(/-/g, '');
			};
			await refreshSlate(etDate(0));
			if (new Date().getHours() % 6 === 0) await refreshSlate(etDate(1));
		});

		cron.schedule('0 6 * * *', () => {
			const yesterday = new Date();
			yesterday.setDate(yesterday.getDate() - 1);
			const date = yesterday.toISOString().split('T')[0].replace(/-/g, '');
			saveScoreboardGames(date);
		});

		// Custom Adjustments needs every finished game of the season with its neutral-site flag, and the
		// games still to be played. Fill any holes shortly after start, then each morning once
		// yesterday's games are in.
		const { syncSeasonGames, syncUpcomingGames } = await import('./lib/whatif/sync');
		const syncGames = () =>
			syncSeasonGames()
				.then(() => syncUpcomingGames())
				.catch(e => console.error('[whatif sync] failed:', e));
		setTimeout(syncGames, 60_000);
		cron.schedule('30 6 * * *', syncGames);

		// The March pages are worked out from every game's box score: both teams' totals and every
		// player's line, games against teams outside Division I included. Fill what is missing
		// shortly after start (the first start reads the whole season, about ten minutes), then each
		// morning; the last three days are read again every time.
		const { syncBoxScores } = await import('./lib/march/box-sync');
		const syncBoxes = () => syncBoxScores().catch(e => console.error('[box scores] failed:', e));
		setTimeout(syncBoxes, 90_000);
		cron.schedule('45 6 * * *', syncBoxes);

		const { updateTeamData } = await import('./lib/espn/espn-team-data');

		cron.schedule('0 0 1 * *', () => {
			updateTeamData();
		});
	}
}
