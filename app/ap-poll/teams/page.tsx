import { getTeamListPayload } from '@/lib/ap/data';
import { Empty } from '../components/shared';
import TeamList from '../components/TeamList';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'AP Poll Votes by Team', description: 'Where AP voters have every team, who voted where, and which teams they disagree on.' };

export default async function ApTeamsPage() {
	const data = await getTeamListPayload();
	return data ? <TeamList data={data} /> : <Empty>No AP ballots are loaded yet. Check back in a few minutes.</Empty>;
}
