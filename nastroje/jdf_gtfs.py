"""Autobusy z celostátního jízdního řádu (CIS JŘ, formát JDF) -> GTFS pro mhd.py

Hodí se, když dopravce ani kraj nemají veřejné GTFS. Postup:
  1. stáhnout ftp://ftp.cisjr.cz/JDF/JDF.zip do build/jdf/JDF.zip (zip zipů po linkách, ~110 MB)
  2. .venv/bin/python nastroje/jdf_gtfs.py [build/jdf/JDF.zip] [--okres=PE,HB]  -> build/gtfs_jdf.zip
  3. v mesto.json "mhd": {"gtfs": "file:///…/build/gtfs_jdf.zip", "zdroj": "CIS JŘ", …} a python mhd.py
JDF nemá souřadnice zastávek: ty se berou z bodů OSM bus_stop (data_all/infrastructure.parquet) se stejným názvem
(„Obec, část, bližší místo“, i bez první části: JDF „Pelhřimov, Rybníček“ = OSM „Rybníček“) a z ručního
assets/jdf_zastavky.json {"název z JDF": [lat, lon]} (má přednost). Vezmou se linky s aspoň dvěma zastávkami v mapě;
do GTFS jdou jen zastávky v mapě; spoj, který mapu opustí a vrátí se, se rozdělí na úseky.
Kalendář: pevné kódy X (pracovní dny), + (neděle a svátky), 1–7 a časové kódy (jede také / jede jen / nejede, období);
z více verzí jedné linky platí pro každý den ta s nejpozdějším začátkem platnosti. Dny jen od dneška na rok dopředu.
"""
import csv, datetime as dt, io, json, os, sys, unicodedata, zipfile
from collections import defaultdict
import shapely
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from geo import CHUNKS, HALF, chunk_center, to_local

ARG = [a for a in sys.argv[1:] if not a.startswith('--')]
SRC = ARG[0] if ARG else 'build/jdf/JDF.zip'
# --okres PE,HB: jen zastávky z těchto okresů (stejně pojmenované obce jinde v Česku)
OKRESY = next((set(a.split('=', 1)[1].split(',')) for a in sys.argv if a.startswith('--okres=')), None)
OUT = 'build/gtfs_jdf.zip'
AREA = shapely.union_all([shapely.box(x - HALF, y - HALF, x + HALF, y + HALF) for x, y in map(chunk_center, CHUNKS)]).buffer(300)

norm = lambda s: ' '.join(unicodedata.normalize('NFC', s).lower().replace(',', ' ').replace('.', '. ').split())

def osm_stops():
    import pyarrow.parquet as pq
    p = 'data_all/infrastructure.parquet'
    if not os.path.exists(p): return {}
    acc = defaultdict(list)
    for r in pq.read_table(p, columns=['geometry', 'class', 'names']).to_pylist():
        nm = (r.get('names') or {}).get('primary')
        if r.get('class') in ('bus_stop', 'platform', 'bus_station') and nm:
            c = shapely.from_wkb(r['geometry']).centroid
            acc[norm(nm)].append((c.y, c.x))
    return {k: (sum(a for a, _ in v) / len(v), sum(b for _, b in v) / len(v)) for k, v in acc.items()}

OSM = osm_stops()
RUCNI = {norm(k): tuple(v) for k, v in json.load(open('assets/jdf_zastavky.json', encoding='utf-8')).items()} \
    if os.path.exists('assets/jdf_zastavky.json') else {}

def poloha(nazev):
    n = norm(nazev)
    if n in RUCNI: return RUCNI[n]
    if n in OSM: return OSM[n]
    if ',' in nazev and norm(nazev.split(',', 1)[1]) in OSM: return OSM[norm(nazev.split(',', 1)[1])]
    return None

def v_mape(ll): return ll is not None and AREA.contains(shapely.Point(*to_local(ll[1], ll[0])))

def datum(s): return dt.date(int(s[4:]), int(s[2:4]), int(s[:2])) if s else None

