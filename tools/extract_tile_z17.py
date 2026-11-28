"""Extracts calibrated Z=17.0 bathymetry soundings for any tile in tools/zones_manifest.json
and updates tools/zones_manifest.json with the result.
Usage: python tools/extract_tile_z17.py tile_c2
"""
import json
import math
import os
import sys
import time
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

if len(sys.argv) < 2:
    print("Usage: python tools/extract_tile_z17.py <tile_id>")
    sys.exit(1)

t0 = time.time()
ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
tile_arg = sys.argv[1]

manifest_path = f'{ROOT}/tools/zones_manifest.json'
manifest = json.load(open(manifest_path, encoding='utf-8'))
zone_entry = next((z for z in manifest['zones'] if z['id'] == tile_arg or z['short'].lower() == tile_arg.lower()), None)
if not zone_entry:
    print(f"Tile not found: {tile_arg}")
    sys.exit(1)

tile_id = zone_entry['id']
plan_path = f'{ROOT}/tools/zones/{tile_id}_plan.json'
cap_dir = f'{ROOT}/captures/z17/{tile_id}'
plan = json.load(open(plan_path, encoding='utf-8'))

lake = json.load(open(f'{ROOT}/public/data/lake.json', encoding='utf-8'))
zone = json.load(open(f'{ROOT}/public/data/zone.json', encoding='utf-8'))
d_prior_grid = np.fromfile(f'{ROOT}/public/data/depth_u16.bin', dtype=np.uint16).reshape(lake['nz'], lake['nx']).astype(np.float32) / lake['scale']
sdf_grid = np.fromfile(f'{ROOT}/public/data/sdf_i16.bin', dtype=np.int16).reshape(lake['nz'], lake['nx']).astype(np.float32) / 10.0
z_prior_grid = np.fromfile(f'{ROOT}/public/data/zone_depth_u16.bin', dtype=np.uint16).reshape(zone['nz'], zone['nx']).astype(np.float32) / zone['scale']

LAT0, LON0 = lake['lat0'], lake['lon0']
R = 6378137.0
COS_LAT = math.cos(math.radians(LAT0))
K_G17 = 1024.0 / 1313.0
ZOOM = 17.0
S_MERC = 512.0 * (2.0 ** ZOOM) * K_G17

def merc(lat, lon):
    return (lon + 180.0) / 360.0, 0.5 - math.log(math.tan(math.pi / 4.0 + math.radians(lat) / 2.0)) / (2.0 * math.pi)

def to_m(lat, lon):
    return (lon - LON0) * math.pi / 180.0 * R * COS_LAT, -(lat - LAT0) * math.pi / 180.0 * R

def prior_depth(mx, mz):
    gz = (mz - zone['zmin']) / zone['cell']
    gx = (mx - zone['xmin']) / zone['cell']
    if 2 <= gx < zone['nx'] - 3 and 2 <= gz < zone['nz'] - 3:
        d = float(z_prior_grid[int(round(gz)), int(round(gx))])
        if d > 0:
            return d
    lx = int(np.clip(round((mx - lake['xmin']) / lake['cell']), 0, lake['nx'] - 1))
    lz = int(np.clip(round((mz - lake['zmin']) / lake['cell']), 0, lake['nz'] - 1))
    return float(d_prior_grid[lz, lx])

CANDIDATES = []
for half_m in range(1, 46):
    dm = half_m * 0.5
    ft = round(dm / 0.3048, 1)
    s = f'{ft:.1f}'
    if s.endswith('.0'):
        CANDIDATES.append((s[:-2], ft, dm))
    CANDIDATES.append((s, ft, dm))

FONT_PATH = 'C:/Windows/Fonts/arial.ttf'
FONT_BOLD = 'C:/Windows/Fonts/arialbd.ttf'
TEMPLATES = {}

