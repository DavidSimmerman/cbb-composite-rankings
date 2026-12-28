'use client';

import TeamVotes from '@/app/ap-poll/components/TeamVotes';
import { useTeamProfile } from '@/app/context/TeamProfileContext';
import type { TeamPayload } from '@/lib/ap/types';
import { useEffect, useState } from 'react';

// AP Votes: loaded when the tab opens, for the season the page shows
export default function ApTab() {
	const { team_key, team_name, season } = useTeamProfile();
	const [loaded, setLoaded] = useState<{ key: string; data: TeamPayload | null | 'error' } | null>(null);
	const key = `${team_key}/${season}`;

	useEffect(() => {
		let live = true;
		fetch(`/api/ap-poll/team?team=${encodeURIComponent(team_key)}&season=${season}`)
			.then(r => (r.ok ? r.json() : Promise.reject(new Error(String(r.status)))))
			.then((data: TeamPayload | null) => live && setLoaded({ key, data }))
			.catch(() => live && setLoaded({ key, data: 'error' }));
		return () => {
			live = false;
		};
	}, [team_key, season, key]);

	if (loaded?.key !== key) return <p className="py-10 text-center text-[13.5px] text-slate-500">Loading AP votes</p>;
	if (loaded.data === 'error') return <p className="py-10 text-center text-[13.5px] text-slate-400">AP votes could not be loaded. Reload the page to try again.</p>;
	if (!loaded.data) return <p className="py-10 text-center text-[13.5px] text-slate-400">No AP voter has ranked {team_name} since 2014, the first season with public ballots.</p>;
	return <TeamVotes key={key} data={loaded.data} />;
}
