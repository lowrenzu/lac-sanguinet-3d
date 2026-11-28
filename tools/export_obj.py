"""Exporte le lac en OBJ (+ .mtl + texture JPEG) pour l'import Unreal (StaticMeshTools.import_file).
Deux objets : Lac_Terrain (texturé) et Lac_Eau (nappe à la cote 0 au-dessus du lac).
Usage : python tools/export_obj.py [exag] [pas]  -> unreal_export/obj/lac_sanguinet_x{exag}.obj
Repère écrit pour l'import OBJ d'Unreal (lu tel quel, Y inversé) : x = est, y = -sud, z = haut, en centimètres.
Dans Unreal : X = est, Y = sud, Z = haut ; vue de dessus non inversée.
"""
import json, os, sys
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
EXAG = sys.argv[1] if len(sys.argv) > 1 else '1'
STEP = int(sys.argv[2]) if len(sys.argv) > 2 else 2
D = 'unreal_export/'
OUT = D + 'obj/'
os.makedirs(OUT, exist_ok=True)
meta = json.load(open(D + 'landscape.json'))
S = meta['resolution'][0]
CELL = meta['landscape_scale_cm'][0] / 100.0
XMIN = meta['landscape_location_cm'][0] / 100.0
ZMIN = meta['landscape_location_cm'][1] / 100.0

h = (np.fromfile(D + f'heightmap_x{EXAG}.r16', '<u2').reshape(S, S).astype(np.float32) - 32768.0) / 128.0
water = np.asarray(Image.open(D + 'water_mask.png')) > 127
idx = np.arange(0, S, STEP)
if idx[-1] != S - 1:
    idx = np.append(idx, S - 1)
hs = h[np.ix_(idx, idx)]; ws = water[np.ix_(idx, idx)]
n = len(idx)
gx = XMIN + idx * CELL; gz = ZMIN + idx * CELL
X, Z = np.meshgrid(gx, gz)
pos = (np.stack([X, -Z, hs], -1) * 100.0).reshape(-1, 3)
uu, vv = np.meshgrid(idx / (S - 1), idx / (S - 1))
uv = np.stack([uu, 1.0 - vv], -1).reshape(-1, 2)          # OBJ : v vers le haut
dx = np.gradient(hs, gx, axis=1); dz = np.gradient(hs, gz, axis=0)
nrm = np.stack([-dx, np.ones_like(hs), -dz], -1); nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
nrm = nrm.reshape(-1, 3)[:, [0, 2, 1]] * np.array([1.0, -1.0, 1.0])

a = (np.arange(n - 1)[:, None] * n + np.arange(n - 1)[None, :]).ravel()
b, c, d = a + 1, a + n, a + n + 1
tri = np.stack([a, c, b, b, c, d], -1).reshape(-1, 3)
wq = (ws[:-1, :-1] | ws[1:, :-1] | ws[:-1, 1:] | ws[1:, 1:]).ravel()
wtri_full = np.stack([a, c, b, b, c, d], -1).reshape(-1, 2, 3)[wq].reshape(-1, 3)
used = np.unique(wtri_full)
remap = np.full(n * n, -1, np.int64); remap[used] = np.arange(len(used))
wpos = pos[used].copy(); wpos[:, 2] = 0.0
wtri = remap[wtri_full]

tex = 'T_Lac_Albedo.jpg'
Image.open(D + 'albedo_4096.png').convert('RGB').save(OUT + tex, 'JPEG', quality=90)
name = f'lac_sanguinet_x{EXAG}'
with open(OUT + name + '.mtl', 'w', encoding='ascii') as f:
    f.write(f'newmtl M_Lac_Terrain\nKd 1 1 1\nKs 0 0 0\nNs 4\nd 1\nillum 1\nmap_Kd {tex}\n\n')
    f.write('newmtl M_Lac_Eau\nKd 0.04 0.28 0.42\nKs 0.6 0.6 0.6\nNs 200\nd 0.45\nillum 2\n')

def block(fmt, arr):
    return ('\n'.join(fmt % tuple(r) for r in arr) + '\n')

with open(OUT + name + '.obj', 'w', encoding='ascii', newline='\n') as f:
    f.write(f'# Lac de Cazaux-Sanguinet, relief x{EXAG}, pas {STEP * CELL:g} m\nmtllib {name}.mtl\n')
    np.savetxt(f, pos, fmt='v %.1f %.1f %.2f')
    np.savetxt(f, uv, fmt='vt %.6f %.6f')
    np.savetxt(f, nrm, fmt='vn %.4f %.4f %.4f')
    f.write('o Lac_Terrain\nusemtl M_Lac_Terrain\n')
    t1 = tri + 1
    np.savetxt(f, np.repeat(t1, 3, axis=1), fmt='f %d/%d/%d %d/%d/%d %d/%d/%d')
    base = len(pos); nb = len(nrm)
    np.savetxt(f, wpos, fmt='v %.1f %.1f %.2f')
    f.write(f'vn 0 0 1\no Lac_Eau\nusemtl M_Lac_Eau\n')
    w1 = wtri + base + 1
    wn = nb + 1
    np.savetxt(f, np.stack([w1[:, 0], w1[:, 1], w1[:, 2]], -1), fmt=f'f %d//{wn} %d//{wn} %d//{wn}')
print(OUT + name + '.obj', f'{os.path.getsize(OUT + name + ".obj") / 1e6:.0f} Mo', f'{len(tri):,} triangles terrain, {len(wtri):,} eau')
