# March pages: the live feed

The March pages (`/march` and a team's March tab) show one payload, `MarchData` (`lib/march/types.ts`),
built by `getMarchData()` in `lib/march/data.ts` for the season in progress and kept in memory for ten
minutes. It is a port of the research pipeline that was done offline in Python (the untracked
`.localdb/march/` folder on the development machine): the same formulas, fed from the app's own database.

## Where each part comes from

| Part | File | Source |
| --- | --- | --- |
| Box scores (team totals, player lines) | `lib/march/box-sync.ts`, `lib/espn/box-score.ts` | ESPN's game summary, into `espn_team_box` / `espn_player_box` |
| Team features from box scores | `lib/march/features.ts` | the research's `feats.py` |
| Proven players | `lib/march/roster.ts` | `roster.py` |
| The four values and the rule that reads them | `lib/march/factors.ts` | `snaprec.py`, `export3.py` |
| Our rankings combined, the field, odds, March Score, Champion Score, similar teams | `lib/march/build.ts`, `lib/march/odds.ts` | `export3.py`, `mock3.mts` |
| Database and Bracket Matrix reads | `lib/march/live.ts` | |
| Research results that never change in a season | `lib/march/static/*` via `lib/march/static.ts` | see below |

`build.ts` takes plain inputs and touches no database, so it can be run on any snapshot.

## Box scores

`syncBoxScores()` runs 90 seconds after the server starts and each morning (`instrumentation.ts`).
It walks the season day by day on ESPN's scoreboard and stores every finished game with at least
one Division I team: games against teams outside Division I count, as they did in the research,
which is why these tables are separate from `espn_games` and hold ESPN team ids. A day whose games
are all stored goes into `espn_box_days` and is not asked for again; the last three days are read
every time. The first run of a season takes about ten minutes (about 2,800 games by late December).
Until the newest box score is within three days of the newest finished game in `espn_games`,
`loadMarchInputs()` throws `BoxScoresNotReady`: `/march` shows a "reading in this season's box scores"
message and team pages have no March tab, so nobody sees numbers from a season cut short.

Run it by hand:

```
DATABASE_URL=... npx tsx scripts/march/sync-box-scores.mts
```

## The rule: today's numbers, read as they are

David, Dec 30 2026: "you are trying to project the rest of the season ... Fans will understand numbers
can change." So the adjustment (shown as "Playstyle adjustment", `ADJ` in `lib/march/format.ts`) never
projects and never holds a number back for being early:

- One set of weights all season: what a spread of each number is worth in a March game, fitted on what
  is known on Mar 12 (`MODEL.w`). Past tournament teams are read with the same weights, so a team today
  and a past team are measured alike.
- A team's numbers are compared with what teams of its rating have **today** (that date's spread and
  rating line). Those were measured on six dates (Dec 28, Jan 15, Jan 31, Feb 15, Mar 1, Mar 12); the set
  in force is the latest whose date has come (`setInForce` in `lib/march/factors.ts`).
- Four things: proven players, rebounding and turnovers, shot blocking, players out. The fifth, hot and
  cold shooting, was taken out the same day: it was a projection of how shooting would fall back.
- Each dated set carries the rule's own record for numbers read on that date (`rec`, `seas`): the Trends
  tab shows the record of the set in force, so it is honest about how little December block rates or
  December absences have said about March (8 of 16 seasons each; rebounding and turnovers 15 of 16).

What it cost, on the 75 best teams of each season as of Dec 28 (`.localdb/march/snap/test1.out`): the
old rule (that date's own weights, shrunk by what held up, shooting included) had marked-up teams at
+1.59 and marked-down teams at -1.07 points a game in March, right in 14 of 16 seasons; this rule gives
+1.60 and -0.44, right in 15 of 16. The marks themselves are larger now (about 2 points either way for
the top and bottom fifth), so in December they overstate what March has brought by about half.

## The static files

`lib/march/static/` is written by `.localdb/march/build/export_static.py` from the research folder:

```
.localdb/march/venv/bin/python -W ignore .localdb/march/build/export_static.py
```

| File | Holds |
| --- | --- |
| `model.json` | the Mar 12 weights and each group's size; for each of the six dates: spreads, each feature's line against the rating, the roster-to-rating line, the rule's record on that date (all four together and each alone); the list of everything else tested |
| `history.json` | 1,085 past tournament teams (2010-2026): seed, wins, offense, defense, tempo, rating and the four values. Similar teams, the March Score and the typical-seed chances come from this |
| `champion.json` | the Champion Score model, the checklist rules, the popular rules, the score bands, past champions |
| `players.json.gz` | last season's players by ESPN athlete id (team, minutes, game score, threes) and each of those teams' totals and final KenPom rating |

Re-run it whenever the research is re-run (`model2.py`, `export3.py`, `champ2.py`, `champ4.py`, in that
order), and once before each new season: `players.json.gz` is "last season" as of 2026-27.

## Checking the port

`.localdb/march/build/parity.mts` runs `buildMarchData()` as of the research snapshot (same last
game day, seeds, rankings and AP poll; box scores from the app's database) and compares it with
the research's own output: every team's features, the field before the odds, and the rule's records.

```
.localdb/march/venv/bin/python -W ignore .localdb/march/build/parity_inputs.py
DATABASE_URL=postgres://test@127.0.0.1:5499/cbb_whatif npx tsx .localdb/march/build/parity.mts
```

Result on Dec 30, 2026, after the change to the snapshot rule (2,761 games through Dec 27, 76 teams
in the field): each of the four values and their total are the same for every team, and so are the
track record and each one's seasons. What differs, and why:

| Difference | Why |
| --- | --- |
| Ranks among all teams (rebounding, turnovers, blocks, roster) are 1 higher for teams below West Florida | The research could not match West Florida to a rating and left it out; the live feed has it (365 teams against 364) |
| North Carolina and NC State features differ in the third decimal | ESPN has since corrected one box score (game 401912713: one shot and one offensive rebound fewer) |
| One team's seven-player list has two players swapped | They are level on minutes; the order of a tie is arbitrary |
| One share-of-minutes shows 0.84 against 0.83 | A value of exactly 0.835 rounded from the other side |

ESPN's summary and the hoopR files the research used are the same feed: all 86,661 player lines
through Dec 27 have the same minutes and points.
