"""Svoz odpadu (doplněk): předá prohlížeči rozpis "svoz" z mesto.json, volby z assets/doplnky/svoz.json a střed každé
části obce (medián adres ČÚZK s postal_city = název části), aby karta uměla posunout mapu k části."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

ODPADY = ('smesny', 'bio', 'plast', 'papir')


def rozpis(svoz: list) -> list[dict[str, Any]]:
    """Jen platné položky a klíče, které prohlížeč potřebuje (stejný význam jako v jádru, web/js/70-animace.js)."""
    out = []
    for z in svoz or []:
        if not isinstance(z, dict) or z.get('odpad') not in ODPADY or not z.get('casti') or not z.get('dny'):
            continue
        out.append({k: z[k] for k in ('casti', 'odpad', 'dny', 'tydny', 'zacatek', 'mesice', 'od', 'do') if k in z})
    return out


def stredy(casti: set[str], adresy: Path) -> dict[str, list[float]]:
    if not casti or not adresy.is_file():
        return {}
    import pyarrow.parquet as pq
    import shapely
    body: dict[str, list[tuple[float, float]]] = {}
    for r in pq.read_table(adresy, columns=['postal_city', 'geometry']).to_pylist():
        if r['postal_city'] in casti:
            p = shapely.from_wkb(r['geometry'])
            body.setdefault(r['postal_city'], []).append((p.y, p.x))
    med = lambda v: sorted(v)[len(v) // 2]
    return {c: [round(med([b[0] for b in v]), 6), round(med([b[1] for b in v]), 6)] for c, v in body.items()}


def build_overlay(ctx: dict[str, Any]) -> dict[str, Any] | bool:
    f = ctx['data_file']
    raw = json.loads(f.read_text(encoding='utf-8')) if f.is_file() else {}
    if raw.get('enabled', True) is False:
        return False
    sv = rozpis((ctx.get('mesto') or {}).get('svoz'))
    if not sv:
        return False                                           # bez rozpisu není co ukázat
    vse = sorted({c for z in sv for c in z['casti']})
    try:
        dni = max(7, min(90, int(raw.get('dni', 28))))
    except (TypeError, ValueError):
        dni = 28
    vychozi = [str(c) for c in raw.get('casti') or [] if c in vse]
    out = {'nazev': str(raw.get('nazev') or 'Svoz odpadu'), 'svoz': sv, 'casti': vse, 'vychozi': vychozi[0] if vychozi else vse[0],
           'dni': dni, 'stredy': stredy(set(vse), Path('data_all/address.parquet'))}
    if str(raw.get('zdroj_url', '')).startswith('https://'):
        out['zdroj_url'] = raw['zdroj_url']
    if raw.get('zdroj'):
        out['zdroj'] = str(raw['zdroj'])
    return out


if __name__ == '__main__':                                     # samokontrola: .venv/bin/python doplnky/svoz/overlay_hook.py
    import tempfile
    with tempfile.TemporaryDirectory() as d:
        a = Path(d); (a / 'doplnky').mkdir()
        sv = [{'casti': ['B', 'A'], 'odpad': 'bio', 'dny': [2], 'tydny': 2, 'zacatek': '2026-01-06', 'x': 1}, {'casti': ['A'], 'odpad': 'nic', 'dny': [1]}]
        ctx = {'data_file': a / 'doplnky' / 'svoz.json', 'mesto': {'svoz': sv}}
        o = build_overlay(ctx)
        assert o['casti'] == ['A', 'B'] and o['vychozi'] == 'A' and len(o['svoz']) == 1 and 'x' not in o['svoz'][0] and o['dni'] == 28, o
        (a / 'doplnky' / 'svoz.json').write_text(json.dumps({'casti': ['B'], 'dni': 3, 'zdroj_url': 'http://x'}), encoding='utf-8')
        o = build_overlay(ctx)
        assert o['vychozi'] == 'B' and o['dni'] == 7 and 'zdroj_url' not in o, o
        assert build_overlay({'data_file': ctx['data_file'], 'mesto': {}}) is False
    print('ok')
