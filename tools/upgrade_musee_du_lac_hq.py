"""Amélioration HQ Blender 5.3 de public_v2/models/musee_du_lac_sanguinet.glb
Conserve intégralement les façades Street View d'origine (pierre, enduit, menuiseries,
panneaux, soubassement, emprise exacte 16,2 × 15,2 × 8,3 m) et y ajoute :
  - Vraies tuiles canal 3D terre cuite des Landes sur les 4 pans en croupe (découpées aux arêtiers)
  - Arêtiers courbes + faîtières terre cuite + 2 souches de cheminées maçonnées à mitrons
  - Gouttières demi-rondes zinc + 4 descentes d'angle avec colliers + moulure d'égout
  - Vitrages patrimoniaux semi-transparents (alpha BLEND, zéro KHR_materials_transmission)
  - Intérieur de galerie muséale éclairé visible à travers les fenêtres (vitrines, pirogue, spots chauds)
  - Enseigne 3D « MUSÉE DU LAC », perron pierre + garde-corps fer forgé, 2 lanternes et 2 jardinières
  - Export LOD0 + LOD1 (Draco + WebP < 1,2 Mo)

Usage :
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python tools/upgrade_musee_du_lac_hq.py
"""
import math
import pathlib
import random
import shutil
import bpy
import numpy as np
from mathutils import Vector, Matrix

ROOT = pathlib.Path(__file__).resolve().parent.parent
MODEL_PATH = ROOT / 'public_v2' / 'models' / 'musee_du_lac_sanguinet.glb'
LOD1_PATH = ROOT / 'public_v2' / 'models' / 'musee_du_lac_sanguinet_lod1.glb'
BACKUP_PATH = ROOT / 'tools' / '_sauvegardes' / 'musee_du_lac_sanguinet_v1_backup.glb'

BACKUP_PATH.parent.mkdir(parents=True, exist_ok=True)
if not BACKUP_PATH.exists():
    shutil.copyfile(MODEL_PATH, BACKUP_PATH)

random.seed(1975)

# Importer la source d'origine sauvegardée pour garantir la reproductibilité
bpy.ops.wm.read_factory_settings(use_empty=True)
bpy.ops.import_scene.gltf(filepath=str(BACKUP_PATH))
bpy.context.view_layer.update()

parts = {}
materials = {}


def hex_to_srgb(h):
    return np.array([int(h[i:i + 2], 16) / 255.0 for i in (1, 3, 5)], dtype=np.float32)


def srgb_to_linear(h):
    c = hex_to_srgb(h)
    return tuple(float(x / 12.92 if x < 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c)


def pack_image(name, rgba, is_data=False):
    h, w, _ = rgba.shape
    im = bpy.data.images.new(name, width=w, height=h, alpha=True, float_buffer=False)
    im.colorspace_settings.name = 'Non-Color' if is_data else 'sRGB'
    im.pixels.foreach_set(np.clip(rgba, 0.0, 1.0).astype(np.float32).ravel())
    im.pack()
    return im


def tileable_fbm(n, seed):
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:n, 0:n]
    u = xx / n * 2.0 * math.pi
    v = yy / n * 2.0 * math.pi
    acc = np.zeros((n, n), dtype=np.float32)
    amp = 0.55
    for freq in (4, 10, 22, 48):
        layer = np.zeros((n, n), dtype=np.float32)
        for _ in range(4):
            kx = int(rng.integers(1, max(2, freq)))
            ky = int(rng.integers(1, max(2, freq)))
            ph = float(rng.uniform(0, 2 * math.pi))
            sx = 1 if rng.random() > 0.5 else -1
            layer += np.sin(kx * u + sx * ky * v + ph)
        acc += (layer / 4.0) * amp
        amp *= 0.52
    acc -= acc.min()
    acc /= max(1e-6, acc.max())
    return acc


