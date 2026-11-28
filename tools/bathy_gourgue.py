"""Builds a 2.5 m/px ultra-high-resolution local bathymetry patch over the submerged valley
of La Gourgue using the 4 new Z=16.5 i-Boating captures + Z=15/15.5 captures, anchored to
the calibrated full-lake depth_u16.bin baseline.

Outputs:
  public/data/depth_gourgue_u16.bin (uint16, scale=1000)
  public/data/depth_gourgue.json
"""
import json
import math
import os
import time
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

t0 = time.time()
lake = json.load(open('public/data/lake.json'))
NX_G, NZ_G, CELL_G = lake['nx'], lake['nz'], lake['cell']
XMIN_G, ZMIN_G = lake['xmin'], lake['zmin']
LAT0, LON0 = lake['lat0'], lake['lon0']
SCALE = int(lake['scale'])
R = 6378137.0

base_full = np.fromfile('public/data/depth_u16.bin', dtype=np.uint16).reshape(NZ_G, NX_G).astype(np.float32) / SCALE

# Patch covering Vallée engloutie de la Gourgue (west canyon mouth -> Baie de Sanguinet)
CELL = 2.5
X0 = 400.0
Z0 = -2100.0
W = 3800.0
D = 1900.0
NX = int(round(W / CELL))
NZ = int(round(D / CELL))

def merc(lat, lon):
    return (lon + 180.0) / 360.0, 0.5 - math.log(math.tan(math.pi / 4.0 + math.radians(lat) / 2.0)) / (2.0 * math.pi)

# Local 2.5 m grid coordinates
xs_w = X0 + (np.arange(NX, dtype=np.float64) + 0.5) * CELL
zs_w = Z0 + (np.arange(NZ, dtype=np.float64) + 0.5) * CELL
gx = (xs_w[None, :] - XMIN_G) / CELL_G
gz = (zs_w[:, None] - ZMIN_G) / CELL_G
base_d = ndi.map_coordinates(base_full, [np.broadcast_to(gz, (NZ, NX)), np.broadcast_to(gx, (NZ, NX))], order=1, mode='nearest').astype(np.float32)

lats_g = LAT0 - (zs_w[:, None] / R) * (180.0 / math.pi)
lons_g = LON0 + (xs_w[None, :] / (R * math.cos(math.radians(LAT0)))) * (180.0 / math.pi)
ug = (lons_g + 180.0) / 360.0
vg = 0.5 - np.log(np.tan(math.pi / 4.0 + np.radians(lats_g) / 2.0)) / (2.0 * math.pi)

# 4-band i-Boating color palette: 0-3m, 3-8m, 8-10m, >10m
pal = np.array([
    [115, 182, 239],  # Band 1: 0.0 .. 3.0 m
    [152, 197, 242],  # Band 2: 3.0 .. 8.0 m
    [186, 213, 225],  # Band 3: 8.0 .. 10.0 m
    [212, 234, 238],  # Band 4: > 10.0 m
], dtype=np.float32)

# Ordered low->high zoom so Z=16.5 overrides Z=15/15.5
k_1430 = 1024.0 / 1430.0
chart_shots = [
    {'img': 'captures/z15_gourgue_canyon.png', 'lat': 44.496, 'lon': -1.118, 'zoom': 15.0, 'k': 0.8441879637262985},
    {'img': 'captures/z15_estey_gourgue.png',  'lat': 44.4855, 'lon': -1.0931, 'zoom': 15.0, 'k': 0.8441879637262985},
    {'img': 'captures/z155_sabas_gourgue.png', 'lat': 44.4915, 'lon': -1.0931, 'zoom': 15.5, 'k': 0.8441879637262985},
    {'img': 'captures/gourgue_z165_west.png',  'lat': 44.4960, 'lon': -1.1240, 'zoom': 16.5, 'k': k_1430},
    {'img': 'captures/gourgue_z165_midw.png',  'lat': 44.4940, 'lon': -1.1140, 'zoom': 16.5, 'k': k_1430},
    {'img': 'captures/gourgue_z165_mide.png',  'lat': 44.4910, 'lon': -1.1030, 'zoom': 16.5, 'k': k_1430},
    {'img': 'captures/gourgue_z165_east.png',  'lat': 44.4885, 'lon': -1.0920, 'zoom': 16.5, 'k': k_1430},
]

