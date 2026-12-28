import { getVotersPayload } from '@/lib/ap/data';
import { Empty } from './components/shared';
import VoterList from './components/VoterList';

export const dynamic = 'force-dynamic';

export const metadata = {
	title: 'AP Poll Voters',
	description: 'How accurate every AP Top 25 voter is, which teams they rank too high or too low, and every ballot since 2014.'
};

export default async function ApPollPage({ searchParams }: { searchParams: Promise<{ season?: string }> }) {
	const { season } = await searchParams;
	const data = await getVotersPayload(season ? Number(season) : undefined);
	return data ? <VoterList data={data} /> : <Empty>No AP ballots are loaded yet. Check back in a few minutes.</Empty>;
}
