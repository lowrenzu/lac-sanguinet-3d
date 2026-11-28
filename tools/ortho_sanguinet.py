"""Downloads high-resolution IGN orthophotos (Z=17, ~0.90 m/px) over Baie de Sanguinet,
Port de Beaurivage, and Sanguinet town, reprojects bilinearly to lake local coordinates,
applies gentle sharpening, and saves public/data/ortho_sanguinet.jpg + .json."""
import io
import json
import math
import os
import time
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
import numpy as np
from PIL import Image, ImageFilter

Z = 17
OUT = 4096
X0 = 1900.0
Z0 = -2900.0
W = 3700.0
D = 3700.0
R = 6378137.0

WMTS_URL = (
    'https://data.geopf.fr/wmts?SERVICE=WMTS&REQUEST=GetTile&VERSION=1.0.0'
    '&LAYER=ORTHOIMAGERY.ORTHOPHOTOS&STYLE=normal&TILEMATRIXSET=PM'
    '&TILEMATRIX={z}&TILEROW={y}&TILECOL={x}&FORMAT=image/jpeg'
)


def to_lon_lat(wx, wz, lon0, lat0):
    lon = lon0 + (wx / (R * math.cos(math.radians(lat0)))) * (180.0 / math.pi)
    lat = lat0 - (wz / R) * (180.0 / math.pi)
    return lon, lat


def deg2tile_frac(lat, lon, zoom):
    n = float(1 << zoom)
    tx = (lon + 180.0) / 360.0 * n
    ty = (1.0 - np.arcsinh(np.tan(np.radians(lat))) / math.pi) * 0.5 * n
    return tx, ty


def fetch_tile(args):
    z, tx, ty, cache_dir = args
    path = os.path.join(cache_dir, f'{z}_{tx}_{ty}.jpg')
    if os.path.exists(path) and os.path.getsize(path) > 0:
        with Image.open(path) as im:
            return tx, ty, np.array(im.convert('RGB'))

    url = WMTS_URL.format(z=z, x=tx, y=ty)
    last_err = None
    for attempt in range(3):
        try:
            req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0 LacSanguinet3D/1.0'})
            with urllib.request.urlopen(req, timeout=20) as resp:
                data = resp.read()
            im = Image.open(io.BytesIO(data)).convert('RGB')
            os.makedirs(cache_dir, exist_ok=True)
            with open(path, 'wb') as f:
                f.write(data)
            return tx, ty, np.array(im)
        except Exception as err:
            last_err = err
            time.sleep(0.35 * (attempt + 1))
    raise RuntimeError(f'Failed tile {z}/{tx}/{ty}: {last_err}')


def main():
    t0 = time.time()
    lake = json.load(open('public/data/lake.json', 'r', encoding='utf-8'))
    lon0 = float(lake['lon0'])
    lat0 = float(lake['lat0'])

    # Compute covering WMTS tile range with 1-tile safety margin
    lon_w, lat_n = to_lon_lat(X0, Z0, lon0, lat0)
    lon_e, lat_s = to_lon_lat(X0 + W, Z0 + D, lon0, lat0)
    fx_min, fy_min = deg2tile_frac(lat_n, lon_w, Z)
    fx_max, fy_max = deg2tile_frac(lat_s, lon_e, Z)

    tx_min = int(math.floor(fx_min)) - 1
    tx_max = int(math.floor(fx_max)) + 1
    ty_min = int(math.floor(fy_min)) - 1
    ty_max = int(math.floor(fy_max)) + 1

    nx_t = tx_max - tx_min + 1
    ny_t = ty_max - ty_min + 1
    total = nx_t * ny_t
    print(f'Fetching {nx_t}x{ny_t} = {total} IGN Z={Z} tiles...')

    cache_dir = os.path.join('tools', 'ortho_tiles')
    jobs = [(Z, tx, ty, cache_dir) for ty in range(ty_min, ty_max + 1) for tx in range(tx_min, tx_max + 1)]
    mosaic = np.zeros((ny_t * 256, nx_t * 256, 3), dtype=np.uint8)

    done = 0
    with ThreadPoolExecutor(max_workers=16) as pool:
        futures = [pool.submit(fetch_tile, j) for j in jobs]
        for fut in as_completed(futures):
            tx, ty, tile_arr = fut.result()
            px = (tx - tx_min) * 256
            py = (ty - ty_min) * 256
            mosaic[py:py + 256, px:px + 256] = tile_arr
            done += 1
            if done % 60 == 0 or done == total:
                print(f'  tiles: {done}/{total} ({time.time() - t0:.1f}s)')

    # Bilinear reprojection onto local metric grid (row 0 = North = Z0, flipY=false)
    u = (np.arange(OUT, dtype=np.float64) + 0.5) / OUT
    v = (np.arange(OUT, dtype=np.float64) + 0.5) / OUT
    wx = X0 + u[None, :] * W
    wz = Z0 + v[:, None] * D
    lon, lat = to_lon_lat(wx, wz, lon0, lat0)
    fx, fy = deg2tile_frac(lat, lon, Z)
    mx = (fx - tx_min) * 256.0 - 0.5
    my = (fy - ty_min) * 256.0 - 0.5

    mh, mw = mosaic.shape[:2]
    out = np.empty((OUT, OUT, 3), dtype=np.uint8)
    for r0 in range(0, OUT, 512):
        r1 = min(OUT, r0 + 512)
        mx_c = np.clip(mx, 0.0, mw - 1.0001)
        my_c = np.clip(my[r0:r1], 0.0, mh - 1.0001)
        x0_i = mx_c.astype(np.int32)
        y0_i = my_c.astype(np.int32)
        dx = (mx_c - x0_i)[..., None].astype(np.float32)
        dy = (my_c - y0_i)[..., None].astype(np.float32)
        p00 = mosaic[y0_i, x0_i].astype(np.float32)
        p10 = mosaic[y0_i, x0_i + 1].astype(np.float32)
        p01 = mosaic[y0_i + 1, x0_i].astype(np.float32)
        p11 = mosaic[y0_i + 1, x0_i + 1].astype(np.float32)
        val = (p00 * (1.0 - dx) + p10 * dx) * (1.0 - dy) + (p01 * (1.0 - dx) + p11 * dx) * dy
        out[r0:r1] = np.clip(np.rint(val), 0, 255).astype(np.uint8)

    im_out = Image.fromarray(out).filter(ImageFilter.UnsharpMask(radius=1.1, percent=65, threshold=2))
    os.makedirs('public/data', exist_ok=True)
    jpg_path = 'public/data/ortho_sanguinet.jpg'
    json_path = 'public/data/ortho_sanguinet.json'
    im_out.save(jpg_path, format='JPEG', quality=90, optimize=True)
    with open(json_path, 'w', encoding='utf-8') as f:
        json.dump({'x0': X0, 'z0': Z0, 'W': W, 'D': D}, f)

    size_mb = os.path.getsize(jpg_path) / (1024 * 1024)
    print(f'Saved {jpg_path} ({OUT}x{OUT}, {W / OUT:.3f} m/px, {size_mb:.2f} MB) in {time.time() - t0:.1f}s')


if __name__ == '__main__':
    main()