def svatky(rok):
    a, b, c = rok % 19, rok // 100, rok % 100
    d, e = b // 4, b % 4
    f = (b + 8) // 25; g = (b - f + 1) // 3
    h = (19 * a + b - d - g + 15) % 30
    i, k = c // 4, c % 4
    l = (32 + 2 * e + 2 * i - h - k) % 7
    m = (a + 11 * h + 22 * l) // 451
    mes = (h + l - 7 * m + 114) // 31; den = (h + l - 7 * m + 114) % 31 + 1
    velikonoce = dt.date(rok, mes, den)
    pevne = [(1, 1), (5, 1), (5, 8), (7, 5), (7, 6), (9, 28), (10, 28), (11, 17), (12, 24), (12, 25), (12, 26)]
    return {dt.date(rok, m_, d_) for m_, d_ in pevne} | {velikonoce - dt.timedelta(2), velikonoce + dt.timedelta(1)}

DNES = dt.date.today()
DNY = [DNES + dt.timedelta(i) for i in range(366)]
SV = svatky(DNES.year) | svatky(DNES.year + 1)

def cte(z, jmeno):
    for nm in z.namelist():
        if nm.lower().startswith(jmeno.lower() + '.'):
            return [r for r in csv.reader(io.TextIOWrapper(z.open(nm), encoding='cp1250')) if r]
    return []

def jede_dle_kodu(kody, d):
    dni = [k for k in kody if k in 'X+1234567']
    if not dni: return True
    wd = d.isoweekday(); sv = d in SV
    for k in dni:
        if k == 'X' and wd <= 5 and not sv: return True
        if k == '+' and (wd == 7 or sv): return True
        if k.isdigit() and int(k) == wd: return True
    return False

# 1) verze linek: vybrat ty, které mají aspoň dvě zastávky v mapě
Z = zipfile.ZipFile(SRC)
verze = defaultdict(list)                                    # linka -> [(od, do, zip)]
for nm in Z.namelist():
    z = zipfile.ZipFile(io.BytesIO(Z.read(nm)))
    zast = cte(z, 'Zastavky')
    if sum(v_mape(poloha(', '.join(x for x in r[1:4] if x))) for r in zast if not OKRESY or r[4] in OKRESY) < 2: continue
    li = cte(z, 'Linky')[0]
    od, do = datum(li[13]), datum(li[14])
    if do and do < DNES: continue
    verze[li[0]].append((od, do, nm, li[1], z))
print('linek v mapě', len(verze), ':', ', '.join(f'{k} {v[0][3]}' for k, v in sorted(verze.items())))

stops, trips, stop_times, routes, cal = {}, [], [], [], {}
def stop_id(nazev):
    if nazev not in stops:
        stops[nazev] = (f's{len(stops)}', poloha(nazev))
    return stops[nazev][0]

