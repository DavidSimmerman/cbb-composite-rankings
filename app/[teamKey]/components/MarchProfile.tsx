'use client';

import { useTeamProfile } from '@/app/context/TeamProfileContext';
import TeamMarch from '@/app/march/components/TeamMarch';
import type { MarchTeamView } from '@/lib/march/format';
import type { ParsedTeamProfile } from '@/lib/rankings/profile';
import { seasonLabel } from '@/lib/season';
import { Lock } from 'lucide-react';

// Late December: by then Bracket Matrix averages dozens of brackets for the season
const MARCH_PROFILE_OPENS = { month: 11, day: 28 }; // Dec 28 (0-based month)

const opensOn = (season: number) => new Date(Date.UTC(1999 + season, MARCH_PROFILE_OPENS.month, MARCH_PROFILE_OPENS.day));

/** hidden: past seasons, or a team not in the projected field (`march` is null); locked: before Dec 28; ready: show it */
export function marchState(profile: ParsedTeamProfile, march: MarchTeamView | null): 'hidden' | 'locked' | 'ready' {
	if (profile.season !== profile.latest_season) return 'hidden';
	if (new Date() < opensOn(profile.season)) return 'locked';
	return march ? 'ready' : 'hidden';
}

// The team's March tab: the same numbers as /march, for one team (TeamMarch)
export default function MarchProfile({ march }: { march: MarchTeamView | null }) {
	const profile = useTeamProfile();
	const state = marchState(profile, march);

	if (state === 'locked') {
		const opens = opensOn(profile.season);
		return (
			<div className="rounded-xl border border-dashed border-white/10 px-4 py-8 flex flex-col items-center text-center gap-2">
				<div className="size-9 grid place-items-center rounded-lg bg-white/[0.04]">
					<Lock className="size-[15px] text-slate-400" />
				</div>
				<div className="text-white font-medium text-[14px]">Come back later in the season</div>
				<div className="max-w-md text-[12.5px] text-slate-500">
					The {seasonLabel(profile.season)} March profile (tournament odds, playstyle adjustment and champion checklist) opens{' '}
					{opens.toLocaleDateString('en-US', { month: 'long', day: 'numeric', timeZone: 'UTC' })}, once there are
					enough projected brackets for seeds to mean something.
				</div>
			</div>
		);
	}

	if (state !== 'ready' || !march) return null;

	return <TeamMarch view={march} />;
}
