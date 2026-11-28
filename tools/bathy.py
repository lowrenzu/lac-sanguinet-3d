"""Builds the full-lake bathymetry grid.
Real data: OSM shoreline (ODbL) + 26 calibrated multi-zoom i-Boating chart rasters (Z14..Z17)
+ IGN aerial orthophotos (ortho.jpg & Z17 ortho_sanguinet.jpg) for shallow sandbar sculpting.

Stages:
  A. Reconstruct full-lake 4-band bathymetry classification (0-3m, 3-8m, 8-10m, >10m) & extract isobaths.
  B. Compute band distance-ratio surface + 40-iter band-clamped harmonic Jacobi smoothing (C2 baseline).
  C. Filter soundings against 4-band bounds, fit global TPS RBF residual with 30-40 m subsampled isobaths.
  D. Sculpt fine shallow sandbars/channels (0.25..2.6 m) from normalized IGN aerial orthophoto reflectance."""
import json
import math
import os
import time
import numpy as np
from PIL import Image, ImageDraw
from scipy import ndimage as ndi
from scipy.interpolate import RBFInterpolator

CELL = 10.0
DMAX = 23.0

t0 = time.time()
j = json.load(open('water.json'))
rel = [e for e in j['elements'] if e['type'] == 'relation'][0]
outer = [(p['lat'], p['lon']) for p in rel['members'][0]['geometry']]
inner = [(p['lat'], p['lon']) for p in rel['members'][1]['geometry']]
lats = [p[0] for p in outer]
lons = [p[1] for p in outer]
lat0 = (min(lats) + max(lats)) / 2
lon0 = (min(lons) + max(lons)) / 2
R = 6378137.0


def toM(lat, lon):
    return (
        (lon - lon0) * math.pi / 180 * R * math.cos(math.radians(lat0)),
        -(lat - lat0) * math.pi / 180 * R,
    )


def merc(lat, lon):
    return (lon + 180.0) / 360.0, 0.5 - math.log(math.tan(math.pi / 4.0 + math.radians(lat) / 2.0)) / (2.0 * math.pi)


O = np.array([toM(*p) for p in outer])
I = np.array([toM(*p) for p in inner])
M = 200
xmin, xmax = O[:, 0].min() - M, O[:, 0].max() + M
zmin, zmax = O[:, 1].min() - M, O[:, 1].max() + M
NX = int((xmax - xmin) / CELL)
NZ = int((zmax - zmin) / CELL)


def g(P):
    return [((x - xmin) / CELL, (z - zmin) / CELL) for x, z in P]


m = Image.new('L', (NX, NZ), 0)
d = ImageDraw.Draw(m)
d.polygon(g(O), fill=1)
d.polygon(g(I), fill=0)
water = np.array(m).astype(bool)
dist = ndi.distance_transform_edt(water) * CELL

# ---- signed distance to OSM shoreline (m, >0 in water), computed at 2.5 m
SS = 4
mh = Image.new('L', (NX * SS, NZ * SS), 0)
dh = ImageDraw.Draw(mh)
dh.polygon([(x * SS, z * SS) for x, z in g(O)], fill=1)
dh.polygon([(x * SS, z * SS) for x, z in g(I)], fill=0)
wh = np.array(mh).astype(bool)
sdh = (ndi.distance_transform_edt(wh) - ndi.distance_transform_edt(~wh)).astype(np.float32) * (CELL / SS)
sd = sdh[::SS, ::SS][:NZ, :NX]
os.makedirs('public/data', exist_ok=True)
np.clip(np.round(sd * 10), -32000, 32000).astype(np.int16).tofile('public/data/sdf_i16.bin')
del wh, sdh

# Grid geographic Mercator LUT
xs_w = xmin + np.arange(NX)[None, :] * CELL
zs_w = zmin + np.arange(NZ)[:, None] * CELL
lats_g = lat0 - (zs_w / R) * (180.0 / math.pi)
lons_g = lon0 + (xs_w / (R * math.cos(math.radians(lat0)))) * (180.0 / math.pi)
ug = (lons_g + 180.0) / 360.0
vg = 0.5 - np.log(np.tan(math.pi / 4.0 + np.radians(lats_g) / 2.0)) / (2.0 * math.pi)


