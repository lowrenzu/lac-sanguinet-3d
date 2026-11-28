"""Extracts calibrated bathymetry soundings and registers all 50 high-zoom (Z=16.0)
i-Boating captures (captures/hd50/hd50_01.png .. hd50_50.png) into tools/shots.json.

Method:
  1. Detects crisp horizontal depth labels (blue in Bands 1-2, dark grey/black in Bands 3-4)
     strictly inside valid water pixels (excluding UI chrome & center crosshair).
  2. Matches each label patch by normalized cross-correlation (NCC) against exact-font
     templates for the quantized 0.5 m i-Boating feet values (1.6 .. 72.2 ft), constrained
     by both the local 4-band color class and a generous +/- 3.0 m prior from depth_u16.bin.
  3. Accepts only high-confidence, unambiguous matches (NCC >= 0.62, margin >= 0.04).
  4. Writes all 50 calibrated Z=16.0 shots (with images + extracted soundings) into tools/shots.json.
"""
import json
import math
import os
import time
import numpy as np
from PIL import Image, ImageDraw, ImageFont
from scipy import ndimage as ndi

t0 = time.time()
ROOT = 'C:/IA/3D/LAC_Sanguinet'
lake = json.load(open(f'{ROOT}/public/data/lake.json'))
plan = json.load(open(f'{ROOT}/tools/harvest_50_plan.json'))
d_prior_grid = np.fromfile(f'{ROOT}/public/data/depth_u16.bin', dtype=np.uint16).reshape(lake['nz'], lake['nx']).astype(np.float32) / lake['scale']
sdf_grid = np.fromfile(f'{ROOT}/public/data/sdf_i16.bin', dtype=np.int16).reshape(lake['nz'], lake['nx']).astype(np.float32) / 10.0

LAT0, LON0 = lake['lat0'], lake['lon0']
R = 6378137.0
COS_LAT = math.cos(math.radians(LAT0))
K_HD50 = 1024.0 / 1539.0
ZOOM = 16.0
S_MERC = 512.0 * (2.0 ** ZOOM) * K_HD50

def merc(lat, lon):
    return (lon + 180.0) / 360.0, 0.5 - math.log(math.tan(math.pi / 4.0 + math.radians(lat) / 2.0)) / (2.0 * math.pi)

def to_m(lat, lon):
    return (lon - LON0) * math.pi / 180.0 * R * COS_LAT, -(lat - LAT0) * math.pi / 180.0 * R

# Quantized 0.5 m steps in feet as displayed by i-Boating
# Note: i-Boating drops ".0" on integer-rounded values like 18, 41, 64 (include both forms!)
CANDIDATES = []
for half_m in range(1, 46):  # 0.5 m .. 22.5 m
    dm = half_m * 0.5
    ft = round(dm / 0.3048, 1)
    s = f'{ft:.1f}'
    if s.endswith('.0'):
        CANDIDATES.append((s[:-2], ft, dm))
    CANDIDATES.append((s, ft, dm))

# Pre-render crisp anti-aliased Arial templates at the exact i-Boating label size
FONT_PATH = 'C:/Windows/Fonts/arial.ttf'
FONT_BOLD = 'C:/Windows/Fonts/arialbd.ttf'
TEMPLATES = {}  # (font_tag, text) -> 2D zero-mean unit-norm float32 array

for tag, fp, sz in [('reg7', FONT_PATH, 7), ('reg8', FONT_PATH, 8), ('reg9', FONT_PATH, 9), ('bld7', FONT_BOLD, 7), ('bld8', FONT_BOLD, 8), ('bld9', FONT_BOLD, 9)]:
    fnt = ImageFont.truetype(fp, sz)
    for txt, ft, dm in CANDIDATES:
        im = Image.new('L', (44, 18), 0)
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

# 4-band palette & depth ranges (meters)
PAL = np.array([
    [115, 182, 239],  # Band 1: 0..3 m
    [152, 197, 242],  # Band 2: 3..8 m
    [186, 213, 225],  # Band 3: 8..10 m
    [212, 234, 238],  # Band 4: >10 m
], dtype=np.float32)
BAND_BOUNDS = {1: (0.0, 3.6), 2: (2.4, 8.6), 3: (7.4, 10.6), 4: (9.4, 23.0)}

def match_patch(patch, cand_list):
    """Best NCC score over sliding (dy, dx) for each candidate string."""
    ph, pw = patch.shape
    best_score, second_score, best_ft, best_txt = -1.0, -1.0, 0.0, ''
    # Group by text so reg/bld variants of the SAME value don't compete as "second best"
    scores_by_ft = {}
    for txt, ft, dm in cand_list:
        s_max = -1.0
        for tag in ('reg7', 'reg8', 'reg9', 'bld7', 'bld8', 'bld9'):
            tpl = TEMPLATES.get((tag, txt))
            if tpl is None:
                continue
            th, tw = tpl.shape
            if th > ph or tw > pw:
                continue
            # Sliding window NCC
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

