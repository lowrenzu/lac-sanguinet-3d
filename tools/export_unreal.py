"""Exporte le lac de Cazaux-Sanguinet vers Unreal Engine 5.7.

Entrées (public/data) : relief_u16.bin (10 m, cm au-dessus du plan d'eau), depth_5m_u16.bin (5 m, mm),
sdf_5m_i16.bin (distance au rivage, 0.1 m), ortho_wide.jpg + ortho_wide.json, water_level.json.

Sorties (unreal_export/) :
  heightmap_x{EXAG}.png / .r16  Heightmap 16 bits, 2296x2296 (255 quads x 9 composants + 1)
  albedo_4096.png               Photo IGN sur la terre, couleurs de profondeur sur l'eau
  water_mask.png                Masque du lac (blanc = eau)
  depth_mm_16.png               Profondeur 16 bits (mm), pour un material d'eau
  landscape.json                Paramètres à saisir dans Unreal

Convention : Z = 0 au niveau du lac (NGF de water_level.json). X Unreal = est, Y Unreal = sud.
Usage : python tools/export_unreal.py [exagération verticale, défaut 1]
"""
import json
import os
import sys
import numpy as np
from PIL import Image
from scipy import ndimage as ndi

Image.MAX_IMAGE_PIXELS = None
EXAG = float(sys.argv[1]) if len(sys.argv) > 1 else 1.0
D = 'public/data/'
OUT = 'unreal_export/'
os.makedirs(OUT, exist_ok=True)

S = 255 * 9 + 1          # 2296 : taille Landscape valide (1 section de 255 quads, 9x9 composants)
TEX = 4096               # taille de l'albedo
CELL = 5.0

lake = json.load(open(D + 'lake.json', encoding='utf-8'))
l5 = json.load(open(D + 'lake_5m.json', encoding='utf-8'))
wl = json.load(open(D + 'water_level.json', encoding='utf-8'))
ow = json.load(open(D + 'ortho_wide.json', encoding='utf-8'))
XMIN, ZMIN = float(l5['xmin']), float(l5['zmin'])
NX, NZ = int(l5['nx']), int(l5['nz'])
assert (NX, NZ) == (2095, 2271) and NX <= S and NZ <= S


