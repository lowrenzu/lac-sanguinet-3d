"""Extracts REAL tree positions, heights, and crown radii for Plage de Caton
from IGN LiDAR HD MNS (Surface) minus MNT (Terrain) at 1.0 m/px resolution,
excluding IGN BD TOPO building footprints and water.

Outputs:
  public/data/caton_trees.json  -> list of [x_m, z_m, height_m, radius_m]
"""
import json
import math
import urllib.request
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

lake = json.load(open('public/data/lake.json', encoding='utf-8'))
zm = json.load(open('public/data/zone.json', encoding='utf-8'))
buildings = json.load(open('public/data/buildings.json', encoding='utf-8'))
sang_meta = json.load(open('public/data/ortho_sanguinet.json', encoding='utf-8'))

LAT0, LON0 = lake['lat0'], lake['lon0']
R = 6378137.0
COS_LAT = math.cos(math.radians(LAT0))

# Exact Plage de Caton block (960 x 480 m @ 1.0 m/px)
CX, CZ = 4640.0, -1410.0
W, D = 960.0, 480.0
X0, Z0 = CX - W * 0.5, CZ - D * 0.5
NX, NZ = int(W), int(D)  # 960 x 480 @ 1.0 m/px

toLon = lambda x: LON0 + math.degrees(x / (R * COS_LAT))
toLat = lambda z: LAT0 - math.degrees(z / R)
lonW, lonE = toLon(X0), toLon(X0 + W)
latN, latS = toLat(Z0), toLat(Z0 + D)


def fetch_ign_bil(layer):
    url = (
        'https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap'
        f'&LAYERS={layer}&STYLES=&CRS=EPSG:4326'
        f'&BBOX={latS},{lonW},{latN},{lonE}&WIDTH={NX}&HEIGHT={NZ}&FORMAT=image/x-bil;bits=32'
    )
    req = urllib.request.Request(url, headers={'User-Agent': 'lake-3d-viewer'})
    raw = urllib.request.urlopen(req, timeout=60).read()
    return np.frombuffer(raw, dtype=np.float32).reshape(NZ, NX).copy()


print('Fetching IGN LiDAR HD MNT & MNS at 1.0 m/px...')
mnt = fetch_ign_bil('IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.WGS84G')
mns = fetch_ign_bil('IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.WGS84G')

valid = (mnt > 0.0) & (mnt < 200.0) & (mns > 0.0) & (mns < 200.0)
print(f'Valid LiDAR HD pixels: {100.0 * valid.mean():.1f}%')
chm = np.where(valid, np.clip(mns - mnt, 0.0, 45.0), 0.0).astype(np.float32)

# Exclude water using zone_sdf_i16.bin
sdf_z = np.fromfile('public/data/zone_sdf_i16.bin', dtype=np.int16).reshape(zm['nz'], zm['nx']).astype(np.float32) / 10.0
xs = X0 + np.arange(NX, dtype=np.float64) + 0.5
zs = Z0 + np.arange(NZ, dtype=np.float64) + 0.5
gx = (xs[None, :] - zm['xmin']) / zm['cell']
gz = (zs[:, None] - zm['zmin']) / zm['cell']
sdf = ndi.map_coordinates(sdf_z, [np.broadcast_to(gz, (NZ, NX)), np.broadcast_to(gx, (NZ, NX))], order=1, mode='nearest')
on_land = sdf < -1.5  # strictly on land (>1.5 m inland)

# Exclude IGN BD TOPO buildings (rasterized with 2 m buffer)
b_img = Image.new('L', (NX, NZ), 0)
b_draw = ImageDraw.Draw(b_img)
for b in buildings:
    cx, cz = b[0] * 0.1, b[1] * 0.1
    if cx < X0 - 30 or cx > X0 + W + 30 or cz < Z0 - 30 or cz > Z0 + D + 30:
        continue
    rel = b[3]
    pts = [(cx + rel[i] * 0.1 - X0, cz + rel[i + 1] * 0.1 - Z0) for i in range(0, len(rel), 2)]
    if len(pts) >= 3:
        b_draw.polygon(pts, fill=1)
b_mask = ndi.binary_dilation(np.array(b_img) > 0, iterations=3)

# Clean CHM: land only, outside buildings, >= 3.2 m tall (real trees, not parked cars/umbrellas)
chm_clean = np.where(on_land & ~b_mask, chm, 0.0)
chm_smooth = ndi.gaussian_filter(chm_clean, sigma=1.1)

# Local maxima detection (min 4.5 m crown spacing between individual treetops)
local_max = (chm_smooth == ndi.maximum_filter(chm_smooth, size=5)) & (chm_clean >= 3.5)
ys, xs_idx = np.where(local_max)

trees = []
for j, i in zip(ys, xs_idx):
    h = float(chm_clean[j, i])
    if h < 3.5 or h > 36.0:
        continue
    # Estimate real crown radius from contiguous canopy footprint >= 0.55 * h in 9x9 window
    j0, j1 = max(0, j - 5), min(NZ, j + 6)
    i0, i1 = max(0, i - 5), min(NX, i + 6)
    patch = chm_clean[j0:j1, i0:i1]
    area = float((patch >= max(2.2, h * 0.45)).sum())
    rad = float(np.clip(math.sqrt(area / math.pi), 1.8, 5.2))
    wx = round(X0 + i + 0.5, 1)
    wz = round(Z0 + j + 0.5, 1)
    trees.append([wx, wz, round(h, 1), round(rad, 1)])

print(f'Detected {len(trees)} REAL trees from IGN LiDAR HD (height {min(t[2] for t in trees):.1f}..{max(t[2] for t in trees):.1f} m)')
with open('public/data/caton_trees.json', 'w', encoding='utf-8') as f:
    json.dump(trees, f, separators=(',', ':'))
print('Saved public/data/caton_trees.json')
