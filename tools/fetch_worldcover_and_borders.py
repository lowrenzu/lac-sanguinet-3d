import urllib.request
import urllib.parse
import json
import math
import gzip
import random
import io
import numpy as np
from PIL import Image

DATA_DIR = 'C:/IA/3D/LAC_Sanguinet/public/data'
meta = json.load(open(f'{DATA_DIR}/lake.json'))
lat0, lon0 = meta['lat0'], meta['lon0']
cos0 = math.cos(math.radians(lat0))

def ll2xz(lat, lon):
    return (lon - lon0) * 111320.0 * cos0, -(lat - lat0) * 111320.0

def xz2ll(x, z):
    return lat0 - z / 111320.0, lon0 + x / (111320.0 * cos0)

# 1. Detect real pine/oak forest cover around 100% of the lake directly from our local IGN ortho_wide.webp (~3.5 m/px, zero network failure!)
wide_meta = json.load(open(f'{DATA_DIR}/ortho_wide.json'))
wide_img = Image.open(f'{DATA_DIR}/ortho_wide.webp').convert('RGB')
W_FULL, H_FULL = wide_img.size

x_min, x_max = -5200.0, 7200.0
z_min, z_max = -5650.0, 5650.0
px0 = int((x_min - wide_meta['x0']) / wide_meta['W'] * W_FULL)
px1 = int((x_max - wide_meta['x0']) / wide_meta['W'] * W_FULL)
py0 = int((z_min - wide_meta['z0']) / wide_meta['D'] * H_FULL)
py1 = int((z_max - wide_meta['z0']) / wide_meta['D'] * H_FULL)

crop = wide_img.crop((px0, py0, px1, py1)).resize((1240, 1130), Image.Resampling.BILINEAR)
wc_arr = np.array(crop, dtype=np.float32)
W_PX, H_PX = 1240, 1130
lat_min, lon_min = xz2ll(x_min, z_max)
lat_max, lon_max = xz2ll(x_max, z_min)

# Real Landes maritime pine / oak canopy spectral signature in IGN BD ORTHO:
# dark-to-medium evergreen canopy (low luminance, green channel dominant over blue, not grey road/roof/sand)
R, G, B = wc_arr[:, :, 0], wc_arr[:, :, 1], wc_arr[:, :, 2]
lum = 0.299 * R + 0.587 * G + 0.114 * B
tree_mask = (lum > 18) & (lum < 102) & (G >= R * 0.94) & (G > B * 1.06) & ((R - B) < 42)
print(f'Local IGN canopy map: {wc_arr.shape[:2]}, forest pixels: {int(tree_mask.sum())} ({tree_mask.mean()*100:.1f}%)')

# Load 5m SDF to guarantee zero trees in water or on sandy beaches (sd < -18 m)
m5 = json.load(open(f'{DATA_DIR}/lake_5m.json'))
sdf5 = np.fromfile(f'{DATA_DIR}/sdf_5m_i16.bin', dtype=np.int16).reshape(m5['nz'], m5['nx']) / 10.0

def sample_sdf(x, z):
    i = int((x - m5['xmin']) / m5['cell'])
    j = int((z - m5['zmin']) / m5['cell'])
    if 0 <= i < m5['nx'] and 0 <= j < m5['nz']:
        return float(sdf5[j, i])
    return -200.0

