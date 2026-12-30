# CBB Composite Rankings

## Git
- When creating git commits, always use: `--author="David Simmerman <davidsimmermancs@gmail.com>"`

## Tech Stack
- **Frontend**: Next.js 16, React 19, TypeScript, Tailwind CSS 4
- **Database**: PostgreSQL (DATABASE_URL in .env, host 192.168.1.56:3120)
- **Scraping**: Playwright for BartTorvik/EvanMiya/NET, node-cron for scheduling
- **ML**: Python XGBoost models served via FastAPI (port 8100)
- **Deployment**: Docker Compose on Coolify with external `coolify` network

## Project Structure
```
app/
  page.tsx                    # Rankings table (home page)
  [teamKey]/                  # Team profile pages (Aurora layout: header + tabs)
    page.tsx                  # Server component, fetches profile data
    components/
      TeamHero.tsx            # Logo, name, AP rank, season picker, record bar (record, conf, Q1-4), Composite/Off/Def tiles
      TeamTabs.tsx            # Overview / Stats / Schedule / History / AP Votes / March tabs (?tab=), underline in teamTone
      OverviewTab.tsx         # Next game + model win chance, style gauges, strengths/weaknesses, results, rating chart
      StatsTab.tsx            # Report card of 8 letter grades + 8 graded sections (data: profile.stat_sections)
      TeamCharts.tsx          # Rating trend line charts (Recharts, dynamic import ssr:false from OverviewTab)
      TeamSchedule.tsx        # Schedule: opponent ratings / game delta per model, quad, result, win chance
      schedule.ts             # Quadrant rules, rating/game-delta cell values, time formatting
      TeamHistory.tsx         # Season history bars (plain divs)
      ApTab.tsx               # AP Votes tab (?tab=ap): votes by spot, biggest fans and haters; fetched from /api/ap-poll/team when opened
      MarchProfile.tsx        # March tab: renders TeamMarch (app/march/components); locked before Dec 28, hidden for past seasons and teams not in the Bracket Matrix field
      useTeamView.ts          # Header data for the latest season (live rankings) or a past one (final snapshot)
      useWinChances.ts        # Upcoming-game win chances from /api/games/predict
  games/
    page.tsx                  # Scoreboard
    [gameId]/
      page.tsx                # Game detail page
      components/
        MatchupComparison.tsx # Side-by-side team comparison
        GamePrediction.tsx    # ML prediction display
        SimilarGames.tsx      # Similar historical games (dynamic import, client-only)
  bracket/
    layout.tsx                # Server layout, fetches BracketPageData
    page.tsx                  # Bracket prediction tool (server component)
    context/
      BracketContext.tsx      # Bracket state, localStorage persistence, prediction caching, auto-fill handlers
    components/
      BracketClient.tsx       # Main bracket UI, toolbar, auto-fill orchestration
      BracketLayoutClient.tsx # Client wrapper, dynamically imports BracketProvider (no SSR)
      BracketPageClient.tsx   # Client wrapper for bracket page
      BracketView.tsx         # Desktop bracket tree visualization
      RoundView.tsx           # Mobile round-by-round view
      MatchupCard.tsx         # Individual game card with teams, seeds, scores
      WarningBadge.tsx        # Yellow/red warning indicators for unlikely picks
      EvaluationPanel.tsx     # Bracket realism score display with findings
    [gameId]/
      page.tsx                # Game preview page (matchup banner, predictions, stats)
      components/
        BracketGamePrediction.tsx   # ML prediction wrapper for bracket games
        BracketTeamComparison.tsx   # Side-by-side ratings comparison
        BracketSimilarOpponents.tsx # Similar opponent history
        SeedMatchupStats.tsx        # Historical seed vs seed win rates
        BracketImpact.tsx           # Seed pick tracking, next opponent, path to title
  context/
    RankingsContext.tsx        # Rankings for client components: page-provided subset, or full list fetched from /api/rankings (RankingsGate shows the loader)
    TeamProfileContext.tsx     # Team profile data provider
    CookieContext.tsx          # Cookie-based persistent state (useCookie hook)
  custom-adjustments/
    page.tsx                  # Custom Adjustments (code name: whatif): edit games / dates / weighting, see every model and the composite re-ranked
    components/
      WhatIfClient.tsx        # Fetches /api/whatif, holds the scenario (saved in localStorage), runs the models in the browser
      GamesPanel.tsx          # Team picker, per-model tiles, a team's games with each game's impact, its games to come with what a win / loss would do; a game opens a popup to flip result / change score / remove / set a result
      useGameImpacts.ts       # Works out each game's impact, and each coming game's win / loss preview, a few at a time between frames
      SettingsPanel.tsx       # Date range, venue, conference, preseason and recency weighting, composite models
      ResultsTable.tsx        # All teams: adjusted rank, places moved and rating per model
      AccuracyCard.tsx        # How far each recreated model is from the real one
  ap-poll/
    layout.tsx                # Header + Voters / Teams / Conferences links
    page.tsx                  # Voters: every AP voter's accuracy score, this season and all time
    voters/[voter]/page.tsx   # Voter profile: scores, ballot against the others, teams and conferences they lean toward
    teams/page.tsx            # Where voters have each team in the latest poll
    recount/page.tsx          # The poll counted again without outlier votes, low-accuracy voters, or votes picked by hand
    conferences/page.tsx      # Voters who rank a conference higher or lower across the board
    components/               # Client component per page. strips.tsx: the dot / logo / vote strips; recount.ts: the counting; TeamVotes.tsx: the AP Votes tab of team pages
  march/
    page.tsx                  # Tournament odds (server component): getMarchData() -> listData() -> MarchClient; "getting ready" while box scores load
    components/
      MarchClient.tsx         # Header + Teams / Champion / Trends tabs (?tab=teams|champion|trends, tabs.ts)
      TeamsTab.tsx            # Every projected team: March Score, playstyle adjustment, chance to reach each round
      ChampionTab.tsx         # Champion Score tiers (Favorites / Contenders / Long shots), the six-box checklist, popular rules checked
      TrendsTab.tsx           # The four things the rankings miss with each one's record by season, and what was tested and does not matter
      TeamMarch.tsx           # One team's March view; shown as the March tab of its team page
      pieces.tsx              # Shared bits: card, score badge, season boxes, help box
  api/
    ap-poll/team/route.ts     # One team's AP votes for a season, with its fans and haters
    whatif/route.ts           # One season's games, games to come + published and preseason ratings for the Custom Adjustments page
    games/predict/route.ts    # Proxies to FastAPI ML server (general game predictions)
    games/similar/route.ts    # Similar opponent finder (returns categorized game lists)
    teams/ratings/route.ts    # Team ratings lookup across all sources
    bracket/predict/route.ts  # Proxies to FastAPI tournament-specific predictions
components/
  ui/                         # shadcn/ui components (Radix-based)
  Header.tsx                  # Global header with search
  games/
    SimilarOpponents.tsx      # Shared similar-opponent game cards (used by game detail + bracket preview)
  march/                      # The older style-factor March cards: now only used by /bracket and /upsets
    MarchCards.tsx             # Shared March profile cards (SeedLineCard, SimilarTeamsCard, StyleFactorsCard)
    MarchScoreBadge.tsx        # Score badge + getMarchScoreColor() color gradient
lib/
  grades.ts                   # Team page letter grades: percentile vs all D1 teams -> A+..F
  team-colors.ts              # teamTone / matchupTones: team colours toned for the dark canvas, no clashes
  rankings/
    profile.ts                # getTeamProfile(), getSeasonSnapshots(), getMarchPageData() (older March data, /bracket and /upsets only), getBracketPageData(), getBracketMatrixSeeds() / getBracketMatrixField()
    team-stats.ts             # Stats tab sections: every stat ranked against all D1 teams that season
  whatif/
    engine.ts                 # Rating solver: opponent-adjusted offense/defense from game results, plus a wins-only rating
    models.ts                 # Tuned settings that make the engine imitate KenPom, EvanMiya, BartTorvik and NET
    whatif.ts                 # Scenario (edits, dates, weighting) -> every model + composite, now and adjusted. Client-safe
    data.ts                   # Server: builds the /api/whatif payload
    sync.ts                   # Fills missing games and neutral-site flags in espn_games, and the games to come in upcoming_games, from ESPN (startup + daily)
  ap/
    tracker.ts                # Reads polls and ballots from collegepolltracker.com
    sync.ts                   # Loads past seasons from scripts/data, then adds each new poll
    accuracy.ts               # The accuracy score: how rare each pick's gap is among all picks since 2013-14
    leans.ts                  # Team and conference leans (each team counts once, capped)
    model.ts                  # Every ballot scored and tallied in memory, rebuilt every 10 minutes
    data.ts                   # Server: each page's payload
  bracket/
    predictions.ts            # Auto-fill algorithm: initializeBracket(), autoFillBracket(), computeBlendedProbability()
    evaluation.ts             # Bracket realism scoring (0-100), style tiers, finding severity levels
    warnings.ts               # Warning system for unlikely bracket picks
  march/                      # The March pages' data (details: scripts/march/README.md)
    data.ts                   # getMarchData() / getMarchTeam(): built from the database, kept 10 minutes; marchGettingReady()
    live.ts                   # Reads the inputs (box scores, rankings, Bracket Matrix field, tempo, AP); throws BoxScoresNotReady until box scores reach the present
    build.ts                  # Inputs -> MarchData: our rankings without NET, the four values, odds, March Score, Champion Score, similar teams. No database
    features.ts               # Team numbers from box scores; roster.ts: proven players
    factors.ts                # The four values, read from today's numbers at their March weight (setInForce picks the date's spreads); odds.ts: tournament odds from ratings
    static.ts, static/        # Research results that do not change in a season: weights, past teams, champion model, last season's players
    box-sync.ts               # Keeps espn_team_box / espn_player_box complete from ESPN (90 s after start, then 6:45 AM daily)
    format.ts                 # Every word, colour and number format on the pages; listData() / teamView() trim the payload
    types.ts                  # MarchData, MarchTeam
  espn/
    espn-stats.ts             # EspnStats interface (250+ columns)
    espn-team-ids.ts          # ESPN ID to team_key mapping
    box-score.ts              # A game's box score from ESPN's summary: both teams' totals and every player's line
scripts/
  whatif/                     # Tuning the Custom Adjustments models against the real ones (README.md there)
  march/                      # README.md: how the March feed is built and checked against the research; sync-box-scores.mts runs the box-score sync by hand
  scrape-tournament.ts        # Scrapes ESPN bracket + fetches games, saves to tournament_games + espn_games
  simulate-brackets.ts        # Bracket simulation: runs N auto-fills, compares to historical benchmarks
  simulate-historical.ts      # Multi-season validation: loads past tournament fields (2015-2024), runs sims per year
ml/
  training/train.py           # XGBoost game prediction model training
  training/train_tournament.py # Tournament-specific XGBoost model (21 features, 944 games 2010-2025)
  training/backtest.py        # Walk-forward CV
  training/feature_selection.py
  inference/server.py         # FastAPI with auto-training on startup, daily retrain at 5 AM
  inference/predict.py        # Game prediction + SHAP explanations
  inference/predict_tournament.py # Tournament-specific prediction endpoint
  models/                     # Saved .joblib model artifacts
```

