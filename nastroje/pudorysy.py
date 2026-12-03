"""Půdorysy budov oříznuté podle povrchu DMP OK: dvůr nebo zídka zakreslená jako část budovy (dvě stavení statku spojená
do jednoho tvaru) se z půdorysu odřízne. Zapíše assets/pudorysy.json {id budovy: [[[[lon, lat], …], medián, p90], …]} (jen změněné
budovy, víc kusů = budova se rozpadla na samostatná stavení; medián a p90 výšky kusu nad terénem); prep.py je použije místo půdorysu z dat.
Spouštět po dmp_fetch.py (build/dmpok, build/dmr). Výsledek zkontroluj na ortofotu (posunutý půdorys
z dat se jen zmenší, nezvětší). Chybný ořez zruš v assets/upresneni.json "pudorysy_ne": ["id"]."""
import glob, json, os, sys
import numpy as np

NIZKO = 1.8        # m nad terénem: níž je dvůr, chodník, zídka nebo plot, ne střecha
SIRKA = 3          # pixely DMP OK (0,5 m): nízké místo musí být aspoň ~3 m široké (jinak okraj střechy, posun půdorysu)
MIN_DIL = 15       # m²: menší zbytky po ořezu se zahodí


def budovy():
    import shapely, pyarrow.parquet as pq
    from pyproj import Transformer
    T = Transformer.from_crs(4326, 5514, always_xy=True); B = {}
    for f in sorted(glob.glob('data*/building.parquet')):
        for r in pq.read_table(f, columns=['id', 'geometry']).to_pylist(): B.setdefault(r['id'], r['geometry'])
    G = shapely.make_valid(shapely.transform(shapely.from_wkb(list(B.values())), lambda c: np.column_stack(T.transform(c[:, 0], c[:, 1]))))
    return list(B), G


def sheet(f):
    """list DMP OK -> {index budovy: [pixely DMP OK v půdorysu x, y, z opravené o posun, body terénu DMR 5G v pásu 1–8 m,
    body laseru DMP 1G v půdorysu]}"""
    import shapely
    from nastroje import dmpok
    global P, RING, POSUNY
    if 'P' not in globals():
        P = budovy()[1]; RING = shapely.difference(shapely.buffer(P, 8), shapely.buffer(P, 1))
        POSUNY = json.load(open('build/dmpok/posuny.json')) if os.path.exists('build/dmpok/posuny.json') else {}
    n = os.path.basename(f)[:-4]; r = dmpok.rastr(f); R, X0, Y0, px = r
    ext = shapely.box(X0, Y0 - R.shape[0] * px, X0 + R.shape[1] * px, Y0); po = POSUNY.get(n, dmpok.POSUN_VYCHOZI)
    zem = dmpok.laz(f'build/dmr/{n}.laz'); out = {}
    L = dmpok.laz(f'build/dmp/{n}.laz') if os.path.exists(f'build/dmp/{n}.laz') else np.zeros((0, 3))
    nove = lambda: [np.zeros((0, 3)), np.zeros((0, 3)), np.zeros((0, 3))]
    for xyz, polys, j in ((zem, RING, 1), (L, P, 2)):
        if not len(xyz): continue
        ks = shapely.STRtree(polys).query(ext)
        pi, ti = shapely.STRtree(shapely.points(xyz[:, :2])).query(polys[ks], predicate='contains')
        for k in np.unique(pi): out.setdefault(int(ks[k]), nove())[j] = xyz[ti[pi == k]]
    for k in shapely.STRtree(P).query(ext):
        if P[k].is_empty or P[k].geom_type != 'Polygon' or not 40 <= P[k].area <= 3000: continue
        o = dmpok.pixely(r, P[k])
        if len(o): o[:, 2] -= po; out.setdefault(int(k), nove())[0] = o
    return out