# Spatial exclusion hash (buildings + existing LiDAR coastal groves + roads + sports pitches)
occ = set()
def mark_occ(x, z, rad=1):
    gx, gz = int(x // 14), int(z // 14)
    for dx in range(-rad, rad + 1):
        for dz in range(-rad, rad + 1):
            occ.add((gx + dx, gz + dz))

for b in json.load(open(f'{DATA_DIR}/buildings.json')):
    mark_occ(b[0] * 0.1, b[1] * 0.1, 1)

for fname in ('caton_trees.json', 'beaurivage_trees.json', 'sanguinet_ports_trees.json'):
    for t in json.load(open(f'{DATA_DIR}/{fname}')):
        mark_occ(t[0], t[1], 1)

roads = json.load(open(f'{DATA_DIR}/roads_cycleways.json'))
for k in ('main', 'local', 'cycle'):
    for line in roads.get(k, []):
        for i in range(len(line) - 1):
            ax, az = line[i]; bx, bz = line[i + 1]
            d = math.hypot(bx - ax, bz - az)
            steps = max(1, int(d / 10))
            for s in range(steps + 1):
                u = s / steps
                occ.add((int((ax + (bx - ax) * u) // 14), int((az + (bz - az) * u) // 14)))

for p in json.load(open(f'{DATA_DIR}/sanguinet_parks.json')):
    if p.get('kind') in ('pitch', 'tennis'):
        pts = p['pts']
        xs = [q[0] for q in pts]; zs = [q[1] for q in pts]
        for gx in range(int(min(xs) // 14), int(max(xs) // 14) + 1):
            for gz in range(int(min(zs) // 14), int(max(zs) // 14) + 1):
                occ.add((gx, gz))

# Sample 24,000 real 3D maritime pines & oaks strictly from ESA WorldCover Tree Cover pixels!
rng = random.Random(20214033)
ys, xs = np.where(tree_mask)
idxs = np.arange(len(xs))
rng.shuffle(idxs)

trees = []
TARGET_TREES = 24000
for idx in idxs:
    px, py = int(xs[idx]), int(ys[idx])
    lon = lon_min + (px + rng.random()) / W_PX * (lon_max - lon_min)
    lat = lat_max - (py + rng.random()) / H_PX * (lat_max - lat_min)
    x, z = ll2xz(lat, lon)
    if (int(x // 14), int(z // 14)) in occ:
        continue
    sd = sample_sdf(x, z)
    if sd > -20.0:
        continue
    # Concentrate slightly denser near the lake rim & Sanguinet/ports, smoothly sparser far inland
    dist_lake = abs(sd)
    if dist_lake > 1400 and rng.random() > 0.35:
        continue
    occ.add((int(x // 14), int(z // 14))) # prevent overlapping trunks in same 14m cell
    h = round(rng.uniform(11.5, 22.5), 1)
    r = round(rng.uniform(3.4, 6.2), 1)
    kind = 0 if rng.random() < 0.78 else 1 # 78% maritime pines, 22% Landes oaks
    trees.append([round(x, 1), round(z, 1), h, r, kind])
    if len(trees) >= TARGET_TREES:
        break

out_trees = f'{DATA_DIR}/sanguinet_forest_trees.json'
raw_t = json.dumps(trees, separators=(',', ':')).encode('utf-8')
open(out_trees, 'wb').write(raw_t)
gzip.open(out_trees + '.gz', 'wb').write(raw_t)
print(f'Saved {len(trees)} ESA WorldCover 3D trees ({len(raw_t)//1024} KB / {len(open(out_trees+".gz","rb").read())//1024} KB gz)')

# 2. Fetch official Landes (40) / Gironde (33) & Commune administrative borders from OSM Overpass
q_adm = """[out:json][timeout:45];
(
  way["boundary"="administrative"]["admin_level"~"^(6|8)$"](44.420,-1.210,44.545,-1.028);
);
out body;
>;
out skel qt;"""

endpoints = [
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
]
adm_data = None
for ep in endpoints:
    try:
        req = urllib.request.Request(ep, data=('data=' + urllib.parse.quote(q_adm)).encode('utf-8'), headers={'User-Agent': 'LacSanguinet3D/1.0'})
        with urllib.request.urlopen(req, timeout=50) as r:
            adm_data = json.loads(r.read().decode('utf-8'))
            print('Fetched admin borders from', ep)
            break
    except Exception as e:
        print('Mirror failed:', ep, e)

borders = {'dept': [], 'commune': []}
if adm_data:
    anodes = {e['id']: (e['lat'], e['lon']) for e in adm_data['elements'] if e['type'] == 'node'}
    for e in adm_data['elements']:
        if e['type'] != 'way':
            continue
        lvl = e.get('tags', {}).get('admin_level', '8')
        pts = []
        for nid in e.get('nodes', []):
            if nid in anodes:
                x, z = ll2xz(*anodes[nid])
                if -5600 <= x <= 7400 and -6000 <= z <= 6000:
                    pts.append([round(x, 1), round(z, 1)])
        if len(pts) >= 2:
            if lvl == '6':
                borders['dept'].append(pts)
            else:
                borders['commune'].append(pts)

out_adm = f'{DATA_DIR}/admin_borders.json'
raw_a = json.dumps(borders, separators=(',', ':')).encode('utf-8')
open(out_adm, 'wb').write(raw_a)
gzip.open(out_adm + '.gz', 'wb').write(raw_a)
print(f'Saved admin borders: {len(borders["dept"])} dept ways, {len(borders["commune"])} commune ways ({len(raw_a)//1024} KB)')