## Database

### Tables
- `kenpom_rankings` - KenPom data (date DATE, season INT, has data back to ~2002)
- `barttorvik_rankings` - BartTorvik data (date DATE, season INT, starts ~season 8)
- `evanmiya_rankings` - EvanMiya data (date DATE, season INT, starts ~season 10)
- `net_rankings` - NET rankings (no season column)
- `composite_rankings` - Z-score composites across sources
  - `sources` column: comma-separated like 'kp,em,bt,net' (varies by season/availability)
  - Older seasons have fewer sources (no NET, no BT before season 8, no EM before season 10)
  - Use `ORDER BY array_length(string_to_array(sources, ','), 1) DESC` to get best composite
  - `per70_offensive_rating` / `per70_defensive_rating`: composite offense / defense as shown. The averaged z-score put on KenPom's scale that day × 0.7 (`toPer70` in lib/shared.ts); defense is points allowed (lower is better)
  - The composite **rating** is shown 0-100 (`rating_score`, not stored): 0/100 = lowest/highest final composite z-score of any completed season (`getRatingScale` in lib/rankings/rating-scale.ts, `ratingScore` in lib/shared.ts). The season in progress can go past either end. Ranks still come from the `avg_*zscore_rank` columns; ML and March analysis keep using the z-scores
