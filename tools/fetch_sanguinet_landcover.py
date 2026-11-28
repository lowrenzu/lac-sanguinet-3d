import urllib.request
import urllib.parse
import json
import math
import gzip
import random
import ssl
import numpy as np

meta = json.load(open('C:/IA/3D/LAC_Sanguinet/public/data/lake.json', encoding='utf-8'))
lat0, lon0 = meta['lat0'], meta['lon0']
cos0 = math.cos(math.radians(lat0))

def ll2xz(lat, lon):
    return (lon - lon0) * 111320 * cos0, -(lat - lat0) * 111320

q = """[out:json][timeout:60];
(
  way["landuse"~"^(forest|meadow|grass|recreation_ground|village_green)$"](44.455,-1.125,44.525,-1.028);
  way["natural"~"^(wood|tree_row)$"](44.455,-1.125,44.525,-1.028);
  node["natural"="tree"](44.465,-1.110,44.505,-1.050);
  way["leisure"~"^(pitch|park|playground|sports_centre|garden)$"](44.455,-1.125,44.525,-1.028);
);
out body;
>;
out skel qt;"""

ctx = ssl.create_default_context()
endpoints = [
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass-api.de/api/interpreter',
]
data = None
for ep in endpoints:
    try:
        req = urllib.request.Request(ep, data=('data=' + urllib.parse.quote(q)).encode('utf-8'), headers={'User-Agent': 'LacSanguinet3D/1.0'})
        with urllib.request.urlopen(req, timeout=60, context=ctx) as r:
            data = json.loads(r.read().decode('utf-8'))
            print('Fetched from', ep)
            break
    except Exception as e:
        print('Mirror failed:', ep, e)
if data is None:
    raise RuntimeError('All Overpass mirrors failed')

nodes = {e['id']: (e['lat'], e['lon']) for e in data['elements'] if e['type'] == 'node' and 'lat' in e}
ways = [e for e in data['elements'] if e['type'] == 'way']
tree_nodes = [e for e in data['elements'] if e['type'] == 'node' and e.get('tags', {}).get('natural') == 'tree']

def pip(x, z, poly):
    inside = False
    n = len(poly)
    j = n - 1
    for i in range(n):
        xi, zi = poly[i]
        xj, zj = poly[j]
        if ((zi > z) != (zj > z)) and (x < (xj - xi) * (z - zi) / (zj - zi + 1e-12) + xi):
            inside = not inside
        j = i
    return inside

forest_polys = []
pitches = []
tree_rows = []
for w in ways:
    t = w.get('tags', {})
    pts = [ll2xz(*nodes[nid]) for nid in w.get('nodes', []) if nid in nodes]
    if len(pts) < 2:
        continue
    nat = t.get('natural', '')
    if nat == 'tree_row':
        tree_rows.append(pts)
        continue
    if len(pts) < 3:
        continue
    xs = [p[0] for p in pts]; zs = [p[1] for p in pts]
    bbox = (min(xs), max(xs), min(zs), max(zs))
    lu = t.get('landuse', '')
    leis = t.get('leisure', '')
    sport = t.get('sport', '')
    if lu == 'forest' or nat == 'wood':
        forest_polys.append((bbox, pts))
    elif leis in ('pitch', 'park', 'sports_centre', 'playground') or lu in ('recreation_ground', 'village_green', 'grass'):
        kind = 'tennis' if 'tennis' in sport else ('pitch' if leis == 'pitch' else 'park')
        area = 0.5 * abs(sum(pts[i][0]*pts[(i+1)%len(pts)][1] - pts[(i+1)%len(pts)][0]*pts[i][1] for i in range(len(pts))))
        if kind != 'park' or (80 <= area <= 32000):
            pitches.append({'kind': kind, 'pts': [[round(p[0], 1), round(p[1], 1)] for p in pts]})

print(f'OSM: {len(forest_polys)} forests, {len(pitches)} pitches/parks, {len(tree_rows)} tree_rows, {len(tree_nodes)} solo trees')

m5 = json.load(open('C:/IA/3D/LAC_Sanguinet/public/data/lake_5m.json', encoding='utf-8'))
sdf5 = np.fromfile('C:/IA/3D/LAC_Sanguinet/public/data/sdf_5m_i16.bin', dtype=np.int16).reshape(m5['nz'], m5['nx']) / 10.0

def sample_sdf(x, z):
    i = int((x - m5['xmin']) / m5['cell'])
    j = int((z - m5['zmin']) / m5['cell'])
    if 0 <= i < m5['nx'] and 0 <= j < m5['nz']:
        return float(sdf5[j, i])
    return -200.0

