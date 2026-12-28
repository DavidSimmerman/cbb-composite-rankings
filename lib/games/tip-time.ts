import { useSyncExternalStore } from 'react';

const ET = 'America/New_York';
const clockIn = (at: Date, timeZone?: string) =>
	at.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit', timeZone }).replace(/\s/g, ' ');

/** "CT", "PT"...; zones without a US-style short name read "GMT+1" */
function zoneLabel(at: Date) {
	const name = (timeZoneName: 'shortGeneric' | 'short') =>
		new Intl.DateTimeFormat('en-US', { timeZoneName }).formatToParts(at).find(p => p.type === 'timeZoneName')?.value ?? '';
	const generic = name('shortGeneric');
	return generic.length <= 4 ? generic : name('short');
}

/**
 * A game's tip time, from its Eastern date and time: "7:00 PM" (ESPN's schedule), "7:00 PM EST" (a stored
 * game's clock) or "7:00 PM ET" (scoreboard and game page).
 * Eastern unless `local`, which gives the visitor's own zone and names the day when it isn't the game's
 * Eastern date. TBD, Postponed, Final etc. stay as they are.
 */
export function tipTime(date: string, time: string | undefined, local: boolean) {
	const m = time?.match(/^(\d{1,2}):(\d{2})\s*([AP])M(?:\s*E[SD]?T)?$/);
	if (!m) return time ?? '';
	const listed = `${m[1]}:${m[2]} ${m[3]}M`;
	const hour = (Number(m[1]) % 12) + (m[3] === 'P' ? 12 : 0);
	// Eastern is 5 hours behind UTC in winter and 4 from mid-March: take the one that reads back as listed
	const at = ['-05:00', '-04:00']
		.map(offset => new Date(`${date}T${String(hour).padStart(2, '0')}:${m[2]}:00${offset}`))
		.find(d => !Number.isNaN(d.getTime()) && clockIn(d, ET) === listed);
	if (!local || !at) return `${listed} ET`;
	const day = at.toLocaleDateString('en-CA') === date ? '' : ` (${at.toLocaleDateString('en-US', { weekday: 'short' })})`;
	return `${clockIn(at)} ${zoneLabel(at)}${day}`;
}

const never = () => () => {};
/** Tip time in the visitor's zone. The server can't know it, so the page arrives in Eastern and switches on load. */
export function useTipTime(date: string, time: string | undefined) {
	const local = useSyncExternalStore(never, () => true, () => false);
	return tipTime(date, time, local);
}
