import numpy as np, json
m = json.load(open('public/data/lake_5m.json'))
nx, nz, c, x0, z0 = m['nx'], m['nz'], m['cell'], m['xmin'], m['zmin']
d = np.fromfile('public/data/depth_5m_u16.bin', np.uint16).reshape(nz, nx) / m['scale']
sd = np.fromfile('public/data/sdf_5m_i16.bin', np.int16).reshape(nz, nx)
water = sd > 0
zs, xs = np.nonzero(water)
wx = x0 + xs * c
print('water x range', wx.min(), wx.max())
def at(x, z):
    i = int(round((x - x0) / c)); j = int(round((z - z0) / c)); return d[j, i]
for name, (x, z) in {'estey': (3150, -985), 'losa': (4225, -990), 'putblanc': (1850, -1440)}.items():
    print(name, 'depth', round(at(x, z), 2), 'dist east end', round(wx.max() - x))
# deepest point of Gourgue channel near estey and gradient
x, z = 3150, -985
gx = (at(x + 20, z) - at(x - 20, z)) / 40; gz = (at(x, z + 20) - at(x, z - 20)) / 40
print('grad (down-slope dir) dx,dz', round(gx, 3), round(gz, 3), 'slope %', round(100 * np.hypot(gx, gz), 1))
# candidates: points ~2500 m west of east end, depth 6.3-7.3, slope 6-14 %
best = []
for xx in range(int(wx.max()) - 2800, int(wx.max()) - 2200, 10):
    for zz in range(-1600, -400, 10):
        try:
            dd = at(xx, zz)
        except IndexError:
            continue
        if 6.4 < dd < 7.2:
            a = (at(xx + 20, zz) - at(xx - 20, zz)) / 40; b = (at(xx, zz + 20) - at(xx, zz - 20)) / 40
            s = 100 * np.hypot(a, b)
            if 6 < s < 14:
                best.append((abs(s - 10) + abs(dd - 6.7), xx, zz, round(dd, 2), round(s, 1)))
best.sort()
print('candidates', best[:8])
# depth profile around estey
for dz in range(-120, 130, 30):
    print('z', z + dz, [round(at(x + dx, z + dz), 1) for dx in range(-120, 130, 30)])