# Fine 5 m spatial occupancy grid so village garden trees & street trees fit realistically between houses & roads!
CELL = 5.0
occ_hard = set()   # buildings, roads, parkings, pitches, cemeteries (strict exclusion)
occ_tree = set()   # minimum spacing between trees

def mark_box(grid_set, x0, x1, z0, z1):
    for gx in range(int(math.floor(x0 / CELL)), int(math.floor(x1 / CELL)) + 1):
        for gz in range(int(math.floor(z0 / CELL)), int(math.floor(z1 / CELL)) + 1):
            grid_set.add((gx, gz))

def mark_pt(grid_set, x, z, rad_m):
    mark_box(grid_set, x - rad_m, x + rad_m, z - rad_m, z + rad_m)

buildings = json.load(open('C:/IA/3D/LAC_Sanguinet/public/data/buildings.json', encoding='utf-8'))
bldg_centers = []
for b in buildings:
    cx, cz = b[0] * 0.1, b[1] * 0.1
    if not (2000 <= cx <= 7500 and -2800 <= cz <= 1400):
        continue
    bldg_centers.append((cx, cz))
    rel = b[3]
    xs = [cx + rel[2*i]*0.1 for i in range(len(rel)//2)]
    zs = [cz + rel[2*i+1]*0.1 for i in range(len(rel)//2)]
    mark_box(occ_hard, min(xs) - 3.2, max(xs) + 3.2, min(zs) - 3.2, max(zs) + 3.2)

for fname in ('caton_trees.json', 'beaurivage_trees.json', 'sanguinet_ports_trees.json'):
    for t in json.load(open('C:/IA/3D/LAC_Sanguinet/public/data/' + fname, encoding='utf-8')):
        mark_pt(occ_hard, t[0], t[1], 7.0)

roads = json.load(open('C:/IA/3D/LAC_Sanguinet/public/data/roads_cycleways.json', encoding='utf-8'))
for k, pad in (('main', 5.8), ('local', 4.4), ('service', 3.4), ('cycle', 2.8)):
    for line in roads.get(k, []):
        for i in range(len(line) - 1):
            ax, az = line[i]; bx, bz = line[i + 1]
            d = math.hypot(bx - ax, bz - az)
            steps = max(1, int(d / 3.5))
            for s in range(steps + 1):
                u = s / steps
                mark_pt(occ_hard, ax + (bx - ax) * u, az + (bz - az) * u, pad)

for pk in roads.get('parkings', []):
    pts = pk['pts']
    xs = [q[0] for q in pts]; zs = [q[1] for q in pts]
    for gx in range(int(min(xs) // CELL), int(max(xs) // CELL) + 1):
        for gz in range(int(min(zs) // CELL), int(max(zs) // CELL) + 1):
            if pip((gx + 0.5) * CELL, (gz + 0.5) * CELL, pts):
                occ_hard.add((gx, gz))

for cm in roads.get('cemeteries', []):
    pts = cm['pts']
    xs = [q[0] for q in pts]; zs = [q[1] for q in pts]
    mark_box(occ_hard, min(xs) - 2, max(xs) + 2, min(zs) - 2, max(zs) + 2)

for p in pitches:
    if p['kind'] in ('pitch', 'tennis'):
        pts = p['pts']
        xs = [q[0] for q in pts]; zs = [q[1] for q in pts]
        mark_box(occ_hard, min(xs) - 3, max(xs) + 3, min(zs) - 3, max(zs) + 3)

rng = random.Random(40460)
trees = []
# kind: 0 = maritime pine, 1 = oak/broadleaf, 2 = umbrella pine (pin parasol)
def try_add_tree(x, z, h, r, kind, min_sep=6.0, min_land_d=18.0):
    gc = (int(math.floor(x / CELL)), int(math.floor(z / CELL)))
    if gc in occ_hard or gc in occ_tree:
        return False
    if sample_sdf(x, z) > -min_land_d:
        return False
    trees.append([round(x, 1), round(z, 1), round(h, 1), round(r, 1), kind])
    mark_pt(occ_tree, x, z, min_sep)
    return True

# 1) Exact OSM individual trees & tree rows (umbrella pines & street oaks/plane trees!)
for nd in tree_nodes:
    x, z = ll2xz(nd['lat'], nd['lon'])
    if 2400 <= x <= 7400 and -2500 <= z <= 1200:
        lf = nd.get('tags', {}).get('leaf_type', '')
        kind = 2 if 'needle' in lf or rng.random() < 0.35 else 1
        try_add_tree(x, z, rng.uniform(9.5, 16.5), rng.uniform(3.4, 5.6), kind, 5.2, 14.0)

for row in tree_rows:
    for i in range(len(row) - 1):
        ax, az = row[i]; bx, bz = row[i + 1]
        d = math.hypot(bx - ax, bz - az)
        steps = max(1, int(d / 11.0))
        for s in range(steps + 1):
            u = s / steps
            try_add_tree(ax + (bx - ax) * u, az + (bz - az) * u, rng.uniform(10.0, 16.0), rng.uniform(3.2, 4.8), 1, 5.5, 14.0)

# 2) Street alignments & Umbrella Pines along Sanguinet main avenues & squares
for line in roads.get('main', []):
    for i in range(len(line) - 1):
        ax, az = line[i]; bx, bz = line[i + 1]
        if not (3800 <= ax <= 5600 and -1200 <= az <= 600):
            continue
        dx, dz = bx - ax, bz - az
        d = math.hypot(dx, dz)
        if d < 12.0:
            continue
        nx, nz = -dz / d, dx / d
        steps = max(1, int(d / 22.0))
        for s in range(steps):
            u = (s + 0.5) / steps
            for side in (-1, 1):
                if rng.random() < 0.52:
                    tx = ax + dx * u + nx * side * rng.uniform(7.2, 9.5)
                    tz = az + dz * u + nz * side * rng.uniform(7.2, 9.5)
                    kind = 2 if rng.random() < 0.38 else 1
                    h = rng.uniform(10.5, 16.5) if kind == 2 else rng.uniform(8.5, 13.5)
                    r = rng.uniform(4.4, 6.6) if kind == 2 else rng.uniform(3.2, 4.6)
                    try_add_tree(tx, tz, h, r, kind, 7.5, 16.0)

# 3) Residential garden trees around Sanguinet houses (oaks, umbrella pines, maritime pines in yards!)
rng_bldg = list(bldg_centers)
rng.shuffle(rng_bldg)
for bx, bz in rng_bldg:
    for _ in range(2):
        ang = rng.uniform(0, math.pi * 2)
        dist = rng.uniform(9.0, 19.0)
        tx = bx + math.cos(ang) * dist
        tz = bz + math.sin(ang) * dist
        rv = rng.random()
        kind = 1 if rv < 0.52 else (2 if rv < 0.74 else 0)
        h = rng.uniform(7.5, 14.0) if kind == 1 else (rng.uniform(11.0, 17.0) if kind == 2 else rng.uniform(12.0, 19.5))
        r = rng.uniform(3.0, 4.8) if kind != 2 else rng.uniform(4.5, 6.5)
        try_add_tree(tx, tz, h, r, kind, 7.0, 18.0)

# 4) Dense maritime pine stands inside real OSM forest/wood polygons
for bbox, poly in forest_polys:
    x0, x1, z0, z1 = bbox
    x0 = max(x0, 2400); x1 = min(x1, 7400)
    z0 = max(z0, -2500); z1 = min(z1, 1200)
    if x1 <= x0 or z1 <= z0:
        continue
    area = (x1 - x0) * (z1 - z0)
    n_tries = min(3800, int(area / 200))
    for _ in range(n_tries):
        x = rng.uniform(x0, x1)
        z = rng.uniform(z0, z1)
        if not pip(x, z, poly):
            continue
        try_add_tree(x, z, rng.uniform(11.5, 22.0), rng.uniform(3.2, 5.8), 0 if rng.random() < 0.80 else 1, 7.2, 20.0)

# 5) Natural pine belt fill outside town
for _ in range(18000):
    if len(trees) >= 15500:
        break
    x = rng.uniform(2600, 7200)
    z = rng.uniform(-2200, 1000)
    grove = math.sin(x * 0.008) * math.cos(z * 0.008) * 0.5 + 0.5
    if rng.random() > 0.34 + grove * 0.34:
        continue
    try_add_tree(x, z, rng.uniform(10.0, 20.5), rng.uniform(3.0, 5.4), 0 if rng.random() < 0.68 else 1, 8.0, 24.0)

if len(trees) > 15500:
    trees = trees[:15500]

out_trees = 'C:/IA/3D/LAC_Sanguinet/public/data/sanguinet_forest_trees.json'
raw_t = json.dumps(trees, separators=(',', ':')).encode('utf-8')
open(out_trees, 'wb').write(raw_t)
gzip.open(out_trees + '.gz', 'wb').write(raw_t)

out_parks = 'C:/IA/3D/LAC_Sanguinet/public/data/sanguinet_parks.json'
raw_p = json.dumps(pitches, separators=(',', ':')).encode('utf-8')
open(out_parks, 'wb').write(raw_p)
gzip.open(out_parks + '.gz', 'wb').write(raw_p)

print(f'Saved {len(trees)} trees ({len(raw_t)//1024} KB / {len(open(out_trees+".gz","rb").read())//1024} KB gz) + {len(pitches)} parks/pitches')