for linka, vv in sorted(verze.items()):
    vv.sort(key=lambda q: q[0])
    # den -> verze s nejpozdějším začátkem, která ho pokrývá
    plati = {d: max((q for q in vv if q[0] <= d and (not q[1] or d <= q[1])), key=lambda q: q[0], default=None) for d in DNY}
    routes.append((linka, linka[-3:] if linka.startswith('35') else linka, vv[-1][3]))
    for od, do, nm, nazev_l, z in vv:
        dny_verze = [d for d in DNY if plati[d] and plati[d][2] == nm]
        if not dny_verze: continue
        zs = {r[0]: ', '.join(x for x in r[1:4] if x) for r in cte(z, 'Zastavky')}
        pk = {r[0]: r[1] for r in cte(z, 'Pevnykod')}
        ck = defaultdict(list)
        for r in cte(z, 'Caskody'): ck[r[1]].append((r[4], datum(r[5]), datum(r[6]) or datum(r[5])))
        zsp = defaultdict(list)
        for r in cte(z, 'Zasspoje'): zsp[r[1]].append(r)
        for s in cte(z, 'Spoje'):
            kody = [pk.get(x, '') for x in s[2:12] if x]
            c = ck.get(s[1], [])
            obdobi = [(a, b) for t, a, b in c if t == '1']
            jen = [(a, b) for t, a, b in c if t == '3']
            dny = []
            for d in dny_verze:
                if jen: ok = any(a <= d <= b for a, b in jen)
                else:
                    ok = jede_dle_kodu(kody, d) and (not obdobi or any(a <= d <= b for a, b in obdobi))
                    ok = ok or any(a <= d <= b for t, a, b in c if t == '2')
                if any(a <= d <= b for t, a, b in c if t == '4'): ok = False
                if ok: dny.append(d)
            if not dny: continue
            rad = [r for r in zsp[s[1]] if (r[11] or r[10]) not in ('', '<', '|')]
            if len(rad) < 2: continue
            cas = [int((r[10] if r[10] not in ('', '<', '|') else r[11])[:2]) * 60 + int((r[10] if r[10] not in ('', '<', '|') else r[11])[2:]) for r in rad]
            if cas[0] > cas[-1] and float(rad[0][9] or 0) >= float(rad[-1][9] or 0):   # opačný směr: zastávky jsou v tarifním pořadí
                rad.reverse(); cas.reverse()
            if sum(v_mape(poloha(zs[r[3]])) for r in rad) < 2: continue
            key = tuple(dny)
            sid = cal.setdefault(key, f'c{len(cal)}')
            # souvislé úseky v mapě: spoj, který mapu opustí a vrátí se, se rozdělí (jinak by jel napříč krajinou)
            useky, u = [], []
            for i, r in enumerate(rad):
                if v_mape(poloha(zs[r[3]])): u.append(r)
                else:
                    if u: useky.append(u)
                    u = []
            if u: useky.append(u)
            for k, u in enumerate(x for x in useky if len(x) >= 2):
                tid = f'{linka}_{nm[:-4]}_{s[1]}_{k}'
                trips.append((linka, sid, tid, zs[rad[-1][3]]))
                den = 0; pred = None
                for i, r in enumerate(u):
                    pr = r[10] if r[10] not in ('', '<', '|') else r[11]
                    ot = r[11] if r[11] not in ('', '<', '|') else r[10]
                    a = int(pr[:2]) * 60 + int(pr[2:]); b = int(ot[:2]) * 60 + int(ot[2:])
                    if pred is not None and a + den < pred: den += 1440
                    a += den
                    if b + den < a: den += 1440
                    b += den; pred = b
                    f = lambda m: f'{m // 60:02d}:{m % 60:02d}:00'
                    stop_times.append((tid, f(a), f(b), stop_id(zs[r[3]]), i + 1))

print('spojů', len(trips), 'zastávek', len(stops), 'z toho v mapě', sum(1 for _, ll in stops.values() if v_mape(ll)))
os.makedirs('build', exist_ok=True)
def tab(rows, hlava):
    s = io.StringIO(); w = csv.writer(s, lineterminator='\n'); w.writerow(hlava); w.writerows(rows); return s.getvalue()
with zipfile.ZipFile(OUT, 'w', zipfile.ZIP_DEFLATED) as o:
    o.writestr('agency.txt', tab([('jdf', 'CIS JŘ', 'https://portal.cisjr.cz', 'Europe/Prague')], ['agency_id', 'agency_name', 'agency_url', 'agency_timezone']))
    o.writestr('routes.txt', tab([(r, 'jdf', s, n, 3) for r, s, n in routes], ['route_id', 'agency_id', 'route_short_name', 'route_long_name', 'route_type']))
    o.writestr('trips.txt', tab(trips, ['route_id', 'service_id', 'trip_id', 'trip_headsign']))
    o.writestr('stop_times.txt', tab(stop_times, ['trip_id', 'arrival_time', 'departure_time', 'stop_id', 'stop_sequence']))
    o.writestr('stops.txt', tab([(i, n, f'{ll[0]:.6f}' if ll else '', f'{ll[1]:.6f}' if ll else '') for n, (i, ll) in stops.items()],
                                ['stop_id', 'stop_name', 'stop_lat', 'stop_lon']))
    o.writestr('calendar_dates.txt', tab([(sid, d.strftime('%Y%m%d'), 1) for dny, sid in cal.items() for d in dny], ['service_id', 'date', 'exception_type']))
print('zapsáno', OUT)
nenalezene = sorted({n for n, (_, ll) in stops.items() if ll is None})
print('zastávky bez souřadnic (mimo mapu nebo bez bodu v OSM):', len(nenalezene))
