import { getWhatIfPayload } from '@/lib/whatif/data';
import { NextResponse } from 'next/server';

// One season's games and ratings for the What-If page (lib/whatif/data.ts). The page fetches it in
// the browser and runs the models there.
export async function GET() {
	try {
		return NextResponse.json(await getWhatIfPayload(), {
			headers: { 'Cache-Control': 'public, max-age=60, s-maxage=300, stale-while-revalidate=3600' }
		});
	} catch (err) {
		console.error('Custom adjustments data error:', err);
		return NextResponse.json({ error: 'Failed to load custom adjustments data' }, { status: 500 });
	}
}
