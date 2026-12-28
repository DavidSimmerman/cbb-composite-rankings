// Turns downloaded College Poll Tracker pages into scripts/data/ap-ballots.json.gz, the past seasons
// the app loads on first start. Pages: <dir>/m_<year>_<week>.html (poll) and g_<year>_<week>.html (ballots).
//   node --import tsx scripts/ap/build-seed.mts <dir>
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { ESPN_TEAM_IDS } from '../../lib/espn/espn-team-ids';
import { parseBallots, parsePoll } from '../../lib/ap/tracker';

const dir = process.argv[2];
const teams: string[] = [];
const voters: [string, string, string][] = [];
const at = <T,>(list: T[], find: (x: T) => boolean, item: T) => {
	const i = list.findIndex(find);
	return i >= 0 ? i : list.push(item) - 1;
};
const team = (k: string) => at(teams, t => t === k, k);
const polls = [];
let ballots = 0;
for (const f of readdirSync(dir).filter(f => f.startsWith('g_')).sort()) {
	const [, year, week] = f.match(/^g_(\d+)_(.+)\.html$/)!;
	const poll = parsePoll(readFileSync(`${dir}/m_${year}_${week}.html`, 'utf8'), week);
	const list = parseBallots(readFileSync(`${dir}/${f}`, 'utf8'));
	ballots += list.length;
	polls.push({
		season: Number(year) - 1999,
		week,
		date: poll.date,
		official: poll.official.map(([t, p]) => [team(t), p]),
		ballots: list.map(b => {
			const v = at(voters, x => x[0] === b.voter, [b.voter, b.name, b.outlet]);
			voters[v] = [b.voter, b.name, b.outlet || voters[v][2]];
			return [v, b.teams.map(team)];
		})
	});
}
polls.sort((a, b) => (a.date < b.date ? -1 : 1));
writeFileSync('scripts/data/ap-ballots.json.gz', gzipSync(JSON.stringify({ teams, voters, polls }), { level: 9 }));
console.log(`${polls.length} polls, ${ballots} ballots, ${voters.length} voters`);
console.log('unknown teams:', teams.filter(t => !(t in ESPN_TEAM_IDS)));
