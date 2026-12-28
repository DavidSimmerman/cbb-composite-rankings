import { getConferencePayload } from '@/lib/ap/data';
import ConferenceLeans from '../components/ConferenceLeans';
import { Empty } from '../components/shared';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'AP Poll Conference Bias', description: 'Which AP voters rank a whole conference higher or lower than everyone else, team by team.' };

export default async function ApConferencesPage({ searchParams }: { searchParams: Promise<{ conf?: string; season?: string }> }) {
	const { conf, season } = await searchParams;
	const data = await getConferencePayload(conf, season === 'all' ? null : season ? Number(season) : undefined);
	return data ? <ConferenceLeans data={data} /> : <Empty>No AP ballots are loaded yet. Check back in a few minutes.</Empty>;
}
