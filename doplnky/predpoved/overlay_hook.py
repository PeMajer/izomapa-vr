"""Předpověď (doplněk): předá prohlížeči místo předpovědi. assets/doplnky/predpoved.json {"nazev": "v Doksech",
"lat", "lon"}; bez lat/lon střed mapy, bez nazev „u <název mapy>“. Nepovinně "stanice": {"nazev", "api", "web"}:
vlastní meteostanice, api = adresa posledního měření ve formátu /api/latest weather-dashboardu (temp_c, humidity, …),
web = odkaz „více dat“; obě jen https."""
from __future__ import annotations

import json
from typing import Any


def build_overlay(ctx: dict[str, Any]) -> dict[str, Any] | bool:
    f = ctx['data_file']
    if not f.is_file():
        return False
    try:
        d = json.loads(f.read_text(encoding='utf-8') or '{}')
        lat, lon = float(d.get('lat', ctx['cam']['lat0'])), float(d.get('lon', ctx['cam']['lon0']))
    except (TypeError, ValueError):
        return False
    out = {'nazev': str(d.get('nazev') or '')[:60], 'lat': round(lat, 4), 'lon': round(lon, 4)}
    s = d.get('stanice')
    if isinstance(s, dict) and str(s.get('api', '')).startswith('https://'):
        out['stanice'] = {'nazev': str(s.get('nazev') or 'Meteostanice')[:60], 'api': str(s['api'])}
        if str(s.get('web', '')).startswith('https://'):
            out['stanice']['web'] = str(s['web'])
    return out