band_grid = np.zeros((NZ, NX), dtype=np.int32)
z165_mask = np.zeros((NZ, NX), dtype=bool)
contour_density = np.zeros((NZ, NX), dtype=np.float32)

for sh in chart_shots:
    if not os.path.exists(sh['img']):
        continue
    a = np.array(Image.open(sh['img']).convert('RGB'), dtype=np.float32)
    ih, iw = a.shape[:2]
    S = 512.0 * (2.0 ** sh['zoom']) * sh['k']
    cx, cy = merc(sh['lat'], sh['lon'])

    dists = np.sum(np.abs(a[:, :, None, :] - pal[None, None, :, :]), axis=-1)
    best_b = np.argmin(dists, axis=-1) + 1
    min_d = np.min(dists, axis=-1)
    b_img = np.where(min_d < 16.0, best_b, 0).astype(np.int32)

    # Mask i-Boating UI buttons & center crosshair
    b_img[:115, :55] = 0
    b_img[:210, iw - 58:] = 0
    b_img[ih - 62:, :150] = 0
    b_img[ih - 48:, iw - 170:] = 0
    yy, xx = np.ogrid[:ih, :iw]
    b_img[(xx - iw // 2) ** 2 + (yy - ih // 2) ** 2 < 14 ** 2] = 0

    # Fill thin contour lines & text labels via nearest valid band pixel
    _, inds = ndi.distance_transform_edt(b_img == 0, return_indices=True)
    b_filled = b_img[inds[0], inds[1]]
    land_d = np.sum(np.abs(a - np.array([201, 185, 122], dtype=np.float32)), axis=-1)
    b_filled[ndi.binary_dilation(land_d < 36.0, iterations=2)] = 0

    # Project onto 2.5 m grid
    px, py = np.broadcast_arrays(
        np.round((ug - cx) * S + iw / 2.0).astype(np.int32),
        np.round((vg - cy) * S + ih / 2.0).astype(np.int32),
    )
    valid = (px >= 4) & (px < iw - 4) & (py >= 4) & (py < ih - 4)
    sampled = np.zeros((NZ, NX), dtype=np.int32)
    sampled[valid] = b_filled[py[valid], px[valid]]
    band_grid = np.where(sampled > 0, sampled, band_grid)
    if sh['zoom'] >= 16.0:
        z165_mask |= (sampled > 0)

# Clean isolated 1-pixel speckles in band_grid
for bval in (1, 2, 3, 4):
    bm = band_grid == bval
    bm_clean = ndi.binary_opening(ndi.binary_closing(bm, iterations=1), iterations=1)
    band_grid = np.where(bm & ~bm_clean, 0, band_grid)
_, inds_bg = ndi.distance_transform_edt(band_grid == 0, return_indices=True)
band_filled = band_grid[inds_bg[0], inds_bg[1]]
water = base_d > 0.05

# Build sharp 2.5 m band-distance-ratio depth field
d_band = base_d.copy()

# Band 1 (0..3 m): distance from shore vs distance to >=3 m
b1 = water & (band_filled == 1)
if b1.any():
    d_shore = ndi.distance_transform_edt(water)
    d_to_b2 = ndi.distance_transform_edt(band_filled < 2)
    ratio1 = d_shore / np.maximum(d_shore + d_to_b2, 1e-3)
    d_band[b1] = np.clip(ratio1[b1] * 3.0, 0.15, 2.98)

# Band 2 (3..8 m): distance from <=3 m vs distance to >=8 m
b2 = water & (band_filled == 2)
if b2.any():
    d_from_b1 = ndi.distance_transform_edt(band_filled >= 2)
    d_to_b3 = ndi.distance_transform_edt(band_filled < 3)
    ratio2 = d_from_b1 / np.maximum(d_from_b1 + d_to_b3, 1e-3)
    d_band[b2] = 3.0 + ratio2[b2] * 5.0

# Band 3 (8..10 m): distance from <=8 m vs distance to >10 m
b3 = water & (band_filled == 3)
if b3.any():
    d_from_b2 = ndi.distance_transform_edt(band_filled >= 3)
    d_to_b4 = ndi.distance_transform_edt(band_filled < 4)
    ratio3 = d_from_b2 / np.maximum(d_from_b2 + d_to_b4, 1e-3)
    d_band[b3] = 8.0 + ratio3[b3] * 2.0

# Band 4 (>10 m): preserve calibrated deep soundings from base_d, clamped >= 10.05 m
b4 = water & (band_filled == 4)
if b4.any():
    d_from_b3 = ndi.distance_transform_edt(band_filled >= 4) * CELL
    # Smooth floor boost in deep center + calibrated base_d
    d_band[b4] = np.maximum(base_d[b4], 10.0 + np.minimum(d_from_b3[b4] * 0.045, 2.8))

# Smooth distance-based weight inside chart-covered water (eliminates any rectangular chart-edge crease)
has_chart = (band_grid > 0) & water
chart_dist_m = ndi.distance_transform_edt(has_chart) * CELL
chart_w = np.clip(chart_dist_m / 90.0, 0.0, 1.0).astype(np.float32)
chart_w = chart_w * chart_w * (3.0 - 2.0 * chart_w)

# Blend crisp 2.5 m band-ratio geometry with calibrated base_d smoothly
depth = (base_d + (d_band - base_d) * (0.68 * chart_w)).astype(np.float32)

# Band-clamped harmonic Jacobi relaxation (75 iterations at 2.5 m -> organic C2 canyon walls, zero seams)
lo_b = np.where(band_filled == 1, 0.05, np.where(band_filled == 2, 3.0, np.where(band_filled == 3, 8.0, 10.0))).astype(np.float32)
hi_b = np.where(band_filled == 1, 3.0, np.where(band_filled == 2, 8.0, np.where(band_filled == 3, 10.0, 23.0))).astype(np.float32)

for _ in range(75):
    nbr = 0.25 * (
        np.roll(depth, 1, axis=0) + np.roll(depth, -1, axis=0) +
        np.roll(depth, 1, axis=1) + np.roll(depth, -1, axis=1)
    )
    clamped = np.clip(nbr, lo_b, hi_b)
    depth = np.where(has_chart, base_d + (clamped - base_d) * chart_w, depth)

# Gentle 3 m Gaussian polish to remove any 1-pixel raster staircasing while keeping canyon walls crisp
depth = np.where(water, ndi.gaussian_filter(depth, 1.2), 0.0).astype(np.float32)

# Feather smoothly into base_d over 100 m border so there is zero edge seam
ix_e = np.minimum(np.arange(NX), NX - 1 - np.arange(NX)) * CELL
iz_e = np.minimum(np.arange(NZ), NZ - 1 - np.arange(NZ)) * CELL
edge_m = np.minimum(ix_e[None, :], iz_e[:, None])
feather = np.clip(edge_m / 100.0, 0.0, 1.0).astype(np.float32)
feather = feather * feather * (3.0 - 2.0 * feather)
depth = np.where(water, base_d + (depth - base_d) * feather, 0.0).astype(np.float32)

os.makedirs('public/data', exist_ok=True)
out_bin = 'public/data/depth_gourgue_u16.bin'
out_json = 'public/data/depth_gourgue.json'
np.clip(np.round(depth * SCALE), 0, 65535).astype(np.uint16).tofile(out_bin)
with open(out_json, 'w', encoding='utf-8') as f:
    json.dump({'x0': X0, 'z0': Z0, 'W': W, 'D': D, 'nx': NX, 'nz': NZ, 'cell': CELL, 'scale': SCALE}, f)

print(f'Saved {out_bin} ({NX}x{NZ} @ {CELL} m/px, {os.path.getsize(out_bin)/1048576:.2f} MB) in {time.time()-t0:.1f}s')
print(f'  Z=16.5 coverage: {100.0*z165_mask.mean():.1f}%, max depth: {depth.max():.2f} m')