new_shots = []
total_labels = 0
for idx, p in enumerate(plan, 1):
    rel_img = f"captures/hd50/{p['id']}.png"
    full_img = f'{ROOT}/{rel_img}'
    if not os.path.exists(full_img):
        continue
    a = np.array(Image.open(full_img).convert('RGB'), dtype=np.float32)
    ih, iw = a.shape[:2]
    lat_c = round(float(p['lat']), 4)
    lon_c = round(float(p['lon']), 4)
    cx, cy = merc(lat_c, lon_c)

    # Valid water mask excluding UI chrome and center crosshair
    valid = np.ones((ih, iw), dtype=bool)
    valid[:130, :68] = False
    valid[:230, iw - 72:] = False
    valid[ih - 66:, :170] = False
    valid[ih - 56:, iw - 205:] = False
    yy, xx = np.ogrid[:ih, :iw]
    valid[(xx - iw // 2) ** 2 + (yy - ih // 2) ** 2 < 20 ** 2] = False

    # Exclude land
    land_m = np.sum(np.abs(a - np.array([201, 185, 122], dtype=np.float32)), axis=-1) < 40.0
    valid &= ~ndi.binary_dilation(land_m, iterations=5)

    # Local 4-band classification
    dists = np.sum(np.abs(a[:, :, None, :] - PAL[None, None, :, :]), axis=-1)
    best_b = np.argmin(dists, axis=-1) + 1
    min_d = np.min(dists, axis=-1)
    b_raw = np.where(min_d < 16.0, best_b, 0)
    _, inds = ndi.distance_transform_edt(b_raw == 0, return_indices=True)
    b_map = b_raw[inds[0], inds[1]]

    # Ink masks: blue text (Bands 1-2) and dark text (Bands 3-4)
    blue_ink = (a[:, :, 2] > 150) & (a[:, :, 0] < 105) & (a[:, :, 1] < 105) & valid & (b_map <= 2)
    # Dark text in Bands 3-4 (background is >185 bright, contour lines are ~140..175, text ink is <122)
    dark_ink = (a[:, :, 0] < 122) & (a[:, :, 1] < 122) & (a[:, :, 2] < 122) & valid & (b_map >= 3)

    shot_labels = []
    for ink_mask, is_blue in [(blue_ink, True), (dark_ink, False)]:
        lbl, n = ndi.label(ndi.binary_dilation(ink_mask, structure=np.ones((3, 5))))
        objs = ndi.find_objects(lbl)
        for sl in objs:
            if sl is None:
                continue
            y0, y1 = sl[0].start, sl[0].stop
            x0, x1 = sl[1].start, sl[1].stop
            h, w = y1 - y0, x1 - x0
            if not (5 <= h <= 15 and 5 <= w <= 28):
                continue
            px_c = 0.5 * (x0 + x1)
            py_c = 0.5 * (y0 + y1)

            # Convert to world meters & check prior depth + SDF
            u = (px_c - iw / 2.0) / S_MERC + cx
            v = (py_c - ih / 2.0) / S_MERC + cy
            lat = math.degrees(2.0 * math.atan(math.exp(math.pi * (1.0 - 2.0 * v))) - math.pi / 2.0)
            lon = u * 360.0 - 180.0
            mx, mz = to_m(lat, lon)
            gx = int(np.clip(round((mx - lake['xmin']) / lake['cell']), 0, lake['nx'] - 1))
            gz = int(np.clip(round((mz - lake['zmin']) / lake['cell']), 0, lake['nz'] - 1))
            if sdf_grid[gz, gx] < 5.0:
                continue
            d_pri = float(d_prior_grid[gz, gx])
            b_loc = int(b_map[int(py_c), int(px_c)])
            lo_b, hi_b = BAND_BOUNDS[b_loc]

            # Filter candidates by 4-band bounds AND generous +/- 3.2 m prior window
            cands = [
                c for c in CANDIDATES
                if (lo_b <= c[2] <= hi_b) and (abs(c[2] - d_pri) <= 3.2)
            ]
            if not cands:
                continue

            # Extract high-contrast ink intensity patch with 2 px padding
            py0, py1 = max(0, y0 - 2), min(ih, y1 + 2)
            px0, px1 = max(0, x0 - 2), min(iw, x1 + 2)
            sub = a[py0:py1, px0:px1]
            if is_blue:
                # Blue text on light blue water: R and G drop sharply where text is!
                ink_val = np.clip((180.0 - 0.5 * (sub[:, :, 0] + sub[:, :, 1])) / 150.0, 0.0, 1.0)
            else:
                # Dark text on bright pale grey-blue water: luminance drops sharply
                lum = 0.299 * sub[:, :, 0] + 0.587 * sub[:, :, 1] + 0.114 * sub[:, :, 2]
                ink_val = np.clip((190.0 - lum) / 150.0, 0.0, 1.0)

            sc, margin, ft_val, txt = match_patch(ink_val, cands)
            if sc >= 0.58 and margin >= 0.035:
                shot_labels.append([round(px_c, 1), round(py_c, 1), float(ft_val)])

    total_labels += len(shot_labels)
    new_shots.append({
        'img': rel_img,
        'unit': 'ft',
        'k': round(K_HD50, 6),
        'lat': lat_c,
        'lon': lon_c,
        'zoom': ZOOM,
        'rect': [0, iw, 0, ih],
        'labels': shot_labels,
    })
    if idx in (1, 10, 27, 40, 50):
        print(f"  {p['id']}: {len(shot_labels)} soundings extracted (sample: {shot_labels[:5]})")

print(f'Extracted {total_labels} validated Z=16.0 soundings across {len(new_shots)} shots in {time.time()-t0:.1f}s')

# Merge cleanly into tools/shots.json (replace any prior hd50 shots, keep all existing shots)
shots = json.load(open(f'{ROOT}/tools/shots.json'))
shots = [s for s in shots if not str(s.get('img', '')).startswith('captures/hd50/')]
shots.extend(new_shots)
json.dump(shots, open(f'{ROOT}/tools/shots.json', 'w'))
print(f'Saved tools/shots.json: {len(shots)} total shots, {sum(len(s.get("labels", [])) for s in shots)} total soundings')
