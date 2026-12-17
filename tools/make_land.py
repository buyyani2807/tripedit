"""Builds src/landmap.js: a small world coastline for the trip map intro (drawn on the phone, no map tiles).
Source: Natural Earth 1:50m land (public domain), https://www.naturalearthdata.com/
Usage: python3 tools/make_land.py ne_50m_land.geojson > src/landmap.js
Rings are simplified (Douglas-Peucker, 0.06 deg), tiny islands dropped, points kept on a 0.05 deg grid and stored as
zigzag deltas in a base-64 varint string, one ring per '|'."""
import json, sys, math

TOL, GRID, MIN_AREA = 0.06, 20, 0.04
AL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789_-'

def dp(pts, tol):
    if len(pts) < 3: return pts
    keep = [False] * len(pts); keep[0] = keep[-1] = True; st = [(0, len(pts) - 1)]
    while st:
        a, b = st.pop(); (x1, y1), (x2, y2) = pts[a], pts[b]; dx, dy = x2 - x1, y2 - y1; L = math.hypot(dx, dy) or 1e-12; best, bi = -1, -1
        for i in range(a + 1, b):
            x, y = pts[i]; d = abs(dy * (x - x1) - dx * (y - y1)) / L if L > 1e-12 else math.hypot(x - x1, y - y1)
            if d > best: best, bi = d, i
        if best > tol: keep[bi] = True; st += [(a, bi), (bi, b)]
    return [p for p, k in zip(pts, keep) if k]

def area(r): return abs(sum(r[i][0] * r[i - 1][1] - r[i - 1][0] * r[i][1] for i in range(len(r)))) / 2

def enc(v):
    v = (v << 1) ^ (v >> 31) if v >= 0 else ((-v) << 1) - 1
    out = ''
    while v >= 32: out += AL[32 + (v & 31)]; v >>= 5
    return out + AL[v]

d = json.load(open(sys.argv[1])); rings = []
for ft in d['features']:
    g = ft['geometry']; polys = g['coordinates'] if g['type'] == 'MultiPolygon' else [g['coordinates']]
    for p in polys:
        r = p[0]  # outer ring only (lakes are left out)
        if area(r) < MIN_AREA: continue
        s = dp(r, TOL); q = []
        for x, y in s:
            pt = (round(x * GRID), round(y * GRID))
            if not q or q[-1] != pt: q.append(pt)
        if len(q) >= 4: rings.append(q)
parts, n = [], 0
for q in rings:
    s, px, py = '', 0, 0
    for x, y in q: s += enc(x - px) + enc(y - py); px, py = x, y
    parts.append(s); n += len(q)
print('/* world coastline for the trip map intro: Natural Earth 1:50m land (public domain), simplified by tools/make_land.py.')
print(f'   {len(rings)} rings, {n} points on a 1/{GRID} degree grid; decoded by landRings() in tripmap.js */')
print(f"const LAND_GRID = {GRID}, LAND = '{'|'.join(parts)}';")