def orez(poly, ok, zem, laser):
    """nové díly půdorysu [Polygon] nebo None, když se nic nemění"""
    import math, shapely
    from scipy import ndimage
    if len(ok) < 40 or len(zem) < 10 or len(ok) < 0.6 * poly.area / 0.25: return None    # málo pixelů (okraj listu)
    # terén pod budovou: rovina proložená body kolem (svah)
    m0 = zem[:, :2].mean(0)
    G = np.column_stack([np.ones(len(zem)), zem[:, :2] - m0]); cf, *_ = np.linalg.lstsq(G, zem[:, 2], rcond=None)
    teren = lambda xy: cf[0] + (xy - m0) @ cf[1:]
    low = ok[:, 2] - teren(ok[:, :2]) < NIZKO
    if low.mean() < 0.08 or low.mean() > 0.7: return None           # skoro celá vysoká, nebo celá nízká (chyba dat, zbořeno)
    # mřížka v osách budovy (řez pak vede rovnoběžně se zdmi)
    o = np.array(poly.minimum_rotated_rectangle.exterior.coords)[:3]; e = o[1] - o[0]
    if np.linalg.norm(o[2] - o[1]) > np.linalg.norm(e): e = o[2] - o[1]
    a = math.atan2(e[1], e[0]); ca, sa = math.cos(a), math.sin(a); c0 = np.array(poly.centroid.coords[0])
    rot = lambda xy: np.column_stack([(xy[:, 0] - c0[0]) * ca + (xy[:, 1] - c0[1]) * sa, -(xy[:, 0] - c0[0]) * sa + (xy[:, 1] - c0[1]) * ca])
    uv = rot(ok[:, :2]); u0, v0 = uv.min(0)
    c = np.floor((uv[:, 0] - u0) / 0.5).astype(int); rr = np.floor((uv[:, 1] - v0) / 0.5).astype(int)
    M = np.zeros((rr.max() + 1, c.max() + 1), int); H = np.zeros_like(M)
    np.add.at(M, (rr[low], c[low]), 1); np.add.at(H, (rr[~low], c[~low]), 1)
    M = ndimage.binary_closing(M > H, np.ones((2, 2)))
    M = ndimage.binary_opening(M, np.ones((SIRKA, SIRKA)))          # nízké místo aspoň ~1,5 m široké v obou osách
    lab, n = ndimage.label(M)
    if laser is not None and len(laser):
        luv = rot(laser[:, :2]); lnad = laser[:, 2] - teren(laser[:, :2])
        lc = np.floor((luv[:, 0] - u0) / 0.5).astype(int); lr = np.floor((luv[:, 1] - v0) / 0.5).astype(int)
        ok_l = (lc >= 0) & (lr >= 0) & (lc < M.shape[1]) & (lr < M.shape[0])
    cut = []
    for k in range(1, n + 1):
        K = lab == k
        if K.sum() * 0.25 < 10: continue                              # menší než 10 m²
        if laser is not None and len(laser):
            v = ok_l.copy(); v[ok_l] = K[lr[ok_l], lc[ok_l]]
            # starší laser tu měřil střechu nebo strom: DMP OK nejspíš selhal (tmavá střecha, stín), nechat
            if v.sum() >= 3 and np.mean(lnad[v] > NIZKO) > 0.4: continue
            if v.sum() < 3 and K.sum() * 0.25 > 25: continue          # bez laseru jen malé řezy
        ys, xs = np.nonzero(K)
        cut.extend(shapely.box(u0 + xs * 0.5, v0 + ys * 0.5, u0 + xs * 0.5 + 0.5, v0 + ys * 0.5 + 0.5))
    if not cut: return None
    cu = shapely.union_all(cut).buffer(0.3, join_style='mitre').buffer(-0.05, join_style='mitre')
    # zpět do souřadnic mapy
    cu = shapely.transform(cu, lambda q: np.column_stack([c0[0] + q[:, 0] * ca - q[:, 1] * sa, c0[1] + q[:, 0] * sa + q[:, 1] * ca]))
    nov = poly.difference(cu).buffer(-1.0, join_style='mitre').buffer(1.0, join_style='mitre').intersection(poly)   # bez tenkých zbytků
    dily = [g.simplify(0.3) for g in getattr(nov, 'geoms', [nov]) if g.geom_type == 'Polygon' and g.area >= MIN_DIL]
    if not dily: return None
    s = sum(g.area for g in dily)
    if s > 0.92 * poly.area or s < 0.3 * poly.area: return None
    # výšky kusu (medián, p90 nad terénem) jako v dmp_vysky.py, jen z pixelů uvnitř kusu
    nad = ok[:, 2] - teren(ok[:, :2]); out = []
    for g in dily:
        m = shapely.contains_xy(g.buffer(-0.5), ok[:, 0], ok[:, 1])
        out.append((g, *(np.round(np.percentile(nad[m], [50, 90]), 1).tolist() if m.sum() >= 20 else (None, None))))
    return out


if __name__ == '__main__':
    from multiprocessing import Pool
    from pyproj import Transformer
    sys.path.insert(0, '.')
    fs = sorted(glob.glob('build/dmpok/*.tif'))
    if not fs: sys.exit('chybí build/dmpok/*.tif (DMP OK), spusť nejdřív python dmp_fetch.py')
    ids, Pp = budovy()
    with Pool(4) as p: listy = p.map(sheet, fs)
    acc = {}
    for o in listy:
        for k, v in o.items():
            q = acc.setdefault(k, [[], [], []])
            for j in range(3): q[j].append(v[j])
    Ti = Transformer.from_crs(5514, 4326, always_xy=True)
    res = {}; stat = {'oříznuté': 0, 'rozdělené': 0}
    ne = set(json.load(open('assets/upresneni.json', encoding='utf-8')).get('pudorysy_ne', [])) if os.path.exists('assets/upresneni.json') else set()
    for k, (ok, zem, laser) in sorted(acc.items()):
        if ids[k] in ne: continue
        d = orez(Pp[k], np.vstack(ok), np.vstack(zem), np.vstack(laser))
        if not d: continue
        stat['rozdělené' if len(d) > 1 else 'oříznuté'] += 1
        res[ids[k]] = [[[[round(a, 7), round(b, 7)] for a, b in zip(*Ti.transform(*np.array(g.exterior.coords).T))], med, p90] for g, med, p90 in d]
    json.dump(res, open('assets/pudorysy.json', 'w'), separators=(',', ':'))
    print(json.dumps(stat, ensure_ascii=False), '-> assets/pudorysy.json')