for tag, fp, sz in [
    ('reg7', FONT_PATH, 7), ('reg8', FONT_PATH, 8), ('reg9', FONT_PATH, 9), ('reg10', FONT_PATH, 10),
    ('bld7', FONT_BOLD, 7), ('bld8', FONT_BOLD, 8), ('bld9', FONT_BOLD, 9), ('bld10', FONT_BOLD, 10),
]:
    fnt = ImageFont.truetype(fp, sz)
    for txt, ft, dm in CANDIDATES:
        im = Image.new('L', (48, 20), 0)
        dr = ImageDraw.Draw(im)
        dr.text((4, 3), txt, fill=255, font=fnt)
        arr = np.array(im, dtype=np.float32) / 255.0
        ys, xs = np.nonzero(arr > 0.15)
        if len(xs) == 0:
            continue
        crop = arr[ys.min():ys.max() + 1, xs.min():xs.max() + 1]
        crop = crop - crop.mean()
        nrm = float(np.linalg.norm(crop))
        if nrm > 1e-4:
            TEMPLATES[(tag, txt)] = crop / nrm

PAL = np.array([
    [115, 182, 239],
    [152, 197, 242],
    [186, 213, 225],
    [212, 234, 238],
], dtype=np.float32)
BAND_BOUNDS = {1: (0.0, 3.6), 2: (2.4, 8.6), 3: (7.4, 10.6), 4: (9.4, 23.0)}

def match_patch(patch, cand_list):
    ph, pw = patch.shape
    scores_by_ft = {}
    for txt, ft, dm in cand_list:
        s_max = -1.0
        for tag in ('reg7', 'reg8', 'reg9', 'reg10', 'bld7', 'bld8', 'bld9', 'bld10'):
            tpl = TEMPLATES.get((tag, txt))
            if tpl is None:
                continue
            th, tw = tpl.shape
            if th > ph or tw > pw:
                continue
            for dy in range(0, ph - th + 1):
                for dx in range(0, pw - tw + 1):
                    win = patch[dy:dy + th, dx:dx + tw]
                    wm = win - win.mean()
                    wn = float(np.linalg.norm(wm))
                    if wn < 1e-4:
                        continue
                    sc = float(np.sum(wm * tpl) / wn)
                    if sc > s_max:
                        s_max = sc
        if ft not in scores_by_ft or s_max > scores_by_ft[ft][0]:
            scores_by_ft[ft] = (s_max, txt)
    ranked = sorted(scores_by_ft.items(), key=lambda kv: kv[1][0], reverse=True)
    if not ranked:
        return -1.0, 0.0, 0.0, ''
    best_ft, (best_score, best_txt) = ranked[0]
    second_score = ranked[1][1][0] if len(ranked) > 1 else -1.0
    return best_score, best_score - second_score, best_ft, best_txt

all_points = []
per_shot = []

