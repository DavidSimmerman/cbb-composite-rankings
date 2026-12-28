import { getTeamPayload } from '@/lib/ap/data';
import { NextResponse, type NextRequest } from 'next/server';

// The AP Votes tab of a team page. null = no AP voter has ranked the team since 2014.
export async function GET(req: NextRequest) {
	const team = req.nextUrl.searchParams.get('team');
	const season = Number(req.nextUrl.searchParams.get('season'));
	if (!team) return NextResponse.json({ error: 'team is required' }, { status: 400 });
	try {
		return NextResponse.json(await getTeamPayload(team, season || undefined), {
			headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600' }
		});
	} catch (err) {
		console.error('AP votes error:', err);
		return NextResponse.json({ error: 'Failed to load AP votes' }, { status: 500 });
	}
}
