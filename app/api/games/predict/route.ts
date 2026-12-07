import { NextRequest, NextResponse } from 'next/server';
import { PostgresService } from '@/lib/database';
import { fetchModelPrediction } from '@/lib/games/model';

// ?home=&away=, or ?game=<espn game id> to predict that game with ESPN's own home and away teams,
// exactly as the game page does (a neutral-site game still has an ESPN "home" team, and the model
// gives the home side an edge, so guessing home/away would give a different number).
export async function GET(request: NextRequest) {
	const params = request.nextUrl.searchParams;
	let homeTeamKey = params.get('home');
	let awayTeamKey = params.get('away');
	const gameId = params.get('game');

	if (gameId) {
		const rows = await PostgresService.getInstance()
			.query<{ home_team_key: string; away_team_key: string }>(
				'SELECT home_team_key, away_team_key FROM espn_games WHERE game_id = $1',
				[gameId]
			)
			.catch(() => []);
		if (rows[0]?.home_team_key && rows[0]?.away_team_key) {
			homeTeamKey = rows[0].home_team_key;
			awayTeamKey = rows[0].away_team_key;
		}
	}

	if (!homeTeamKey || !awayTeamKey) {
		return NextResponse.json({ error: 'Missing home and/or away team key params' }, { status: 400 });
	}

	// Same call and cache as the game page, so both show the same number
	const prediction = await fetchModelPrediction(homeTeamKey, awayTeamKey);
	if (!prediction) return NextResponse.json({ error: 'Prediction service unavailable' }, { status: 503 });
	return NextResponse.json(prediction);
}
