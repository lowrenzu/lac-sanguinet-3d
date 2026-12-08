"""Abribus Place de la Mairie (Sanguinet) — reconstruction HQ Blender 5.3
Conserve exactement l'emprise d'origine (x in [-1.43..1.96], y in [-1.30..0.16], z in [0..2.84]) :
  - Ossature acier anthracite satiné, colonnes tubulaires, consoles cintrées, platines boulonnées
  - Toiture verre feuilleté fumé semi-transparent + parois verre trempé avec pinces inox (zéro transmission)
  - Banc en chêne à lattes ergonomique avec accoudoirs acier
  - Caisson sucette lumineux double face (Plan du Lac / Horaires Trans-Landes) + bandeau LED sous toiture
  - Totem d'arrêt « MAIRIE · SANGUINET » + corbeille urbaine intégrée

Usage :
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python tools/build_abribus_mairie_hq.py
"""
import math
import pathlib
import shutil
import bpy
import numpy as np
from mathutils import Vector, Matrix

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_GLB = ROOT / 'public_v2' / 'models' / 'abribus_mairie_sanguinet.glb'
BACKUP = ROOT / 'tools' / '_sauvegardes' / 'abribus_mairie_sanguinet_v1_backup.glb'
BACKUP.parent.mkdir(parents=True, exist_ok=True)
if OUT_GLB.exists() and not BACKUP.exists():
    shutil.copyfile(OUT_GLB, BACKUP)

bpy.ops.wm.read_factory_settings(use_empty=True)
parts = {}
materials = {}


