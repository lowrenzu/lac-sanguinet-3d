"""Ajoute les arbres manquants de la rive entre Beau-Rivage et Caton (pinède dense visible sur l'ortho IGN).
Les arbres sont ajoutés à public_v2/data/caton_trees.json (format [x, z, hauteur, rayon]).
Sélection : hors du lac (polygone `outer` de lake.json), à plus de 6 m du rivage, pixel d'ortho vert sombre,
à plus de 5 m d'un arbre existant (Beau-Rivage / Caton / forêt OSM) et à plus de 4 m d'une route.
Idempotent : retire d'abord les arbres déjà ajoutés par ce script (marqués par un 5e champ 9)."""
import json, gzip, random, math
import numpy as np
from PIL import Image
from matplotlib.path import Path

D = 'public_v2/data/'
X0, X1, Z0, Z1 = 4790, 5300, -1330, -935
GLB_Z = -935  # le GLB de Beau-Rivage (port_beaurivage_veg.glb) couvre z >= -928 ; au-delà, les arbres du jeu de données ne sont plus dessinés
STEP, JIT = 5.5, 2.2

lake = json.load(open(D + 'lake.json'))
shore = Path(np.array(lake['outer']))
ca = [t for t in json.load(open(D + 'caton_trees.json')) if not (len(t) > 4 and t[4] in (8, 9))]
bv = json.load(open(D + 'beaurivage_trees.json'))
fo = json.load(open(D + 'sanguinet_forest_trees.json'))
exist = np.array([[t[0], t[1]] for t in ca + bv + fo if X0 - 10 <= t[0] <= X1 + 10 and Z0 - 10 <= t[1] <= Z1 + 10])

roads = json.load(open(D + 'roads_cycleways.json'))
rp = []
for k in ('main', 'local', 'service', 'foot', 'cycle'):
    for ln in roads[k]:
        for i in range(len(ln) - 1):
            a, b = ln[i], ln[i + 1]
            n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) // 2))
            for j in range(n + 1):
                rp.append((a[0] + (b[0] - a[0]) * j / n, a[1] + (b[1] - a[1]) * j / n))
rp = np.array([p for p in rp if X0 - 20 <= p[0] <= X1 + 20 and Z0 - 20 <= p[1] <= Z1 + 20])

im = Image.open(D + 'ortho_sanguinet.webp').convert('RGB')
W, H = im.size
ox, oz, Wm, Dm = 1900, -2900, 3700, 3700
arr = np.asarray(im).astype(int)

# distance au rivage (points du polygone suréchantillonnés)
sp = np.array(lake['outer'])
def near(P, pts, d):
    if len(pts) == 0: return False
    return bool(np.min((pts[:, 0] - P[0]) ** 2 + (pts[:, 1] - P[1]) ** 2) < d * d)

rnd = random.Random(1208)
new = [[t[0], t[1], t[2], t[3], 8] for t in bv if t[1] < GLB_Z]  # arbres Beau-Rivage hors GLB
if new: exist = np.vstack([exist, [[t[0], t[1]] for t in new]])
x = X0
while x < X1:
    z = Z0
    while z < Z1:
        px, pz = x + rnd.uniform(-JIT, JIT), z + rnd.uniform(-JIT, JIT)
        z += STEP
        if shore.contains_point((px, pz)): continue
        if near((px, pz), sp, 6): continue
        ix, iz = int((px - ox) / Wm * W), int((pz - oz) / Dm * H)
        r, g, b = arr[iz, ix]
        lum = 0.3 * r + 0.59 * g + 0.11 * b
        if not (g >= r + 3 and g >= b - 2 and lum < 118): continue
        if near((px, pz), exist, 4.5) or near((px, pz), rp, 4): continue
        h = 11 + (118 - lum) / 118 * 9 + rnd.uniform(0, 5)
        rad = 3.2 + rnd.uniform(0, 1.4)
        new.append([round(px, 1), round(pz, 1), round(h, 1), round(rad, 1), 9])
        exist = np.vstack([exist, [px, pz]])
    x += STEP
out = ca + new
json.dump(out, open(D + 'caton_trees.json', 'w'), separators=(',', ':'))
with gzip.open(D + 'caton_trees.json.gz', 'wt') as f: json.dump(out, f, separators=(',', ':'))
print('ajoutés', len(new), 'total', len(out))