for p in plan:
    full_img = f"{cap_dir}/{p['id']}.png"
    if not os.path.exists(full_img):
        continue
    a = np.array(Image.open(full_img).convert('RGB'), dtype=np.float32)
    ih, iw = a.shape[:2]
    cx, cy = merc(float(p['lat']), float(p['lon']))

    valid = np.ones((ih, iw), dtype=bool)
    valid[:130, :68] = False
    valid[:230, iw - 72:] = False
    valid[ih - 66:, :170] = False
    valid[ih - 56:, iw - 205:] = False
    yy, xx = np.ogrid[:ih, :iw]
    valid[(xx - iw // 2) ** 2 + (yy - ih // 2) ** 2 < 22 ** 2] = False

    land_m = np.sum(np.abs(a - np.array([201, 185, 122], dtype=np.float32)), axis=-1) < 40.0
    valid &= ~ndi.binary_dilation(land_m, iterations=5)

    dists = np.sum(np.abs(a[:, :, None, :] - PAL[None, None, :, :]), axis=-1)
    best_b = np.argmin(dists, axis=-1) + 1
    min_d = np.min(dists, axis=-1)
    b_raw = np.where(min_d < 16.0, best_b, 0)
    _, inds = ndi.distance_transform_edt(b_raw == 0, return_indices=True)
    b_map = b_raw[inds[0], inds[1]]

    blue_ink = (a[:, :, 2] > 150) & (a[:, :, 0] < 105) & (a[:, :, 1] < 105) & valid & (b_map <= 2)
    dark_ink = (a[:, :, 0] < 122) & (a[:, :, 1] < 122) & (a[:, :, 2] < 122) & valid & (b_map >= 3)

    shot_pts = []
    for ink_mask, is_blue in [(blue_ink, True), (dark_ink, False)]:
        lbl, n = ndi.label(ndi.binary_dilation(ink_mask, structure=np.ones((3, 5))))
        objs = ndi.find_objects(lbl)
        for sl in objs:
            if sl is None:
                continue
            y0, y1 = sl[0].start, sl[0].stop
            x0, x1 = sl[1].start, sl[1].stop
            h, w = y1 - y0, x1 - x0
            if not (5 <= h <= 16 and 5 <= w <= 32):
                continue
            px_c = 0.5 * (x0 + x1)
            py_c = 0.5 * (y0 + y1)

            u = (px_c - iw / 2.0) / S_MERC + cx
            v = (py_c - ih / 2.0) / S_MERC + cy
            lat = math.degrees(2.0 * math.atan(math.exp(math.pi * (1.0 - 2.0 * v))) - math.pi / 2.0)
            lon = u * 360.0 - 180.0
            mx, mz = to_m(lat, lon)
            lx = int(np.clip(round((mx - lake['xmin']) / lake['cell']), 0, lake['nx'] - 1))
            lz = int(np.clip(round((mz - lake['zmin']) / lake['cell']), 0, lake['nz'] - 1))
            if sdf_grid[lz, lx] < 4.0:
                continue
            d_pri = prior_depth(mx, mz)
            b_loc = int(b_map[int(py_c), int(px_c)])
            lo_b, hi_b = BAND_BOUNDS[b_loc]

            cands = [
                c for c in CANDIDATES
                if (lo_b <= c[2] <= hi_b) and (abs(c[2] - d_pri) <= 3.5)
            ]
            if not cands:
                continue

            py0, py1 = max(0, y0 - 2), min(ih, y1 + 2)
            px0, px1 = max(0, x0 - 2), min(iw, x1 + 2)
            sub = a[py0:py1, px0:px1]
            if is_blue:
                ink_val = np.clip((180.0 - 0.5 * (sub[:, :, 0] + sub[:, :, 1])) / 150.0, 0.0, 1.0)
            else:
                lum = 0.299 * sub[:, :, 0] + 0.587 * sub[:, :, 1] + 0.114 * sub[:, :, 2]
                ink_val = np.clip((190.0 - lum) / 150.0, 0.0, 1.0)

            sc, margin, ft_val, txt = match_patch(ink_val, cands)
            if sc >= 0.58 and margin >= 0.035:
                dm = round(ft_val * 0.3048, 2)
                shot_pts.append({
                    'x': round(mx, 1),
                    'z': round(mz, 1),
                    'd': dm,
                    'ft': float(ft_val),
                    'prior': round(d_pri, 2),
                    'diff': round(dm - d_pri, 2),
                    'sc': round(sc, 3),
                    'shot': p['id'],
                })

    per_shot.append((p['id'], len(shot_pts)))
    all_points.extend(shot_pts)

all_points.sort(key=lambda pt: pt['sc'], reverse=True)
dedup = []
for pt in all_points:
    if any((pt['x'] - q['x']) ** 2 + (pt['z'] - q['z']) ** 2 < 12.0 ** 2 for q in dedup):
        continue
    dedup.append(pt)

diffs = [abs(pt['diff']) for pt in dedup]
out_rel = f'tools/zones/{tile_id}_soundings.json'
out = {
    'tile': tile_id,
    'zoom': ZOOM,
    'k': round(K_G17, 6),
    'shots': len(per_shot),
    'raw_count': len(all_points),
    'count': len(dedup),
    'mean_abs_diff': round(float(np.mean(diffs)) if diffs else 0.0, 3),
    'max_abs_diff': round(float(np.max(diffs)) if diffs else 0.0, 3),
    'points': dedup,
}
os.makedirs(f'{ROOT}/tools/zones', exist_ok=True)
json.dump(out, open(f'{ROOT}/{out_rel}', 'w', encoding='utf-8'), indent=2)

zone_entry['z17'] = {
    'status': 'done',
    'soundingsFile': out_rel,
    'count': len(dedup),
    'shots': len(per_shot),
}
json.dump(manifest, open(manifest_path, 'w', encoding='utf-8'), indent=2)

print(f"[{tile_id}] Done in {time.time()-t0:.1f}s: {len(all_points)} raw -> {len(dedup)} unique Z=17 soundings across {len(per_shot)} shots")
print(f"Mean |diff| vs prior: {out['mean_abs_diff']} m, Max |diff|: {out['max_abs_diff']} m")
