"""Mordor (doplněk, žert): z assets/doplnky/mordor.json (`oids` domů, na jejichž místě stojí věž, `pustina` = polygon
[lat, lon] spálené země) spočítá střed a velikost věže z půdorysů ve scénách čtverců (info_src.json) a vybere okolní
domy, na které se oko dívá. Výstup je ve světových metrech (jako trasy_kct), prohlížeč kreslí přes toImg."""
from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

DOSAH = 260.0       # m, jak daleko oko hledá domy
DOMU = 40           # nejvýš tolik nejbližších domů


def build_overlay(ctx: dict[str, Any]) -> dict[str, Any] | bool:
    f = ctx['data_file']
    if not f.is_file():
        return False
    cfg = json.loads(f.read_text(encoding='utf-8'))
    oids = [str(o) for o in cfg.get('oids') or []]
    if cfg.get('enabled', True) is False or not oids:
        return False
    import geo                                            # až tady: hook jde načíst i bez města
    from shapely.geometry import Polygon
    from shapely.geometry import Point
    from shapely.ops import unary_union
    budovy: dict[str, tuple[Any, float, float]] = {}
    for c in geo.CHUNKS:
        fi = Path(geo.chunk_dir(c), 'info_src.json')
        if not fi.is_file():
            continue
        cx, cy = geo.chunk_center(c)
        for b in json.loads(fi.read_text(encoding='utf-8')).get('buildings', []):
            o = b.get('oid')
            if not o or o in budovy or len(b.get('ring') or []) < 3:
                continue
            p = Polygon([(x + cx, y + cy) for x, y in b['ring']]).buffer(0)
            if not p.is_empty:
                budovy[o] = (p, float(b.get('h') or 6.0), float(b.get('base') or 0.0), float(b.get('top') or (b.get('base') or 0) + (b.get('h') or 6)))
    moje = [o for o in budovy if any(o.startswith(k) for k in oids)]
    if not moje:
        print('  mordor: domy z oids nejsou ve scénách')
        return False
    U = unary_union([budovy[o][0] for o in moje])
    st = U.centroid
    r = max(9.0, math.sqrt(U.area / math.pi))
    z = min(budovy[o][2] for o in moje)
    # zakryté domy: půdorys a jeho stín na zemi (slunce render.html SUN: stín o 0,61 h na západ a 1,1 h na sever)
    from shapely.affinity import translate
    skryt = [(budovy[o][0], budovy[o][2], budovy[o][3]) for o in moje]
    stiny = [translate(p, -0.61 * (t - b), 1.1 * (t - b)).union(p).convex_hull.buffer(1.5) for p, b, t in skryt]
    okoli = []
    for o, (p, h, base, _) in budovy.items():
        if o in moje or p.area < 25:
            continue
        c = p.centroid
        d = math.hypot(c.x - st.x, c.y - st.y)
        if r + 12 < d < DOSAH:
            okoli.append((d, round(c.x, 1), round(c.y, 1), round(base + h, 1)))
    okoli.sort()
    loc = lambda la, lo: [round(float(v), 1) for v in geo.to_local(lo, la)]
    pust = [loc(la, lo) for la, lo in cfg.get('pustina') or []]
    if len(pust) >= 3:                                    # věž o kus do pustiny (pole), pustina i pod celou patou věže
        c = Polygon(pust).buffer(0).centroid
        d = math.hypot(c.x - st.x, c.y - st.y) or 1
        k = min(float(cfg.get('posun', 8.0)), d) / d
        st = Point(st.x + (c.x - st.x) * k, st.y + (c.y - st.y) * k)
        if cfg.get('stred'):                              # ruční střed věže [lat, lon]
            st = Point(*loc(*cfg['stred']))
        P = unary_union([Polygon(pust).buffer(0), st.buffer(36, 24), *stiny])
        P = max(P.geoms, key=lambda g: g.area) if P.geom_type == 'MultiPolygon' else P
        pust = [[round(x, 1), round(y, 1)] for x, y in P.simplify(0.5).exterior.coords[:-1]]
    hora = None
    if len(pust) >= 3:                                    # Hora osudu: místo pustiny nejdál od věže, aspoň 10 m od kraje
        P = Polygon(pust).buffer(0)
        x0, y0, x1, y1 = P.bounds
        best = None
        for i in range(41):
            for j in range(41):
                q = Point(x0 + (x1 - x0) * i / 40, y0 + (y1 - y0) * j / 40)
                if P.contains(q) and P.exterior.distance(q) >= 10 and U.distance(q) > 30:
                    d = q.distance(st)
                    if best is None or d > best[0]:
                        best = (d, q)
        if best:
            hora = [round(best[1].x, 1), round(best[1].y, 1)]
    out_iz = None
    iz = cfg.get('isengard') or {}
    if iz.get('oids') or iz.get('stred'):                 # Železný pas: Orthanc v kruhové hradbě (stejný přepínač)
        moje2 = [o for o in budovy if any(o.startswith(k) for k in iz.get('oids') or [])]
        s2 = Point(*loc(*iz['stred'])) if iz.get('stred') else unary_union([budovy[o][0] for o in moje2]).centroid
        R = float(iz.get('r', 34))
        sk2 = [(budovy[o][0], budovy[o][2], budovy[o][3]) for o in moje2]
        okoli2 = sorted((p.centroid.distance(s2), round(p.centroid.x, 1), round(p.centroid.y, 1), round(base + h, 1))
                        for o, (p, h, base, _) in budovy.items() if o not in moje2 and p.area >= 25 and R + 5 < p.centroid.distance(s2) < DOSAH)
        br = math.radians(float(iz.get('brana', 180)))
        # předbraní: rozježděná plocha od brány k silnici přes místo skrytého domu i s jeho stínem
        gate = [Point(s2.x + math.cos(br + d / R) * (R + e), s2.y + math.sin(br + d / R) * (R + e)) for d in (-7, 7) for e in (0, float(iz.get('predbrani', 4)))]
        apron = unary_union([*gate, *[translate(p, -0.61 * (t - b), 1.1 * (t - b)).union(p) for p, b, t in sk2]]).convex_hull.buffer(2)
        out_iz = {'vez': [round(s2.x, 1), round(s2.y, 1)], 'r': R, 'brana': float(iz.get('brana', 180)),
                  'predbrani': [[round(x, 1), round(y, 1)] for x, y in apron.simplify(0.5).exterior.coords[:-1]],
                  'domy': [list(t[1:]) for t in okoli2[:DOMU]],
                  'skryt': [{'q': [[round(x, 2), round(y, 2)] for x, y in p.exterior.coords[:-1]], 'z': round(b, 2), 't': round(t, 2)} for p, b, t in sk2]}
    return {
        'isengard': out_iz,
        'nazev': cfg.get('nazev') or 'Mordor',
        'vez': [round(st.x, 1), round(st.y, 1), round(z, 2)], 'r': round(r, 1),
        'domy': [list(t[1:]) for t in okoli if math.hypot(t[1] - st.x, t[2] - st.y) > 40][:DOMU],
        'pustina': pust, 'hora': hora,
        'skryt': [{'q': [[round(x, 2), round(y, 2)] for x, y in p.exterior.coords[:-1]], 'z': round(b, 2), 't': round(t, 2)} for p, b, t in skryt],
    }
