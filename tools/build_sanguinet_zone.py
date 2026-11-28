"""Builds the ultra-high-resolution focused 3D dataset (3.0 m real mesh vertices!)
for Baie de Sanguinet + Port de Beaurivage + Halte du Pavillon + Port de l'Estey
+ Vallée engloutie de la Gourgue.

Outputs:
  public/data/zone.json
  public/data/zone_depth_u16.bin   (1501x801 @ 3.0 m, uint16 scale=1000)
  public/data/zone_sdf_i16.bin     (1501x801 @ 3.0 m, int16 decimeters)
  public/data/zone_relief_u16.bin  (1501x801 @ 3.0 m IGN LiDAR HD MNT, uint16 cm)
"""
import json
import math
import os
import sys
import time
import urllib.request
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi

t0 = time.time()
lake = json.load(open('public/data/lake.json'))
gmeta = json.load(open('public/data/depth_gourgue.json'))

LAT0, LON0 = lake['lat0'], lake['lon0']
SCALE = int(lake['scale'])
R = 6378137.0
COS_LAT = math.cos(math.radians(LAT0))

# Focused bounding box: Baie de Sanguinet + Vallée engloutie de la Gourgue
CELL = 3.0
XMIN = 800.0
ZMIN = -2050.0
W = 4500.0
D = 2400.0
NX = int(round(W / CELL)) + 1   # 1501
NZ = int(round(D / CELL)) + 1   # 801

xs_w = XMIN + np.arange(NX, dtype=np.float64) * CELL
zs_w = ZMIN + np.arange(NZ, dtype=np.float64) * CELL

# 1. ---- High-res OSM shoreline SDF at 1.5 m supersampling
SS = 2
mh = Image.new('L', (NX * SS, NZ * SS), 0)
dh = ImageDraw.Draw(mh)
def to_hi(pts):
    return [((x - XMIN) / CELL * SS, (z - ZMIN) / CELL * SS) for x, z in pts]
dh.polygon(to_hi(lake['outer']), fill=1)
dh.polygon(to_hi(lake['inner']), fill=0)
wh = np.array(mh).astype(bool)
sdh = (ndi.distance_transform_edt(wh) - ndi.distance_transform_edt(~wh)).astype(np.float32) * (CELL / SS)
sd = sdh[::SS, ::SS][:NZ, :NX]
water = sd > 0.0
np.clip(np.round(sd * 10.0), -32000, 32000).astype(np.int16).tofile('public/data/zone_sdf_i16.bin')
del wh, sdh
print(f'1/3 Built 3.0 m OSM SDF ({NX}x{NZ}) in {time.time()-t0:.1f}s')

# 2. ---- Build seam-free, crater-free, pontoon-free 3.0 m depth grid
base_full = np.fromfile('public/data/depth_u16.bin', dtype=np.uint16).reshape(lake['nz'], lake['nx']).astype(np.float32) / SCALE

# Upsample calibrated global depth with bicubic interpolation
gx_f = (xs_w[None, :] - lake['xmin']) / lake['cell']
gz_f = (zs_w[:, None] - lake['zmin']) / lake['cell']
d_global = ndi.map_coordinates(base_full, [np.broadcast_to(gz_f, (NZ, NX)), np.broadcast_to(gx_f, (NZ, NX))], order=3, mode='nearest').astype(np.float32)
d_global = np.where(water, np.maximum(d_global, 0.0), 0.0)

# Smoothly despike TPS circular dimples (12 m Gaussian inside water, preserving deep canyon & troughs)
w_f = water.astype(np.float32)
num = ndi.gaussian_filter(d_global * w_f, 4.2)
den = np.maximum(ndi.gaussian_filter(w_f, 4.2), 1e-4)
d_smooth = np.where(water, num / den, 0.0).astype(np.float32)

