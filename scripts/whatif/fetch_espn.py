#!/usr/bin/env python3
"""Calibration / preview data for the what-if models: every ESPN game of a season.

For each day it reads ESPN's scoreboard (ids, teams, scores, neutral-site flag, status) and, for
finished games between two Division I teams, the game summary (box score). Output mirrors what the
app stores in espn_games, plus neutral_site:

    .whatif-cache/espn/<season>/days/<yyyymmdd>.json     scoreboard events (slim)
    .whatif-cache/espn/<season>/games/<game_id>.json     {home:{id,score,stats}, away:{...}, ...}

    python3 scripts/whatif/fetch_espn.py 2027 20261101 20261219
"""
import json
import os
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '.whatif-cache', 'espn')
SB = 'https://site.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/scoreboard?dates={d}&groups=50&limit=400'
SUMMARY = 'https://site.web.api.espn.com/apis/site/v2/sports/basketball/mens-college-basketball/summary?event={id}'


def get(url: str):
    err = None
    for _ in range(4):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0'})
            return json.loads(urllib.request.urlopen(req, timeout=40).read())
        except Exception as e:  # noqa: BLE001 - retried, then raised
            err = e
    raise err


def camel_to_snake(s: str) -> str:
    return re.sub(r'([A-Z])', lambda m: '_' + m.group(1).lower(), s)


def day(season_dir: str, d: str):
    path = os.path.join(season_dir, 'days', f'{d}.json')
    if os.path.exists(path):
        return json.load(open(path))
    events = []
    for e in get(SB.format(d=d)).get('events', []):
        c = e['competitions'][0]
        comp = {x['homeAway']: x for x in c['competitors']}
        events.append({
            'id': e['id'],
            'date': e['date'],
            'state': e['status']['type']['state'],
            'completed': e['status']['type'].get('completed', False),
            'neutral': bool(c.get('neutralSite')),
            'conference': bool(c.get('conferenceCompetition')),
            'home': {'id': comp['home']['team']['id'], 'name': comp['home']['team'].get('location'), 'score': comp['home'].get('score')},
            'away': {'id': comp['away']['team']['id'], 'name': comp['away']['team'].get('location'), 'score': comp['away'].get('score')},
        })
    with open(path, 'w') as f:
        json.dump(events, f)
    return events


def game(season_dir: str, gid: str):
    path = os.path.join(season_dir, 'games', f'{gid}.json')
    if os.path.exists(path):
        return 'cached'
    try:
        data = get(SUMMARY.format(id=gid))
        comp = data['header']['competitions'][0]
        out = {'id': gid, 'date': comp['date'], 'neutral': bool(comp.get('neutralSite')), 'completed': comp['status']['type'].get('completed', False)}
        for t in data.get('boxscore', {}).get('teams', []):
            stats = {}
            for s in t.get('statistics', []):
                if '-' in s['name']:
                    n1, n2 = s['name'].split('-')
                    v1, v2 = s['displayValue'].split('-')
                    stats[camel_to_snake(n1)] = int(v1)
                    stats[camel_to_snake(n2)] = int(v2)
                else:
                    try:
                        stats[camel_to_snake(s['name'])] = int(float(s['displayValue']))
                    except ValueError:
                        pass
            ct = next(c for c in comp['competitors'] if c['team']['id'] == t['team']['id'])
            periods = [int(l.get('displayValue', 0)) for l in ct.get('linescores', []) if str(l.get('displayValue', '')).isdigit()]
            out[t['homeAway']] = {'id': t['team']['id'], 'score': int(ct['score']), 'won': ct.get('winner'), 'stats': stats, 'periods': periods}
        with open(path, 'w') as f:
            json.dump(out, f)
        return 'ok'
    except Exception as e:  # noqa: BLE001 - reported per game
        return f'FAILED {e}'


def main():
    season, start, end = sys.argv[1], sys.argv[2], sys.argv[3]
    season_dir = os.path.join(ROOT, season)
    os.makedirs(os.path.join(season_dir, 'days'), exist_ok=True)
    os.makedirs(os.path.join(season_dir, 'games'), exist_ok=True)
    d0 = date(int(start[:4]), int(start[4:6]), int(start[6:]))
    d1 = date(int(end[:4]), int(end[4:6]), int(end[6:]))
    days = [(d0 + timedelta(n)).strftime('%Y%m%d') for n in range((d1 - d0).days + 1)]
    ids = []
    with ThreadPoolExecutor(max_workers=4) as pool:
        for d, events in zip(days, pool.map(lambda x: day(season_dir, x), days)):
            ids += [e['id'] for e in events if e['completed']]
    ids = list(dict.fromkeys(ids))
    print(f'{len(days)} days, {len(ids)} finished games', flush=True)
    failed = 0
    with ThreadPoolExecutor(max_workers=8) as pool:
        for n, (gid, res) in enumerate(zip(ids, pool.map(lambda x: game(season_dir, x), ids)), 1):
            if res.startswith('FAILED'):
                failed += 1
                print(f'{gid}: {res}', flush=True)
            elif n % 300 == 0:
                print(f'{n}/{len(ids)}', flush=True)
    print(f'done, {failed} failed', flush=True)


if __name__ == '__main__':
    main()
