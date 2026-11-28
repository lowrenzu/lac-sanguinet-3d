"""Extracts REAL tree positions, heights, and crown radii for Halte du Pavillon + Port de l'Estey
from IGN LiDAR HD MNS minus MNT at 1.0 m/px resolution, excluding BD TOPO buildings and water.

Outputs:
  public/data/sanguinet_ports_trees.json -> list of [x_m, z_m, height_m, radius_m]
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
sdf_z = np.fromfile('public/data/zone_sdf_i16.bin', dtype=np.int16).reshape(zm['nz'], zm['nx']).astype(np.float32) / 10.0

LAT0, LON0 = lake['lat0'], lake['lon0']
R = 6378137.0
COS_LAT = math.cos(math.radians(LAT0))
toLon = lambda x: LON0 + math.degrees(x / (R * COS_LAT))
toLat = lambda z: LAT0 - math.degrees(z / R)


def fetch_ign_bil(layer, latS, lonW, latN, lonE, nx, nz):
    url = (
        'https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap'
        f'&LAYERS={layer}&STYLES=&CRS=EPSG:4326'
        f'&BBOX={latS},{lonW},{latN},{lonE}&WIDTH={nx}&HEIGHT={nz}&FORMAT=image/x-bil;bits=32'
    )
    req = urllib.request.Request(url, headers={'User-Agent': 'lake-3d-viewer'})
    raw = urllib.request.urlopen(req, timeout=60).read()
    return np.frombuffer(raw, dtype=np.float32).reshape(nz, nx).copy()


def extract_box(name, x0, z0, w, d):
    nx, nz = int(w), int(d)
    lonW, lonE = toLon(x0), toLon(x0 + w)
    latN, latS = toLat(z0), toLat(z0 + d)
    print(f'Fetching IGN LiDAR HD for {name} ({nx}x{nz} @ 1.0 m/px)...')
    mnt = fetch_ign_bil('IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.WGS84G', latS, lonW, latN, lonE, nx, nz)
    mns = fetch_ign_bil('IGNF_LIDAR-HD_MNS_ELEVATION.ELEVATIONGRIDCOVERAGE.WGS84G', latS, lonW, latN, lonE, nx, nz)
    valid = (mnt > 0.0) & (mnt < 200.0) & (mns > 0.0) & (mns < 200.0)
    print(f'  {name} valid LiDAR pixels: {100.0 * valid.mean():.1f}%')
    chm = np.where(valid, np.clip(mns - mnt, 0.0, 45.0), 0.0).astype(np.float32)

    xs = x0 + np.arange(nx, dtype=np.float64) + 0.5
    zs = z0 + np.arange(nz, dtype=np.float64) + 0.5
    gx = (xs[None, :] - zm['xmin']) / zm['cell']
    gz = (zs[:, None] - zm['zmin']) / zm['cell']
    sdf = ndi.map_coordinates(sdf_z, [np.broadcast_to(gz, (nz, nx)), np.broadcast_to(gx, (nz, nx))], order=1, mode='nearest')
    on_land = sdf < -1.5

    b_img = Image.new('L', (nx, nz), 0)
    b_draw = ImageDraw.Draw(b_img)
    for b in buildings:
        cx, cz = b[0] * 0.1, b[1] * 0.1
        if cx < x0 - 30 or cx > x0 + w + 30 or cz < z0 - 30 or cz > z0 + d + 30:
            continue
        rel = b[3]
        pts = [(cx + rel[i] * 0.1 - x0, cz + rel[i + 1] * 0.1 - z0) for i in range(0, len(rel), 2)]
        if len(pts) >= 3:
            b_draw.polygon(pts, fill=1)
    b_mask = ndi.binary_dilation(np.array(b_img) > 0, iterations=3)

    chm_clean = np.where(on_land & ~b_mask, chm, 0.0)
    chm_smooth = ndi.gaussian_filter(chm_clean, sigma=1.1)
    local_max = (chm_smooth == ndi.maximum_filter(chm_smooth, size=5)) & (chm_clean >= 3.5)
    ys, xs_idx = np.where(local_max)

    out = []
    for j, i in zip(ys, xs_idx):
        h = float(chm_clean[j, i])
        if h < 3.5 or h > 36.0:
            continue
        patch = chm_clean[max(0, j - 5):min(nz, j + 6), max(0, i - 5):min(nx, i + 6)]
        area = float((patch >= max(2.2, h * 0.45)).sum())
        rad = float(np.clip(math.sqrt(area / math.pi), 1.8, 5.2))
        out.append([round(x0 + i + 0.5, 1), round(z0 + j + 0.5, 1), round(h, 1), round(rad, 1)])
    print(f'  {name} trees: {len(out)}')
    return out


trees = []
# Box 1: Halte du Pavillon & Plage du Pavillon (620 x 520 m)
trees.extend(extract_box('Pavillon', 3840.0, -860.0, 620.0, 520.0))
# Box 2: Port de l'Estey & Plage de l'Estey (560 x 460 m)
trees.extend(extract_box('Estey', 2600.0, -300.0, 560.0, 460.0))

with open('public/data/sanguinet_ports_trees.json', 'w', encoding='utf-8') as f:
    json.dump(trees, f, separators=(',', ':'))
print(f'Saved public/data/sanguinet_ports_trees.json ({len(trees)} REAL trees total)')