def height_to_normal(hmap, strength=2.2):
    gx = (np.roll(hmap, -1, axis=1) - np.roll(hmap, 1, axis=1)) * 0.5 * strength
    gy = (np.roll(hmap, -1, axis=0) - np.roll(hmap, 1, axis=0)) * 0.5 * strength
    nz = np.ones_like(gx)
    inv = 1.0 / np.sqrt(gx * gx + gy * gy + nz * nz + 1e-8)
    out = np.ones((*hmap.shape, 4), dtype=np.float32)
    out[:, :, 0] = (-gx * inv) * 0.5 + 0.5
    out[:, :, 1] = (-gy * inv) * 0.5 + 0.5
    out[:, :, 2] = (nz * inv) * 0.5 + 0.5
    return out


def make_mat(name, base_hex, rough=0.82, metal=0.0, kind=None, emission_hex=None, emission_strength=0.0, alpha=1.0, seed=1):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*srgb_to_linear(base_hex), 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if emission_hex and emission_strength > 0:
        bsdf.inputs['Emission Color'].default_value = (*srgb_to_linear(emission_hex), 1.0)
        bsdf.inputs['Emission Strength'].default_value = emission_strength
    if alpha < 0.999:
        bsdf.inputs['Alpha'].default_value = alpha
        if hasattr(m, 'blend_method'):
            m.blend_method = 'BLEND'
        m.use_backface_culling = False

    if kind:
        n = 512
        rng = np.random.default_rng(seed)
        base = hex_to_srgb(base_hex)
        fbm = tileable_fbm(n, seed)
        fine = rng.normal(0.0, 0.016, (n, n)).astype(np.float32)
        rgba = np.ones((n, n, 4), dtype=np.float32)
        hmap = fbm.copy()
        if kind == 'terracotta':
            yy, xx = np.mgrid[0:n, 0:n]
            stri = 0.5 + 0.5 * np.sin((xx / n) * 2.0 * math.pi * 10.0 + fbm * 4.0)
            clay = 0.72 * fbm + 0.28 * stri
            moss = np.clip((fbm - 0.76) * 3.4, 0.0, 1.0)
            col = base[None, None, :] + (clay - 0.5)[:, :, None] * np.array([0.15, 0.09, 0.06], dtype=np.float32)
            col = col * (1.0 - 0.18 * moss[:, :, None]) + np.array([0.36, 0.30, 0.20], dtype=np.float32) * (0.18 * moss[:, :, None])
            rgba[:, :, :3] = col + fine[:, :, None] * 0.65
            hmap = clay
        elif kind == 'stone':
            rgba[:, :, :3] = base[None, None, :] + (fbm - 0.5)[:, :, None] * 0.09 + fine[:, :, None]
        elif kind == 'wood':
            yy, xx = np.mgrid[0:n, 0:n]
            gr = 0.5 + 0.5 * np.sin((yy / n) * 2.0 * math.pi * 20.0 + fbm * 5.0)
            rgba[:, :, :3] = base[None, None, :] + (gr - 0.5)[:, :, None] * 0.08 + fine[:, :, None] * 0.5
            hmap = gr * 0.6 + fbm * 0.4

        alb = pack_image(f'{name}_alb', rgba, is_data=False)
        ta = nt.nodes.new('ShaderNodeTexImage')
        ta.image = alb
        nt.links.new(ta.outputs['Color'], bsdf.inputs['Base Color'])

        nrm = pack_image(f'{name}_nrm', height_to_normal(hmap, 2.3), is_data=True)
        tn = nt.nodes.new('ShaderNodeTexImage')
        tn.image = nrm
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = 0.58
        nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])

    materials[name] = m
    return name


# ── Amélioration des matériaux d'origine (vitrage semi-transparent, zéro transmission) ─
for obj in list(bpy.data.objects):
    if obj.type != 'MESH':
        continue
    for sl in obj.material_slots:
        m = sl.material
        if not m or not m.use_nodes:
            continue
        bsdf = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf:
            continue
        for inp in ('Transmission Weight', 'Transmission'):
            if inp in bsdf.inputs:
                bsdf.inputs[inp].default_value = 0.0
        if 'vitrage' in m.name.lower() or 'vitrage' in obj.name.lower():
            # Vitrage patrimoine semi-transparent reflétant le ciel tout en révélant la galerie intérieure
            for lk in list(bsdf.inputs['Base Color'].links):
                m.node_tree.links.remove(lk)
            bsdf.inputs['Base Color'].default_value = (*srgb_to_linear('#1a303a'), 1.0)
            bsdf.inputs['Roughness'].default_value = 0.08
            bsdf.inputs['Metallic'].default_value = 0.24
            bsdf.inputs['Alpha'].default_value = 0.34
            if hasattr(m, 'blend_method'):
                m.blend_method = 'BLEND'
            m.use_backface_culling = False
        elif 'toit' in m.name.lower() or 'toit' in obj.name.lower():
            # Sous-toit terre cuite sombre chaud sous les vraies tuiles canal 3D
            bsdf.inputs['Roughness'].default_value = 0.88
            bsdf.inputs['Metallic'].default_value = 0.0

