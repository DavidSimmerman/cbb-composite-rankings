#!/usr/bin/env python3
"""Calibration data for the what-if models: each team's daily published ratings.

Reads cbbcomposite.com team pages (the only place the stored KenPom / EvanMiya / BartTorvik / NET
history is reachable without the database) and writes one small JSON per team to
.whatif-cache/site/teams/<team_key>.json:  {"history": {date: {...}}, "schedule": [...]}

    python3 scripts/whatif/fetch_site.py            # every team in .whatif-cache/site/rankings.json
"""
import json
import os
import re
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', '.whatif-cache', 'site')
OUT = os.path.join(ROOT, 'teams')
BASE = 'https://cbbcomposite.com'

KEEP = (
    'season', 'kp_rating', 'kp_offensive_rating', 'kp_defensive_rating', 'kp_rating_rank',
    'em_rating', 'em_offensive_rating', 'em_defensive_rating', 'em_rating_rank',
    'bt_rating', 'bt_offensive_rating', 'bt_defensive_rating', 'bt_rating_rank', 'net_rank',
)


def flight_data(html: str) -> str:
    chunks = re.findall(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)</script>', html, flags=re.S)
    return ''.join(json.loads('"' + c + '"') for c in chunks)


def json_after(data: str, marker: str, open_ch: str, close_ch: str):
    i = data.find(marker)
    if i < 0:
        return None
    j = data.find(open_ch, i + len(marker) - 1)
    depth = 0
    in_str = False
    esc = False
    for k in range(j, len(data)):
        ch = data[k]
        if in_str:
            if esc:
                esc = False
            elif ch == '\\':
                esc = True
            elif ch == '"':
                in_str = False
            continue
        if ch == '"':
            in_str = True
        elif ch == open_ch:
            depth += 1
        elif ch == close_ch:
            depth -= 1
            if depth == 0:
                return json.loads(data[j:k + 1])
    return None


def fetch(team_key: str) -> str:
    path = os.path.join(OUT, f'{team_key}.json')
    if os.path.exists(path):
        return 'cached'
    for attempt in range(3):
        try:
            req = urllib.request.Request(f'{BASE}/{team_key}', headers={'User-Agent': 'whatif-calibration'})
            html = urllib.request.urlopen(req, timeout=90).read().decode('utf-8', 'replace')
            data = flight_data(html)
            history = json_after(data, '"ratings_history":{', '{', '}')
            schedule = json_after(data, '"schedule":[', '[', ']')
            if not history:
                raise RuntimeError('no ratings_history')
            slim = {d: {k: r[k] for k in KEEP if r.get(k) is not None} for d, r in history.items()}
            with open(path, 'w') as f:
                json.dump({'history': slim, 'schedule': schedule or []}, f)
            return 'ok'
        except Exception as e:  # noqa: BLE001 - retried, then reported
            err = e
    return f'FAILED {err}'


def main():
    os.makedirs(OUT, exist_ok=True)
    teams = [t['team_key'] for t in json.load(open(os.path.join(ROOT, 'rankings.json')))]
    if len(sys.argv) > 1:
        teams = sys.argv[1:]
    done = 0
    with ThreadPoolExecutor(max_workers=3) as pool:
        for key, res in zip(teams, pool.map(fetch, teams)):
            done += 1
            if res.startswith('FAILED') or done % 40 == 0:
                print(f'{done}/{len(teams)} {key}: {res}', flush=True)
    print('done', flush=True)


if __name__ == '__main__':
    main()