def srgb_to_linear(h):
    v = [int(h[i:i + 2], 16) / 255.0 for i in (1, 3, 5)]
    return tuple(float(x / 12.92 if x < 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in v)


def pack_image(name, rgba, is_data=False):
    h, w, _ = rgba.shape
    im = bpy.data.images.new(name, width=w, height=h, alpha=True, float_buffer=False)
    im.colorspace_settings.name = 'Non-Color' if is_data else 'sRGB'
    im.pixels.foreach_set(np.clip(rgba, 0.0, 1.0).astype(np.float32).ravel())
    im.pack()
    return im


def make_mat(name, base_hex, rough=0.5, metal=0.0, alpha=1.0, emission_hex=None, emission_strength=0.0, img_rgba=None):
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
    if img_rgba is not None:
        im = pack_image(f'{name}_alb', img_rgba, is_data=False)
        tx = nt.nodes.new('ShaderNodeTexImage')
        tx.image = im
        nt.links.new(tx.outputs['Color'], bsdf.inputs['Base Color'])
        if emission_strength > 0:
            nt.links.new(tx.outputs['Color'], bsdf.inputs['Emission Color'])
            bsdf.inputs['Emission Strength'].default_value = emission_strength
    materials[name] = m
    return name


# Texture graphique procédurale « Plan du Lac de Sanguinet & Horaires » pour le caisson lumineux
def make_citylight_poster(w=512, h=768):
    px = np.ones((h, w, 4), dtype=np.float32)
    # Fond papier crème-clair lumineux
    px[:, :, 0] = 0.95
    px[:, :, 1] = 0.94
    px[:, :, 2] = 0.90
    # Bandeau supérieur bleu Landes (haut en pixels Blender = indices hauts!)
    px[int(h * 0.84):, :, :3] = [0.11, 0.25, 0.39]
    # Filet accent cyan lac
    px[int(h * 0.825):int(h * 0.84), :, :3] = [0.36, 0.72, 0.88]
    # Carte stylisée du lac au centre (bleu clair + trait de côte sable + lignes de bus)
    yy, xx = np.mgrid[0:h, 0:w]
    cx, cy = w * 0.44, h * 0.56
    dx = (xx - cx) / (w * 0.28)
    dy = (yy - cy) / (h * 0.19)
    lake = (dx * dx + dy * dy + 0.18 * np.sin(dx * 3.2) * np.cos(dy * 2.6)) < 0.95
    px[lake, 0] = 0.34
    px[lake, 1] = 0.65
    px[lake, 2] = 0.82
    # Tracé de ligne de bus rouge/bordeaux + points d'arrêts
    route = (np.abs((yy - h * 0.52) - (xx - w * 0.50) * 0.45) < 5) & (xx > w * 0.14) & (xx < w * 0.88)
    px[route, 0] = 0.78
    px[route, 1] = 0.24
    px[route, 2] = 0.22
    # Grille horaires en bas
    for r in range(6):
        y0 = int(h * (0.10 + r * 0.042))
        px[y0:y0 + 3, int(w * 0.10):int(w * 0.90), :3] = [0.76, 0.78, 0.80]
    px[int(h * 0.33):int(h * 0.345), int(w * 0.10):int(w * 0.52), :3] = [0.15, 0.28, 0.42]
    # Cadre fin gris
    px[:14, :, :3] = [0.16, 0.20, 0.24]
    px[-14:, :, :3] = [0.16, 0.20, 0.24]
    px[:, :14, :3] = [0.16, 0.20, 0.24]
    px[:, -14:, :3] = [0.16, 0.20, 0.24]
    return px


# Texture bois chêne chaud pour les lattes du banc
def make_oak_tex(n=256):
    rng = np.random.default_rng(88)
    yy, xx = np.mgrid[0:n, 0:n]
    grain = 0.5 + 0.5 * np.sin((yy / n) * 2 * math.pi * 16 + 0.6 * np.sin((xx / n) * 2 * math.pi * 3))
    noise = rng.normal(0.0, 0.02, (n, n)).astype(np.float32)
    px = np.ones((n, n, 4), dtype=np.float32)
    px[:, :, 0] = np.clip(0.64 + (grain - 0.5) * 0.10 + noise, 0, 1)
    px[:, :, 1] = np.clip(0.45 + (grain - 0.5) * 0.08 + noise, 0, 1)
    px[:, :, 2] = np.clip(0.26 + (grain - 0.5) * 0.05 + noise, 0, 1)
    return px


steel_dark = make_mat('abribus_acier_anthracite', '#262d34', rough=0.38, metal=0.78)
inox = make_mat('abribus_inox', '#d4d9dd', rough=0.22, metal=0.88)
oak = make_mat('abribus_banc_chene', '#a37345', rough=0.58, img_rgba=make_oak_tex())
stone_pad = make_mat('abribus_socle_pierre', '#b5afa2', rough=0.86)
glass_clear = make_mat('vitrage', '#223a46', rough=0.06, metal=0.18, alpha=0.26)
glass_smoke = make_mat('vitrage_fume', '#1a2730', rough=0.08, metal=0.22, alpha=0.52)
poster_mat = make_mat('abribus_mupi_plan', '#f0eee6', rough=0.28, emission_hex='#fff8e8', emission_strength=0.45, img_rgba=make_citylight_poster())
led_strip = make_mat('abribus_led_plafond', '#fff2d2', rough=0.2, emission_hex='#ffebc2', emission_strength=1.5)
blue_sign = make_mat('abribus_totem_bleu', '#1e4268', rough=0.38)
white_txt = make_mat('abribus_lettres', '#f4f6f8', rough=0.35, emission_hex='#ffffff', emission_strength=0.22)


def add_mesh(verts, faces, mat, smooth=False, uv_override=None):
    p = parts.setdefault(mat, {'v': [], 'f': [], 's': [], 'uv': []})
    n = len(p['v'])
    p['v'].extend(verts)
    for idx, f in enumerate(faces):
        p['f'].append(tuple(n + i for i in f))
        p['s'].append(smooth)
        p['uv'].append(uv_override[idx] if uv_override else None)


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


def add_cylinder(center, r, depth, mat, n=12, axis='Z', smooth=True):
    rot = Matrix.Identity(3) if axis == 'Z' else Matrix.Rotation(math.pi * 0.5, 3, 'X' if axis == 'Y' else 'Y')
    c = Vector(center)
    verts = []
    for z in (-depth * 0.5, depth * 0.5):
        for i in range(n):
            a = i * 2 * math.pi / n
            verts.append(tuple(rot @ Vector((r * math.cos(a), r * math.sin(a), z)) + c))
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    faces += [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    add_mesh(verts, faces, mat, smooth=smooth)


# ── Emprise exacte : x in [-1.43 .. +1.96], y in [-1.30 .. +0.16], z in [0 .. 2.84] ─
# 1. Socle trottoir discret affleurant
add_box((0.26, -0.56, 0.03), (3.44, 1.52, 0.06), stone_pad)

# 2. Ossature arrière : 3 poteaux tubulaires anthracite avec platines d'ancrage boulonnées
for px in (-1.34, 0.02, 1.38):
    add_cylinder((px, 0.06, 1.28), 0.048, 2.48, steel_dark, n=14)
    add_box((px, 0.06, 0.075), (0.18, 0.18, 0.03), steel_dark)
    for bx in (-0.06, 0.06):
        for by in (-0.06, 0.06):
            add_cylinder((px + bx, 0.06 + by, 0.095), 0.012, 0.018, inox, n=6)

# Traverses horizontales arrière (basse + haute)
add_box((0.02, 0.06, 0.24), (2.72, 0.05, 0.055), steel_dark)
add_box((0.02, 0.06, 2.34), (2.72, 0.06, 0.07), steel_dark)

# 3. 3 Consoles de toiture galbées en porte-à-faux (de y = +0.12 vers y = -1.26)
for px in (-1.34, 0.02, 1.38):
    segs = 8
    for s in range(segs):
        t0, t1 = s / segs, (s + 1) / segs
        y0 = 0.12 - t0 * 1.38
        y1 = 0.12 - t1 * 1.38
        z0 = 2.42 + math.sin(t0 * math.pi) * 0.14 - t0 * 0.05
        z1 = 2.42 + math.sin(t1 * math.pi) * 0.14 - t1 * 0.05
        a, b = Vector((px, y0, z0)), Vector((px, y1, z1))
        d = b - a
        add_box((a + b) * 0.5, (0.065, 0.085, d.length + 0.02), steel_dark, d.to_track_quat('Z', 'Y').to_matrix())

# Cadre périphérique de toiture + bande LED chaude encastrée sous la verrière
add_box((0.26, -1.24, 2.38), (3.36, 0.08, 0.085), steel_dark)
add_box((0.26, 0.12, 2.43), (3.36, 0.08, 0.085), steel_dark)
add_box((0.02, -0.45, 2.48), (2.40, 0.06, 0.022), led_strip)

# Verrière cintrée en verre feuilleté fumé (vitrage_fume)
roof_segs = 8
for s in range(roof_segs):
    t0, t1 = s / roof_segs, (s + 1) / roof_segs
    y0 = 0.10 - t0 * 1.32
    y1 = 0.10 - t1 * 1.32
    z0 = 2.46 + math.sin(t0 * math.pi) * 0.14 - t0 * 0.05
    z1 = 2.46 + math.sin(t1 * math.pi) * 0.14 - t1 * 0.05
    v = [(-1.38, y0, z0), (1.92, y0, z0), (1.92, y1, z1), (-1.38, y1, z1)]
    add_mesh(v, [(0, 1, 2, 3)], glass_smoke, smooth=True)

# 4. Parois vitrées arrière (2 panneaux verre trempé + 8 pinces inox)
for gx in (-0.66, 0.70):
    add_box((gx, 0.05, 1.30), (1.22, 0.016, 1.98), glass_clear)
    for dx in (-0.58, 0.58):
        for dz in (-0.78, 0.78):
            add_box((gx + dx, 0.05, 1.30 + dz), (0.075, 0.045, 0.055), inox)

# Paroi vitrée latérale gauche (-X) avec cadre fin
add_box((-1.34, -0.58, 1.30), (0.016, 1.12, 1.98), glass_clear)
add_box((-1.34, -1.16, 1.24), (0.06, 0.06, 2.32), steel_dark)
add_box((-1.34, -0.58, 0.24), (0.05, 1.16, 0.05), steel_dark)

# 5. Caisson lumineux double face MUPI à droite (Plan du Lac / Horaires, x in [1.38..1.92])
add_box((1.65, -0.60, 1.26), (0.14, 1.12, 1.84), steel_dark)
add_box((1.65, -0.60, 0.20), (0.16, 1.14, 0.30), steel_dark)
# Affiches lumineuses recto/verso avec UV [0..1] exacts !
for sx in (-1, 1):
    px_face = 1.65 + sx * 0.074
    if sx > 0:
        verts = [(px_face, -1.10, 0.42), (px_face, -0.10, 0.42), (px_face, -0.10, 2.08), (px_face, -1.10, 2.08)]
    else:
        verts = [(px_face, -0.10, 0.42), (px_face, -1.10, 0.42), (px_face, -1.10, 2.08), (px_face, -0.10, 2.08)]
    add_mesh(verts, [(0, 1, 2, 3)], poster_mat, uv_override=[[(0, 0), (1, 0), (1, 1), (0, 1)]])

# 6. Banc chêne ergonomique à lattes + accoudoirs acier
for sx in (-0.88, 0.02, 0.92):
    add_box((sx, -0.24, 0.26), (0.05, 0.44, 0.44), steel_dark)
    add_box((sx, -0.22, 0.56), (0.04, 0.40, 0.035), steel_dark)
for i in range(4):
    add_box((0.02, -0.40 + i * 0.11, 0.48), (2.18, 0.085, 0.036), oak)
for i in range(2):
    add_box((0.02, -0.02, 0.66 + i * 0.13), (2.18, 0.034, 0.095), oak)

# 7. Bandeau totem « MAIRIE · SANGUINET » en haut de l'abribus (z = 2.66)
add_box((0.26, -0.06, 2.66), (2.08, 0.10, 0.30), blue_sign)
add_box((0.26, -0.115, 2.80), (2.10, 0.02, 0.025), inox)
add_box((0.26, -0.115, 2.52), (2.10, 0.02, 0.025), inox)

curve = bpy.data.curves.new('MAIRIE_SANGUINET', 'FONT')
curve.body = 'MAIRIE · SANGUINET'
curve.align_x = 'CENTER'
curve.align_y = 'CENTER'
curve.size = 0.145
curve.extrude = 0.006
curve.resolution_u = 3
txt_ob = bpy.data.objects.new('MAIRIE_SANGUINET', curve)
bpy.context.scene.collection.objects.link(txt_ob)
txt_ob.location = (0.26, -0.12, 2.66)
txt_ob.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
txt_ob.data.materials.append(materials[white_txt])
bpy.context.view_layer.update()
if txt_ob.dimensions.x > 0:
    txt_ob.scale.x = 1.72 / txt_ob.dimensions.x

# Créer les meshes + UVs propres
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
    for pi, poly in enumerate(me.polygons):
        ov = data['uv'][pi] if pi < len(data['uv']) else None
        if ov and len(ov) == len(poly.loop_indices):
            for li, uv_pt in zip(poly.loop_indices, ov):
                uv_l.data[li].uv = uv_pt
        else:
            nrm = poly.normal
            ax = max(range(3), key=lambda a: abs(nrm[a]))
            sgn = 1.0 if nrm[ax] >= 0 else -1.0
            for li in poly.loop_indices:
                p = me.vertices[me.loops[li].vertex_index].co
                u, v = (p.y * sgn, p.z) if ax == 0 else ((-p.x * sgn, p.z) if ax == 1 else (p.x * sgn, p.y))
                uv_l.data[li].uv = (u * 0.8, v * 0.8)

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

bpy.ops.object.select_all(action='SELECT')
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
    export_image_quality=84,
    export_draco_mesh_compression_enable=True,
    export_draco_mesh_compression_level=6,
)

tris = sum(sum(max(0, len(p.vertices) - 2) for p in o.data.polygons) for o in bpy.context.scene.objects if o.type == 'MESH')
print(f'ABRIBUS_HQ_DONE tris={tris} kb={OUT_GLB.stat().st_size/1024:.1f}KB')
