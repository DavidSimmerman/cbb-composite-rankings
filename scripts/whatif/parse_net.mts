// Turns a saved copy of the NCAA's NET page into .whatif-cache/net/<season>.json ({date: {team_key: rank}}).
// Keyed by the "through games" date.
//
//   curl -s https://www.ncaa.com/rankings/basketball-men/d1/ncaa-mens-basketball-net-rankings -o page.html
//   node --import tsx scripts/whatif/parse_net.mts page.html 2027
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { netTeamKey } from '../../lib/rankings/net-teams';

const [file, season] = process.argv.slice(2);
const html = readFileSync(file, 'utf8');
const through = html.match(/Through Games ([A-Za-z]+)\.? (\d{1,2}),? (\d{4})/);
if (!through) throw new Error('no "Through Games" date on the page');
const date = new Date(`${through[1]} ${through[2]} ${through[3]} 12:00 UTC`).toISOString().slice(0, 10);

const ranks: Record<string, number> = {};
for (const row of html.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs)) {
	const cells = [...row[1].matchAll(/<td[^>]*>(.*?)<\/td>/gs)].map(c =>
		c[1].replace(/<[^>]+>/g, '').replaceAll('&amp;', '&').replaceAll('&#039;', "'").trim()
	);
	if (cells.length >= 13 && /^\d+$/.test(cells[0])) ranks[netTeamKey(cells[1])] = Number(cells[0]);
}

const out = join(process.cwd(), '.whatif-cache', 'net', `${season}.json`);
const all = existsSync(out) ? JSON.parse(readFileSync(out, 'utf8')) : {};
all[date] = ranks;
writeFileSync(out, JSON.stringify(all));
console.log(`${date}: ${Object.keys(ranks).length} teams -> ${out}`);
