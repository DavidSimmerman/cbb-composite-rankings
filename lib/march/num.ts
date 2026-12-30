// Rounding the way the research's Python did, so the live numbers match it to the last digit.

/**
 * Rounds to `places` decimals. A value exactly halfway goes to the even digit (15.25 -> 15.2), as
 * Python's round() does; everything else rounds to the nearest. Not a number -> 0.
 */
export function round(v: number, places = 0): number {
	if (!Number.isFinite(v)) return 0;
	// toFixed works from the number's exact value, so a true tie shows as a 5 followed by zeros
	const exact = Math.abs(v).toFixed(places + 30);
	const cut = exact.length - 30;
	const rest = exact.slice(cut);
	const kept = exact.slice(0, cut).replace('.', '');
	if (rest[0] === '5' && /^0*$/.test(rest.slice(1)) && Number(kept[kept.length - 1]) % 2 === 0)
		return Math.sign(v) * Number(exact.slice(0, cut));
	return +v.toFixed(places);
}
