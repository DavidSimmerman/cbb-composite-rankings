import { getVoterPayload } from '@/lib/ap/data';
import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import VoterProfile from '../../components/VoterProfile';

export const dynamic = 'force-dynamic';

interface Props {
	params: Promise<{ voter: string }>;
	searchParams: Promise<{ season?: string }>;
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
	const data = await getVoterPayload((await params).voter);
	return data ? { title: `${data.name} AP Poll Ballots`, description: `${data.name}'s AP Top 25 ballots, accuracy score, and the teams they rank higher or lower than other voters.` } : {};
}

export default async function VoterPage({ params, searchParams }: Props) {
	const { season } = await searchParams;
	const data = await getVoterPayload((await params).voter, season ? Number(season) : undefined);
	if (!data) notFound();
	return <VoterProfile key={`${data.id}-${data.season}`} data={data} />;
}
