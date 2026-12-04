"""Pověsti (doplněk): místa z assets/doplnky/povesti.json promítne do mapy a obrázky (assets/doplnky/povesti/<soubor>)
převede na pixel-art do site/doplnky/povesti/img/ (jako fotky míst v overlay.py). Místo bez pověstí nebo mimo mapu vynechá.
Ke každému místu doplní lokalitu (kde to je vůči obci): ruční "lokalita" v souboru, jinak z adres ČÚZK (data_all/address.parquet,
postal_city = obec nebo její část): do 150 m od adresy „v obci X“, dál „1,2 km jihovýchodně od středu obce X“ (střed = medián adres)."""
from __future__ import annotations

import json
from pathlib import Path
from typing import Any

JISTOTY = {'dolozena', 'stredni', 'slaba'}
SMERY = ['východně', 'severovýchodně', 'severně', 'severozápadně', 'západně', 'jihozápadně', 'jižně', 'jihovýchodně']


def obce_z_adres() -> dict[str, list[tuple[float, float]]]:
    """{název obce nebo části: [(x, y) adres v m od středu mapy]}; bez adres ČÚZK prázdné"""
    p = Path('data_all/address.parquet')
    if not p.is_file():
        return {}
    import pyarrow.parquet as pq
    import shapely
    import geo
    out: dict[str, list[tuple[float, float]]] = {}
    for r in pq.read_table(p, columns=['postal_city', 'geometry']).to_pylist():
        if r['postal_city'] and r['geometry']:
            x, y = shapely.from_wkb(r['geometry']).coords[0][:2]
            lx, ly = geo.to_local(x, y)
            out.setdefault(r['postal_city'], []).append((float(lx), float(ly)))
    return out


def lokalita(x: float, y: float, obce: dict[str, list[tuple[float, float]]]) -> str:
    import math
    best = min(((math.hypot(ax - x, ay - y), n) for n, pts in obce.items() for ax, ay in pts), default=None)
    if not best:
        return ''
    d, n = best
    if d <= 150:
        return f'v obci {n}'
    pts = obce[n]
    cx, cy = sorted(p[0] for p in pts)[len(pts) // 2], sorted(p[1] for p in pts)[len(pts) // 2]
    dc = math.hypot(x - cx, y - cy)
    smer = SMERY[round(math.atan2(y - cy, x - cx) / (math.pi / 4)) % 8]
    vzd = f'{round(dc / 50) * 50} m' if dc < 1000 else f'{dc / 1000:.1f} km'.replace('.', ',')
    return f'{vzd} {smer} od středu obce {n}'


def pixel(src: Path, dst: Path, h: int = 120, barev: int = 48) -> None:
    from PIL import Image                                # jako pixel_foto v overlay.py: zmenšit, omezit paletu, bezeztrátově
    with Image.open(src) as im:
        im = im.convert('RGB')
        im = im.resize((max(1, round(im.width * h / im.height)), h), Image.BOX)
        im.quantize(barev, method=Image.Quantize.MEDIANCUT, dither=Image.Dither.NONE).convert('RGB').save(dst, lossless=True)


def build_overlay(ctx: dict[str, Any]) -> dict[str, Any] | bool:
    f = ctx['data_file']
    if not f.is_file():
        return False
    raw = json.loads(f.read_text(encoding='utf-8')).get('mista') or []
    cam, img_src = ctx['cam'], f.parent / 'povesti'
    grounds, half = cam.get('grounds') or [], cam.get('half') or 0
    img_dst = Path(ctx['site_dir']) / 'doplnky' / 'povesti' / 'img'
    out = []
    obce = obce_z_adres() if any(not m.get('lokalita') for m in raw if isinstance(m, dict)) else {}
    for m in raw:
        try:                                             # ručně psaný soubor nesmí shodit sdílený overlay.py
            lat, lon = float(m['lat']), float(m['lon'])
            pov = [p for p in m['povesti'] if p.get('nazev') and p.get('text')]
        except (KeyError, TypeError, ValueError):
            continue
        x, y = (lon - cam['lon0']) * cam['kx'], (lat - cam['lat0']) * cam['ky']
        if not pov or not any(abs(x - g['cx']) <= half and abs(y - g['cy']) <= half for g in grounds):
            continue
        P = []
        for p in pov:
            q = {k: p[k] for k in ('nazev', 'text', 'druh') if p.get(k)}
            q['jistota'] = p.get('jistota') if p.get('jistota') in JISTOTY else 'slaba'
            if p.get('baje'):                            # báje: nedoložený nebo vymyšlený příběh, v nadpisu vždy „Báje …“
                q['jistota'] = 'baje'
                if not q['nazev'].startswith('Báje'):
                    q['nazev'] = 'Báje: ' + q['nazev']
            q['zdroje'] = [z for z in p.get('zdroje') or [] if isinstance(z, dict) and str(z.get('url', '')).startswith('https://')]
            o = img_src / str(p.get('obrazek', ''))
            if p.get('obrazek') and o.is_file():
                img_dst.mkdir(parents=True, exist_ok=True)
                pixel(o, img_dst / (o.stem + '.webp'))
                q['img'] = f'doplnky/povesti/img/{o.stem}.webp'
            P.append(q)
        P.sort(key=lambda q: ['dolozena', 'stredni', 'slaba', 'baje'].index(q['jistota']))   # nejlépe doložená první, báje poslední
        ix, iy = ctx['project_xy'](lat, lon)
        lok = str(m.get('lokalita') or lokalita(x, y, obce))[:120]
        out.append({'n': str(m.get('nazev', ''))[:80], 'l': lok, 'lat': lat, 'lon': lon, 'ix': round(ix, 1), 'iy': round(iy, 1), 'p': P})
    return {'m': out} if out else False