# ── Matériaux HQ pour les ajouts architecturaux ───────────────────────────────
tiles = [
    make_mat('musee_tuile_a', '#ac5836', rough=0.82, kind='terracotta', seed=31),
    make_mat('musee_tuile_b', '#984b2d', rough=0.84, kind='terracotta', seed=32),
    make_mat('musee_tuile_c', '#bb6942', rough=0.80, kind='terracotta', seed=33),
]
ridge_mat = make_mat('musee_faitiere', '#b4623c', rough=0.82, kind='terracotta', seed=34)
stone_mat = make_mat('musee_pierre_calcaire', '#dfd6c4', rough=0.84, kind='stone', seed=35)
zinc_mat = make_mat('musee_zinc', '#98a1a6', rough=0.36, metal=0.74)
iron_mat = make_mat('musee_fer_forge', '#23282c', rough=0.40, metal=0.78)
bronze_mat = make_mat('musee_bronze', '#b8944f', rough=0.32, metal=0.80)
sign_bg_mat = make_mat('musee_enseigne_fond', '#1a2733', rough=0.42)
sign_txt_mat = make_mat('musee_enseigne_lettres', '#f5eedc', rough=0.38, emission_hex='#fff3d4', emission_strength=0.22)
lamp_mat = make_mat('musee_lanterne', '#ffe4ad', rough=0.22, emission_hex='#ffd285', emission_strength=1.45)
gallery_wall = make_mat('musee_galerie_mur', '#dfd6c2', rough=0.86)
gallery_floor = make_mat('musee_galerie_parquet', '#8e6742', rough=0.58, kind='wood', seed=36)
pirogue_wood = make_mat('musee_pirogue_expo', '#5e432c', rough=0.78)
pot_terracotta = make_mat('musee_pot_terre', '#a95838', rough=0.76)
fol_a = make_mat('musee_buis_a', '#3b6838', rough=0.78)
fol_b = make_mat('musee_buis_b', '#4d7f44', rough=0.76)
fol_c = make_mat('musee_buis_c', '#2e542c', rough=0.80)
eave_wood = make_mat('musee_corniche_bois', '#dfd5c3', rough=0.76)


def add_mesh(verts, faces, mat, smooth=False):
    p = parts.setdefault(mat, {'v': [], 'f': [], 's': []})
    n = len(p['v'])
    p['v'].extend(verts)
    for f in faces:
        p['f'].append(tuple(n + i for i in f))
        p['s'].append(smooth)


def add_box(center, size, mat, rot=None):
    hx, hy, hz = size[0] * 0.5, size[1] * 0.5, size[2] * 0.5
    c = Vector(center)
    corners = [
        Vector((-hx, -hy, -hz)), Vector((hx, -hy, -hz)), Vector((hx, hy, -hz)), Vector((-hx, hy, -hz)),
        Vector((-hx, -hy, hz)), Vector((hx, -hy, hz)), Vector((hx, hy, hz)), Vector((-hx, hy, hz)),
    ]
    if rot is not None:
        corners = [rot @ p for p in corners]
    v = [tuple(p + c) for p in corners]
    add_mesh(v, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat)


def add_beam(a, b, w, d, mat):
    a, b = Vector(a), Vector(b)
    dv = b - a
    if dv.length < 1e-4:
        return
    add_box((a + b) * 0.5, (w, d, dv.length), mat, dv.to_track_quat('Z', 'Y').to_matrix())