def sd_at(gx, gz):
    ix = int(np.clip(round(gx), 0, NX - 1))
    iz = int(np.clip(round(gz), 0, NZ - 1))
    return float(sd[iz, ix])


shots = json.load(open('tools/shots.json'))

# ==== STAGE A: Feathered 4-Band Probability Composite (Zero Rectangular Shot Seams) ====
pal = np.array([
    [115, 182, 239],  # Band 1: 0.0 .. 3.0 m
    [152, 197, 242],  # Band 2: 3.0 .. 8.0 m
    [186, 213, 225],  # Band 3: 8.0 .. 10.0 m
    [212, 234, 238],  # Band 4: > 10.0 m
], dtype=np.float32)

k_1430 = 1024.0 / 1430.0
z165_extra = [
    {'img': 'captures/gourgue_z165_west.png', 'lat': 44.4960, 'lon': -1.1240, 'zoom': 16.5, 'k': k_1430, 'rect': [0, 1430, 0, 820], 'labels': []},
    {'img': 'captures/gourgue_z165_midw.png', 'lat': 44.4940, 'lon': -1.1140, 'zoom': 16.5, 'k': k_1430, 'rect': [0, 1430, 0, 820], 'labels': []},
    {'img': 'captures/gourgue_z165_mide.png', 'lat': 44.4910, 'lon': -1.1030, 'zoom': 16.5, 'k': k_1430, 'rect': [0, 1430, 0, 820], 'labels': []},
    {'img': 'captures/gourgue_z165_east.png', 'lat': 44.4885, 'lon': -1.0920, 'zoom': 16.5, 'k': k_1430, 'rect': [0, 1430, 0, 820], 'labels': []},
]

band_prob = np.zeros((4, NZ, NX), dtype=np.float32)
img_shots = [s for s in shots if s.get('img') and os.path.exists(s['img'])] + [
    s for s in z165_extra if os.path.exists(s['img'])
]
img_shots.sort(key=lambda s: s['zoom'])

