import { getRecountPayload } from '@/lib/ap/data';
import Recount from '../components/Recount';
import { Empty } from '../components/shared';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'AP Poll Recount', description: 'Count the AP Top 25 again without outlier votes or the least accurate voters and see which teams move.' };

export default async function RecountPage({ searchParams }: { searchParams: Promise<{ season?: string; poll?: string; team?: string }> }) {
	const { season, poll, team } = await searchParams;
	const data = await getRecountPayload(season ? Number(season) : undefined, poll);
	return data ? <Recount data={data} openTeam={team} /> : <Empty>No AP ballots are loaded yet. Check back in a few minutes.</Empty>;
}
