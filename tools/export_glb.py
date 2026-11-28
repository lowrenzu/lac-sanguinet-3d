"""Exporte le lac en maillage glTF binaire (.glb) pour Unreal : terrain texturé + nappe d'eau.
Entrées : unreal_export/heightmap_x{EXAG}.r16, water_mask.png, albedo_4096.png, landscape.json
Sortie  : unreal_export/lac_sanguinet_x{EXAG}.glb
Usage   : python tools/export_glb.py [exag] [pas]   (pas = sous-échantillonnage de la grille 5 m, 2 -> 10 m)
Repère glTF = repère three.js du projet : x = est, y = haut, z = sud, en mètres ; origine = centre du lac.
"""
import io, json, struct, sys
import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None
EXAG = sys.argv[1] if len(sys.argv) > 1 else '1'
STEP = int(sys.argv[2]) if len(sys.argv) > 2 else 2
D = 'unreal_export/'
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
hs = h[np.ix_(idx, idx)]
ws = water[np.ix_(idx, idx)]
n = len(idx)
gx = XMIN + idx * CELL
gz = ZMIN + idx * CELL
X, Z = np.meshgrid(gx, gz)               # [ligne = sud, colonne = est]

pos = np.stack([X, hs, Z], -1).reshape(-1, 3).astype(np.float32)
uu, vv = np.meshgrid(idx / (S - 1), idx / (S - 1))
uv = np.stack([uu, vv], -1).reshape(-1, 2).astype(np.float32)
# normales par différences finies
dx = np.gradient(hs, gx, axis=1)
dz = np.gradient(hs, gz, axis=0)
nrm = np.stack([-dx, np.ones_like(hs), -dz], -1)
nrm /= np.linalg.norm(nrm, axis=-1, keepdims=True)
nrm = nrm.reshape(-1, 3).astype(np.float32)

a = (np.arange(n - 1)[:, None] * n + np.arange(n - 1)[None, :]).ravel()
b, c, d = a + 1, a + n, a + n + 1
# sens anti-horaire vu du dessus (normale +y) : a, c, b puis b, c, d
tri = np.stack([a, c, b, b, c, d], -1).reshape(-1, 3).astype(np.uint32)

# nappe d'eau : quads dont un coin est dans le lac, à la cote 0 (niveau du lac)
wq = (ws[:-1, :-1] | ws[1:, :-1] | ws[:-1, 1:] | ws[1:, 1:]).ravel()
wtri_full = np.stack([a, c, b, b, c, d], -1).reshape(-1, 2, 3)[wq].reshape(-1, 3)
used = np.unique(wtri_full)
remap = np.full(n * n, -1, np.int64); remap[used] = np.arange(len(used))
wpos = pos[used].copy(); wpos[:, 1] = 0.0
wtri = remap[wtri_full].astype(np.uint32)
wnrm = np.tile(np.array([[0, 1, 0]], np.float32), (len(used), 1))

# texture : albedo en JPEG (≈ 4× plus léger que le PNG)
buf = io.BytesIO()
Image.open(D + 'albedo_4096.png').convert('RGB').save(buf, 'JPEG', quality=90)
img = buf.getvalue()

blob = bytearray(); views = []; accessors = []
def add_view(data, target=None):
    while len(blob) % 4: blob.append(0)
    off = len(blob); blob.extend(data)
    v = {'buffer': 0, 'byteOffset': off, 'byteLength': len(data)}
    if target: v['target'] = target
    views.append(v); return len(views) - 1
def add_acc(arr, ctype, typ, target, minmax=False):
    v = add_view(arr.tobytes(), target)
    acc = {'bufferView': v, 'componentType': ctype, 'count': int(arr.shape[0] if typ != 'SCALAR' else arr.size), 'type': typ}
    if minmax:
        acc['min'] = arr.min(0).tolist(); acc['max'] = arr.max(0).tolist()
    accessors.append(acc); return len(accessors) - 1

F, U32 = 5126, 5125
ARR, ELT = 34962, 34963
p0 = add_acc(pos, F, 'VEC3', ARR, True); n0 = add_acc(nrm, F, 'VEC3', ARR); t0 = add_acc(uv, F, 'VEC2', ARR)
i0 = add_acc(tri.ravel(), U32, 'SCALAR', ELT)
p1 = add_acc(wpos, F, 'VEC3', ARR, True); n1 = add_acc(wnrm, F, 'VEC3', ARR)
i1 = add_acc(wtri.ravel(), U32, 'SCALAR', ELT)
imv = add_view(img)

gltf = {
    'asset': {'version': '2.0', 'generator': 'LAC_Sanguinet export_glb.py'},
    'scene': 0,
    'scenes': [{'nodes': [0, 1]}],
    'nodes': [{'name': 'Lac_Terrain', 'mesh': 0}, {'name': 'Lac_Eau', 'mesh': 1}],
    'meshes': [
        {'name': 'Lac_Terrain', 'primitives': [{'attributes': {'POSITION': p0, 'NORMAL': n0, 'TEXCOORD_0': t0}, 'indices': i0, 'material': 0}]},
        {'name': 'Lac_Eau', 'primitives': [{'attributes': {'POSITION': p1, 'NORMAL': n1}, 'indices': i1, 'material': 1}]},
    ],
    'materials': [
        {'name': 'M_Lac_Terrain', 'pbrMetallicRoughness': {'baseColorTexture': {'index': 0}, 'metallicFactor': 0.0, 'roughnessFactor': 0.92}},
        {'name': 'M_Lac_Eau', 'alphaMode': 'BLEND', 'doubleSided': True,
         'pbrMetallicRoughness': {'baseColorFactor': [0.04, 0.28, 0.42, 0.45], 'metallicFactor': 0.0, 'roughnessFactor': 0.08}},
    ],
    'textures': [{'source': 0, 'sampler': 0}],
    'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}],
    'images': [{'bufferView': imv, 'mimeType': 'image/jpeg', 'name': 'T_Lac_Albedo'}],
    'accessors': accessors,
    'bufferViews': views,
}
while len(blob) % 4: blob.append(0)
gltf['buffers'] = [{'byteLength': len(blob)}]
js = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
js += b' ' * ((4 - len(js) % 4) % 4)
out = D + f'lac_sanguinet_x{EXAG}.glb'
with open(out, 'wb') as f:
    f.write(struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(blob)))
    f.write(struct.pack('<II', len(js), 0x4E4F534A)); f.write(js)
    f.write(struct.pack('<II', len(blob), 0x004E4942)); f.write(blob)
print(f'{out}: terrain {len(pos):,} sommets / {len(tri):,} triangles, eau {len(wpos):,} sommets, '
      f'{(12 + 16 + len(js) + len(blob)) / 1e6:.1f} Mo ; hauteurs {hs.min():.1f} à {hs.max():.1f} m')
