# Custom Adjustments: recreating the four models

The Custom Adjustments page (`/custom-adjustments`; the code still calls it "whatif") re-runs copies of KenPom, EvanMiya, BartTorvik and NET on an edited set
of games. None of the four publishes its exact formula, so each copy is a general rating engine
(`lib/whatif/engine.ts`) with settings (`lib/whatif/models.ts`) tuned until its output matches what
the real model published. The scripts here did the tuning and can redo it.

## How the page uses them

| Mode | What you see |
| --- | --- |
| Published + change (default) | The real rating, plus the change the copy predicts for the scenario. With nothing changed it equals the real rankings exactly. |
| Recreated | The copy's own numbers, before and after. |

The composite is rebuilt in the browser from the four results the same way the scrapers build it
(`computeAverageZScores` in `lib/shared.ts`).

What makes "equals the real rankings exactly" true (checked against the live site, every team and
every column):

- **The composite's models.** By default it averages the models that have published this season,
  as the rankings page does. NET before its first release is shown as a copy but left out.
- **Ranks.** Each model's own rank is used, not a re-sort of its rating. Published ratings are
  rounded (EvanMiya to a tenth, which ties a third of the teams), and the model's rank is the only
  thing that orders tied teams.
- **z-scores.** The composite averages the z-scores saved with each model's ratings. KenPom's are
  worked out from unrounded ratings, so they cannot be re-derived from what is published. A
  scenario moves each saved z-score by the change in the z-score worked out in the browser.
- **Tied teams after a change.** Each tied team gets a hidden share of the rounding step, in the
  model's own order (`tieOffsets`). A team passes one it was tied with by gaining more than that
  share. Without it, a 3-point change to one game reordered 141 teams in EvanMiya; with it, none.

## Game impact

Each game row shows how much that game raised or lowered the team's rating: the rating in the current
scenario minus the rating with that one game left out (`gameImpacts` in `lib/whatif/whatif.ts`). It is
worked out by really re-running the four copies without the game, so removing the game moves the team
by exactly the number shown.

## Games not played yet

The rest of the season's schedule is listed under each team's played games (`upcoming_games`, filled
from ESPN's scoreboard by `syncUpcomingGames` in `lib/whatif/sync.ts`). A result can be set for any
of them; it then counts like any other game.

- A set game counts as if it were played on the day of the latest real game, at full weight, so
  nothing moves except what its result moves. The ratings are not "as of" the game's own date.
- Before a result is set, the row shows the score the ratings expect (`projectGame`: KenPom offense
  and defense, the two teams' usual pace, KenPom's home edge) and what a win and a loss would do to
  the team (`outcomePreviews`). Setting that result moves the team by exactly that much.
- Picking a winner uses a typical score for that winner (`typicalScore`): the projected combined
  score, and the average margin among the games that side wins when margins land about 11 points
  either side of the projection. A favourite wins by about what was projected; an underdog wins a
  close one. The score can be changed after.
- A result set for a game that has since been played is dropped the next time the page loads.

## How close the copies are

Each copy rebuilt from game results alone, against what the real model published on Dec 20, 2026
(365 teams):

| Model | Rank correlation | Average places off | Top 50 | Within 10 places | Notes |
| --- | --- | --- | --- | --- | --- |
| KenPom | 0.9995 | 2.3 | 1.3 | 98% | Additive adjusted efficiency |
| NET | 0.9983 | 4.6 | 1.9 | 92% | Adjusted efficiency blended with a wins-only rating |
| EvanMiya | 0.9974 | 5.3 | 3.6 | 86% | Stand-in: his model uses player-level data this cannot see. Tuned on Nov 5 - Dec 17, 2026 only |
| BartTorvik | 0.9963 | 6.6 | 3.2 | 80% | Multiplicative, as he describes. His "GameScript" input needs play-by-play, not box scores |

The page shows the live version of this table (`recreationAccuracy` in `lib/whatif/whatif.ts`).

Date filters with the preseason rating off were checked against BartTorvik's own date-filtered
ratings: full season 0.996, November only 0.986, a 30-day window 0.989, the last 19 days 0.968.
Short windows are noisy for everyone.

## The engine in one paragraph

Every team gets an offense and a defense rating (points per 100 possessions). The solver repeats:
each game's points per possession, adjusted for the opponent and home court, feed a weighted average
per team; repeat until nothing moves. Settings decide the rest: additive or multiplicative
adjustment, home-court size, how fast old games fade, how much the preseason rating counts and how
fast it fades, how blowouts and mismatches are discounted, and a small pull toward average. NET adds
a wins-only rating (Bradley-Terry) blended in by z-score.

## Data the tuning used

Everything lands in `.whatif-cache/` (gitignored).

| Source | What | Script |
| --- | --- | --- |
| BartTorvik | Every game with possessions (`super_sked`), his daily ratings archive, his date-filtered ratings | downloaded by hand into `.whatif-cache/bart/` |
| This site (`/[teamKey]` pages) | Daily published KenPom / EvanMiya / BartTorvik ratings | `fetch_site.py` |
| ESPN | Scoreboards and box scores, to confirm the site's own game data is enough | `fetch_espn.py <season> <start> <end>` |
| ncaa.com | The NET page | `parse_net.mts <html> <season>` |

## Re-tuning

All run with `node --import tsx <script>`.

1. `prep.mts 2026 2027` builds one file per season in `.whatif-cache/cal/` (games + daily ratings).
2. `calibrate.mts kp` scores the current KenPom settings. `--fit` searches for better ones and prints
   them; copy them into `lib/whatif/models.ts`. Same for `bt` and `em`.
3. `calibrate-net.mts [--fit]` does the same for NET.
4. `check-slices.mts` compares date-filtered runs with BartTorvik's own date filter.

Dates: BartTorvik's archive file for day D includes day D's games. A rating row saved by this site
on day D was scraped that day, so it reflects games through D-1; `prep.mts` shifts for that.

## What the site needs at run time

- `espn_games.neutral_site` (migration `scripts/migrations/2026-12-espn-games-neutral-site.sql`,
  applied on start).
- Every finished game of the season in `espn_games`. `lib/whatif/sync.ts` fills holes and
  neutral-site flags from ESPN a minute after start and every morning at 6:30.
- `upcoming_games` (migration `scripts/migrations/2026-12-upcoming-games.sql`): the games still to be
  played. The same job refreshes it from ESPN's scoreboard, one request per remaining day of the
  season (about a minute). Without it the page works but lists no games to come.
- `/api/whatif` (`lib/whatif/data.ts`) sends the season's games, the games to come, each model's
  latest and preseason ratings, and the composite's 0-100 scale. The browser does the rest.

## Known limits

- EvanMiya is the weakest copy in principle (see table); its late-season behaviour is extrapolated.
- A flipped or edited game keeps the real game's possessions; a game not played yet uses the two teams' average pace.
- Games to come are only the ones ESPN lists: conference and NCAA tournament games appear once their matchups are set.
- NET publishes only a rank, so in "Published + change" mode each team starts from the copy's score
  at its real rank.
- Preseason ratings are each model's last snapshot on or before the first game day.
