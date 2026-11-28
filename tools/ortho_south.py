"""Downloads ultra-high-resolution IGN BD ORTHO (Z=17 base + Z=18 over Maguide,
Port de Navarrosse, and Port d'Ispe) covering the entire southern shore AND extending
+900 m south onto the horizon ground (Z0=3100..6550) so there is zero blurry transition
south of Navarrosse. Saves public/data/ortho_south.jpg (6144x4608, 0.75 m/px) + .json."""
import io
import json
import math
import os
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor
import numpy as np
from PIL import Image, ImageFilter

OUT_W = 6144
OUT_H = 4608
X0 = -4800.0
Z0 = 3100.0
W = 4600.0
D = 3450.0  # reaches Z = +6550 m (900 m south of mesh border +5668 m!)
R = 6378137.0
CACHE = os.path.join('tools', 'ortho_tiles')
os.makedirs(CACHE, exist_ok=True)

WMTS_URL = (
    'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0'
    '&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM'
    '&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg'
)

lake = json.load(open('public/data/lake.json', 'r', encoding='utf-8'))
lon0 = float(lake['lon0'])
lat0 = float(lake['lat0'])
COS_LAT = math.cos(math.radians(lat0))


def to_lon(wx):
    return lon0 + math.degrees(wx / (R * COS_LAT))


def to_lat(wz):
    return lat0 - math.degrees(wz / R)


def tx_f(lon, zoom):
    return (lon + 180.0) / 360.0 * (1 << zoom)


def ty_f(lat, zoom):
    return (1.0 - math.log(math.tan(math.radians(lat)) + 1.0 / math.cos(math.radians(lat))) / math.pi) * 0.5 * (1 << zoom)


def get_tile(t):
    z, x, y = t
    p = os.path.join(CACHE, f'{z}_{x}_{y}.jpg')
    if not os.path.exists(p) or os.path.getsize(p) == 0:
        req = urllib.request.Request(WMTS_URL.format(z=z, x=x, y=y), headers={'User-Agent': 'Mozilla/5.0 LacSanguinet3D/1.0'})
        for attempt in range(3):
            try:
                data = urllib.request.urlopen(req, timeout=25).read()
                Image.open(io.BytesIO(data)).verify()
                with open(p, 'wb') as f:
                    f.write(data)
                break
            except Exception:
                time.sleep(0.3 * (attempt + 1))
    return t


def build_mosaic(zoom, wx0, wx1, wz0, wz1):
    x_min = int(math.floor(tx_f(to_lon(wx0), zoom))) - 1
    x_max = int(math.floor(tx_f(to_lon(wx1), zoom))) + 1
    y_min = int(math.floor(ty_f(to_lat(wz0), zoom))) - 1
    y_max = int(math.floor(ty_f(to_lat(wz1), zoom))) + 1
    tiles = [(zoom, x, y) for y in range(y_min, y_max + 1) for x in range(x_min, x_max + 1)]
    print(f'  Fetching South Z={zoom}: {len(tiles)} tiles...')
    with ThreadPoolExecutor(max_workers=16) as pool:
        list(pool.map(get_tile, tiles))
    mos = np.zeros(((y_max - y_min + 1) * 256, (x_max - x_min + 1) * 256, 3), dtype=np.uint8)
    for _, x, y in tiles:
        p = os.path.join(CACHE, f'{zoom}_{x}_{y}.jpg')
        if os.path.exists(p):
            mos[(y - y_min) * 256:(y - y_min + 1) * 256, (x - x_min) * 256:(x - x_min + 1) * 256] = np.array(Image.open(p).convert('RGB'))
    return mos.astype(np.float32), x_min, y_min


def sample_mos(mos, zoom, x_min, y_min, xs_s, zs_s):
    n = float(1 << zoom)
    lon = lon0 + np.degrees(xs_s[None, :] / (R * COS_LAT))
    lat = lat0 - np.degrees(zs_s[:, None] / R)
    px = ((lon + 180.0) / 360.0 * n - x_min) * 256.0 - 0.5
    py = ((1.0 - np.log(np.tan(np.radians(lat)) + 1.0 / np.cos(np.radians(lat))) / math.pi) * 0.5 * n - y_min) * 256.0 - 0.5
    i0 = np.clip(np.floor(px).astype(np.int32), 0, mos.shape[1] - 2)
    j0 = np.clip(np.floor(py).astype(np.int32), 0, mos.shape[0] - 2)
    wx = (px - i0)[..., None]
    wy = (py - j0)[..., None]
    return (
        (mos[j0, i0] * (1.0 - wx) + mos[j0, i0 + 1] * wx) * (1.0 - wy)
        + (mos[j0 + 1, i0] * (1.0 - wx) + mos[j0 + 1, i0 + 1] * wx) * wy
    )


t0 = time.time()
xs = X0 + (np.arange(OUT_W, dtype=np.float64) + 0.5) / OUT_W * W
zs = Z0 + (np.arange(OUT_H, dtype=np.float64) + 0.5) / OUT_H * D

mos17, xm17, ym17 = build_mosaic(17, X0, X0 + W, Z0, Z0 + D)
out = np.empty((OUT_H, OUT_W, 3), dtype=np.float32)
for r0 in range(0, OUT_H, 512):
    r1 = min(OUT_H, r0 + 512)
    out[r0:r1] = sample_mos(mos17, 17, xm17, ym17, xs, zs[r0:r1])
del mos17

# Overlay Z=18 (0.43 m/px) over Port de Navarrosse + Maguide and Port d'Ispe
for label, sx0, sx1, sz0, sz1 in [
    ('Maguide & Port de Navarrosse Z=18', -4550.0, -2500.0, 4150.0, 5850.0),
    ("Port d'Ispe Z=18", -1350.0, -300.0, 3300.0, 4350.0),
]:
    cm = (xs >= sx0) & (xs <= sx1)
    rm = (zs >= sz0) & (zs <= sz1)
    c0, c1 = int(np.argmax(cm)), int(OUT_W - np.argmax(cm[::-1]))
    r0, r1 = int(np.argmax(rm)), int(OUT_H - np.argmax(rm[::-1]))
    mos18, xm18, ym18 = build_mosaic(18, sx0, sx1, sz0, sz1)
    xs_sub, zs_sub = xs[c0:c1], zs[r0:r1]
    p18 = sample_mos(mos18, 18, xm18, ym18, xs_sub, zs_sub)
    fx = np.minimum(xs_sub - sx0, sx1 - xs_sub) / 90.0
    fz = np.minimum(zs_sub - sz0, sz1 - zs_sub) / 90.0
    w_s = np.clip(np.minimum(fx[None, :], fz[:, None]), 0.0, 1.0).astype(np.float32)
    w_s = (w_s * w_s * (3.0 - 2.0 * w_s))[..., None]
    out[r0:r1, c0:c1] = out[r0:r1, c0:c1] * (1.0 - w_s) + p18 * w_s
    del mos18

im = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).filter(
    ImageFilter.UnsharpMask(radius=1.05, percent=42, threshold=2)
)
im.save('public/data/ortho_south.jpg', quality=90, optimize=True)
with open('public/data/ortho_south.json', 'w', encoding='utf-8') as f:
    json.dump({'x0': X0, 'z0': Z0, 'W': W, 'D': D, 'width': OUT_W, 'height': OUT_H}, f)
print(f'Saved public/data/ortho_south.jpg ({OUT_W}x{OUT_H}, {W/OUT_W:.2f} m/px) in {time.time()-t0:.1f}s')
