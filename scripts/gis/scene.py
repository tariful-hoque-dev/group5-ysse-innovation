"""Draws the picture beside the login form: public/scene-map.svg and public/scene-lens.svg.
Districts, unions and the rivers of Feni come from src/data. The large rivers are Natural Earth 1:10m (public domain).
Run: python scripts/gis/scene.py ne_10m_rivers_lake_centerlines.geojson"""
import json, math, sys
from pathlib import Path
ROOT = Path(__file__).resolve().parents[2]; D = ROOT / 'src/data'; load = lambda f: json.loads((D / f).read_text(encoding='utf-8'))
W, H = 820, 810  # both pictures share this frame
LAND, SEA, RIVER, LINE = ['#0b6a41', '#0e7348', '#127c4f'], '#014c2b', '#8fc9e6', '#014c2b'
k = math.cos(math.radians(23.7)); LON, LAT = 88.0, 26.65; s = 700 / 6.1; X0 = W - 10 - 4.68 * k * s; Y0 = 52
P = lambda lon, lat: (X0 + (lon - LON) * k * s, Y0 + (LAT - lat) * s)

def thin(p, tol):
    """Douglas-Peucker. A border between two districts is one arc, so both sides stay the same."""
    if len(p) < 3: return p
    (ax, ay), (bx, by) = p[0], p[-1]; L = math.hypot(bx - ax, by - ay); far, at = 0, 0
    for i in range(1, len(p) - 1):
        x, y = p[i]; q = abs((bx - ax) * (ay - y) - (ax - x) * (by - ay)) / L if L else math.hypot(x - ax, y - ay)
        if q > far: far, at = q, i
    return thin(p[:at + 1], tol)[:-1] + thin(p[at:], tol) if far > tol else [p[0], p[-1]]
def draw(p, close):
    q = [(round(x * 10), round(y * 10)) for x, y in p]; f = lambda v: f'{v / 10:g}'; o = f'M{f(q[0][0])} {f(q[0][1])}l'; r = []
    for (a, b), (c, d) in zip(q, q[1:]):
        if (a, b) != (c, d): r.append(f'{f(c - a)} {f(d - b)}')
    return o + ' '.join(r).replace(' -', '-') + ('z' if close else '') if len(r) > (2 if close else 0) else ''

d = load('districts.json'); (sx, sy), (tx, ty) = d['scale'], d['move']; raw, arcs = [], []
for a in d['arcs']:
    x = y = 0; o = []
    for i in range(0, len(a), 2): x += a[i]; y += a[i + 1]; o.append((x * sx + tx, y * sy + ty))
    raw.append(o); arcs.append(thin([P(*q) for q in o], .45))
def ring(r, src):
    o = []
    for i in r: p = src[i] if i >= 0 else src[~i][::-1]; o += p if not o else p[1:]
    return o
land, shapes = [], ['', '', '']
for i, x in enumerate(d['list']):
    for r in (r for part in x['arcs'] for r in part): land.append(ring(r, raw)); shapes[i * 7 % 3] += draw(ring(r, arcs), True)
def inside(p, r):
    c = False
    for (a, b), (e, f) in zip(r, r[1:] + r[:1]):
        if (b > p[1]) != (f > p[1]) and p[0] < (e - a) * (p[1] - b) / (f - b) + a: c = not c
    return c
big, small = '', ''
for f in json.loads(Path(sys.argv[1]).read_text(encoding='utf-8'))['features']:
    g = f['geometry']
    for l in ([] if not g else [g['coordinates']] if g['type'] == 'LineString' else g['coordinates']):
        if not any(88 < p[0] < 92.7 and 20.5 < p[1] < 26.7 for p in l): continue
        cur = []
        for p in l + [None]:
            if p and any(inside(p, r) for r in land): cur.append(P(p[0], p[1])); continue
            if len(cur) > 6:
                t = draw(thin(cur, .4), False)
                if f['properties'].get('name') in ('Ganges', 'Brahmaputra'): big += t
                else: small += t
            cur = []