- `espn_stats` - ESPN team stats (250+ columns, joins on `season` not `date`)
  - Opponent stats (opp_off_*) only available from ~2014-15 season onward
- `espn_games` - Game data (date is TEXT type, not DATE - need ::date cast in joins)
- `upcoming_games` - Games not played yet between two Division I teams (game_id PK, season 4-digit, date DATE, home_team_key, away_team_key, neutral_site), refreshed daily from ESPN's scoreboard for Custom Adjustments
- `tournament_games` - NCAA tournament bracket data (game_id PK → espn_games, season, region, round, team_a_key/team_b_key, team_a_seed/team_b_seed)
  - Data from 2002-2025 (no 2020), 63 games/season pre-2011, 67 after (First Four)
  - Regions: SOUTH, EAST, WEST, MIDWEST, Final Four, First Four
  - Rounds: First Four, Round of 64, Round of 32, Sweet 16, Elite 8, Final Four, Championship
- `ap_rankings` - AP poll rankings (team_key, rank, date). Tied teams share a rank (two at 8, nobody at 9); `updateApPollRankings` replaces the day's rows as a set from ESPN's AP-only page
- `ap_polls`, `ap_ballots`, `ap_voters` - every AP voter's ballot since 2014-15 (season 2-digit, week is the source's name like `week-7`; an empty `team_keys` means no ballot was sent)
- `espn_team_box`, `espn_player_box` - box scores of every finished game with at least one Division I team (season 4-digit, date DATE, teams by ESPN id because games against non-Division I teams are kept, unlike `espn_games`). `espn_box_days` - days whose games are all stored. Filled by `lib/march/box-sync.ts`; the March pages are worked out from these
- `team_data` - Team metadata (colors, logos, conference)

