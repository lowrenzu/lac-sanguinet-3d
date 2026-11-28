"""Downloads a wide-area IGN orthophoto (Z=15, +5.5 km margin on all sides around the lake)
at 6144x6396 so the surrounding horizon ground displays sharp satellite imagery with zero abrupt cutoff."""
import json
import math
import os
import concurrent.futures as cf
import urllib.request
import numpy as np
from PIL import Image, ImageFilter

Z = 15
PAD = 5500.0
OUT_W = 6144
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
W0, D0 = (meta['nx'] - 1) * cell, (meta['nz'] - 1) * cell
x0 = meta['xmin'] - PAD
z0 = meta['zmin'] - PAD
W = W0 + 2 * PAD
D = D0 + 2 * PAD

toLon = lambda x: lon0 + math.degrees(x / (R * math.cos(math.radians(lat0))))
toLat = lambda z: lat0 - math.degrees(z / R)
lonW, lonE, latN, latS = toLon(x0), toLon(x0 + W), toLat(z0), toLat(z0 + D)

n = 2 ** Z
def tx(lon): return (lon + 180) / 360 * n
def ty(lat): return (1 - math.log(math.tan(math.radians(lat)) + 1 / math.cos(math.radians(lat))) / math.pi) / 2 * n
X0, X1 = int(tx(lonW)), int(tx(lonE))
Y0, Y1 = int(ty(latN)), int(ty(latS))
tiles = [(x, y) for y in range(Y0, Y1 + 1) for x in range(X0, X1 + 1)]
print('wide ortho Z=15 tiles:', len(tiles))

def get(t):
    x, y = t
    p = f'{CACHE}/{Z}_{x}_{y}.jpg'
    if not os.path.exists(p) or os.path.getsize(p) == 0:
        req = urllib.request.Request(URL.format(z=Z, x=x, y=y), headers={'User-Agent': 'lake-3d-viewer'})
        for _ in range(3):
            try:
                open(p, 'wb').write(urllib.request.urlopen(req, timeout=30).read())
                break
            except Exception as e:
                err = e
        else:
            print('fail', t, err)
            return
    return t

with cf.ThreadPoolExecutor(16) as ex:
    list(ex.map(get, tiles))

mos = np.zeros(((Y1 - Y0 + 1) * 256, (X1 - X0 + 1) * 256, 3), np.uint8)
for x, y in tiles:
    p = f'{CACHE}/{Z}_{x}_{y}.jpg'
    if os.path.exists(p):
        mos[(y - Y0) * 256:(y - Y0 + 1) * 256, (x - X0) * 256:(x - X0 + 1) * 256] = np.array(Image.open(p).convert('RGB'))

OUT_H = round(OUT_W * D / W)
xs = x0 + (np.arange(OUT_W) + 0.5) / OUT_W * W
zs = z0 + (np.arange(OUT_H) + 0.5) / OUT_H * D
lon = lon0 + np.degrees(xs / (R * math.cos(math.radians(lat0))))
lat = lat0 - np.degrees(zs / R)
px = ((lon + 180) / 360 * n - X0) * 256 - 0.5
py = ((1 - np.log(np.tan(np.radians(lat)) + 1 / np.cos(np.radians(lat))) / math.pi) / 2 * n - Y0) * 256 - 0.5

m = mos.astype(np.float32)
out = np.empty((OUT_H, OUT_W, 3), dtype=np.uint8)
for r0 in range(0, OUT_H, 512):
    r1 = min(OUT_H, r0 + 512)
    PX, PY = np.meshgrid(px, py[r0:r1])
    i0 = np.clip(np.floor(PX).astype(int), 0, mos.shape[1] - 2)
    j0 = np.clip(np.floor(PY).astype(int), 0, mos.shape[0] - 2)
    wx = (PX - i0)[..., None]
    wy = (PY - j0)[..., None]
    sub = (m[j0, i0] * (1 - wx) + m[j0, i0 + 1] * wx) * (1 - wy) + (m[j0 + 1, i0] * (1 - wx) + m[j0 + 1, i0 + 1] * wx) * wy
    out[r0:r1] = np.clip(sub, 0, 255).astype(np.uint8)

im = Image.fromarray(out).filter(ImageFilter.UnsharpMask(radius=1.0, percent=35, threshold=2))
im.save('public/data/ortho_wide.jpg', quality=88)
json.dump({'x0': x0, 'z0': z0, 'W': W, 'D': D}, open('public/data/ortho_wide.json', 'w'))
print('saved public/data/ortho_wide.jpg', OUT_W, OUT_H, 'm/px', round(W / OUT_W, 2))