def add_cylinder(center, r, depth, mat, n=10, axis='Z', r_top=None, smooth=True):
    rt = r if r_top is None else r_top
    rot = Matrix.Identity(3) if axis == 'Z' else Matrix.Rotation(math.pi * 0.5, 3, 'X' if axis == 'Y' else 'Y')
    c = Vector(center)
    verts = []
    for z, rad in ((-depth * 0.5, r), (depth * 0.5, rt)):
        for i in range(n):
            ang = i * 2.0 * math.pi / n
            verts.append(tuple(rot @ Vector((rad * math.cos(ang), rad * math.sin(ang), z)) + c))
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    faces += [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    add_mesh(verts, faces, mat, smooth=smooth)


def add_bush(center, rad=0.34, seed=1):
    rng = random.Random(seed)
    cx, cy, cz = center
    mats = [fol_a, fol_b, fol_c]
    segs = 7
    for k in range(6):
        ox = rng.uniform(-rad * 0.45, rad * 0.45)
        oy = rng.uniform(-rad * 0.45, rad * 0.45)
        oz = rng.uniform(-rad * 0.20, rad * 0.48)
        rr0 = rng.uniform(0.55, 0.85) * rad
        iv = []
        for z_o, rr in ((-rr0, 0.0), (-rr0 * 0.45, rr0 * 0.9), (rr0 * 0.45, rr0 * 0.9), (rr0, 0.0)):
            if rr == 0.0:
                iv.append((cx + ox, cy + oy, cz + oz + z_o))
            else:
                for s in range(segs):
                    ang = s * 2 * math.pi / segs + k * 0.5
                    j = rng.uniform(0.85, 1.15)
                    iv.append((cx + ox + rr * j * math.cos(ang), cy + oy + rr * j * math.sin(ang), cz + oz + z_o))
        ifaces = [(0, 1 + (s + 1) % segs, 1 + s) for s in range(segs)]
        ifaces += [(1 + s, 1 + (s + 1) % segs, 1 + segs + (s + 1) % segs, 1 + segs + s) for s in range(segs)]
        top_i = 1 + 2 * segs
        ifaces += [(top_i, 1 + segs + s, 1 + segs + (s + 1) % segs) for s in range(segs)]
        add_mesh(iv, ifaces, mats[k % 3], smooth=True)


# ══════════════════════════════════════════════════════════════════════════════
# 1. TOITURE 4 PANS EN TUILES CANAL 3D TERRE CUITE + ARÊTIERS + FAÎTIÈRES
# ══════════════════════════════════════════════════════════════════════════════
# Géométrie exacte du toit d'origine :
#   égout z = 4.22, x in [-8.01, +8.01], y in [-7.52, +7.51]
#   faîtage z = 8.22, x in [-0.50, +0.50], y = 0.0
HX, HY = 8.01, 7.515
RIDGE_X = 0.50
Z_EAVE, Z_RIDGE = 4.22, 8.22
RISE = Z_RIDGE - Z_EAVE
TILE_PITCH = 0.30
ROW_PITCH = 0.42
SEGS = 5

# Pans Sud (-Y) et Nord (+Y) : trapèzes de y = ±HY -> 0, largeur x se rétrécissant vers ±RIDGE_X
for sy in (-1, 1):
    y_edge = sy * HY
    rows = max(4, math.ceil(HY / ROW_PITCH))
    for j in range(rows):
        t0 = j / rows
        t1 = min(1.0, (j + 1.14) / rows)
        tm = 0.5 * (t0 + t1)
        y0 = y_edge * (1.0 - t0)
        y1 = y_edge * (1.0 - t1)
        x_lim = HX * (1.0 - tm) + RIDGE_X * tm - 0.08
        if x_lim < 0.14:
            continue
        cols = max(1, int(math.floor((2.0 * x_lim) / TILE_PITCH)))
        for i in range(cols):
            u = -x_lim + (i + 0.5) * (2.0 * x_lim) / cols
            verts = []
            for yp, tv in ((y0, t0), (y1, t1)):
                zb = Z_EAVE + RISE * tv + 0.02
                for k in range(SEGS):
                    th = k * math.pi / (SEGS - 1)
                    verts.append((u + 0.132 * math.cos(th), yp, zb + 0.072 * math.sin(th)))
            tmat = tiles[(i * 5 + j) % 3] if random.random() < 0.6 else random.choice(tiles)
            add_mesh(verts, [(k, k + 1, k + SEGS + 1, k + SEGS) for k in range(SEGS - 1)], tmat, smooth=True)

# Pans Ouest (-X) et Est (+X) : triangles de x = ±HX -> ±RIDGE_X, largeur y se rétrécissant vers 0
for sx in (-1, 1):
    x_edge = sx * HX
    x_top = sx * RIDGE_X
    run = HX - RIDGE_X
    rows = max(4, math.ceil(run / ROW_PITCH))
    for j in range(rows):
        t0 = j / rows
        t1 = min(1.0, (j + 1.14) / rows)
        tm = 0.5 * (t0 + t1)
        x0 = x_edge + (x_top - x_edge) * t0
        x1 = x_edge + (x_top - x_edge) * t1
        y_lim = HY * (1.0 - tm) - 0.08
        if y_lim < 0.14:
            continue
        cols = max(1, int(math.floor((2.0 * y_lim) / TILE_PITCH)))
        for i in range(cols):
            v_pos = -y_lim + (i + 0.5) * (2.0 * y_lim) / cols
            verts = []
            for xp, tv in ((x0, t0), (x1, t1)):
                zb = Z_EAVE + RISE * tv + 0.02
                for k in range(SEGS):
                    th = k * math.pi / (SEGS - 1)
                    verts.append((xp, v_pos + 0.132 * math.cos(th), zb + 0.072 * math.sin(th)))
            tmat = tiles[(i * 7 + j) % 3] if random.random() < 0.6 else random.choice(tiles)
            add_mesh(verts, [(k, k + 1, k + SEGS + 1, k + SEGS) for k in range(SEGS - 1)], tmat, smooth=True)

# Faîtières centrales (x = -0.55 .. +0.55, z = 8.28)
for i in range(4):
    ax = -0.52 + (i + 0.5) * (1.04 / 4.0)
    add_cylinder((ax, 0.0, Z_RIDGE + 0.075), 0.125, 0.32, ridge_mat, n=10, axis='X')

# 4 Arêtiers terre cuite le long des 4 diagonales de la croupe
for sx in (-1, 1):
    for sy in (-1, 1):
        p0 = Vector((sx * HX, sy * HY, Z_EAVE + 0.06))
        p1 = Vector((sx * RIDGE_X, 0.0, Z_RIDGE + 0.06))
        dv = p1 - p0
        n_ar = 22
        rot = dv.to_track_quat('Z', 'Y').to_matrix()
        for k in range(n_ar):
            c = p0 + dv * ((k + 0.5) / n_ar)
            # Tuile d'arêtier arrondie (prisme octogonal orienté le long de la diagonale)
            add_box(c, (0.21, 0.18, dv.length / n_ar + 0.05), ridge_mat, rot=rot)

# 2 Souches de cheminées patrimoniales maçonnées avec couronnement pierre et mitrons terre cuite
for cx_ch, cy_ch in ((-4.3, 2.2), (4.3, -2.0)):
    add_box((cx_ch, cy_ch, 6.95), (0.94, 0.72, 1.80), stone_mat)
    add_box((cx_ch, cy_ch, 7.88), (1.06, 0.84, 0.12), stone_mat)
    for dx in (-0.22, 0.22):
        add_cylinder((cx_ch + dx, cy_ch, 8.08), 0.115, 0.34, ridge_mat, n=10, r_top=0.10)

# Gouttières demi-rondes zinc périphériques + 4 descentes d'angle avec colliers
for sy in (-1, 1):
    add_cylinder((0.0, sy * (HY + 0.08), Z_EAVE - 0.04), 0.072, 2.0 * HX + 0.22, zinc_mat, n=10, axis='X')
for sx in (-1, 1):
    add_cylinder((sx * (HX + 0.08), 0.0, Z_EAVE - 0.04), 0.072, 2.0 * HY + 0.22, zinc_mat, n=10, axis='Y')
for sx in (-1, 1):
    for sy in (-1, 1):
        gx, gy = sx * (HX - 0.35), sy * (HY - 0.35)
        add_cylinder((gx, gy, 2.10), 0.052, 4.18, zinc_mat, n=10)
        for cz in (0.8, 2.0, 3.2):
            add_cylinder((gx, gy, cz), 0.068, 0.045, iron_mat, n=10)

# Corniche bois/pierre discrète sous l'égout des 4 façades
for sy in (-1, 1):
    add_box((0.0, sy * (HY - 0.15), Z_EAVE - 0.14), (2.0 * HX - 0.1, 0.22, 0.18), eave_wood)
for sx in (-1, 1):
    add_box((sx * (HX - 0.15), 0.0, Z_EAVE - 0.14), (0.22, 2.0 * HY - 0.1, 0.18), eave_wood)

# ══════════════════════════════════════════════════════════════════════════════
# 2. INTÉRIEUR GALERIE MUSÉALE VISIBLE À TRAVERS LES VITRAGES
# ══════════════════════════════════════════════════════════════════════════════
add_box((0.0, 0.0, 0.48), (13.8, 12.8, 0.08), gallery_floor)
# Cloisons intérieures lumineuses en retrait des vitres
add_box((0.0, 0.0, 2.15), (10.6, 0.22, 3.30), gallery_wall)
add_box((0.0, 0.0, 2.15), (0.22, 9.6, 3.30), gallery_wall)
# Vitrine centrale avec silhouette de pirogue gallo-romaine + spots chauds de galerie
add_box((0.0, -4.2, 0.96), (4.2, 1.05, 0.88), stone_mat)
add_cylinder((0.0, -4.2, 1.56), 0.22, 3.6, pirogue_wood, n=10, axis='X', r_top=0.18)
for lx in (-4.4, -1.6, 1.6, 4.4):
    for ly in (-5.4, 5.4):
        add_cylinder((lx, ly, 3.65), 0.14, 0.08, lamp_mat, n=10)

# ══════════════════════════════════════════════════════════════════════════════
# 3. ENTRÉE PATRIMONIALE DU MUSÉE (-Y : ENSEIGNE 3D, PERRON, LANTERNES, JARDINIÈRES)
# ══════════════════════════════════════════════════════════════════════════════
# Enseigne patrimoniale bleu ardoise / lettres crème dorées au-dessus de l'entrée -Y
add_box((0.0, -7.22, 3.66), (4.85, 0.14, 0.56), sign_bg_mat)
add_box((0.0, -7.295, 3.91), (4.88, 0.03, 0.035), bronze_mat)
add_box((0.0, -7.295, 3.41), (4.88, 0.03, 0.035), bronze_mat)

curve = bpy.data.curves.new('MUSEE_DU_LAC', 'FONT')
curve.body = 'MUSÉE DU LAC'
curve.align_x = 'CENTER'
curve.align_y = 'CENTER'
curve.size = 0.36
curve.extrude = 0.012
curve.bevel_depth = 0.002
curve.resolution_u = 3
txt_ob = bpy.data.objects.new('MUSEE_DU_LAC', curve)
bpy.context.scene.collection.objects.link(txt_ob)
txt_ob.location = (0.0, -7.31, 3.66)
txt_ob.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
txt_ob.data.materials.append(materials[sign_txt_mat])
bpy.context.view_layer.update()
if txt_ob.dimensions.x > 0:
    txt_ob.scale.x = 3.95 / txt_ob.dimensions.x

# Perron pierre devant la porte d'entrée + 2 garde-corps fer forgé
add_box((0.0, -7.42, 0.14), (2.55, 0.72, 0.28), stone_mat)
add_box((0.0, -7.82, 0.07), (2.75, 0.36, 0.14), stone_mat)
for sx in (-1, 1):
    rx = sx * 1.18
    add_cylinder((rx, -7.24, 0.72), 0.024, 0.88, iron_mat, n=8)
    add_cylinder((rx, -7.86, 0.56), 0.024, 0.88, iron_mat, n=8)
    add_beam((rx, -7.24, 1.15), (rx, -7.86, 0.99), 0.038, 0.032, iron_mat)
    # Lanterne murale fer forgé + ampoule chaude
    lx = sx * 1.48
    add_beam((lx, -7.12, 2.75), (lx, -7.34, 2.75), 0.028, 0.028, iron_mat)
    add_cylinder((lx, -7.34, 2.60), 0.10, 0.22, lamp_mat, n=6, r_top=0.13)
    add_cylinder((lx, -7.34, 2.74), 0.14, 0.06, iron_mat, n=6, r_top=0.03)
    # Jardinière terre cuite + buis taillé de part et d'autre du perron
    px = sx * 1.95
    add_cylinder((px, -7.52, 0.28), 0.26, 0.56, pot_terracotta, n=12, r_top=0.33)
    add_bush((px, -7.52, 0.76), rad=0.36, seed=70 + sx)

# Créer les meshes propres des ajouts + UVs métriques
for mat_name, data in parts.items():
    me = bpy.data.meshes.new(mat_name)
    me.from_pydata(data['v'], [], data['f'])
    me.validate(verbose=False)
    me.update()
    ob = bpy.data.objects.new(mat_name, me)
    bpy.context.scene.collection.objects.link(ob)
    me.materials.append(materials[mat_name])
    if any(data['s']):
        for poly, sm in zip(me.polygons, data['s']):
            poly.use_smooth = sm
    uv_l = me.uv_layers.new(name='UVMap')
    sc = 0.75 if 'tuile' in mat_name or 'faitiere' in mat_name else 0.45
    for poly in me.polygons:
        nrm = poly.normal
        ax = max(range(3), key=lambda a: abs(nrm[a]))
        sgn = 1.0 if nrm[ax] >= 0 else -1.0
        for li in poly.loop_indices:
            p = me.vertices[me.loops[li].vertex_index].co
            u, v = (p.y * sgn, p.z) if ax == 0 else ((-p.x * sgn, p.z) if ax == 1 else (p.x * sgn, p.y))
            uv_l.data[li].uv = (u * sc, v * sc)

# Convertir le texte 3D en mesh
bpy.ops.object.select_all(action='DESELECT')
txt_ob.select_set(True)
bpy.context.view_layer.objects.active = txt_ob
bpy.ops.object.convert(target='MESH')
if not txt_ob.data.uv_layers:
    ul = txt_ob.data.uv_layers.new(name='UVMap')
    for poly in txt_ob.data.polygons:
        for li in poly.loop_indices:
            p = txt_ob.data.vertices[txt_ob.data.loops[li].vertex_index].co
            ul.data[li].uv = (p.x * 0.5 + 0.5, p.y * 0.5 + 0.5)

# Export LOD0 HQ (Draco + WebP)
bpy.ops.object.select_all(action='SELECT')
bpy.ops.export_scene.gltf(
    filepath=str(MODEL_PATH),
    use_selection=True,
    export_format='GLB',
    export_yup=True,
    export_apply=True,
    export_texcoords=True,
    export_normals=True,
    export_materials='EXPORT',
    export_image_format='WEBP',
    export_image_quality=80,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
)

# Export LOD1 (décimation douce des tuiles uniquement)
for ob in bpy.context.scene.objects:
    if ob.type == 'MESH' and ob.name.startswith(('musee_tuile_', 'musee_buis_')):
        mod = ob.modifiers.new('LOD1', 'DECIMATE')
        mod.ratio = 0.42

bpy.ops.export_scene.gltf(
    filepath=str(LOD1_PATH),
    use_selection=True,
    export_format='GLB',
    export_yup=True,
    export_apply=True,
    export_texcoords=True,
    export_normals=True,
    export_materials='EXPORT',
    export_image_format='WEBP',
    export_image_quality=74,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
)

tris = sum(sum(max(0, len(p.vertices) - 2) for p in o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
print(f'MUSEE_HQ_DONE tris={tris} lod0={MODEL_PATH.stat().st_size/1024:.1f}KB lod1={LOD1_PATH.stat().st_size/1024:.1f}KB')
