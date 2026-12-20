// Scenario edits as pure updates: change a score, drop a game, add one, set a game not played yet, undo.
import type { AddedGame, Scenario, WhatIfGame } from '@/lib/whatif/whatif';

export type AnyGame = WhatIfGame | AddedGame;

/** A game's score with the scenario's edit applied. */
export function effectiveScore(s: Scenario, g: AnyGame): { homePts: number; awayPts: number; removed: boolean } {
	const edit = s.edits[g.id];
	if (edit?.type === 'score') return { homePts: edit.homePts, awayPts: edit.awayPts, removed: false };
	return { homePts: g.homePts, awayPts: g.awayPts, removed: edit?.type === 'remove' };
}

export function withoutEdit(s: Scenario, id: string): Scenario {
	const edits = { ...s.edits };
	delete edits[id];
	return { ...s, edits };
}

/** Set a game's score. Setting a real game back to its actual score clears the edit. */
export function withScore(s: Scenario, g: AnyGame, homePts: number, awayPts: number, added: boolean): Scenario {
	if (added) return { ...s, added: s.added.map(a => (a.id === g.id ? { ...a, homePts, awayPts } : a)) };
	if (homePts === g.homePts && awayPts === g.awayPts) return withoutEdit(s, g.id);
	return { ...s, edits: { ...s.edits, [g.id]: { type: 'score', homePts, awayPts } } };
}

export function withRemoved(s: Scenario, id: string, added: boolean): Scenario {
	if (added) return { ...s, added: s.added.filter(a => a.id !== id) };
	return { ...s, edits: { ...s.edits, [id]: { type: 'remove' } } };
}

/** Set the result of a game that has not been played. */
export function withFuture(s: Scenario, id: string, homePts: number, awayPts: number): Scenario {
	return { ...s, future: { ...s.future, [id]: { homePts, awayPts } } };
}

export function withoutFuture(s: Scenario, id: string): Scenario {
	const future = { ...s.future };
	delete future[id];
	return { ...s, future };
}

export const changeCount = (s: Scenario) => Object.keys(s.edits).length + s.added.length + Object.keys(s.future).length;