### Column Quirks
- BartTorvik columns starting with numbers need quoting: `b."3p_pct"`, `b."2p_pct"`
- `espn_games.date` is TEXT, rating tables use DATE - need explicit `::date` cast in joins
- `espn_games` columns: game_id, season, date, status, home_team_key, away_team_key, home_score, away_score, home_won, away_won, home_stats, away_stats, neutral_site (boolean, null until the Custom Adjustments sync has seen the game)
- `espn_stats` has no date column - one row per team per season
- `team_data` columns: team_key, name (not team_name), abbreviation, color, secondary_color, espn_id, school, mascot, nickname, short_name

## UI Patterns
- Card style: `border border-neutral-800 rounded-lg p-3 md:p-4`
- Team colors: `#${metadata.color}`, `#${metadata.secondary_color}`
- Rank color tiers: Top 10 (dark green #16a34a), 11-25 (light green #86efac), 26-100 (yellow #fbbf24), 101-200 (orange #f97316), 200+ (red #ef4444)
- Mobile away/home toggle pattern used in MatchupComparison, GamePrediction
- `useCookie` hook for persistent UI state (view modes, selected stats)
- Page layout: `h-dvh flex flex-col` with `flex-1 min-h-0 overflow-auto` content area

## Recharts / Hydration
- Recharts generates auto-incrementing clipPath IDs that differ between SSR and client
- **Always use `dynamic(() => import(...), { ssr: false })` for Recharts components**
- TeamCharts (team page) and SimilarGames use this pattern
- Radix UI (shadcn) also has ID mismatches - `suppressHydrationWarning` on DropdownMenuTrigger
- For date-dependent renders, use `suppressHydrationWarning` on the element
- Tip-off times: always `useTipTime` (`lib/games/tip-time.ts`). The server sends Eastern, the browser switches to the visitor's zone with a label; dates stay on the Eastern game day. Check: `node scripts/check-tip-times.mts`

## Season History (TeamHistory.tsx)
- Bar chart (plain divs, no Recharts) showing stats across past seasons with horizontal scroll
- Stat groups: Rankings (composite), Efficiency (KenPom + ESPN), Shooting (ESPN + BartTorvik), Other (KenPom tempo + ESPN)
- Rank mode: 50/50 blend of absolute (vs 363 teams) and relative (vs own seasons)
- Stat mode: relative positioning with 40% floor, `lowerBetter` flag flips direction
- Filters out seasons with null data for the selected stat
- Scrolls to rightmost (most recent) on mount via callback ref
- Data from `getSeasonSnapshots()` in `lib/rankings/profile.ts` using LEFT JOIN LATERAL for composites

## March (`/march` and each team's March tab)
- One payload, `MarchData` (`lib/march/types.ts`), from `getMarchData()`: built from the database for the season in progress, kept in memory 10 minutes (an old copy is served while a new one is made). `/march` sends `listData()`, a team page `teamView()` (both in `lib/march/format.ts`). How it is built and checked: `scripts/march/README.md`
- **Our rankings here leave NET out** (KenPom, EvanMiya and BartTorvik combined; David's decision). `now` is that rank; `rk` is the rank the Rankings page shows, used in sentences so they match the header
- **Playstyle adjustment** (David's name, Dec 30 2026; was "Hidden edge"; `ADJ` / `ADJ_SHORT` in `lib/march/format.ts`): four things the rankings miss, in points a game: Proven players (`rost`), Rebounding and turnovers (`poss`), Shot blocking (`blk`), Players out (`miss`). Each is measured against what teams ranked that high usually have, so 71st in blocks is a minus for the top team: every sentence on the page has to say so
- **No projecting** (David, Dec 30 2026: "you are trying to project the rest of the season ... Fans will understand numbers can change"). Today's numbers are read as they are, at what such numbers are worth in March (one set of weights, the Mar 12 fit, all season). Nothing is shrunk or held back for being early, nothing guesses how a team will change, and no sentence says what a team will do later. Players out counts the day a regular misses a game. Details and what it cost: `scripts/march/README.md`
- **Three-point shooting is not a factor.** "Hot and cold shooting" (marking teams down for shooting above their players' past) was removed Dec 30 2026 after David objected four times: it is a regression projection. Good shooting is already in the rankings and adds nothing on top. Do not bring it back without him asking
- The six dates (Dec 28, Jan 15, Jan 31, Feb 15, Mar 1, Mar 12) now only pick how teams are compared (that date's spreads and rating lines) and which past record the Trends tab shows (`setInForce`)
- **March Score** (0-100, not a percent): where a team's expected tournament wins, playstyle adjustment included, sit among past teams given the same seed. It only compares teams on the same seed. The adjustment is already in it: `mk0` / `r0` are the score and chances without it, and the team tab's adjustment card says what it moved ("would be 96, not 76")
- **Champion Score** (0-100): 100 x (1 + log10(chance) / 3), the chance from the title odds and six checklist boxes. Favorites 60+, Contenders 25-59, Long shots under 25. "Preseason rank" = top 25 of the field in preseason AP votes, or one of its 16 best roster records (so a team whose players were cleared late is not left out)
- "Typical N seed" chances are the average of the same odds run on every past field, not raw history (too noisy: 1 of 64 two seeds won it all)
- **Box scores**: the first start of a season reads them all from ESPN (about 10 minutes, about 2,800 games by late December). Until they reach the present `/march` says so and team pages have no March tab (`BoxScoresNotReady`)
- **Static files** (`lib/march/static/`) come from the research folder (`.localdb/march`, not in git) via `.localdb/march/build/export_static.py`. Re-export after any research re-run, and `players.json.gz` once before each new season
- Wording rules (David): plain words a casual fan knows, no jargon, short labels that do not wrap, never state the obvious, always say what a bar or number measures. All page text lives in `lib/march/format.ts` and the tab components
- The field is Bracket Matrix's projection (`getBracketMatrixField`: seeds, the day it was updated, how many forecasts). Not yet switched to the real bracket after Selection Sunday
- The older style-factor system (`getMarchPageData`, `components/march/*`, 18 style factors, `styleScore * 0.4 + compsScore * 0.3 + ratingScore * 0.3`) is still what `/bracket` and `/upsets` use

## ML Prediction System
- Two XGBoost models: win probability (classifier) + score margin (regressor)
- 25 matchup-differential features from all rating sources
- SHAP-based "keys to the game" explanations
- Auto-trains on startup if no models found, daily retrain at 5 AM via APScheduler
- FastAPI on port 8100, proxied through Next.js API route at `/api/games/predict`
- Venv at `ml/venv/`, models saved to `ml/models/`
- Tournament-specific model: 21 features, trained on 944 tournament games (2010-2025), endpoint at `/predict/tournament`

## Bracket Prediction System
- Route: `/bracket` with desktop bracket tree (`BracketView`) + mobile round-by-round (`RoundView`)
- Projected seeds are Bracket Matrix's own seed lines (`getBracketMatrixSeeds`). The field is 76 teams from 2027 (12 opening-round games), so some lines hold more than four teams; the bracket page itself still assumes 68
- Uses Bracket Matrix projected seedings, randomly assigns to 4 regions
- State managed in `BracketContext` with localStorage persistence (region assignments + picks)
- Initialization + pick restoration in `useState` lazy initializer (avoids useEffect race conditions)
- ML predictions fetched and cached per-matchup, merged into state for auto-fill
- Game preview at `/bracket/[gameId]` with matchup banner, predictions, seed stats, similar opponents, bracket impact
- UI uses shadcn `DropdownMenu` for all auto-fill menus (toolbar, per-round)

### Auto-Fill UI
- **Toolbar dropdown**: "Auto-fill" button with two options — Simulate and Perfect My Bracket
- **Round-level auto-fill**: Desktop shows "Auto-fill" buttons above each round column (SOUTH/WEST regions only); mobile shows "Auto-fill round" bar between round tabs and games. Both use shadcn DropdownMenu with same Simulate/Perfect options scoped to that round
- **Simulate** (`autoFillBracket`): Randomized bracket using ML predictions, team ratings, and historical seed patterns. Supports `options?: { round?: number }` for round-scoping
- **Perfect My Bracket** (`perfectBracket`): Generates 20 auto-fill candidates, picks highest realism score, then hill-climbs by flipping non-manual games. Supports `options?: { round?: number }`. Evaluator passed as callback to avoid circular dependency with `evaluation.ts`
- No per-game or per-region auto-fill buttons — only whole-bracket and per-round

### Auto-Fill Algorithm (`lib/bracket/predictions.ts`)
- **6-phase round-by-round process**: Phase 1 (target upsets per seed group), Phase 2 (assign upsets by scoring), Phase 3 (double-digit seed cap), Phase 3.5 (minimum upset floor), Phase 4 (warning avoidance), Apply
- **Blended probability**: ML 40% + seed history 30% + march diff 20% + viability 10% (fallback without ML: seed 45% + march 40% + viability 15%), then 25% regression toward 0.5
- **Single-game path** (S16+): Uses unconditional rate ratios with gap-scaled round calibration and deep-run penalty
- **Multi-game path** (R64/R32): Uses `crossSeedPatterns` distributions (per-seed wins-per-year stats) sampled via Gaussian
- **Tournament viability**: Sigmoid on weighted comps (45%) + style (30%) + rating (25%) scores
- **Conditional win rates**: `P(win round R | reached R)` with sample-size shrinkage toward 0.45 prior (weight = sampleAtStage / (sampleAtStage + 20))
- **Deep-run penalty**: Seeds 7-9 get 0.70x per round above avg depth; seeds 10+ get 0.60x with hard caps from `SEED_MAX_DEPTH_EVER`
- **Hard caps**: 16-over-1 upset rate forced to 0%; 15-over-2 capped at 2.5%
- **Phase 4 warning thresholds**: R64/R32 use unconditional rate < 5% (red); S16+ use conditional rate < 10% (to avoid blocking plausible deep-run upsets)
- **Chaos tracking**: Cumulative score from seed-diff >= 5 upsets; bias only at extreme levels (>7: -0.02, >10: -0.05)
- **Minimum upset floors**: R64 >= 5, R32 >= 3, S16 >= 1

### Evaluation System (`lib/bracket/evaluation.ts`)
- **Realism score**: 100 minus accumulated penalties for unlikely picks
- **Bracket style tiers**: 97+ "This Is the One", 90+ "Almost Perfect", 75+ "Mostly Realistic", 55+ "Bold Picks", 30+ "Chaos Bracket", <30 "March Madness Fantasy"
- Penalties for: deep runs by low seeds, double-digit seed advances, upset group frequency, chalk bracket (no upsets)

### Warning System (`lib/bracket/warnings.ts`)
- Per-game warnings: yellow (< 20% historical) and red (< 5% historical) based on seed win rates
- Cross-bracket pattern warnings for unprecedented seed-round combinations

### Simulation Scripts
- `scripts/simulate-brackets.ts`: Runs N sims with current year's team pool, outputs per-bracket details and aggregate stats vs historical benchmarks
- `scripts/simulate-historical.ts`: Loads actual tournament fields from 2015-2024, approximates march scores from DB data, runs 50 sims per season for cross-year validation
- Run with: `DATABASE_URL="..." npx tsx scripts/simulate-brackets.ts`

## Custom Adjustments (`/custom-adjustments`)
- The page is called "Custom Adjustments" everywhere a user sees it, including its address. The code behind it keeps the older name `whatif` (`lib/whatif`, `/api/whatif`, `scripts/whatif`, `WhatIfClient`, the `whatif:v1:<season>` localStorage key)
- Recreates KenPom, EvanMiya, BartTorvik and NET from game results so games can be flipped, rescored or removed, games to come given a result, dates narrowed, and preseason / recency weighting switched off. Details and accuracy: `scripts/whatif/README.md`
- One engine (`lib/whatif/engine.ts`), four tuned settings (`lib/whatif/models.ts`). Everything runs in the browser from one `/api/whatif` payload (about 270 KB); a run takes about 25 ms
- Default mode "Published + change": real rating + (recreation of the scenario - recreation of the real season). With nothing changed it equals the rankings page exactly. "Recreated" shows the recreation's own numbers
- That exactness relies on the payload carrying each model's own ranks and saved z-scores (`PublishedModel` in `lib/whatif/whatif.ts`): published ratings are rounded, so re-sorting them misorders tied teams, and KenPom's z-scores come from unrounded ratings. A scenario moves a saved z-score by the change in the browser's own; tied teams keep the model's order until one gains more than its hidden share of the rounding step (`tieOffsets`)
- The composite is rebuilt the way `computeAverageZScores` does it; any change to that must be mirrored in `composite()` in `lib/whatif/whatif.ts`. By default it averages the models published this season (`publishedModels`), so NET is left out until its first release
- Needs every finished game in `espn_games` with `neutral_site` set, and the games to come in `upcoming_games`: `lib/whatif/sync.ts` (60 s after start, then 6:30 AM daily)
- Games not played yet ("Upcoming" under a team's games): a result set for one is kept in `scenario.future` and counts as played on the day of the latest real game, at full weight (the as-of date never moves forward). Unset rows show the score the ratings expect (`projectGame`) and what a win / loss would do (`outcomePreviews`, by `typicalScore`); setting that result moves the team by exactly that. A result for a game since played is dropped on load
- Game impact (bar + number on each game row): the team's adjusted rating minus what it would be without that game, per model and for the composite (`gameImpacts` in `lib/whatif/whatif.ts`). Each is a re-run of all four models started from the scenario's answer (about 5 ms), done a few per frame by `useGameImpacts`. Removing a game changes the team's rating by exactly its impact
- A game row is one button that opens a popup (`GameDialog` in `GamesPanel.tsx`, shadcn `Dialog`): score boxes and margin slider that apply as you type, Flip result, Remove, Back to the real score, the game's impact on all five models, and the team's tiles. Its header and footer stay put while the middle scrolls
- The "Add a game" button was removed (Dec 2026). `scenario.added` is still counted, so a scenario saved with added games keeps them (each can be deleted from its popup); nothing creates new ones
- UI text calls KenPom / EvanMiya / BartTorvik / NET "models"
- Not in the nav yet: reached by typing `/custom-adjustments` (`UNLISTED_PAGES` in `components/Header.tsx` gives it its phone header title)

## AP Poll (`/ap-poll`)
- About the voters: accuracy, who votes for which team where, and leans. Ballots come from collegepolltracker.com. Past seasons ship in `scripts/data/ap-ballots.json.gz` and load on first start; `syncApBallots` checks hourly on Mondays and each morning. Source traps: `scripts/ap/README.md`
- **Accuracy score** (0-100, `lib/ap/accuracy.ts`): each pick against the other voters' ballots in the same poll. The gap is divided by how split voters are on that team, then costs points by how rare that is in history: 1 in 10 = 1, 1 in 100 = 8, 1 in 1,000 = 27 (the cap). David's rules it must keep: one team 10 spots off scores below every team a spot or two off; a team voters are split on costs little
- Being different from the other voters is a miss, even if later proved right
- **Bias score** (0-100, `lib/ap/leans.ts`): one absolute scale for every voter and team: 33 = 1 in 10 (slight), 50 = 1 in 30 (clear), 67 = 1 in 100 (strong), 83 = 1 in 300 (extreme). Built from what far-off votes cost, not from the average gap: one wild ballot or misses both ways are not a bias; a few bad years still show all-time. "Sneaky" = nearly always on the same side but rarely far off
- **Recount** drops votes, not points: a team is averaged over the votes left, so with every vote in it equals the published poll
- A team's votes live on its team page (`/[teamKey]?tab=ap`), for any team; `/ap-poll/teams` links there
- David likes the dot / logo strips (`strips.tsx`): use them over bare bars
- **Conference lean** (`lib/ap/leans.ts`): each team counts once, at most 3 spots, and at least half the teams must go the same way (and twice as many as the other way). One favorite team is not a bias
- "Higher" / "lower" always means against the other voters, and the UI says so
- Show the numbers and let readers judge; no "doesn't deserve a vote" labels
- The next-poll prediction and "should be" polls were dropped (Dec 27, 2026)

## Docker / Deployment
- `docker-compose.yml` with `web` (Next.js) and `ml` (FastAPI) services
- External `coolify` network for database connectivity on Coolify
- `ML_API_URL=http://ml:8100` env var connects web to ML service