# Clean marina basins (remove IGN ortho pontoon stripes sculpted into Port de l'Estey, Beaurivage & Halte du Pavillon)
num_port = ndi.gaussian_filter(d_global * w_f, 7.5)
den_port = np.maximum(ndi.gaussian_filter(w_f, 7.5), 1e-4)
d_port = np.where(water, num_port / den_port, 0.0).astype(np.float32)

estey_box = ((xs_w[None, :] > 2680) & (xs_w[None, :] < 3070) & (zs_w[:, None] > -240) & (zs_w[:, None] < 80)).astype(np.float32)
beauriv_box = ((xs_w[None, :] > 4880) & (xs_w[None, :] < 5080) & (zs_w[:, None] > -850) & (zs_w[:, None] < -680)).astype(np.float32)
pavillon_box = ((xs_w[None, :] > 4040) & (xs_w[None, :] < 4360) & (zs_w[:, None] > -840) & (zs_w[:, None] < -500)).astype(np.float32)
port_w = ndi.gaussian_filter(np.maximum(np.maximum(estey_box, beauriv_box), pavillon_box), 6.0)
depth = (d_smooth + (d_port - d_smooth) * port_w).astype(np.float32)

# Final gentle 4.5 m Gaussian polish inside water (zero rectangular seams, 100% faithful to calibrated soundings)
num_f = ndi.gaussian_filter(depth * w_f, 1.5)
den_f = np.maximum(ndi.gaussian_filter(w_f, 1.5), 1e-4)
depth = np.where(water, num_f / den_f, 0.0).astype(np.float32)

# Smooth shoreline taper to 0 over the first 6 m from shore
shore_taper = np.clip(sd / 6.0, 0.0, 1.0)
shore_taper = shore_taper * shore_taper * (3.0 - 2.0 * shore_taper)
depth = np.where(water, depth * shore_taper, 0.0).astype(np.float32)

np.clip(np.round(depth * SCALE), 0, 65535).astype(np.uint16).tofile('public/data/zone_depth_u16.bin')
print(f'2/3 Built clean seam-free 3.0 m depth grid (max={depth.max():.2f} m) in {time.time()-t0:.1f}s')

# Seamlessly embed the 3.0 m clean zone depth back into full-lake 10.0 m depth_u16.bin (150 m feather)
full_nx, full_nz, full_cell = int(lake['nx']), int(lake['nz']), float(lake['cell'])
full_xmin, full_zmin = float(lake['xmin']), float(lake['zmin'])
full_sdf = np.fromfile('public/data/sdf_i16.bin', dtype=np.int16).reshape(full_nz, full_nx).astype(np.float32) / 10.0
full_water = full_sdf > 0.0
f_xs = full_xmin + np.arange(full_nx, dtype=np.float64) * full_cell
f_zs = full_zmin + np.arange(full_nz, dtype=np.float64) * full_cell
ix_f = (f_xs[None, :] - XMIN) / CELL
iz_f = (f_zs[:, None] - ZMIN) / CELL
in_zone = (ix_f >= 0.0) & (ix_f <= NX - 1.0) & (iz_f >= 0.0) & (iz_f <= NZ - 1.0) & full_water
# Anti-aliased downsample before sampling at 10 m grid vertices
d_aa = np.where(water, ndi.gaussian_filter(depth * w_f, 1.1) / np.maximum(ndi.gaussian_filter(w_f, 1.1), 1e-4), 0.0)
d_sampled = ndi.map_coordinates(
    d_aa,
    [np.broadcast_to(np.clip(iz_f, 0.0, NZ - 1.0), (full_nz, full_nx)),
     np.broadcast_to(np.clip(ix_f, 0.0, NX - 1.0), (full_nz, full_nx))],
    order=1, mode='nearest',
).astype(np.float32)
edge_x = np.minimum(f_xs[None, :] - XMIN, (XMIN + W) - f_xs[None, :])
edge_z = np.minimum(f_zs[:, None] - ZMIN, (ZMIN + D) - f_zs[:, None])
feath = np.clip(np.minimum(edge_x, edge_z) / 150.0, 0.0, 1.0).astype(np.float32)
feath = feath * feath * (3.0 - 2.0 * feath) * in_zone.astype(np.float32)
fused_full = np.where(full_water, base_full + (d_sampled - base_full) * feath, 0.0).astype(np.float32)
np.clip(np.round(fused_full * SCALE), 0, 65535).astype(np.uint16).tofile('public/data/depth_u16.bin')
print(f'    Embedded 3.0 m zone cleanly into 10.0 m depth_u16.bin (max={fused_full.max():.2f} m, scale={SCALE})')