def smooth(a, b, x):
    t = np.clip((x - a) / (b - a), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


# ---- lecture et mise sur la grille 5 m
depth = np.fromfile(D + 'depth_5m_u16.bin', dtype=np.uint16).reshape(NZ, NX).astype(np.float32) / l5['scale']
sd = np.fromfile(D + 'sdf_5m_i16.bin', dtype=np.int16).reshape(NZ, NX).astype(np.float32) / 10.0
rel10 = np.fromfile(D + 'relief_u16.bin', dtype=np.uint16).reshape(lake['nz'], lake['nx']).astype(np.float32) / 100.0
gi = np.arange(NX, dtype=np.float32) * CELL / float(lake['cell'])
gj = np.arange(NZ, dtype=np.float32) * CELL / float(lake['cell'])
rel = ndi.map_coordinates(rel10, np.meshgrid(gj, gi, indexing='ij'), order=3, mode='nearest').astype(np.float32)


def pad(a, value=None):
    ph, pw = S - NZ, S - NX
    if value is None:
        return np.pad(a, ((0, ph), (0, pw)), mode='edge')
    return np.pad(a, ((0, ph), (0, pw)), mode='constant', constant_values=value)


rel_f, depth_f, sd_f = pad(rel), pad(depth, 0.0), pad(sd, -999.0)
water = sd_f > 0.0

# ---- hauteur (m) relative au niveau du lac, avec la même logique que src/main.js
land_scale = 1.0 + (EXAG - 1.0) * 0.04
land = rel_f * smooth(0.0, 18.0, -sd_f) * land_scale
bed = -depth_f * EXAG
h = np.where(water, bed, land).astype(np.float32)
print(f'hauteur : min {h.min():.2f} m, max {h.max():.2f} m (exagération x{EXAG})')
assert h.max() < 255.9 and h.min() > -255.9, 'hors plage 16 bits Landscape (Z scale 100)'

v = np.clip(np.round(32768.0 + h * 128.0), 0, 65535).astype('<u2')
tag = f'x{EXAG:g}'
Image.fromarray(v).save(OUT + f'heightmap_{tag}.png')
v.tofile(OUT + f'heightmap_{tag}.r16')
Image.fromarray((water * 255).astype(np.uint8)).save(OUT + 'water_mask.png')
Image.fromarray(np.clip(np.round(depth_f * 1000.0), 0, 65535).astype('<u2')).save(OUT + 'depth_mm_16.png')
print('heightmap, masque et profondeur écrits')

# ---- albedo cuit (photo IGN + rampe de profondeur de src/main.js)
STOPS = [(0.0, '#ede0b2'), (0.7, '#b5e3cc'), (1.6, '#58c7cb'), (3.0, '#229ac2'),
         (5.5, '#126da8'), (9.0, '#0a4886'), (14.0, '#062b5f'), (22.0, '#03122c')]
sd_ = np.array([s[0] for s in STOPS], dtype=np.float32)
cols = np.array([[int(s[1][i:i + 2], 16) for i in (1, 3, 5)] for s in STOPS], dtype=np.float32)

ortho = np.asarray(Image.open(D + 'ortho_wide.jpg').convert('RGB'))
oh, ow_px = ortho.shape[:2]
u = (np.arange(TEX, dtype=np.float32) + 0.5) / TEX * (S - 1) * CELL
xs = XMIN + u                      # est
zs = ZMIN + u                      # sud
px = (xs - ow['x0']) / ow['W'] * ow_px - 0.5
py = (zs - ow['z0']) / ow['D'] * oh - 0.5
grid = np.meshgrid(py, px, indexing='ij')
photo = np.stack([ndi.map_coordinates(ortho[:, :, c].astype(np.float32), grid, order=1, mode='nearest') for c in range(3)], -1)

fi = (np.arange(TEX, dtype=np.float32) + 0.5) / TEX * (S - 1)
fgrid = np.meshgrid(fi, fi, indexing='ij')
d_t = ndi.map_coordinates(depth_f, fgrid, order=1, mode='nearest')
s_t = ndi.map_coordinates(sd_f, fgrid, order=1, mode='nearest')
ramp = np.stack([np.interp(d_t, sd_, cols[:, c]) for c in range(3)], -1)
lum = photo.mean(-1, keepdims=True) / 255.0
wet = ramp * (0.86 + 0.28 * lum)                       # rampe légèrement modulée par la photo
w = smooth(0.0, 14.0, s_t)[..., None]                  # fondu rivage -> eau
albedo = np.clip(photo * (1 - w) + wet * w, 0, 255).astype(np.uint8)
Image.fromarray(albedo).save(OUT + f'albedo_{TEX}.png')
print('albedo écrit')

meta = {
    'heightmap': f'heightmap_{tag}.png',
    'resolution': [S, S],
    'landscape_scale_cm': [CELL * 100.0, CELL * 100.0, 100.0],
    'landscape_location_cm': [round(XMIN * 100.0, 1), round(ZMIN * 100.0, 1), 0.0],
    'extent_m': [(S - 1) * CELL, (S - 1) * CELL],
    'water_level_ngf_m': wl['ngf'],
    'water_z_cm': 0.0,
    'exag': EXAG,
    'height_range_m': [float(h.min()), float(h.max())],
    'albedo': f'albedo_{TEX}.png',
    'note': 'Z=0 au niveau du lac. X=est, Y=sud. Section 255 quads, 1 section/composant, 9x9 composants.',
}
json.dump(meta, open(OUT + 'landscape.json', 'w', encoding='utf-8'), indent=2, ensure_ascii=False)
print(json.dumps(meta, ensure_ascii=False))
