# AP poll data

The AP Poll page (`/ap-poll`) runs on every voter's ballot from College Poll Tracker
(collegepolltracker.com): full seasons from 2014-15, plus the final poll of 2013-14. Nothing earlier
is published there.

`build-seed.mts` turns downloaded tracker pages into `scripts/data/ap-ballots.json.gz`, the past
seasons the app loads on first start. How ballots are scored: `lib/ap/accuracy.ts` and `lib/ap/leans.ts`.

Source traps: a week that doesn't exist redirects to another poll; a voter with no teams sent no
ballot (never score it); a few 2015-16 ballots have blank slots; in parts of 2016-17 and 2017-18 one
voter's ballot is missing, which is why AP ranks come from the official points, not from adding ballots.