zone_meta = {
    'nx': NX, 'nz': NZ, 'cell': CELL,
    'xmin': XMIN, 'zmin': ZMIN,
    'lat0': LAT0, 'lon0': LON0,
    'scale': SCALE,
    'outer': lake['outer'],
    'inner': lake['inner'],
    'measured': lake['measured'],
}
with open('public/data/zone.json', 'w', encoding='utf-8') as f:
    json.dump(zone_meta, f)

if '--depth-only' in sys.argv:
    sys.exit(0)

# 3. ---- Fetch IGN LiDAR HD MNT (0.5 m native) directly at 3.0 m resolution!
toLon = lambda x: LON0 + math.degrees(x / (R * COS_LAT))
toLat = lambda z: LAT0 - math.degrees(z / R)
lonW, lonE = toLon(XMIN), toLon(XMIN + W)
latN, latS = toLat(ZMIN), toLat(ZMIN + D)

def fetch_mnt(layer_name):
    url = (
        'https://data.geopf.fr/wms-r/wms?SERVICE=WMS&VERSION=1.3.0&REQUEST=GetMap'
        f'&LAYERS={layer_name}&STYLES=&CRS=EPSG:4326'
        f'&BBOX={latS},{lonW},{latN},{lonE}&WIDTH={NX}&HEIGHT={NZ}&FORMAT=image/x-bil;bits=32'
    )
    req = urllib.request.Request(url, headers={'User-Agent': 'lake-3d-viewer'})
    raw_bil = urllib.request.urlopen(req, timeout=60).read()
    return np.frombuffer(raw_bil, dtype=np.float32).reshape(NZ, NX).copy()

elev_base = fetch_mnt('ELEVATION.ELEVATIONGRIDCOVERAGE.HIGHRES')
elev_base = np.where((elev_base > -10.0) & (elev_base < 300.0), elev_base, 20.70)
try:
    elev_lidar = fetch_mnt('IGNF_LIDAR-HD_MNT_ELEVATION.ELEVATIONGRIDCOVERAGE.WGS84G')
    valid_lidar = (elev_lidar > 0.0) & (elev_lidar < 250.0)
    print(f'    LiDAR HD 3.0 m coverage: {100.0 * float(valid_lidar.mean()):.1f}%')
    elev = np.where(valid_lidar, elev_lidar, elev_base)
except Exception as e:
    print(f'    LiDAR HD fallback: {e}')
    elev = elev_base

lake_level = 20.70
rel = np.clip(elev - lake_level, 0.0, 120.0).astype(np.float32)
rel = ndi.median_filter(rel, size=3)
rel = ndi.gaussian_filter(rel, 1.0)
np.round(np.clip(rel, 0.0, 120.0) * 100.0).astype(np.uint16).tofile('public/data/zone_relief_u16.bin')

zone_meta = {
    'nx': NX, 'nz': NZ, 'cell': CELL,
    'xmin': XMIN, 'zmin': ZMIN,
    'lat0': LAT0, 'lon0': LON0,
    'scale': SCALE,
    'outer': lake['outer'],
    'inner': lake['inner'],
    'measured': lake['measured'],
}
with open('public/data/zone.json', 'w', encoding='utf-8') as f:
    json.dump(zone_meta, f)

print(f'3/3 Saved public/data/zone.json + zone_*_u16/i16.bin in {time.time()-t0:.1f}s')
