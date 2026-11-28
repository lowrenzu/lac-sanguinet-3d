"""Downloads free IGN Géoplateforme 3D data (Licence Ouverte Etalab 2.0, no API key):
1. Ultra-high-resolution LiDAR HD MNT (0.5 m native, fallback to HIGHRES MNT) -> public/data/relief_u16.bin
2. 3D building footprints & heights (BDTOPO_V3:batiment via WFS) -> public/data/buildings.json"""
import json
import math
import sys
import time
import urllib.request
import numpy as np
from scipy import ndimage as ndi

meta = json.load(open('public/data/lake.json'))
nx, nz, cell = meta['nx'], meta['nz'], meta['cell']
xmin, zmin = meta['xmin'], meta['zmin']
lat0, lon0 = meta['lat0'], meta['lon0']
W, D = (nx - 1) * cell, (nz - 1) * cell
R = 6378137.0
cos_lat = math.cos(math.radians(lat0))

toLon = lambda x: lon0 + math.degrees(x / (R * cos_lat))
toLat = lambda z: lat0 - math.degrees(z / R)
toX = lambda lon: (lon - lon0) * math.pi / 180.0 * R * cos_lat
toZ = lambda lat: -(lat - lat0) * math.pi / 180.0 * R

sdf = np.fromfile('public/data/sdf_i16.bin', dtype=np.int16).reshape(nz, nx) / 10.0

# 1. ---- IGN LiDAR HD MNT (32-bit float BIL via WMS-R) with HIGHRES fallback
lonW, lonE = toLon(xmin), toLon(xmin + W)
latN, latS = toLat(zmin), toLat(zmin + D)

def fetch_mnt(layer_name):
    url = (
        'https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap'
        f'&LAYERS={layer_name}&STYLES=&CRS=EPSG:4326'
        f'&BBOX={latS},{lonW},{latN},{lonE}&WIDTH={nx}&HEIGHT={nz}&FORMAT=image/x-bil;bits=32'
    )
    req = urllib.request.Request(url, headers={'User-Agent': 'lake-3d-viewer'})
    raw_bil = urllib.request.urlopen(req, timeout=60).read()
    return np.frombuffer(raw_bil, dtype=np.float32).reshape(nz, nx).copy()

print('Fetching IGN HIGHRES MNT (base fallback)...')
elev_base = fetch_mnt('ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES')
elev_base = np.where((elev_base > -10.0) & (elev_base < 300.0), elev_base, 20.65)

print('Fetching IGN LiDAR HD MNT (0.5m native)...')
try:
    elev_lidar = fetch_mnt('IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.WGS84G')
    valid_lidar = (elev_lidar > 0.0) & (elev_lidar < 250.0)
    cov = 100.0 * float(valid_lidar.mean())
    print(f'LiDAR HD valid coverage: {cov:.1f}%')
    elev = np.where(valid_lidar, elev_lidar, elev_base)
except Exception as e:
    print(f'LiDAR HD fallback to HIGHRES: {e}')
    elev = elev_base

lake_level = float(np.median(elev[sdf > 50.0]))
rel = np.clip(elev - lake_level, 0.0, 120.0).astype(np.float32)
# Structure-preserving despike + gentle smoothing (keeps dikes, La Gourgue banks & dunes crisp)
rel = ndi.median_filter(rel, size=3)
rel = ndi.gaussian_filter(rel, 1.15)
rel = np.clip(rel, 0.0, 120.0)
np.round(rel * 100.0).astype(np.uint16).tofile('public/data/relief_u16.bin')
print(f'Saved public/data/relief_u16.bin (LiDAR HD): lake_level={lake_level:.2f}m NGF, max_rel={float(rel.max()):.2f}m, land_mean={float(rel[sdf < -20].mean()):.2f}m')

if '--mnt-only' in sys.argv:
    sys.exit(0)

# 2. ---- IGN BD TOPO V3 Buildings (WFS GeoJSON paginated)
PAD = 450.0
lonW_b, lonE_b = toLon(xmin - PAD), toLon(xmin + W + PAD)
latN_b, latS_b = toLat(zmin - PAD), toLat(zmin + D + PAD)
base_wfs = (
    'https://data.geopf.fr/wfs/ows?SERVICE=WFS&VERSION=2.0.0&REQUEST=GetFeature'
    '&TYPENAMES=BDTOPO_V3:batiment&OUTPUTFORMAT=application/json&SRSNAME=EPSG:4326'
    f'&BBOX={lonW_b},{latS_b},{lonE_b},{latN_b},EPSG:4326'
)

features = []
start = 0
page_size = 2000
total = None
while True:
    url = f'{base_wfs}&COUNT={page_size}&STARTINDEX={start}'
    data = None
    for attempt in range(3):
        try:
            r = urllib.request.Request(url, headers={'User-Agent': 'lake-3d-viewer'})
            data = json.loads(urllib.request.urlopen(r, timeout=35).read())
            break
        except Exception as e:
            print(f'WFS retry {attempt+1} at start={start}: {e}')
            if attempt == 2 and page_size > 1000:
                page_size = 1000
                url = f'{base_wfs}&COUNT={page_size}&STARTINDEX={start}'
            time.sleep(1.0)
    if data is None:
        raise RuntimeError(f'Failed WFS fetch at start={start}')
    if total is None:
        total = data.get('totalFeatures', 0)
    batch = data.get('features', [])
    features.extend(batch)
    print(f'  fetched {len(features)}/{total} buildings...')
    if len(batch) < page_size or len(features) >= total:
        break
    start += len(batch)


def poly_area(pts):
    s = 0.0
    n = len(pts)
    for i in range(n):
        x1, z1 = pts[i]
        x2, z2 = pts[(i + 1) % n]
        s += x1 * z2 - x2 * z1
    return abs(s) * 0.5


buildings = []
skipped_water = 0
skipped_small = 0
for feat in features:
    geom = feat.get('geometry')
    if not geom:
        continue
    props = feat.get('properties') or {}
    h = props.get('hauteur')
    if h is None or h < 2.0:
        h = 4.2
    h = min(float(h), 60.0)

    gtype = geom.get('type')
    polys = geom['coordinates'] if gtype == 'MultiPolygon' else ([geom['coordinates']] if gtype == 'Polygon' else [])
    for poly in polys:
        if not poly or not poly[0]:
            continue
        ring = poly[0]
        if len(ring) >= 2 and ring[0] == ring[-1]:
            ring = ring[:-1]
        if len(ring) < 3:
            continue
        pts_m = [(toX(pt[0]), toZ(pt[1])) for pt in ring]
        if poly_area(pts_m) < 12.0:
            skipped_small += 1
            continue
        cx = sum(p[0] for p in pts_m) / len(pts_m)
        cz = sum(p[1] for p in pts_m) / len(pts_m)
        ix = int(round((cx - xmin) / cell))
        iz = int(round((cz - zmin) / cell))
        if 0 <= ix < nx and 0 <= iz < nz:
            if sdf[iz, ix] > -1.5:
                skipped_water += 1
                continue
        rel_pts = []
        for x, z in pts_m:
            rel_pts.append(int(round((x - cx) * 10.0)))
            rel_pts.append(int(round((z - cz) * 10.0)))
        buildings.append([int(round(cx * 10.0)), int(round(cz * 10.0)), int(round(h * 10.0)), rel_pts])

json.dump(buildings, open('public/data/buildings.json', 'w'), separators=(',', ':'))
print(f'Saved public/data/buildings.json: {len(buildings)} buildings (skipped_small={skipped_small}, skipped_water={skipped_water})')