fx, fy = P(91.42, 23.1); pen = f'fill="none" stroke="{RIVER}" stroke-linecap="round" stroke-linejoin="round"'
svg = lambda body: f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {W} {H}">{body}</svg>\n'
(ROOT / 'public/scene-map.svg').write_text(svg(f'<g stroke="{LINE}" stroke-width="1.4" stroke-linejoin="round">' + ''.join(f'<path fill="{c}" d="{p}"/>' for c, p in zip(LAND, shapes)) + f'</g><g {pen}><path stroke-width="3.4" d="{big}"/><path stroke-width="2" d="{small}"/></g><circle cx="{fx:.1f}" cy="{fy:.1f}" r="17" fill="none" stroke="#d93636" stroke-width="2" opacity=".7"/><circle cx="{fx:.1f}" cy="{fy:.1f}" r="9.5" fill="#d93636" stroke="#fff" stroke-width="2.6"/>'), encoding='utf-8', newline='\n')

# The close view: Fulgazi and around it, with the rivers and unions the app really uses.
R, cx, cy = 114, 168, 660; c = (23.115, 91.425); z = R / .115; Q = lambda lon, lat: (cx + (lon - c[1]) * k * z, cy - (lat - c[0]) * z)
near = [r for r in load('rivers.json') if any(math.dist(Q(b, a), (cx, cy)) < R for a, b in r['p'])]
wide, thin_ = (''.join(draw(thin([Q(b, a) for a, b in r['p']], .4), False) for r in near if bool(r['n']) == w) for w in (True, False))
un = ''.join(draw(thin([Q(b, a) for a, b in u['poly']], .4), True) for u in load('unions.json'))
A, B = (cx + 42, cy - 44), (cx - 44, cy + 44); way = f'M{A[0]} {A[1]}C{A[0] - 22} {A[1] + 20} {A[0] - 16} {A[1] + 44} {A[0] - 42} {A[1] + 55}S{B[0] + 10} {B[1] - 10} {B[0]} {B[1]}'
ang = math.atan2(fy - cy, fx - cx); ends = ''.join(f'<path d="M{cx + R * math.cos(ang + w):.1f} {cy + R * math.sin(ang + w):.1f}L{fx - 11 * math.cos(ang):.1f} {fy - 11 * math.sin(ang):.1f}"/>' for w in (-.8, .8))
(ROOT / 'public/scene-lens.svg').write_text(svg(f'<g stroke="#fff" stroke-width="1.6" stroke-dasharray="5 5" opacity=".8">{ends}</g><clipPath id="a"><circle cx="{cx}" cy="{cy}" r="{R}"/></clipPath><circle cx="{cx}" cy="{cy}" r="{R}" fill="{LAND[0]}"/><g clip-path="url(#a)"><path fill="none" stroke="#2b8a60" stroke-width="1.2" d="{un}"/><g {pen}><path stroke-width="5" d="{wide}"/><path stroke-width="1.5" d="{thin_}"/></g></g><path d="{way}" fill="none" stroke="#fff" stroke-width="7" stroke-linecap="round"/><path d="{way}" fill="none" stroke="{SEA}" stroke-width="3.4" stroke-dasharray=".1 7.5" stroke-linecap="round"/><circle cx="{A[0]}" cy="{A[1]}" r="25" fill="#d93636" opacity=".28"/><circle cx="{A[0]}" cy="{A[1]}" r="18" fill="#d93636" stroke="#fff" stroke-width="3"/><path transform="translate({A[0]} {A[1]})" fill="none" stroke="#fff" stroke-width="3.2" stroke-linecap="round" d="M0-8V2M0 7.500V7.600"/><circle cx="{B[0]}" cy="{B[1]}" r="19" fill="#fff" stroke="{SEA}" stroke-width="2.6"/><g transform="translate({B[0] - 12.5} {B[1] - 13}) scale(1.04)" fill="none" stroke="{SEA}" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"><path d="M3 14h18l-2.500 5h-13z"/><path d="M8 14V9h7l2 5M11 9V5"/><path d="M2 22c2 0 2-1.200 4-1.200S8 22 10 22s2-1.200 4-1.200 2 1.200 4 1.200 2-1.200 4-1.200"/></g><circle cx="{cx}" cy="{cy}" r="{R}" fill="none" stroke="#fff" stroke-width="4"/>'), encoding='utf-8', newline='\n')
