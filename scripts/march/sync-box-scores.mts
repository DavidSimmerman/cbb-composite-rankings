// Runs the box-score sync once, outside the server: every finished game of the season that
// espn_team_box / espn_player_box do not have yet. The server does the same after it starts and
// each morning (instrumentation.ts).
//   DATABASE_URL=... npx tsx scripts/march/sync-box-scores.mts [season, two digits]
import { runMigrations } from '../../lib/migrations';
import { syncBoxScores } from '../../lib/march/box-sync';

await runMigrations();
const season = process.argv[2] ? Number(process.argv[2]) : undefined;
const result = await syncBoxScores(season);
console.log(JSON.stringify(result));
process.exit(result.failed ? 1 : 0);
