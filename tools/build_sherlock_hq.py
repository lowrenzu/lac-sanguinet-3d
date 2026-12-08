"""Le Sherlock — Brasserie / Tabac / Snack / Laverie (167 Avenue des Grands Lacs, Sanguinet).
Générateur Blender 5.x HQ avec textures PBR procédurales (Albedo + Normal + Roughness),
tuiles canal terre cuite des Landes, vitrages semi-transparents sur intérieurs aménagés,
enseignes dégagées + carotte de tabac 3D, terrasse bistro avec parasols & jardinières,
et façades complètes à 360° à l'emprise exacte du modèle d'origine.

Usage :
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python tools/build_sherlock_hq.py
"""
import math
import pathlib
import random
import bpy
import numpy as np
from mathutils import Vector, Matrix

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_GLB = ROOT / 'public_v2' / 'models' / 'le_sherlock.glb'
OUT_LOD1 = ROOT / 'public_v2' / 'models' / 'le_sherlock_lod1.glb'
OUT_DIR = ROOT / 'public_v2' / 'models' / 'sherlock'
OUT_DIR.mkdir(parents=True, exist_ok=True)

random.seed(2026)

# Réinitialisation propre de la scène
bpy.ops.wm.read_factory_settings(use_empty=True)
asset_col = bpy.data.collections.new('LE_SHERLOCK_HQ')
bpy.context.scene.collection.children.link(asset_col)

parts = {}
materials = {}


def hex_to_srgb(h):
    return np.array([int(h[i:i + 2], 16) / 255.0 for i in (1, 3, 5)], dtype=np.float32)


def srgb_to_linear_tuple(h):
    c = hex_to_srgb(h)
    return tuple(float(x / 12.92 if x < 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c)


def make_packed_image(name, rgba_array, is_data=False):
    h, w, _ = rgba_array.shape
    img = bpy.data.images.new(name, width=w, height=h, alpha=True, float_buffer=False)
    if is_data:
        img.colorspace_settings.name = 'Non-Color'
    else:
        img.colorspace_settings.name = 'sRGB'
    # Blender stocke les pixels ligne par ligne du bas vers le haut
    img.pixels.foreach_set(np.clip(rgba_array, 0.0, 1.0).astype(np.float32).ravel())
    img.pack()
    return img


def height_to_normal_rgba(height_map, strength=2.2):
    # Gradient périodique (tuilable) -> carte normale tangente OpenGL (+Y haut)
    gx = (np.roll(height_map, -1, axis=1) - np.roll(height_map, 1, axis=1)) * 0.5 * strength
    gy = (np.roll(height_map, -1, axis=0) - np.roll(height_map, 1, axis=0)) * 0.5 * strength
    nz = np.ones_like(gx)
    inv = 1.0 / np.sqrt(gx * gx + gy * gy + nz * nz + 1e-8)
    nx = (-gx * inv) * 0.5 + 0.5
    ny = (-gy * inv) * 0.5 + 0.5
    nz = (nz * inv) * 0.5 + 0.5
    out = np.ones((*height_map.shape, 4), dtype=np.float32)
    out[:, :, 0] = nx
    out[:, :, 1] = ny
    out[:, :, 2] = nz
    return out


def tileable_fbm(n, seed, octaves=(4, 10, 24, 56)):
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:n, 0:n]
    u = xx / n * 2.0 * math.pi
    v = yy / n * 2.0 * math.pi
    acc = np.zeros((n, n), dtype=np.float32)
    amp = 0.55
    for freq in octaves:
        # Combinaison de 4 ondes harmoniques périodiques aléatoires par octave
        layer = np.zeros((n, n), dtype=np.float32)
        for _ in range(4):
            kx = int(rng.integers(1, max(2, freq)))
            ky = int(rng.integers(1, max(2, freq)))
            ph = float(rng.uniform(0, 2 * math.pi))
            sx = 1 if rng.random() > 0.5 else -1
            layer += np.sin(kx * u + sx * ky * v + ph)
        acc += (layer / 4.0) * amp
        amp *= 0.52
    # Normalise dans [0, 1]
    acc -= acc.min()
    acc /= max(1e-6, acc.max())
    return acc