for sh in img_shots:
    a = np.array(Image.open(sh['img']).convert('RGB'), dtype=np.float32)
    ih, iw = a.shape[:2]
    X0, X1, Y0, Y1 = sh['rect']
    X1, Y1 = min(X1, iw), min(Y1, ih)
    W_r, H_r = X1 - X0, Y1 - Y0
    S = 512.0 * (2.0 ** sh['zoom']) * sh.get('k', 1.0)
    cx, cy = merc(sh['lat'], sh['lon'])

    dists = np.sum(np.abs(a[:, :, None, :] - pal[None, None, :, :]), axis=-1)
    best_b = np.argmin(dists, axis=-1) + 1
    min_d = np.min(dists, axis=-1)
    b_img = np.where(min_d < 15.0, best_b, 0).astype(np.int32)
    if X0 == 0 and iw in (1024, 1430):
        b_img[:130, :65] = 0
        b_img[:230, iw - 69:] = 0
        b_img[ih - 65:, :165] = 0
        b_img[ih - 48:, iw - 194:] = 0
        yy, xx = np.ogrid[:ih, :iw]
        b_img[(xx - iw // 2) ** 2 + (yy - ih // 2) ** 2 < 16 ** 2] = 0

    _, inds = ndi.distance_transform_edt(b_img == 0, return_indices=True)
    b_filled = b_img[inds[0], inds[1]]
    land_d = np.sum(np.abs(a - np.array([201, 185, 122], dtype=np.float32)), axis=-1)
    b_filled[ndi.binary_dilation(land_d < 35.0, iterations=2)] = 0

    px, py = np.broadcast_arrays(
        (ug - cx) * S + W_r / 2.0 + X0,
        (vg - cy) * S + H_r / 2.0 + Y0,
    )
    # Smooth 80 px cosine feather at every border of every shot -> ZERO rectangular seams
    ex = np.minimum(px - (X0 + 4.0), (X1 - 4.0) - px) / 80.0
    ey = np.minimum(py - (Y0 + 4.0), (Y1 - 4.0) - py) / 80.0
    ew = np.clip(np.minimum(ex, ey), 0.0, 1.0).astype(np.float32)
    ew = ew * ew * (3.0 - 2.0 * ew)
    valid = ew > 0.001
    px_i = np.clip(np.round(px[valid]).astype(np.int32), X0, X1 - 1)
    py_i = np.clip(np.round(py[valid]).astype(np.int32), Y0, Y1 - 1)
    sb = b_filled[py_i, px_i]
    w_zoom = float(2.0 ** ((sh['zoom'] - 13.5) * 0.85))
    for bi in range(4):
        band_prob[bi, valid] += ew[valid] * w_zoom * (sb == (bi + 1)).astype(np.float32)

for bi in range(4):
    band_prob[bi] = ndi.gaussian_filter(band_prob[bi], 1.35)

has_prob = np.sum(band_prob, axis=0) > 0.005
band_raw = np.where(has_prob, np.argmax(band_prob, axis=0) + 1, 0).astype(np.int32)
_, winds = ndi.distance_transform_edt(band_raw == 0, return_indices=True)
band_grid = np.where(water, band_raw[winds[0], winds[1]], 0)

# Clean single-cell noise on band masks while preserving >=2-cell pockets and narrow channels
for b in (4, 3, 2):
    m_b = ndi.binary_closing(band_grid >= b, iterations=1)
    band_grid = np.where(water & m_b & (band_grid < b), b, band_grid)
band_med = ndi.median_filter(band_grid, size=3)
# Replace isolated 1-cell outliers only when surrounded by consensus
nbr_same = (
    (np.roll(band_grid, 1, 0) == band_grid).astype(int)
    + (np.roll(band_grid, -1, 0) == band_grid).astype(int)
    + (np.roll(band_grid, 1, 1) == band_grid).astype(int)
    + (np.roll(band_grid, -1, 1) == band_grid).astype(int)
)
band_grid = np.where(water & (nbr_same <= 1) & (band_med > 0), band_med, band_grid)
print('4-band water coverage (%):', [round(100 * ((band_grid == b) & water).sum() / water.sum(), 1) for b in (1, 2, 3, 4)])

# Extract exact band boundary transitions (on the deeper side of each isobath step)
def dilate4(m_in):
    return ndi.binary_dilation(m_in, structure=np.array([[0, 1, 0], [1, 1, 1], [0, 1, 0]], dtype=bool))

pin_3 = water & (band_grid >= 2) & dilate4(water & (band_grid == 1))
pin_8 = water & (band_grid >= 3) & dilate4(water & (band_grid <= 2))
pin_10 = water & (band_grid >= 4) & dilate4(water & (band_grid <= 3))

# ==== Load & Band-Filter Measured Soundings ====
raw_samples = []  # (gx, gz, depth_m, zoom, weight)
rects = []
band_bounds_filter = {
    1: (0.0, 3.55),
    2: (2.45, 8.55),
    3: (7.45, 10.55),
    4: (9.45, DMAX),
}

rejected_band = 0
for sh in shots:
    X0, X1, Y0, Y1 = sh['rect']
    W_r, H_r = X1 - X0, Y1 - Y0
    zoom = sh['zoom']
    S = 512.0 * (2.0 ** zoom) * sh.get('k', 1.0)
    cx, cy = merc(sh['lat'], sh['lon'])
    weight = 2.0 ** (zoom - 13.6)

    def px2g(px, py, S=S, cx=cx, cy=cy, X0=X0, Y0=Y0, W_r=W_r, H_r=H_r):
        u = (px - X0 - W_r / 2.0) / S + cx
        v = (py - Y0 - H_r / 2.0) / S + cy
        lat = math.degrees(2.0 * math.atan(math.exp(math.pi * (1.0 - 2.0 * v))) - math.pi / 2.0)
        lon = u * 360.0 - 180.0
        x, z = toM(lat, lon)
        return (x - xmin) / CELL, (z - zmin) / CELL

    for x, y, dv in sh['labels']:
        gx, gz = px2g(x, y)
        mv = dv * (0.3048 if sh.get('unit') == 'ft' else 1.0)
        sval = sd_at(gx, gz)
        if sval <= 0.5:
            continue
        if sval < 45.0 and mv > 0.24 * sval + 1.4:
            continue
        ix = int(np.clip(round(gx), 0, NX - 1))
        iz = int(np.clip(round(gz), 0, NZ - 1))
        # Check 3x3 band neighborhood consistency
        sub_b = band_grid[max(0, iz - 1):min(NZ, iz + 2), max(0, ix - 1):min(NX, ix + 2)]
        sub_pos = sub_b[sub_b > 0]
        if len(sub_pos) > 0:
            lo_b = band_bounds_filter[int(sub_pos.min())][0]
            hi_b = band_bounds_filter[int(sub_pos.max())][1]
            # Strictly enforce on low/medium zoom; also reject severe mismatches on hi-zoom
            tol = 0.0 if zoom < 15.3 else 0.75
            if mv < lo_b - tol or mv > hi_b + tol:
                rejected_band += 1
                continue
        raw_samples.append((gx, gz, mv, zoom, weight))

    rect = [px2g(X0, Y0), px2g(X1, Y0), px2g(X1, Y1), px2g(X0, Y1)]
    rects.append([
        min(p[0] for p in rect) * CELL + xmin,
        max(p[0] for p in rect) * CELL + xmin,
        min(p[1] for p in rect) * CELL + zmin,
        max(p[1] for p in rect) * CELL + zmin,
    ])

print(f'raw band-consistent soundings: {len(raw_samples)} (rejected vs band bounds: {rejected_band})')

# Multi-scale conflict resolution:
# 1. Image-backed high-res charts (zoom >= 14.0) supersede legacy no-image overview points within 300 m.
# 2. Higher-zoom overrides conflicting lower-zoom within 90 m if conflict > 1.4 m.
arr = np.array(raw_samples, dtype=np.float64)
keep = np.ones(len(arr), dtype=bool)
coords = arr[:, :2]
hi_cov_mask = arr[:, 3] >= 13.99
hi_coords = coords[hi_cov_mask]
for i in range(len(arr)):
    if arr[i, 3] < 13.99 and len(hi_coords) > 0:
        if np.min(np.sum((hi_coords - coords[i]) ** 2, axis=1)) < 30.0 ** 2:
            keep[i] = False
            continue
    d2 = np.sum((coords - coords[i]) ** 2, axis=1)
    near_higher = (d2 < 9.0 ** 2) & (arr[:, 3] > arr[i, 3] + 0.3) & (np.abs(arr[:, 2] - arr[i, 2]) > 1.4)
    if np.any(near_higher):
        keep[i] = False
arr = arr[keep]
print('after zoom & coverage conflict removal:', len(arr))

# Aggregate nearby samples (20 m grid globally, 15 m inside dense high-res bay charts zoom >= 16.0)
buckets = {}
for gx, gz, val_m, zm, wt in arr:
    step = 1.5 if zm >= 16.0 else 2.2
    tag = 1 if zm >= 16.0 else 0
    key = (tag, int(round(gx / step)), int(round(gz / step)))
    if key not in buckets:
        buckets[key] = [0.0, 0.0, 0.0, 0.0, zm]
    b = buckets[key]
    b[0] += gx * wt
    b[1] += gz * wt
    b[2] += val_m * wt
    b[3] += wt
    if zm > b[4]:
        b[4] = zm

agg_pts = np.array([[b[0] / b[3], b[1] / b[3]] for b in buckets.values()], dtype=np.float64)
agg_vals = np.array([b[2] / b[3] for b in buckets.values()], dtype=np.float64)
agg_zoom = np.array([b[4] for b in buckets.values()], dtype=np.float64)
print(f'aggregated soundings: {len(agg_pts)} (hi-res z>=15: {(agg_zoom >= 15.0).sum()})')

# ==== STAGE B: Band Distance-Ratio & Band-Clamped Harmonic Baseline ====
d_to_0 = ndi.distance_transform_edt(water) * CELL
d_to_ge2 = ndi.distance_transform_edt(band_grid < 2) * CELL
d_to_le1 = ndi.distance_transform_edt(band_grid >= 2) * CELL
d_to_ge3 = ndi.distance_transform_edt(band_grid < 3) * CELL
d_to_le2 = ndi.distance_transform_edt(band_grid >= 3) * CELL
d_to_ge4 = ndi.distance_transform_edt(band_grid < 4) * CELL
d_to_le3 = ndi.distance_transform_edt(band_grid >= 4) * CELL

# Identify connected Band>=2 components touching Band>=3 vs isolated Band 2 pockets (e.g. Ispe / Estey)
lbl_ge2, n_ge2 = ndi.label(band_grid >= 2)
comp_has_b3 = set(np.unique(lbl_ge2[band_grid >= 3])) - {0}
connected_b2 = np.isin(lbl_ge2, list(comp_has_b3)) & (band_grid == 2)
pocket_b2 = (band_grid == 2) & ~connected_b2

base_d = np.zeros((NZ, NX), dtype=np.float32)
b1 = (band_grid == 1)
base_d[b1] = 3.0 * (d_to_0[b1] / (d_to_0[b1] + d_to_ge2[b1] + 1e-5)) ** 0.88
base_d[connected_b2] = 3.0 + 5.0 * (
    d_to_le1[connected_b2] / (d_to_le1[connected_b2] + d_to_ge3[connected_b2] + 1e-5)
) ** 0.92

# For isolated Band 2 pockets, normalize depth smoothly from 3.0 m edge to 4.75 m center
if np.any(pocket_b2):
    lbl_pkt, n_pkt = ndi.label(pocket_b2)
    for k_id in range(1, n_pkt + 1):
        pk = (lbl_pkt == k_id)
        dmax_pk = max(float(d_to_le1[pk].max()), 10.0)
        t_pk = np.clip(d_to_le1[pk] / dmax_pk, 0.0, 1.0)
        base_d[pk] = 3.0 + 1.75 * (t_pk ** 0.85)

b3 = (band_grid == 3)
base_d[b3] = 8.0 + 2.0 * (d_to_le2[b3] / (d_to_le2[b3] + d_to_ge4[b3] + 1e-5))

# Band 4 (> 10m): seed smoothly from distance + coarse RBF of Band 4 soundings so baseline tracks Gourgue & Fosse
b4_mask = (band_grid == 4)
base_d[b4_mask] = 10.0 + 11.4 * (1.0 - np.exp(-((d_to_le3[b4_mask] / 600.0) ** 1.15)))

# 40 iterations of band-clamped harmonic Jacobi smoothing keeping 0/3/8/10 m isobaths pinned
pinned = (~water) | pin_3 | pin_8 | pin_10
base_d[pin_3] = 3.0
base_d[pin_8] = 8.0
base_d[pin_10] = 10.0
base_d[~water] = 0.0
b_lo = np.where(band_grid == 1, 0.0, np.where(band_grid == 2, 2.95, np.where(band_grid == 3, 7.95, np.where(band_grid == 4, 9.95, 0.0))))
b_hi = np.where(band_grid == 1, 3.05, np.where(band_grid == 2, 8.05, np.where(band_grid == 3, 10.05, np.where(band_grid == 4, DMAX, 0.0))))

for _ in range(80):
    avg4 = 0.25 * (
        np.roll(base_d, 1, 0) + np.roll(base_d, -1, 0) + np.roll(base_d, 1, 1) + np.roll(base_d, -1, 1)
    )
    nxt = np.where(pinned, base_d, avg4)
    base_d = np.clip(nxt, b_lo, b_hi).astype(np.float32)

print('Harmonic base_d ready (max:', round(float(base_d.max()), 2), 'mean:', round(float(base_d[water].mean()), 2), ')')

# ==== STAGE C: Band-Consistent Multi-Zoom Sounding RBF Fusion ====
def subsample_mask(mask, stride=9):
    # Bucket to stride-cell (90 m) spatial bins so total TPS control points stay compact (~2,800-3,200) and fast (<10s)
    zy, zx = np.nonzero(mask)
    seen = {}
    pts_out = []
    for iz_i, ix_i in zip(zy, zx):
        key = (int(ix_i // stride), int(iz_i // stride))
        if key not in seen:
            seen[key] = True
            pts_out.append([float(ix_i), float(iz_i)])
    return pts_out

pts_shore = subsample_mask((~water) & dilate4(water), stride=9)
pts_3 = subsample_mask(pin_3, stride=9)
pts_8 = subsample_mask(pin_8, stride=9)
pts_10 = subsample_mask(pin_10, stride=9)

agg_ix = np.clip(np.round(agg_pts[:, 0]).astype(int), 0, NX - 1)
agg_iz = np.clip(np.round(agg_pts[:, 1]).astype(int), 0, NZ - 1)

# Cross-chart & harmonic baseline consistency filter on aggregated soundings
base_at_pts = base_d[agg_iz, agg_ix].astype(np.float64)
keep_agg = np.ones(len(agg_pts), dtype=bool)
for i in range(len(agg_pts)):
    d2 = np.sum((agg_pts - agg_pts[i]) ** 2, axis=1)
    d2[i] = np.inf
    m240 = d2 < 24.0 ** 2
    nbr = agg_vals[m240] if m240.sum() >= 3 else agg_vals[np.argsort(d2)[:5]]
    nbr_med = float(np.median(nbr)) if len(nbr) > 0 else float(base_at_pts[i])
    if abs(agg_vals[i] - base_at_pts[i]) > 1.8 and abs(agg_vals[i] - nbr_med) > 1.6:
        keep_agg[i] = False

dropped_cross = int((~keep_agg).sum())
agg_pts = agg_pts[keep_agg]
agg_vals = agg_vals[keep_agg]
agg_zoom = agg_zoom[keep_agg]
agg_ix = agg_ix[keep_agg]
agg_iz = agg_iz[keep_agg]
res_soundings = agg_vals - base_d[agg_iz, agg_ix].astype(np.float64)
print(f'cross-chart consistency kept {len(agg_pts)} soundings (dropped {dropped_cross})')

pin_all = []
pin_res = []
pin_sm = []
for arr_p, target_d, sm_v in [
    (pts_shore, 0.0, 0.85),
    (pts_3, 3.0, 0.85),
    (pts_8, 8.0, 0.85),
    (pts_10, 10.0, 0.85),
]:
    if not arr_p:
        continue
    p_np = np.array(arr_p, dtype=np.float64)
    pix = np.clip(p_np[:, 0].astype(int), 0, NX - 1)
    piz = np.clip(p_np[:, 1].astype(int), 0, NZ - 1)
    pin_all.append(p_np)
    pin_res.append(target_d - base_d[piz, pix].astype(np.float64))
    pin_sm.append(np.full(len(p_np), sm_v, dtype=np.float64))

pts = np.vstack([agg_pts] + pin_all)
res_val = np.concatenate([res_soundings] + pin_res)
sm_sound = np.where(agg_zoom >= 16.0, 1.4, np.where(agg_zoom >= 15.0, 2.4, 3.8))
smooth_vec = np.concatenate([sm_sound] + pin_sm)
print(f'TPS control points: {len(pts)} (soundings={len(agg_pts)}, shore={len(pts_shore)}, b3={len(pts_3)}, b8={len(pts_8)}, b10={len(pts_10)})')

rbf = RBFInterpolator(pts, res_val, kernel='thin_plate_spline', smoothing=smooth_vec)
# Evaluate RBF on 2x-stride dilated water mask (~4x faster) and bilinearly upsample to (NZ, NX)
eval_mask = ndi.binary_dilation(water, iterations=2)[::2, ::2]
zz_s, xx_s = np.nonzero(eval_mask)
query_pts = np.c_[xx_s * 2.0, zz_s * 2.0].astype(np.float64)
preds = np.empty(len(query_pts), dtype=np.float32)
CHUNK = 60000
for start in range(0, len(query_pts), CHUNK):
    preds[start:start + CHUNK] = rbf(query_pts[start:start + CHUNK])

res_sub = np.zeros(eval_mask.shape, dtype=np.float32)
res_sub[zz_s, xx_s] = preds
res_grid = np.zeros((NZ, NX), dtype=np.float32)
res_grid[0:NZ:2, 0:NX:2] = res_sub
res_grid[0:NZ:2, 1:NX - 1:2] = 0.5 * (res_sub[:, :-1] + res_sub[:, 1:])
if NX % 2 == 0:
    res_grid[0:NZ:2, -1] = res_sub[:, -1]
res_grid[1:NZ - 1:2, :] = 0.5 * (res_grid[0:NZ - 2:2, :] + res_grid[2:NZ:2, :])
if NZ % 2 == 0:
    res_grid[-1, :] = res_grid[-2, :]
res_grid *= water

# Gentle 1200 m decay only far outside sounding network (nearly 100% covered anyway)
sample_mask = np.zeros((NZ, NX), dtype=bool)
sample_mask[agg_iz, agg_ix] = True
d_sample = ndi.distance_transform_edt(~sample_mask) * CELL
cover = ndi.gaussian_filter(np.exp(-((d_sample / 1200.0) ** 2)).astype(np.float32), 14.0)

depth = np.where(water, base_d + cover * res_grid, 0.0).astype(np.float32)

# Soft physical clamp [0, DMAX] + progressive 16 m coastal taper + water-masked C2 adaptive despiking
wf = water.astype(np.float32)
depth = np.clip(depth, 0.0, DMAX) * water
depth *= np.clip(sd / 16.0, 0.0, 1.0)
d_near = np.where(water, ndi.gaussian_filter(depth * wf, 1.5) / np.maximum(ndi.gaussian_filter(wf, 1.5), 1e-4), 0.0)
d_open = np.where(water, ndi.gaussian_filter(depth * wf, 2.6) / np.maximum(ndi.gaussian_filter(wf, 2.6), 1e-4), 0.0)
w_open = np.clip((sd - 40.0) / 180.0, 0.0, 1.0) * np.clip((depth - 9.0) / 5.0, 0.0, 1.0)
depth = ((1.0 - w_open) * d_near + w_open * d_open) * water
# Local prominence regularizer on shallow/mid shelves (suppresses isolated single-sounding circular pits outside Gourgue)
d_broad = np.where(water, ndi.gaussian_filter(depth * wf, 5.5) / np.maximum(ndi.gaussian_filter(wf, 5.5), 1e-4), 0.0)
shelf_w = np.clip((9.5 - d_broad) / 2.5, 0.0, 1.0) * np.clip((sd - 20.0) / 25.0, 0.0, 1.0)
depth = np.where(water, depth - shelf_w * (depth - d_broad) * 0.55, 0.0)
depth = np.clip(depth, 0.0, DMAX).astype(np.float32)

# ==== STAGE D: Marina-Protected Shallow IGN Aerial Orthophoto Sandbar Sculpting (0.25..2.6 m) ====
if os.path.exists('public/data/ortho.jpg'):
    ortho_im = np.array(Image.open('public/data/ortho.jpg').convert('RGB'), dtype=np.float32)
    oh, ow = ortho_im.shape[:2]
    # ortho.jpg covers [xmin, xmin + (NX-1)*CELL] x [zmin, zmin + (NZ-1)*CELL], flipY=False -> row 0 = zmin
    oy = np.clip(np.linspace(0, oh - 1.0001, NZ)[:, None], 0.0, oh - 1.0001)
    ox = np.clip(np.linspace(0, ow - 1.0001, NX)[None, :], 0.0, ow - 1.0001)
    iy0 = oy.astype(np.int32); dy = (oy - iy0)[..., None]
    ix0 = ox.astype(np.int32); dx = (ox - ix0)[..., None]
    rgb_grid = (
        (ortho_im[iy0, ix0] * (1.0 - dx) + ortho_im[iy0, ix0 + 1] * dx) * (1.0 - dy)
        + (ortho_im[iy0 + 1, ix0] * (1.0 - dx) + ortho_im[iy0 + 1, ix0 + 1] * dx) * dy
    )
    if os.path.exists('public/data/ortho_sanguinet.jpg') and os.path.exists('public/data/ortho_sanguinet.json'):
        smeta = json.load(open('public/data/ortho_sanguinet.json'))
        sang_im = np.array(Image.open('public/data/ortho_sanguinet.jpg').convert('RGB'), dtype=np.float32)
        sh_h, sh_w = sang_im.shape[:2]
        su = (xs_w - smeta['x0']) / smeta['W']
        sv = (zs_w - smeta['z0']) / smeta['D']
        in_s = (su >= 0.0) & (su <= 1.0) & (sv >= 0.0) & (sv <= 1.0)
        sy = np.clip(sv * (sh_h - 1.0001), 0.0, sh_h - 1.0001)
        sx = np.clip(su * (sh_w - 1.0001), 0.0, sh_w - 1.0001)
        sy0 = sy.astype(np.int32); sdy = (sy - sy0)[..., None]
        sx0 = sx.astype(np.int32); sdx = (sx - sx0)[..., None]
        rgb_sang = (
            (sang_im[sy0, sx0] * (1.0 - sdx) + sang_im[sy0, sx0 + 1] * sdx) * (1.0 - sdy)
            + (sang_im[sy0 + 1, sx0] * (1.0 - sdx) + sang_im[sy0 + 1, sx0 + 1] * sdx) * sdy
        )
        rgb_grid[in_s] = rgb_sang[in_s]

    raw_sand = (rgb_grid[..., 0] + rgb_grid[..., 1]) * 0.5 - rgb_grid[..., 2] * 0.85
    # Normalized convolution strictly on water so bright coastal beaches do not skew shallow depths
    sand_blur = ndi.gaussian_filter(raw_sand * wf, 12.0) / np.maximum(ndi.gaussian_filter(wf, 12.0), 1e-4)
    sand_idx = (raw_sand - sand_blur) * wf
    port_mask = (
        ((xs_w > 4880) & (xs_w < 5080) & (zs_w > -850) & (zs_w < -680))   # Port de Beaurivage
        | ((xs_w > 4040) & (xs_w < 4360) & (zs_w > -840) & (zs_w < -500)) # Halte du Pavillon
        | ((xs_w > 2680) & (xs_w < 3070) & (zs_w > -240) & (zs_w < 80))   # Port de l'Estey
        | ((xs_w > -3550) & (xs_w < -2950) & (zs_w > 4450) & (zs_w < 5050)) # Port de Navarrosse
        | ((xs_w > -1100) & (xs_w < -450) & (zs_w > 3450) & (zs_w < 4050))  # Port d'Ispe
        | ((xs_w > -1800) & (xs_w < -400) & (zs_w > -5100) & (zs_w < -4350)) # Port de Cazaux
    )
    port_protect = 1.0 - ndi.gaussian_filter(port_mask.astype(np.float32), 3.0)
    sw = (
        np.clip((depth - 0.25) / 0.35, 0.0, 1.0)
        * np.clip((2.6 - depth) / 0.90, 0.0, 1.0)
        * np.clip((sd - 8.0) / 12.0, 0.0, 1.0)
        * np.clip((160.0 - sd) / 60.0, 0.0, 1.0)
        * port_protect
    )
    depth = np.clip(depth - 0.26 * np.tanh(sand_idx / 14.0) * sw, 0.0, DMAX) * water
    print('Applied normalized IGN shallow orthophoto sandbar sculpting (mean abs delta:',
          round(float(np.mean(np.abs(0.26 * np.tanh(sand_idx / 14.0) * sw)[sw > 0.1])), 3), 'm)')

# Verify continuity & quality metrics
gy, gx = np.gradient(depth)
gmag = np.hypot(gx, gy) * (sd > 20.0)
loc_max = (depth == ndi.maximum_filter(depth, size=9)) & (depth > ndi.minimum_filter(depth, size=9) + 0.35) & (sd > 40)
loc_min = (depth == ndi.minimum_filter(depth, size=9)) & (ndi.maximum_filter(depth, size=9) > depth + 0.35) & (sd > 40)
print(f'grid {NX}x{NZ} max depth {float(depth.max()):.2f}m mean {float(depth[water].mean()):.2f}m area {float(water.sum()*CELL*CELL/1e6):.2f}km2')
print(f'max open-water gradient (sd>20m): {float(gmag.max()):.2f} m/10m, 99.9th pct: {float(np.percentile(gmag[sd > 20.0], 99.9)):.2f}')
print(f'Closed bullseye pits: {int(loc_max.sum())}, closed shoal domes: {int(loc_min.sum())} (elapsed {time.time() - t0:.1f}s)')

# Stage E: Millimeter Precision (scale = 1000)
SCALE = 1000
out = np.clip(np.round(depth * SCALE), 0, 65535).astype(np.uint16)
out.tofile('public/data/depth_u16.bin')

meta = dict(
    nx=NX, nz=NZ, cell=CELL, xmin=xmin, zmin=zmin, scale=SCALE,
    measured=rects,
    outer=np.round(O, 1).tolist(), inner=np.round(I, 1).tolist(), lat0=lat0, lon0=lon0,
)
json.dump(meta, open('public/data/lake.json', 'w'))
Image.fromarray((np.clip(depth / DMAX, 0, 1) * 255).astype(np.uint8)).save('tools/preview_depth.png')
