"""Downloads IGN orthophotos (Géoplateforme WMTS, Licence Ouverte Etalab 2.0, (c) IGN)
at 6400x6938 (Z=16 lake-wide + Z=17 HD coastal composites on Navarrosse/Ispe/Maguide & Cazaux)
and reprojects them onto the terrain grid (public/data/ortho.jpg)."""
import json
import math
import os
import concurrent.futures as cf
import urllib.request
import numpy as np
from PIL import Image, ImageFilter

Z = 16
OUT_W = 7552
URL = (
    'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0'
    '&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM'
    '&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg'
)
CACHE = 'tools/ortho_tiles'
os.makedirs(CACHE, exist_ok=True)

meta = json.load(open('public/data/lake.json'))
R = 6378137.0
lat0, lon0, cell = meta['lat0'], meta['lon0'], meta['cell']
W, D = (meta['nx'] - 1) * cell, (meta['nz'] - 1) * cell
x0, z0 = meta['xmin'], meta['zmin']
toLon = lambda x: lon0 + math.degrees(x / (R * math.cos(math.radians(lat0))))
toLat = lambda z: lat0 - math.degrees(z / R)
lonW, lonE, latN, latS = toLon(x0), toLon(x0 + W), toLat(z0), toLat(z0 + D)


def tx(lon, zoom):
    return (lon + 180.0) / 360.0 * (2 ** zoom)


def ty(lat, zoom):
    return (1.0 - math.log(math.tan(math.radians(lat)) + 1.0 / math.cos(math.radians(lat))) / math.pi) / 2.0 * (2 ** zoom)


def get(t):
    z, x, y = t
    p = f'{CACHE}/{z}_{x}_{y}.jpg'
    if not os.path.exists(p) or os.path.getsize(p) == 0:
        req = urllib.request.Request(URL.format(z=z, x=x, y=y), headers={'User-Agent': 'lake-3d-viewer'})
        err = None
        for _ in range(3):
            try:
                open(p, 'wb').write(urllib.request.urlopen(req, timeout=30).read())
                break
            except Exception as e:
                err = e
        else:
            print('fail', t, err)
            return None
    return t


def build_mosaic(zoom, lon_w, lon_e, lat_n, lat_s):
    X0, X1 = int(tx(lon_w, zoom)), int(tx(lon_e, zoom))
    Y0, Y1 = int(ty(lat_n, zoom)), int(ty(lat_s, zoom))
    tiles = [(zoom, x, y) for y in range(Y0, Y1 + 1) for x in range(X0, X1 + 1)]
    print(f'Z={zoom} tiles:', len(tiles))
    with cf.ThreadPoolExecutor(16) as ex:
        list(ex.map(get, tiles))
    mos = np.zeros(((Y1 - Y0 + 1) * 256, (X1 - X0 + 1) * 256, 3), np.uint8)
    for _, x, y in tiles:
        p = f'{CACHE}/{zoom}_{x}_{y}.jpg'
        if os.path.exists(p):
            mos[(y - Y0) * 256:(y - Y0 + 1) * 256, (x - X0) * 256:(x - X0 + 1) * 256] = np.array(Image.open(p).convert('RGB'))
    return mos.astype(np.float32), X0, Y0


def sample_mosaic(mos, zoom, X0, Y0, xs_sub, zs_sub):
    n = 2 ** zoom
    lon = lon0 + np.degrees(xs_sub[None, :] / (R * math.cos(math.radians(lat0))))
    lat = lat0 - np.degrees(zs_sub[:, None] / R)
    px = ((lon + 180.0) / 360.0 * n - X0) * 256.0 - 0.5
    py = ((1.0 - np.log(np.tan(np.radians(lat)) + 1.0 / np.cos(np.radians(lat))) / math.pi) / 2.0 * n - Y0) * 256.0 - 0.5
    i0 = np.clip(np.floor(px).astype(int), 0, mos.shape[1] - 2)
    j0 = np.clip(np.floor(py).astype(int), 0, mos.shape[0] - 2)
    wx = (px - i0)[..., None]
    wy = (py - j0)[..., None]
    return (
        (mos[j0, i0] * (1.0 - wx) + mos[j0, i0 + 1] * wx) * (1.0 - wy)
        + (mos[j0 + 1, i0] * (1.0 - wx) + mos[j0 + 1, i0 + 1] * wx) * wy
    )


mos16, X0_16, Y0_16 = build_mosaic(Z, lonW, lonE, latN, latS)

OUT_H = round(OUT_W * D / W)
xs = x0 + (np.arange(OUT_W) + 0.5) / OUT_W * W
zs = z0 + (np.arange(OUT_H) + 0.5) / OUT_H * D

out = np.empty((OUT_H, OUT_W, 3), dtype=np.float32)
for r0 in range(0, OUT_H, 512):
    r1 = min(OUT_H, r0 + 512)
    out[r0:r1] = sample_mosaic(mos16, Z, X0_16, Y0_16, xs, zs[r0:r1])
del mos16

# Composite Z=17 HD coastal strips around ALL shores (South, North, West Dunes/Cazaux Base, SE Méoule/Ispe Est)
for name, sx0, sx1, sz0, sz1 in [
    ('South Navarrosse/Ispe/Maguide', -4600.0, -400.0, 3200.0, 5250.0),
    ('North Cazaux', -2400.0, -300.0, -5250.0, -4100.0),
    ('West Shore / Dunes & Cazaux Base', -5200.0, -2500.0, -4300.0, 3400.0),
    ('Southeast Shore / Meoule & Ispe Est', -600.0, 3200.0, -100.0, 4200.0),
]:
    sx0_c, sx1_c = max(sx0, x0), min(sx1, x0 + W)
    sz0_c, sz1_c = max(sz0, z0), min(sz1, z0 + D)
    col_mask = (xs >= sx0_c) & (xs <= sx1_c)
    row_mask = (zs >= sz0_c) & (zs <= sz1_c)
    if not col_mask.any() or not row_mask.any():
        continue
    c0, c1 = int(np.argmax(col_mask)), int(OUT_W - np.argmax(col_mask[::-1]))
    r0, r1 = int(np.argmax(row_mask)), int(OUT_H - np.argmax(row_mask[::-1]))
    print(f'Compositing Z=17 HD strip ({name}) cols={c0}:{c1} rows={r0}:{r1}...')
    mos17, X0_17, Y0_17 = build_mosaic(17, toLon(sx0_c), toLon(sx1_c), toLat(sz0_c), toLat(sz1_c))
    xs_sub, zs_sub = xs[c0:c1], zs[r0:r1]
    patch17 = sample_mosaic(mos17, 17, X0_17, Y0_17, xs_sub, zs_sub)
    fx = np.minimum(xs_sub - sx0_c, sx1_c - xs_sub) / 120.0
    fz = np.minimum(zs_sub - sz0_c, sz1_c - zs_sub) / 120.0
    w_s = np.clip(np.minimum(fx[None, :], fz[:, None]), 0.0, 1.0).astype(np.float32)
    w_s = (w_s * w_s * (3.0 - 2.0 * w_s))[..., None]
    out[r0:r1, c0:c1] = out[r0:r1, c0:c1] * (1.0 - w_s) + patch17 * w_s
    del mos17

im_out = Image.fromarray(np.clip(out, 0, 255).astype(np.uint8)).filter(
    ImageFilter.UnsharpMask(radius=1.1, percent=38, threshold=3)
)
im_out.save('public/data/ortho.jpg', quality=89)
print('ortho', OUT_W, OUT_H, 'm/px', round(W / OUT_W, 2))