def build_pbr_material(name, base_hex, rough=0.82, metal=0.0, tex_kind=None,
                       emission_hex=None, emission_strength=0.0, alpha=1.0,
                       normal_strength=0.65, seed=1):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*srgb_to_linear_tuple(base_hex), 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal

    if emission_hex and emission_strength > 0:
        bsdf.inputs['Emission Color'].default_value = (*srgb_to_linear_tuple(emission_hex), 1.0)
        bsdf.inputs['Emission Strength'].default_value = emission_strength

    if alpha < 0.999:
        bsdf.inputs['Alpha'].default_value = alpha
        if hasattr(m, 'blend_method'):
            m.blend_method = 'BLEND'
        m.use_backface_culling = False

    if tex_kind:
        n = 512
        rng = np.random.default_rng(seed)
        base = hex_to_srgb(base_hex)
        fbm = tileable_fbm(n, seed)
        fine = rng.normal(0.0, 0.018, (n, n)).astype(np.float32)
        rgba = np.ones((n, n, 4), dtype=np.float32)
        hmap = fbm.copy()
        rmap = np.full((n, n), rough, dtype=np.float32)

        if tex_kind == 'plaster':
            # Enduit crépi landais taloché chaleureux
            yy = np.linspace(0.0, 1.0, n, dtype=np.float32)[:, None]
            trowel = 0.65 * fbm + 0.35 * np.clip(0.5 + fine * 6.0, 0.0, 1.0)
            tint = (trowel - 0.5) * 0.085 - (1.0 - yy) * 0.03
            rgba[:, :, :3] = base[None, None, :] + tint[:, :, None]
            hmap = trowel
            rmap = np.clip(rough + (0.5 - trowel) * 0.14, 0.55, 0.96)

        elif tex_kind == 'terracotta':
            # Terre cuite landaise chaleureuse avec veines d'argile et légères patines
            yy, xx = np.mgrid[0:n, 0:n]
            striations = 0.5 + 0.5 * np.sin((xx / n) * 2.0 * math.pi * 10.0 + fbm * 4.0)
            clay = 0.72 * fbm + 0.28 * striations
            moss = np.clip((fbm - 0.74) * 3.2, 0.0, 1.0)
            col = base[None, None, :] + (clay - 0.5)[:, :, None] * np.array([0.16, 0.09, 0.06], dtype=np.float32)
            # Patine légèrement plus sombre/ocreuse dans les creux
            col = col * (1.0 - 0.20 * moss[:, :, None]) + np.array([0.36, 0.30, 0.20], dtype=np.float32) * (0.20 * moss[:, :, None])
            rgba[:, :, :3] = col + fine[:, :, None] * 0.7
            hmap = clay * 0.8 + np.clip(0.5 + fine * 5.0, 0.0, 1.0) * 0.2
            rmap = np.clip(rough + (clay - 0.5) * 0.16, 0.65, 0.96)

        elif tex_kind == 'wood':
            # Veines de bois (bordeaux peint ou pin/teck terrasse)
            yy, xx = np.mgrid[0:n, 0:n]
            grain = 0.5 + 0.5 * np.sin((yy / n) * 2.0 * math.pi * 22.0 + fbm * 6.5)
            planks = ((yy % (n // 8)) < 3).astype(np.float32)
            plank_id = (yy // (n // 8)) % 8
            plank_var = ((plank_id * 37 % 11) / 11.0 - 0.5) * 0.09
            col = base[None, None, :] + (grain - 0.5)[:, :, None] * 0.08 + plank_var[:, :, None]
            col *= (1.0 - 0.42 * planks[:, :, None])
            rgba[:, :, :3] = col + fine[:, :, None] * 0.5
            hmap = grain * 0.55 * (1.0 - planks)
            rmap = np.clip(rough + (0.5 - grain) * 0.15 + planks * 0.2, 0.35, 0.95)

        elif tex_kind == 'wood_painted':
            # Bois bordeaux peint satiné (colombages, bandeaux, corniches)
            yy, xx = np.mgrid[0:n, 0:n]
            grain = 0.5 + 0.5 * np.sin((xx / n) * 2.0 * math.pi * 18.0 + fbm * 5.0)
            col = base[None, None, :] + (grain - 0.5)[:, :, None] * 0.045 + (fbm - 0.5)[:, :, None] * 0.035
            rgba[:, :, :3] = col + fine[:, :, None] * 0.4
            hmap = grain * 0.45 + fbm * 0.55
            rmap = np.clip(rough + (0.5 - grain) * 0.12, 0.38, 0.85)

        elif tex_kind == 'brick':
            # Maçonnerie brique landaise réaliste avec joints de mortier en creux
            rows, cols = 12, 6
            yy, xx = np.mgrid[0:n, 0:n]
            row_h = n / rows
            col_w = n / cols
            r_idx = (yy / row_h).astype(np.int32)
            x_off = (xx + (r_idx % 2) * (col_w * 0.5)) % n
            c_idx = (x_off / col_w).astype(np.int32)
            ry = (yy % row_h) / row_h
            rx = (x_off % col_w) / col_w
            mortar_mask = ((ry < 0.10) | (ry > 0.94) | (rx < 0.045) | (rx > 0.965)).astype(np.float32)

            brick_hash = ((r_idx * 73 + c_idx * 151) % 29) / 29.0
            b_col = np.zeros((n, n, 3), dtype=np.float32)
            b_col[:, :, 0] = 0.58 + brick_hash * 0.18 + (fbm - 0.5) * 0.09
            b_col[:, :, 1] = 0.28 + brick_hash * 0.12 + (fbm - 0.5) * 0.06
            b_col[:, :, 2] = 0.17 + brick_hash * 0.07 + (fbm - 0.5) * 0.04
            m_col = np.array([0.66, 0.64, 0.58], dtype=np.float32) + (fbm - 0.5)[:, :, None] * 0.06
            rgba[:, :, :3] = b_col * (1.0 - mortar_mask[:, :, None]) + m_col * mortar_mask[:, :, None] + fine[:, :, None]
            hmap = (1.0 - mortar_mask) * (0.65 + 0.35 * fbm) + mortar_mask * 0.18
            rmap = np.clip(0.84 + mortar_mask * 0.10 + (0.5 - fbm) * 0.08, 0.72, 0.97)

        elif tex_kind == 'blocks':
            # Parpaings / enduit ciment usé (moitié arrière du pignon gauche)
            rows, cols = 10, 5
            yy, xx = np.mgrid[0:n, 0:n]
            row_h, col_w = n / rows, n / cols
            r_idx = (yy / row_h).astype(np.int32)
            x_off = (xx + (r_idx % 2) * (col_w * 0.5)) % n
            c_idx = (x_off / col_w).astype(np.int32)
            ry = (yy % row_h) / row_h
            rx = (x_off % col_w) / col_w
            joint = ((ry < 0.06) | (rx < 0.03)).astype(np.float32)
            bvar = (((r_idx * 31 + c_idx * 59) % 13) / 13.0 - 0.5) * 0.055
            col = base[None, None, :] + bvar[:, :, None] + (fbm - 0.5)[:, :, None] * 0.07
            col = col * (1.0 - 0.18 * joint[:, :, None])
            rgba[:, :, :3] = col + fine[:, :, None]
            hmap = (1.0 - joint) * (0.6 + 0.4 * fbm) + joint * 0.22
            rmap = np.clip(0.88 + (0.5 - fbm) * 0.08, 0.78, 0.97)

        elif tex_kind == 'pavers':
            # Pavés trottoir pierre calcaire / béton brossé à joints fins
            rows, cols = 12, 8
            yy, xx = np.mgrid[0:n, 0:n]
            row_h, col_w = n / rows, n / cols
            r_idx = (yy / row_h).astype(np.int32)
            x_off = (xx + (r_idx % 2) * (col_w * 0.5)) % n
            c_idx = (x_off / col_w).astype(np.int32)
            ry = (yy % row_h) / row_h
            rx = (x_off % col_w) / col_w
            joint = ((ry < 0.055) | (rx < 0.04)).astype(np.float32)
            pvar = (((r_idx * 47 + c_idx * 89) % 17) / 17.0 - 0.5) * 0.07
            col = base[None, None, :] + pvar[:, :, None] + (fbm - 0.5)[:, :, None] * 0.065
            col = col * (1.0 - 0.30 * joint[:, :, None])
            rgba[:, :, :3] = col + fine[:, :, None]
            hmap = (1.0 - joint) * (0.72 + 0.28 * fbm) + joint * 0.15
            rmap = np.clip(0.82 + joint * 0.12 + (0.5 - fbm) * 0.1, 0.68, 0.96)

        elif tex_kind == 'checker_floor':
            # Carrelage bistro damier crème / ardoise doux (intérieur visible)
            tiles_n = 8
            yy, xx = np.mgrid[0:n, 0:n]
            step = n // tiles_n
            alt = (((xx // step) + (yy // step)) % 2).astype(np.float32)
            joint = (((xx % step) < 2) | ((yy % step) < 2)).astype(np.float32)
            c1 = np.array([0.82, 0.78, 0.70], dtype=np.float32)
            c2 = np.array([0.28, 0.31, 0.30], dtype=np.float32)
            col = c1[None, None, :] * (1.0 - alt[:, :, None]) + c2[None, None, :] * alt[:, :, None]
            col += (fbm - 0.5)[:, :, None] * 0.04
            col *= (1.0 - 0.25 * joint[:, :, None])
            rgba[:, :, :3] = col
            hmap = (1.0 - joint) * 0.8 + joint * 0.2
            rmap = np.clip(0.42 + joint * 0.38, 0.32, 0.88)

        # Albedo
        alb_img = make_packed_image(f'{name}_albedo', rgba, is_data=False)
        tex_alb = nt.nodes.new('ShaderNodeTexImage')
        tex_alb.image = alb_img
        nt.links.new(tex_alb.outputs['Color'], bsdf.inputs['Base Color'])

        # Normal map
        nrm_rgba = height_to_normal_rgba(hmap, strength=2.4)
        nrm_img = make_packed_image(f'{name}_normal', nrm_rgba, is_data=True)
        tex_nrm = nt.nodes.new('ShaderNodeTexImage')
        tex_nrm.image = nrm_img
        nmap = nt.nodes.new('ShaderNodeNormalMap')
        nmap.inputs['Strength'].default_value = normal_strength
        nt.links.new(tex_nrm.outputs['Color'], nmap.inputs['Color'])
        nt.links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])

        # Roughness map (dans canal G pour compatibilité glTF ORM)
        orm = np.ones((n, n, 4), dtype=np.float32)
        orm[:, :, 0] = 1.0
        orm[:, :, 1] = rmap
        orm[:, :, 2] = metal
        orm_img = make_packed_image(f'{name}_rough', orm, is_data=True)
        tex_orm = nt.nodes.new('ShaderNodeTexImage')
        tex_orm.image = orm_img
        sep = nt.nodes.new('ShaderNodeSeparateColor')
        nt.links.new(tex_orm.outputs['Color'], sep.inputs['Color'])
        nt.links.new(sep.outputs['Green'], bsdf.inputs['Roughness'])

    materials[name] = m
    return name


# ── Palette PBR HQ (noms compatibles avec src/leSherlockBuilding.js) ──────────
plaster = build_pbr_material('enduit_ivoire', '#e7dfd0', rough=0.86, tex_kind='plaster', normal_strength=0.45, seed=11)
red_wood = build_pbr_material('bois_bordeaux', '#6f2627', rough=0.56, tex_kind='wood_painted', normal_strength=0.35, seed=12)
pavers_mat = build_pbr_material('paves_trottoir', '#b6b0a2', rough=0.84, tex_kind='pavers', normal_strength=0.55, seed=13)
stone = build_pbr_material('beton_use', '#c2baa8', rough=0.86, tex_kind='plaster', normal_strength=0.38, seed=14)
brick_mat = build_pbr_material('brique_pignon', '#a75234', rough=0.88, tex_kind='brick', normal_strength=0.72, seed=15)
blocks_mat = build_pbr_material('parpaing_pignon', '#9ea19b', rough=0.90, tex_kind='blocks', normal_strength=0.55, seed=16)
terrace_wood = build_pbr_material('lattes_bois_patine', '#a67b4d', rough=0.68, tex_kind='wood', normal_strength=0.50, seed=17)
deck_wood = build_pbr_material('plancher_teck', '#8b613b', rough=0.64, tex_kind='wood', normal_strength=0.45, seed=18)
floor_tile = build_pbr_material('carrelage_bistro', '#c8c0b0', rough=0.45, tex_kind='checker_floor', normal_strength=0.30, seed=19)

# 3 nuances chaudes de tuiles canal terre cuite des Landes (harmonisées avec Sanguinet)
tiles = [
    build_pbr_material('tuile_canal_a', '#ac5836', rough=0.82, tex_kind='terracotta', normal_strength=0.62, seed=21),
    build_pbr_material('tuile_canal_b', '#984a2c', rough=0.85, tex_kind='terracotta', normal_strength=0.60, seed=22),
    build_pbr_material('tuile_canal_c', '#bc6b43', rough=0.80, tex_kind='terracotta', normal_strength=0.58, seed=23),
]
ridge_tile = build_pbr_material('tuile_faitiere', '#b4623d', rough=0.82, tex_kind='terracotta', normal_strength=0.55, seed=24)

aluminum = build_pbr_material('menuiserie_aluminium', '#cfd4cf', rough=0.32, metal=0.62)
zinc = build_pbr_material('zinc_gouttiere', '#9aa2a6', rough=0.38, metal=0.72)
steel = build_pbr_material('mobilier_metal', '#232a2d', rough=0.42, metal=0.72)
brass = build_pbr_material('laiton_bistro', '#c9a255', rough=0.30, metal=0.82)
chrome = build_pbr_material('inox_laverie', '#d8dde0', rough=0.22, metal=0.88)

# Vitrage semi-transparent réaliste (alpha BLEND, zéro transmission 2-passes)
glass = build_pbr_material('vitrage_sombre', '#1a3038', rough=0.07, metal=0.22, alpha=0.34)
glass_rail = build_pbr_material('vitrage_garde_corps', '#28454f', rough=0.08, metal=0.18, alpha=0.28)

black_sign = build_pbr_material('enseigne_fond_noir', '#131a1c', rough=0.42)
slate_board = build_pbr_material('ardoise_menu', '#1b2226', rough=0.78)
cream_trim = build_pbr_material('lettres_blanches', '#f2efe4', rough=0.44, emission_hex='#fff6e0', emission_strength=0.18)
neon_red = build_pbr_material('lettres_rouges', '#ff5449', rough=0.34, emission_hex='#ff4b3f', emission_strength=0.75)
neon_green = build_pbr_material('lettres_vertes', '#46c78c', rough=0.36, emission_hex='#3dd48f', emission_strength=0.55)
neon_blue = build_pbr_material('lettres_bleues', '#57a8f2', rough=0.34, emission_hex='#4ca5f5', emission_strength=0.68)
gold_accent = build_pbr_material('enseigne_tabac_dos', '#e0a938', rough=0.34, metal=0.35, emission_hex='#f0b840', emission_strength=0.22)
carotte_red = build_pbr_material('carotte_tabac_rouge', '#c82622', rough=0.32, emission_hex='#d92924', emission_strength=0.45)

interior_wall = build_pbr_material('interieur_ombre', '#5a4e40', rough=0.88)
warm_lamp = build_pbr_material('luminaire_chaud', '#ffe4b0', rough=0.25, emission_hex='#ffd28a', emission_strength=1.45)
oven_glow = build_pbr_material('four_pizza_lueur', '#ff8c3a', rough=0.30, emission_hex='#ff7b24', emission_strength=1.8)
wood_bar = build_pbr_material('comptoir_chene', '#7c5334', rough=0.52, tex_kind='wood', normal_strength=0.35, seed=29)
marble_top = build_pbr_material('table_marbre', '#e9e4d9', rough=0.30)
parasol_cream = build_pbr_material('parasol_toile', '#ece4d2', rough=0.82)
materials[parasol_cream].use_backface_culling = False
materials[red_wood].use_backface_culling = False
planter_pot = build_pbr_material('jardiniere_anthracite', '#2b3136', rough=0.68)
foliage_a = build_pbr_material('haie_buis_a', '#3c6838', rough=0.78)
foliage_b = build_pbr_material('haie_buis_b', '#4d7d43', rough=0.76)
foliage_c = build_pbr_material('haie_buis_c', '#2f542d', rough=0.80)
paper = build_pbr_material('affiches_claires', '#ebe1cb', rough=0.85)
poster_red = build_pbr_material('affiches_rouges', '#a8332c', rough=0.72)
poster_blue = build_pbr_material('affiches_bleues', '#2c5a8a', rough=0.72)
cabinet_grey = build_pbr_material('coffret_metal', '#9ea5a0', rough=0.65, metal=0.15)
bottle_green = build_pbr_material('bouteille_verte', '#2e6b3f', rough=0.18, metal=0.1)
bottle_amber = build_pbr_material('bouteille_ambre', '#9c5a1e', rough=0.18, metal=0.1)


# ── Helpers géométriques propres ──────────────────────────────────────────────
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


def add_beam(a, b, width, depth, mat):
    a, b = Vector(a), Vector(b)
    d = b - a
    if d.length < 1e-5:
        return
    add_box((a + b) * 0.5, (width, depth, d.length), mat, d.to_track_quat('Z', 'Y').to_matrix())


def add_cylinder(center, r, depth, mat, n=12, axis='Z', r_top=None, smooth=True):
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


def add_poly_extrude_y(pts_xz, y_front, y_back, mat):
    """Extrude un polygone convexe/simple dans le plan XZ le long de Y."""
    n = len(pts_xz)
    verts = [(x, y_front, z) for x, z in pts_xz] + [(x, y_back, z) for x, z in pts_xz]
    faces = [tuple(range(n)), tuple(reversed(range(n, 2 * n)))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, j + n, i + n))
    add_mesh(verts, faces, mat)


def add_poly_extrude_x(pts_yz, x_left, x_right, mat):
    n = len(pts_yz)
    verts = [(x_left, y, z) for y, z in pts_yz] + [(x_right, y, z) for y, z in pts_yz]
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, j + n, i + n))
    add_mesh(verts, faces, mat)


def add_bush_cluster(center, rx, ry, rz, seed_offset=0):
    """Buisson de buis/laurier dense en grappes polyédriques multi-tons."""
    rng = random.Random(400 + seed_offset)
    cx, cy, cz = center
    fol_mats = [foliage_a, foliage_b, foliage_c]
    # 7 sphères facettées légèrement irrégulières pour une silhouette organique
    for k in range(7):
        ox = rng.uniform(-rx * 0.55, rx * 0.55)
        oy = rng.uniform(-ry * 0.45, ry * 0.45)
        oz = rng.uniform(-rz * 0.25, rz * 0.45)
        rad = rng.uniform(0.14, 0.23) * (rx / 0.35)
        mat = fol_mats[k % 3]
        # Octaèdre subdivisé (16 faces) léger et organique
        ic_v = []
        rings = [(-rad, 0.0), (-rad * 0.45, rad * 0.88), (rad * 0.45, rad * 0.88), (rad, 0.0)]
        segs = 7
        for z_off, rr in rings:
            if rr == 0.0:
                ic_v.append((cx + ox, cy + oy, cz + oz + z_off))
            else:
                for s in range(segs):
                    ang = s * 2 * math.pi / segs + k * 0.4
                    jit = rng.uniform(0.84, 1.16)
                    ic_v.append((cx + ox + rr * jit * math.cos(ang),
                                 cy + oy + rr * jit * math.sin(ang),
                                 cz + oz + z_off))
        ic_f = []
        # Calotte bas (idx 0 -> ring 1..segs)
        for s in range(segs):
            ic_f.append((0, 1 + (s + 1) % segs, 1 + s))
        # Ceinture
        for s in range(segs):
            a = 1 + s
            b = 1 + (s + 1) % segs
            c = 1 + segs + (s + 1) % segs
            d = 1 + segs + s
            ic_f.append((a, b, c, d))
        # Calotte haut
        top_i = 1 + 2 * segs
        for s in range(segs):
            ic_f.append((top_i, 1 + segs + s, 1 + segs + (s + 1) % segs))
        add_mesh(ic_v, ic_f, mat, smooth=True)


def add_text_3d(label, x, y, z, size, mat, width=None, extrude=0.012, bevel=0.002):
    curve = bpy.data.curves.new(label, 'FONT')
    curve.body = label
    curve.align_x = 'CENTER'
    curve.align_y = 'CENTER'
    curve.size = size
    curve.extrude = extrude
    curve.bevel_depth = bevel
    curve.bevel_resolution = 1
    curve.resolution_u = 3
    ob = bpy.data.objects.new(label, curve)
    asset_col.objects.link(ob)
    ob.location = (x, y, z)
    ob.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
    ob.data.materials.append(materials[mat])
    bpy.context.view_layer.update()
    if width and ob.dimensions.x > 0:
        ob.scale.x = width / ob.dimensions.x
    return ob


def add_storefront_bay(x, w, z=1.54, h=2.40, y=-3.56, has_door=False):
    """Baie vitrée aluminium détaillée avec traverse basse, poignée et vitrage semi-transparent."""
    # Vitrage semi-transparent propre (sans fausse barre reflet opaque!)
    add_box((x, y + 0.05, z), (w - 0.06, 0.025, h - 0.06), glass)
    # Cadre aluminium périphérique
    for dx in (-w * 0.5, w * 0.5):
        add_box((x + dx, y, z), (0.065, 0.12, h + 0.08), aluminum)
    add_box((x, y, z + h * 0.5), (w + 0.08, 0.13, 0.07), aluminum)
    add_box((x, y, z - h * 0.5), (w + 0.08, 0.13, 0.075), aluminum)
    # Plinthe / soubassement alu discret en bas de baie
    add_box((x, y + 0.01, z - h * 0.5 + 0.16), (w - 0.04, 0.05, 0.24), aluminum)
    # Imposte haute élégante
    add_box((x, y + 0.01, z + h * 0.5 - 0.42), (w - 0.04, 0.055, 0.042), aluminum)
    if has_door:
        # Poignée verticale inox de porte d'entrée
        add_cylinder((x + w * 0.34, y - 0.085, z - 0.22), 0.016, 0.52, chrome, n=10)
        for dz in (-0.20, 0.20):
            add_cylinder((x + w * 0.34, y - 0.04, z - 0.22 + dz), 0.014, 0.09, chrome, n=8, axis='Y')


def add_canal_roof(x0, x1, y0, y1, z_eave, z_ridge, axis='X', clip_gable=None):
    """Toiture tuiles canal terre cuite des Landes, profil courbé lissé + voliges + faîtières.
    clip_gable : optionnel (x_min, x_max, y_front, y_back) pour éviter le dépassement dans la noue.
    """
    if axis == 'Y':
        def tr(p):
            return (p[1], p[0], p[2])
        a0, a1, b0, b1 = y0, y1, x0, x1
    else:
        def tr(p):
            return p
        a0, a1, b0, b1 = x0, x1, y0, y1

    mid = (b0 + b1) * 0.5
    rise = z_ridge - z_eave

    for side in (-1, 1):
        edge = b0 if side < 0 else b1
        run = abs(edge - mid)
        # Sous-toit épais (volige sombre + sous-face bois) pour zéro jour sous les tuiles
        p_e0 = Vector(tr((a0, edge, z_eave)))
        p_e1 = Vector(tr((a1, edge, z_eave)))
        p_r1 = Vector(tr((a1, mid, z_ridge)))
        p_r0 = Vector(tr((a0, mid, z_ridge)))
        dz_thick = Vector((0, 0, -0.09))
        add_mesh(
            [tuple(p_e0), tuple(p_e1), tuple(p_r1), tuple(p_r0),
             tuple(p_e0 + dz_thick), tuple(p_e1 + dz_thick), tuple(p_r1 + dz_thick), tuple(p_r0 + dz_thick)],
            [(0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (2, 6, 7, 3), (0, 3, 7, 4), (1, 5, 6, 2)],
            tiles[1],
        )

        # Tuiles canal courbes (5 segments en arc = courbe douce et budget poly maîtrisé)
        tile_pitch = 0.255
        row_pitch = 0.37
        count = max(2, math.ceil((a1 - a0) / tile_pitch))
        rows = max(2, math.ceil(run / row_pitch))
        segs = 5
        for i in range(count):
            u = a0 + (i + 0.5) * (a1 - a0) / count
            # Nuance cohérente par colonne avec légère variation aléatoire (aspect vrai toit landais)
            col_seed = (i * 7) % 3
            for j in range(rows):
                t0 = j / rows
                t1 = min(1.0, (j + 1.15) / rows)
                v0 = edge + (mid - edge) * t0
                v1 = edge + (mid - edge) * t1

                # Si on construit le toit secondaire (PIZZA, axis='Y'), arrêter les tuiles au niveau du plan du toit principal
                if clip_gable is not None:
                    wx, wy, wz = tr((u, (v0 + v1) * 0.5, z_eave + rise * (t0 + t1) * 0.5))
                    # Hauteur du toit principal au point wy (y in [-3.87..3.83], ridge y=0, z=4.78, eave z=3.48)
                    main_z = 4.78 - abs(wy) / 3.85 * (4.78 - 3.48)
                    if wy > -3.55 and wz < main_z - 0.04:
                        continue

                verts = []
                for v_pos, tv in ((v0, t0), (v1, t1)):
                    z_base = z_eave + rise * tv + 0.015
                    for k in range(segs):
                        theta = k * math.pi / (segs - 1)
                        verts.append(tr((u + 0.118 * math.cos(theta), v_pos, z_base + 0.068 * math.sin(theta))))
                t_mat = tiles[col_seed] if random.random() < 0.55 else random.choice(tiles)
                add_mesh(verts, [(k, k + 1, k + segs + 1, k + segs) for k in range(segs - 1)], t_mat, smooth=True)

        # Bandeau de rive / sablière bordeaux propre sous l'égout
        add_beam(tr((a0, edge, z_eave - 0.08)), tr((a1, edge, z_eave - 0.08)), 0.12, 0.17, red_wood)

    # Faîtières rondes en terre cuite le long du faîtage
    n_ridge = max(2, math.ceil((a1 - a0) / 0.36))
    for i in range(n_ridge):
        a = a0 + (i + 0.5) * (a1 - a0) / n_ridge
        c = tr((a, mid, z_ridge + 0.065))
        add_cylinder(c, 0.115, (a1 - a0) / n_ridge + 0.04, ridge_tile, n=10, axis='X' if axis == 'X' else 'Y', smooth=True)


# ══════════════════════════════════════════════════════════════════════════════
# 1. GROS-ŒUVRE, MURS, PIGNONS ÉTANCHES & TOITURES LANDAISES
# ══════════════════════════════════════════════════════════════════════════════

# Soubassement + dalle intérieure
add_box((0.0, 0.0, 0.10), (20.5, 7.2, 0.20), stone)
# Sol intérieur carrelé visible à travers les vitres
add_box((0.0, -0.3, 0.21), (20.0, 6.6, 0.03), floor_tile)

# Murs porteurs périphériques (étanches jusqu'au toit)
add_box((0.0, 3.46, 1.82), (20.4, 0.28, 3.44), plaster)      # Mur arrière (+Y)
add_box((10.10, 0.0, 1.82), (0.28, 7.16, 3.44), plaster)    # Mur pignon droit (+X)

# Pignon droit triangle complet jusqu'au faîtage (Z = 3.48 -> 4.78)
add_poly_extrude_x([(-3.58, 3.40), (3.58, 3.40), (0.0, 4.76)], 9.96, 10.24, plaster)
# Plinthe pierre sur les façades latérale et arrière
add_box((0.0, 3.60, 0.28), (20.52, 0.06, 0.44), stone)
add_box((10.24, 0.0, 0.28), (0.06, 7.22, 0.44), stone)

# Pignon gauche (-X) : moitié avant en brique apparente, moitié arrière en parpaing gris,
# parfaitement affleurant et montant sans aucun jour jusqu'au toit (Z = 4.76) !
add_poly_extrude_x([(-3.58, 0.18), (1.35, 0.18), (1.35, 4.30), (0.0, 4.76), (-3.58, 3.45)], -10.24, -9.96, brick_mat)
add_poly_extrude_x([(1.35, 0.18), (3.58, 0.18), (3.58, 3.45), (1.35, 4.30)], -10.24, -9.96, blocks_mat)
# Chaînage d'angle vertical pierre entre brique et façade avant
add_box((-10.16, -3.55, 1.82), (0.22, 0.22, 3.40), stone)

# Planches de rive bordeaux (bargeboards) fermant proprement les 2 pignons sous les tuiles
for px in (-10.42, 10.42):
    add_beam((px, -3.86, 3.40), (px, 0.0, 4.74), 0.09, 0.22, red_wood)
    add_beam((px, 3.82, 3.40), (px, 0.0, 4.74), 0.09, 0.22, red_wood)

# Toit principal + Toit du fronton central PIZZA (découpé proprement dans la noue)
add_canal_roof(-10.48, 10.48, -3.87, 3.83, 3.48, 4.78, axis='X')
add_canal_roof(-6.08, -0.32, -4.08, 0.25, 3.47, 5.38, axis='Y', clip_gable=True)

# ══════════════════════════════════════════════════════════════════════════════
# 2. FRONTON CENTRAL « PIZZA », COLOMBAGES BORDEAUX & BAIE CINTRÉE
# ══════════════════════════════════════════════════════════════════════════════
cx = -3.20
# Mur central en enduit ivoire encadrant la baie cintrée (ouvert au niveau de la baie!)
add_box((cx - 1.98, -3.68, 1.82), (1.44, 0.30, 3.32), plaster)  # Montant gauche
add_box((cx + 1.98, -3.68, 1.82), (1.44, 0.30, 3.32), plaster)  # Montant droit
add_box((cx, -3.68, 0.56), (2.70, 0.30, 0.94), plaster)         # Allège sous baie
# Fronton triangulaire plein jusqu'au faîtage (épais, zéro face ouverte)
add_poly_extrude_y([(-5.98, 3.20), (-0.42, 3.20), (cx, 5.34)], -3.84, -3.52, plaster)
# Bande haute au-dessus de l'arc
add_box((cx, -3.68, 3.40), (5.52, 0.30, 0.42), plaster)

# Planches de rive bordeaux du fronton central
add_beam((-6.04, -4.02, 3.40), (cx, -4.02, 5.34), 0.10, 0.22, red_wood)
add_beam((cx, -4.02, 5.34), (-0.36, -4.02, 3.40), 0.10, 0.22, red_wood)

# Baie cintrée PIZZA avec vitrage semi-transparent + meneaux + clef de voûte pierre
bottom, spring, radius = 1.03, 2.22, 1.24
arch_pts = [(cx - radius, bottom), (cx + radius, bottom), (cx + radius, spring)]
arch_pts += [(cx + radius * math.cos(t * math.pi / 24), spring + radius * math.sin(t * math.pi / 24)) for t in range(1, 25)]
# Vitrage cintré (plan fin, double-face gérée par le matériau)
add_mesh([(px, -3.72, pz) for px, pz in arch_pts], [tuple(range(len(arch_pts)))], glass)

# Meneaux intérieurs fins (croisillons style brasserie)
add_box((cx, -3.75, bottom + (spring - bottom) * 0.5), (0.04, 0.05, spring - bottom), aluminum)
add_box((cx, -3.75, spring), (radius * 2.0, 0.05, 0.045), aluminum)

# Voussure alu + arc bordeaux + clef de voûte pierre calcaire
for i in range(28):
    a = i * math.pi / 28
    b = (i + 1) * math.pi / 28
    # Anneau alu en volume
    add_poly_extrude_y([
        (cx + radius * math.cos(a), spring + radius * math.sin(a)),
        (cx + radius * math.cos(b), spring + radius * math.sin(b)),
        (cx + (radius + 0.09) * math.cos(b), spring + (radius + 0.09) * math.sin(b)),
        (cx + (radius + 0.09) * math.cos(a), spring + (radius + 0.09) * math.sin(a)),
    ], -3.87, -3.70, aluminum)
    # Arc bordeaux en relief
    add_poly_extrude_y([
        (cx + (radius + 0.11) * math.cos(a), spring + (radius + 0.11) * math.sin(a)),
        (cx + (radius + 0.11) * math.cos(b), spring + (radius + 0.11) * math.sin(b)),
        (cx + (radius + 0.23) * math.cos(b), spring + (radius + 0.23) * math.sin(b)),
        (cx + (radius + 0.23) * math.cos(a), spring + (radius + 0.23) * math.sin(a)),
    ], -3.91, -3.76, red_wood)

# Clef de voûte pierre sculptée au sommet de l'arche
add_box((cx, -3.88, spring + radius + 0.16), (0.24, 0.18, 0.30), stone)
for dx in (-radius - 0.05, radius + 0.05):
    add_box((cx + dx, -3.82, (bottom + spring) * 0.5), (0.10, 0.18, spring - bottom), aluminum)
# Appui de fenêtre pierre mouluré
add_box((cx, -3.92, bottom - 0.06), (2.94, 0.36, 0.13), stone)
add_box((cx, -3.94, bottom - 0.14), (2.82, 0.28, 0.06), stone)

# Colombages bordeaux soignés + poinçon + contrefiches en diagonale
add_box((cx, -3.90, 4.46), (0.16, 0.14, 1.65), red_wood)
for x in (-5.42, -4.52, -1.88, -0.98):
    top = 5.26 - abs(x - cx) * 0.72
    add_box((x, -3.90, (2.52 + top) * 0.5), (0.12, 0.14, max(0.3, top - 2.52)), red_wood)
for sx in (-1, 1):
    # Petites contrefiches obliques traditionnelles
    add_beam((cx + sx * 0.06, -3.90, 4.18), (cx + sx * 0.68, -3.90, 4.78), 0.10, 0.11, red_wood)
    add_box((cx + sx * 2.20, -3.90, 2.50), (0.94, 0.14, 0.12), red_wood)

# Bandeau enseigne PIZZA avec moulure crème & 2 petites appliques d'éclairage
add_box((cx, -3.98, 3.64), (4.96, 0.18, 0.58), red_wood)
add_box((cx, -4.07, 3.91), (5.00, 0.04, 0.045), cream_trim)
add_box((cx, -4.07, 3.37), (5.00, 0.04, 0.045), cream_trim)
add_text_3d('PIZZA', cx, -4.085, 3.64, 0.48, neon_green, width=2.35)

# Intérieur chaud pizzeria visible derrière la baie cintrée
add_box((cx, -2.05, 1.75), (4.6, 0.12, 3.1), interior_wall)
add_box((cx, -2.85, 0.92), (2.4, 0.65, 0.92), wood_bar)              # Comptoir pizza
add_cylinder((cx, -2.30, 1.55), 0.62, 0.72, brick_mat, n=12)        # Dôme four à bois brique
add_box((cx, -2.62, 1.48), (0.48, 0.08, 0.28), oven_glow)           # Bouche lumineuse du four
for lx in (cx - 0.75, cx + 0.75):
    add_cylinder((lx, -3.05, 2.85), 0.015, 0.55, steel, n=6)
    add_cylinder((lx, -3.05, 2.54), 0.14, 0.14, warm_lamp, n=12, r_top=0.06)

# ══════════════════════════════════════════════════════════════════════════════
# 3. LAVERIE AUTOMATIQUE (GAUCHE) + INTÉRIEUR DÉTAILLÉ
# ══════════════════════════════════════════════════════════════════════════════
add_storefront_bay(-8.72, 2.34, z=1.54, h=2.40, y=-3.56, has_door=False)
add_storefront_bay(-6.82, 1.32, z=1.54, h=2.40, y=-3.56, has_door=True)

# Bandeau LAVERIE avec moulure haute/basse
add_box((-8.12, -3.76, 3.10), (4.16, 0.22, 0.64), red_wood)
add_box((-8.12, -3.875, 3.40), (4.20, 0.04, 0.04), cream_trim)
add_box((-8.12, -3.875, 2.80), (4.20, 0.04, 0.04), cream_trim)
add_text_3d('LAVERIE', -8.12, -3.885, 3.10, 0.48, neon_blue, width=3.05)

# Lettrage vitrine Laverie (propre et lisible)
add_text_3d('LIBRE SERVICE', -8.72, -3.61, 2.32, 0.135, gold_accent, width=1.78, extrude=0.004, bevel=0.001)
add_text_3d('AUTOMATIQUE', -8.72, -3.61, 2.11, 0.12, cream_trim, width=1.55, extrude=0.004, bevel=0.001)
for i, label in enumerate(['LAVAGE : 6 Kg', '11 Kg · 20 Kg', 'SÉCHAGE 7J/7']):
    add_text_3d(label, -8.72, -3.61, 1.84 - i * 0.21, 0.105, cream_trim, extrude=0.003, bevel=0.001)
add_text_3d('OUVERT', -6.82, -3.61, 1.62, 0.11, neon_green, extrude=0.004, bevel=0.001)

# Intérieur laverie aménagé : 4 machines inox + sèche-linge + néons plafond
add_box((-8.12, -1.95, 1.75), (4.10, 0.12, 3.10), interior_wall)
add_box((-6.05, -2.75, 1.75), (0.12, 1.70, 3.10), interior_wall)  # Cloison séparative
for idx, mx in enumerate((-9.55, -8.72, -7.89, -7.08)):
    add_box((mx, -2.55, 0.88), (0.72, 0.68, 1.28), chrome)
    add_box((mx, -2.90, 1.38), (0.68, 0.04, 0.20), black_sign)     # Bandeau commande
    add_cylinder((mx, -2.91, 0.88), 0.26, 0.06, aluminum, n=18, axis='Y')
    add_cylinder((mx, -2.94, 0.88), 0.20, 0.03, steel, n=18, axis='Y')
    # Petit voyant LED vert
    add_box((mx + 0.22, -2.925, 1.38), (0.05, 0.02, 0.05), neon_green if idx % 2 == 0 else neon_blue)
# Table de pliage + tube LED chaud au plafond
add_box((-8.70, -3.15, 0.78), (1.35, 0.48, 0.05), wood_bar)
add_box((-8.12, -2.75, 2.86), (2.60, 0.14, 0.06), warm_lamp)

# ══════════════════════════════════════════════════════════════════════════════
# 4. BAR / TABAC / SNACK-BAR « LE SHERLOCK » (DROITE) + INTÉRIEUR BISTRO
# ══════════════════════════════════════════════════════════════════════════════
bays_right = [
    (0.12, 0.72, False),
    (1.11, 1.18, True),   # Porte d'entrée principale Tabac / Bar
    (2.47, 1.30, False),
    (3.90, 1.38, False),
    (5.45, 1.54, False),
    (7.15, 1.68, False),
    (9.08, 1.94, False),
]
for bx, bw, is_door in bays_right:
    add_storefront_bay(bx, bw, z=1.52, h=2.42, y=-3.56, has_door=is_door)

# Intérieur Bar / Tabac visible derrière les vitres
add_box((4.90, -1.45, 1.75), (10.2, 0.14, 3.10), interior_wall)
add_box((5.80, -2.55, 0.72), (6.40, 0.62, 1.04), wood_bar)       # Comptoir chêne
add_box((5.80, -2.55, 1.26), (6.52, 0.72, 0.06), zinc)           # Dessus de bar en zinc
# Étagères rétro-éclairées avec bouteilles en fond de bar
for sz in (1.42, 1.88, 2.34):
    add_box((5.80, -1.62, sz), (5.80, 0.24, 0.04), wood_bar)
    add_box((5.80, -1.54, sz + 0.06), (5.60, 0.03, 0.04), warm_lamp)
for bx in np.linspace(3.3, 8.2, 14):
    bmat = bottle_green if int(bx * 10) % 2 == 0 else bottle_amber
    add_cylinder((float(bx), -1.64, 1.58), 0.042, 0.28, bmat, n=8)
    add_cylinder((float(bx) + 0.12, -1.64, 2.04), 0.040, 0.26, bottle_amber if bmat == bottle_green else bottle_green, n=8)
# Machine espresso inox sur le comptoir + 4 tabourets de bar
add_box((4.20, -2.52, 1.50), (0.68, 0.42, 0.44), chrome)
for sx in (3.6, 4.9, 6.2, 7.5):
    add_cylinder((sx, -3.12, 0.46), 0.03, 0.72, steel, n=8)
    add_cylinder((sx, -3.12, 0.84), 0.17, 0.05, red_wood, n=12)
# Suspensions bistro chaleureuses en verre/laiton le long de la vitrine
for lx in (1.2, 3.2, 5.2, 7.2, 9.0):
    add_cylinder((lx, -2.95, 2.84), 0.012, 0.56, steel, n=6)
    add_cylinder((lx, -2.95, 2.52), 0.16, 0.14, brass, n=12, r_top=0.05)
    add_cylinder((lx, -2.95, 2.43), 0.11, 0.07, warm_lamp, n=10)

# Enseigne secondaire noire « LE SHERLOCK » avec cadre filet doré
add_box((6.63, -3.74, 2.63), (6.68, 0.14, 0.42), black_sign)
add_box((6.63, -3.815, 2.82), (6.60, 0.02, 0.022), gold_accent)
add_box((6.63, -3.815, 2.44), (6.60, 0.02, 0.022), gold_accent)
add_text_3d('LE SHERLOCK', 6.63, -3.825, 2.63, 0.28, cream_trim, width=3.55, extrude=0.010)

# Bandeau principal TABAC · CAFÉ · SNACK-BAR (TABAC décalé vers +X pour être 100 % lisible !)
add_box((4.88, -3.85, 3.20), (10.50, 0.20, 0.64), red_wood)
add_box((4.88, -3.955, 3.50), (10.54, 0.04, 0.04), cream_trim)
add_box((4.88, -3.955, 2.90), (10.54, 0.04, 0.04), cream_trim)
add_text_3d('TABAC', 1.38, -3.965, 3.20, 0.47, neon_red, width=2.25)
add_text_3d('CAFÉ', 4.35, -3.965, 3.20, 0.47, neon_green, width=2.05)
add_text_3d('SNACK-BAR', 7.82, -3.965, 3.20, 0.46, neon_red, width=4.05)

# Petites appliques col-de-cygne au-dessus des enseignes
for sx in (-8.12, -3.20, 1.38, 4.35, 7.82):
    z_l = 4.02 if abs(sx - (-3.20)) < 0.1 else 3.56
    y_l = -4.18 if abs(sx - (-3.20)) < 0.1 else -4.08
    add_beam((sx, y_l + 0.22, z_l), (sx, y_l, z_l + 0.05), 0.025, 0.025, steel)
    add_cylinder((sx, y_l, z_l - 0.02), 0.08, 0.06, steel, n=10, r_top=0.03)
    add_cylinder((sx, y_l, z_l - 0.055), 0.055, 0.02, warm_lamp, n=8)

# Corbeaux / chevrons décoratifs bordeaux sous l'avant-toit
for x in np.arange(-0.15, 10.25, 1.02):
    add_beam((float(x), -3.38, 3.24), (float(x), -3.90, 3.47), 0.11, 0.12, red_wood)

# Affiches vitrine propres et encadrées (presse / FDJ / snack)
for idx, ax in enumerate((0.12, 2.47, 3.90)):
    pmat = poster_red if idx != 1 else poster_blue
    add_box((ax, -3.60, 1.72), (0.54, 0.02, 0.76), black_sign)
    add_box((ax, -3.615, 1.72), (0.48, 0.015, 0.70), pmat)
    for zz in (1.52, 1.66, 1.80, 1.94):
        add_box((ax, -3.628, zz), (0.34, 0.01, 0.03), paper)

# ══════════════════════════════════════════════════════════════════════════════
# 5. AUTHENTIQUE « CAROTTE DE TABAC » 3D FRANÇAISE + ZINGUERIE & CHEMINÉE
# ══════════════════════════════════════════════════════════════════════════════
# Carotte positionnée sur le poteau d'angle droit du fronton, haute et dégagée des lettres TABAC
car_x, car_y, car_z = -0.35, -4.38, 4.18
# Potence fer forgé élégante
add_box((car_x, -3.96, car_z), (0.08, 0.14, 0.42), steel)
add_beam((car_x, -3.96, car_z + 0.14), (car_x, car_y, car_z + 0.14), 0.04, 0.04, steel)
add_beam((car_x, -3.96, car_z - 0.14), (car_x, car_y, car_z - 0.14), 0.04, 0.04, steel)
# Double cône facetté rouge lumineux + bague centrale dorée (silhouette iconique française)
add_cylinder((car_x, car_y, car_z + 0.24), 0.17, 0.46, carotte_red, n=8, axis='Z', r_top=0.02, smooth=False)
add_cylinder((car_x, car_y, car_z - 0.24), 0.02, 0.46, carotte_red, n=8, axis='Z', r_top=0.17, smooth=False)
add_cylinder((car_x, car_y, car_z), 0.185, 0.08, gold_accent, n=8, axis='Z', smooth=False)

# Gouttières demi-rondes zinc + descentes avec colliers de fixation
for x0, x1 in ((-10.48, -6.10), (-0.30, 10.48)):
    add_cylinder(((x0 + x1) * 0.5, -3.92, 3.45), 0.068, x1 - x0, zinc, n=10, axis='X')
add_cylinder((0.0, 3.88, 3.45), 0.068, 20.96, zinc, n=10, axis='X')  # Gouttière arrière
for gx, gy in ((-10.14, -3.65), (10.14, -3.65), (-10.14, 3.60), (10.14, 3.60)):
    add_cylinder((gx, gy, 1.80), 0.048, 3.30, zinc, n=10)
    for cz in (0.7, 1.7, 2.7):
        add_cylinder((gx, gy, cz), 0.062, 0.04, steel, n=10)

# Épi de faîtage terre cuite (gauche) + Souche de cheminée maçonnée avec 2 mitrons (droite)
add_cylinder((-7.60, 0.0, 4.96), 0.085, 0.34, ridge_tile, n=10, r_top=0.055)
add_cylinder((-7.60, 0.0, 5.24), 0.04, 0.26, ridge_tile, n=8, r_top=0.01)

add_box((8.55, 1.35, 4.48), (0.86, 0.72, 1.08), plaster)       # Souche enduite
add_box((8.55, 1.35, 5.05), (0.96, 0.82, 0.10), stone)         # Couronnement pierre
for dx in (-0.20, 0.20):
    add_cylinder((8.55 + dx, 1.35, 5.24), 0.11, 0.32, ridge_tile, n=10, r_top=0.095)

# ══════════════════════════════════════════════════════════════════════════════
# 6. TROTTOIR PAVÉ PBR, MARCHES D'ENTRÉE & TERRASSE BISTRO AMÉNAGÉE
# ══════════════════════════════════════════════════════════════════════════════
# Trottoir pavé propre (1 seul mesh PBR au lieu de 462 boîtes!) + bordure granit chanfreinée
add_box((0.0, -4.74, 0.075), (20.92, 2.08, 0.15), pavers_mat)
add_box((0.0, -5.76, 0.08), (20.96, 0.14, 0.16), stone)
# Plinthe bordeaux continue sous la façade gauche/centrale
add_box((-3.55, -3.86, 0.26), (12.90, 0.26, 0.24), red_wood)

# Escalier d'entrée pierre propre devant la porte du Tabac/Bar
for i in range(3):
    add_box((1.12, -4.52 + i * 0.26, 0.08 + i * 0.075), (2.40, 0.84 - i * 0.22, 0.16 + i * 0.15), stone)

# Ardoise chevalet « Menu du jour » près de l'entrée de la terrasse
add_beam((2.58, -4.72, 0.15), (2.58, -4.56, 1.12), 0.56, 0.04, wood_bar)
add_beam((2.58, -4.40, 0.15), (2.58, -4.56, 1.12), 0.56, 0.04, wood_bar)
add_beam((2.58, -4.70, 0.34), (2.58, -4.57, 1.04), 0.46, 0.05, slate_board)

# Terrasse surélevée en caillebotis bois teck + bordure bordeaux
add_box((6.72, -4.38, 0.25), (6.96, 1.78, 0.18), deck_wood)
add_box((6.72, -5.28, 0.21), (7.02, 0.06, 0.24), red_wood)

# Garde-corps architectural : poteaux acier anthracite, lattes pin horizontales + brise-vent vitré
segs_rail = [
    ((3.26, -5.26, 0.34), (10.18, -5.26, 0.34)),
    ((10.18, -5.26, 0.34), (10.18, -3.56, 0.34)),
]
for pa, pb in segs_rail:
    va, vb = Vector(pa), Vector(pb)
    dv = vb - va
    mid = (va + vb) * 0.5
    is_x = abs(dv.x) > abs(dv.y)
    # 4 lisses horizontales bois chaleureux en partie basse (z = 0.46 .. 0.86)
    for k in range(4):
        zz = 0.44 + k * 0.125
        add_beam((va.x, va.y, zz), (vb.x, vb.y, zz), 0.045, 0.085, terrace_wood)
    # Brise-vent vitré supérieur (z = 0.96 .. 1.32) + main courante bois
    sx = abs(dv.x) if is_x else 0.02
    sy = 0.02 if is_x else abs(dv.y)
    add_box((mid.x, mid.y, 1.12), (sx, sy, 0.34), glass_rail)
    add_beam((va.x, va.y, 1.31), (vb.x, vb.y, 1.31), 0.065, 0.055, terrace_wood)

for px, py in ((3.26, -5.26), (5.56, -5.26), (7.88, -5.26), (10.18, -5.26), (10.18, -3.56)):
    add_box((px, py, 0.84), (0.07, 0.07, 1.02), steel)

# 3 Jardinières anthracite avec arbustes buis/laurier vert frais le long de la terrasse
for jx in (4.40, 6.72, 9.04):
    add_box((jx, -5.44, 0.34), (1.32, 0.34, 0.42), planter_pot)
    add_box((jx, -5.44, 0.56), (1.36, 0.38, 0.04), steel)
    add_bush_cluster((jx - 0.34, -5.44, 0.72), 0.30, 0.22, 0.24, seed_offset=int(jx * 10))
    add_bush_cluster((jx + 0.34, -5.44, 0.72), 0.30, 0.22, 0.24, seed_offset=int(jx * 10) + 5)

# 4 tables bistro parisien/landais (plateau marbre cerclé laiton + pied fonte + chaises courbes + tasses)
for idx, tx in enumerate((4.25, 5.95, 7.65, 9.30)):
    ty = -4.38
    add_cylinder((tx, ty, 0.38), 0.24, 0.04, steel, n=12)           # Base fonte lourde
    add_cylinder((tx, ty, 0.71), 0.032, 0.68, steel, n=10)          # Pied central
    add_cylinder((tx, ty, 1.06), 0.38, 0.036, marble_top, n=18)     # Plateau marbre crème
    add_cylinder((tx, ty, 1.055), 0.39, 0.022, brass, n=18)         # Cerclage laiton
    # Petits accessoires sur la table (tasses / menu)
    add_cylinder((tx + 0.12, ty - 0.08, 1.11), 0.035, 0.07, cream_trim, n=8)
    add_box((tx - 0.14, ty + 0.06, 1.12), (0.10, 0.02, 0.14), red_wood)

    # 2 chaises bistro face à face
    for side_y in (-1, 1):
        cy = ty + side_y * 0.52
        # Assise bois
        add_cylinder((tx, cy, 0.76), 0.20, 0.035, terrace_wood, n=12)
        # 4 pieds fins évasés
        for dx in (-0.13, 0.13):
            for dy in (-0.13, 0.13):
                add_beam((tx + dx * 1.18, cy + dy * 1.18, 0.34), (tx + dx, cy + dy, 0.75), 0.022, 0.022, steel)
        # Dossier courbé orienté vers l'extérieur
        back_y = cy + side_y * 0.17
        for dx in (-0.14, 0.14):
            add_beam((tx + dx, back_y, 0.75), (tx + dx, back_y + side_y * 0.04, 1.16), 0.022, 0.022, steel)
        add_box((tx, back_y + side_y * 0.04, 1.07), (0.34, 0.03, 0.15), terrace_wood)

# 2 Parasols bistro crème élégants (hauteur calibrée sous l'enseigne LE SHERLOCK!)
for px in (5.10, 8.48):
    py = -4.50
    add_cylinder((px, py, 0.38), 0.22, 0.07, steel, n=10)           # Pied lesté
    add_cylinder((px, py, 1.38), 0.028, 2.02, terrace_wood, n=10)   # Mât bois
    # Toile octogonale crème légèrement inclinée (sommet à Z = 2.48, laisse LE SHERLOCK à 2.63 100% libre!)
    r_par = 1.18
    z_rim, z_apex = 2.16, 2.46
    segs = 8
    apex = (px, py, z_apex)
    rim = [(px + r_par * math.cos(i * 2 * math.pi / segs),
            py + r_par * math.sin(i * 2 * math.pi / segs), z_rim) for i in range(segs)]
    p_verts = [apex] + rim
    p_faces = [(0, 1 + i, 1 + (i + 1) % segs) for i in range(segs)]
    add_mesh(p_verts, p_faces, parasol_cream, smooth=False)
    # Lambrequin bordeaux raffiné tout autour du parasol (double-face via matériau)
    for i in range(segs):
        a = rim[i]
        b = rim[(i + 1) % segs]
        add_mesh([a, b, (b[0], b[1], b[2] - 0.12), (a[0], a[1], a[2] - 0.12)], [(0, 1, 2, 3)], red_wood)

# ══════════════════════════════════════════════════════════════════════════════
# 7. FAÇADES ARRIÈRE & LATÉRALES DÉTAILLÉES (MODÈLE COMPLET À 360°)
# ══════════════════════════════════════════════════════════════════════════════
# 3 fenêtres arrière avec volets battants bordeaux + appuis pierre
for wx in (-6.5, 0.2, 5.8):
    add_box((wx, 3.60, 1.95), (1.18, 0.08, 1.32), aluminum)
    add_box((wx, 3.62, 1.95), (1.04, 0.03, 1.18), glass)
    add_box((wx, 3.63, 1.95), (0.04, 0.04, 1.18), aluminum)
    add_box((wx, 3.65, 1.25), (1.32, 0.16, 0.09), stone)
    # Volets battants bordeaux ouverts de part et d'autre
    for sx in (-1, 1):
        add_box((wx + sx * 0.88, 3.63, 1.95), (0.54, 0.045, 1.32), red_wood)

# Porte de service arrière + seuil béton + applique
add_box((-2.8, 3.60, 1.22), (1.02, 0.08, 2.08), red_wood)
add_box((-2.8, 3.74, 0.10), (1.28, 0.36, 0.20), stone)
add_cylinder((-2.8, 3.68, 2.48), 0.08, 0.10, warm_lamp, n=10)

# Unité extérieure climatisation / ventilation discrète à l'arrière droit
add_box((8.4, 3.80, 0.92), (0.94, 0.38, 0.72), cabinet_grey)
add_cylinder((8.22, 4.00, 0.92), 0.24, 0.04, steel, n=14, axis='Y')

# Fenêtre haute sur le pignon droit + applique murale
add_box((10.24, 0.2, 2.15), (0.08, 1.36, 1.04), aluminum)
add_box((10.26, 0.2, 2.15), (0.03, 1.22, 0.90), glass)
add_box((10.28, 0.2, 1.60), (0.14, 1.48, 0.08), stone)

# Coffret électrique Enedis détaillé à gauche (affleurant au sol, portes rainurées)
add_box((-10.85, -3.05, 0.86), (0.76, 0.44, 1.72), cabinet_grey)
add_box((-10.85, -3.05, 1.74), (0.82, 0.50, 0.06), steel)
add_box((-10.85, -3.275, 0.86), (0.64, 0.02, 1.44), aluminum)
add_box((-10.85, -3.29, 0.86), (0.03, 0.02, 1.40), steel)
# Borne bois anti-stationnement sur le trottoir gauche
add_cylinder((-8.55, -5.42, 0.44), 0.095, 0.72, terrace_wood, n=10)
add_cylinder((-8.55, -5.42, 0.72), 0.10, 0.05, cream_trim, n=10)

# ══════════════════════════════════════════════════════════════════════════════
# 8. GÉNÉRATION DES MESHES, UVs MÉTRIQUES PROPRES & EXPORT GLB (DRACO + WEBP)
# ══════════════════════════════════════════════════════════════════════════════
for mat, data in parts.items():
    me = bpy.data.meshes.new(mat)
    me.from_pydata(data['v'], [], data['f'])
    me.validate(verbose=False)
    me.update()
    ob = bpy.data.objects.new(mat, me)
    asset_col.objects.link(ob)
    me.materials.append(materials[mat])

    # Lissage sélectif (tuiles courbes, cylindres, buissons)
    if any(data['s']):
        for poly, sm in zip(me.polygons, data['s']):
            poly.use_smooth = sm

    # Projection UV cubique métrique cohérente (sens positif garanti -> zéro îlot miroir inutile)
    uv_layer = me.uv_layers.new(name='UVMap')
    uv_scale = 0.55 if mat in (pavers_mat, brick_mat, blocks_mat) else 0.45
    if mat in (plaster,):
        uv_scale = 0.30
    elif mat in tiles or mat == ridge_tile:
        uv_scale = 0.85
    for poly in me.polygons:
        nrm = poly.normal
        ax = max(range(3), key=lambda a: abs(nrm[a]))
        sign = 1.0 if nrm[ax] >= 0 else -1.0
        for li in poly.loop_indices:
            p = me.vertices[me.loops[li].vertex_index].co
            if ax == 0:
                u, v = (p.y * sign, p.z)
            elif ax == 1:
                u, v = (-p.x * sign, p.z)
            else:
                u, v = (p.x * sign, p.y)
            uv_layer.data[li].uv = (u * uv_scale, v * uv_scale)

# Conversion des textes 3D en meshes propres + UV simples
bpy.ops.object.select_all(action='DESELECT')
for ob in list(asset_col.objects):
    if ob.type == 'FONT':
        ob.select_set(True)
        bpy.context.view_layer.objects.active = ob
        bpy.ops.object.convert(target='MESH')
        ob.select_set(False)
        me = ob.data
        if not me.uv_layers:
            uv_l = me.uv_layers.new(name='UVMap')
            for poly in me.polygons:
                for li in poly.loop_indices:
                    p = me.vertices[me.loops[li].vertex_index].co
                    uv_l.data[li].uv = (p.x * 0.5 + 0.5, p.y * 0.5 + 0.5)

# Calculer stats et vérifier emprise exacte
mn = [1e9, 1e9, 1e9]
mx = [-1e9, -1e9, -1e9]
total_tris = 0
mesh_count = 0
for ob in asset_col.objects:
    if ob.type != 'MESH':
        continue
    mesh_count += 1
    total_tris += sum(max(0, len(p.vertices) - 2) for p in ob.data.polygons)
    for v in ob.bound_box:
        w = ob.matrix_world @ Vector(v)
        for i in range(3):
            mn[i] = min(mn[i], w[i])
            mx[i] = max(mx[i], w[i])

# Export LOD0 HQ (Draco + WebP)
bpy.ops.object.select_all(action='DESELECT')
for ob in asset_col.objects:
    ob.select_set(True)
bpy.context.view_layer.objects.active = next(iter(asset_col.objects))

bpy.ops.export_scene.gltf(
    filepath=str(OUT_GLB),
    use_selection=True,
    export_format='GLB',
    export_yup=True,
    export_apply=True,
    export_texcoords=True,
    export_normals=True,
    export_materials='EXPORT',
    export_image_format='WEBP',
    export_image_quality=82,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
)

# Export LOD1 optimisé (décimation douce des tuiles & buissons uniquement, textes intacts)
KEEP_LOD1 = ('LAVERIE', 'PIZZA', 'TABAC', 'CAFÉ', 'SNACK-BAR', 'LE SHERLOCK', 'LIBRE', 'AUTOMATIQUE', 'LAVAGE', 'SÉCHAGE', 'OUVERT', 'vitrage', 'menuiserie')
for ob in asset_col.objects:
    if ob.type == 'MESH' and len(ob.data.polygons) > 1000 and not any(k in ob.name for k in KEEP_LOD1):
        mod = ob.modifiers.new('LOD1', 'DECIMATE')
        mod.ratio = 0.42

bpy.ops.export_scene.gltf(
    filepath=str(OUT_LOD1),
    use_selection=True,
    export_format='GLB',
    export_yup=True,
    export_apply=True,
    export_texcoords=True,
    export_normals=True,
    export_materials='EXPORT',
    export_image_format='WEBP',
    export_image_quality=76,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
)

glb_kb = OUT_GLB.stat().st_size / 1024.0
lod1_kb = OUT_LOD1.stat().st_size / 1024.0
print(
    f'SHERLOCK_HQ_DONE meshes={mesh_count} tris={total_tris} '
    f'size={[round(mx[i] - mn[i], 2) for i in range(3)]} '
    f'min={[round(x, 2) for x in mn]} max={[round(x, 2) for x in mx]} '
    f'lod0={glb_kb:.1f}KB lod1={lod1_kb:.1f}KB'
)
