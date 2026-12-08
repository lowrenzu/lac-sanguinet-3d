"""Poste de secours / Mirador MNS des plages du Lac de Cazaux-Sanguinet — HQ Blender 5.3.
Remplace l'ancien cube primitif de 2,4 Ko (public_v2/models/poste_secours.glb) à son
emprise exacte (x in [-1.05..1.45], y in [-1.05..1.05], z in [0..4.44 m]) par un mirador
landais détaillé en pin marin PBR avec échelle, garde-corps, bouée couronne, bouée tube
orange, panneau « POSTE DE SECOURS · MNS » et mât de flamme de baignade.

Usage :
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python tools/build_poste_secours_plage_hq.py
"""
import math
import pathlib
import shutil
import bpy
import numpy as np
from mathutils import Vector, Matrix

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_GLB = ROOT / 'public_v2' / 'models' / 'poste_secours.glb'
BACKUP = ROOT / 'tools' / '_sauvegardes' / 'poste_secours_v1_backup.glb'
BACKUP.parent.mkdir(parents=True, exist_ok=True)
if OUT_GLB.exists() and not BACKUP.exists():
    shutil.copyfile(OUT_GLB, BACKUP)

bpy.ops.wm.read_factory_settings(use_empty=True)
parts = {}
materials = {}


def srgb_to_linear(h):
    v = [int(h[i:i + 2], 16) / 255.0 for i in (1, 3, 5)]
    return tuple(float(x / 12.92 if x < 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in v)


def pack_img(name, rgba, is_data=False):
    h, w, _ = rgba.shape
    im = bpy.data.images.new(name, width=w, height=h, alpha=True, float_buffer=False)
    im.colorspace_settings.name = 'Non-Color' if is_data else 'sRGB'
    im.pixels.foreach_set(np.clip(rgba, 0.0, 1.0).astype(np.float32).ravel())
    im.pack()
    return im


def make_pine_tex(base_rgb, seed=1):
    n = 256
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:n, 0:n]
    grain = 0.5 + 0.5 * np.sin((yy / n) * 2 * math.pi * 18 + 0.7 * np.sin((xx / n) * 2 * math.pi * 3))
    planks = ((yy % (n // 6)) < 2).astype(np.float32)
    noise = rng.normal(0.0, 0.02, (n, n)).astype(np.float32)
    px = np.ones((n, n, 4), dtype=np.float32)
    for c in range(3):
        px[:, :, c] = np.clip((base_rgb[c] + (grain - 0.5) * 0.09 + noise) * (1.0 - 0.35 * planks), 0, 1)
    # Normal map simple
    hmap = grain * 0.6 * (1.0 - planks)
    gx = (np.roll(hmap, -1, axis=1) - np.roll(hmap, 1, axis=1)) * 2.2
    gy = (np.roll(hmap, -1, axis=0) - np.roll(hmap, 1, axis=0)) * 2.2
    nz = np.ones_like(gx)
    inv = 1.0 / np.sqrt(gx * gx + gy * gy + nz * nz + 1e-8)
    nrm = np.ones((n, n, 4), dtype=np.float32)
    nrm[:, :, 0] = (-gx * inv) * 0.5 + 0.5
    nrm[:, :, 1] = (-gy * inv) * 0.5 + 0.5
    nrm[:, :, 2] = (nz * inv) * 0.5 + 0.5
    return px, nrm


def make_mat(name, base_hex, rough=0.72, metal=0.0, wood_rgb=None, seed=1, double_sided=False):
    m = bpy.data.materials.new(name)
    m.use_nodes = True
    nt = m.node_tree
    bsdf = nt.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*srgb_to_linear(base_hex), 1.0)
    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal
    if double_sided:
        m.use_backface_culling = False
    if wood_rgb is not None:
        alb, nrm = make_pine_tex(wood_rgb, seed)
        ta = nt.nodes.new('ShaderNodeTexImage')
        ta.image = pack_img(f'{name}_alb', alb, False)
        nt.links.new(ta.outputs['Color'], bsdf.inputs['Base Color'])
        tn = nt.nodes.new('ShaderNodeTexImage')
        tn.image = pack_img(f'{name}_nrm', nrm, True)
        nm = nt.nodes.new('ShaderNodeNormalMap')
        nm.inputs['Strength'].default_value = 0.55
        nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
        nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
    materials[name] = m
    return name


pine_posts = make_mat('mirador_pin_structure', '#8c6946', rough=0.78, wood_rgb=(0.56, 0.42, 0.28), seed=41)
pine_cladding = make_mat('mirador_bardage_pin', '#b38d62', rough=0.72, wood_rgb=(0.72, 0.57, 0.39), seed=42)
white_paint = make_mat('mirador_blanc_marin', '#ecebe4', rough=0.58)
navy_blue = make_mat('mirador_bleu_marin', '#1c446c', rough=0.46)
rescue_red = make_mat('mirador_rouge_secours', '#cf2b24', rough=0.40)
rescue_orange = make_mat('mirador_bouee_orange', '#f06424', rough=0.36)
flag_green = make_mat('mirador_drapeau_vert', '#2fa356', rough=0.78, double_sided=True)
roof_canvas = make_mat('mirador_toit_bleu', '#23527d', rough=0.76, double_sided=True)
steel_galv = make_mat('mirador_acier_galva', '#a8b0b5', rough=0.34, metal=0.78)
dark_metal = make_mat('mirador_metal_sombre', '#262d32', rough=0.42, metal=0.72)


def add_mesh(verts, faces, mat, smooth=False):
    p = parts.setdefault(mat, {'v': [], 'f': [], 's': []})
    n = len(p['v'])
    p['v'].extend(verts)
    for f in faces:
        p['f'].append(tuple(n + i for i in f))
        p['s'].append(smooth)


def add_box(c, s, mat, rot=None):
    hx, hy, hz = s[0] * 0.5, s[1] * 0.5, s[2] * 0.5
    cv = Vector(c)
    corners = [
        Vector((-hx, -hy, -hz)), Vector((hx, -hy, -hz)), Vector((hx, hy, -hz)), Vector((-hx, hy, -hz)),
        Vector((-hx, -hy, hz)), Vector((hx, -hy, hz)), Vector((hx, hy, hz)), Vector((-hx, hy, hz)),
    ]
    if rot is not None:
        corners = [rot @ p for p in corners]
    v = [tuple(p + cv) for p in corners]
    add_mesh(v, [(0, 3, 2, 1), (4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)], mat)


def add_beam(a, b, w, d, mat):
    a, b = Vector(a), Vector(b)
    dv = b - a
    if dv.length < 1e-4:
        return
    add_box((a + b) * 0.5, (w, d, dv.length), mat, dv.to_track_quat('Z', 'Y').to_matrix())


def add_cyl(c, r, depth, mat, n=12, axis='Z', r_top=None):
    rt = r if r_top is None else r_top
    rot = Matrix.Identity(3) if axis == 'Z' else Matrix.Rotation(math.pi * 0.5, 3, 'X' if axis == 'Y' else 'Y')
    cv = Vector(c)
    verts = []
    for z, rad in ((-depth * 0.5, r), (depth * 0.5, rt)):
        for i in range(n):
            a = i * 2 * math.pi / n
            verts.append(tuple(rot @ Vector((rad * math.cos(a), rad * math.sin(a), z)) + cv))
    faces = [tuple(reversed(range(n))), tuple(range(n, 2 * n))]
    faces += [(i, (i + 1) % n, (i + 1) % n + n, i + n) for i in range(n)]
    add_mesh(verts, faces, mat, smooth=True)


def add_lifebuoy(center, R=0.31, r=0.068, axis='X'):
    """Bouée couronne de sauvetage rouge et blanche à 4 bandes."""
    rot = Matrix.Identity(3) if axis == 'Z' else Matrix.Rotation(math.pi * 0.5, 3, 'X' if axis == 'Y' else 'Y')
    cv = Vector(center)
    u_seg, v_seg = 16, 8
    for i in range(u_seg):
        mat = white_paint if (i // 2) % 2 == 0 else rescue_red
        a0, a1 = i * 2 * math.pi / u_seg, (i + 1) * 2 * math.pi / u_seg
        ring0, ring1 = [], []
        for j in range(v_seg):
            b = j * 2 * math.pi / v_seg
            for ang, dst in ((a0, ring0), (a1, ring1)):
                rr = R + r * math.cos(b)
                p = Vector((rr * math.cos(ang), rr * math.sin(ang), r * math.sin(b)))
                dst.append(tuple(rot @ p + cv))
        verts = ring0 + ring1
        faces = [(j, (j + 1) % v_seg, v_seg + (j + 1) % v_seg, v_seg + j) for j in range(v_seg)]
        add_mesh(verts, faces, mat, smooth=True)


# ── Mirador MNS sur pilotis (x in [-1.05..1.45], y in [-1.05..1.05], z in [0..4.44]) ─
# 1. 4 Pilotis lourds en pin marin autoclave + sabots métalliques + contreventements en X
DECK_Z = 1.82
for sx in (-0.86, 0.86):
    for sy in (-0.84, 0.84):
        add_box((sx, sy, 1.98), (0.14, 0.14, 3.96), pine_posts)
        add_box((sx, sy, 0.08), (0.20, 0.20, 0.16), steel_galv)
# Traverses basses & contreventements en X sur les 3 côtés (arrière + 2 côtés)
for sy in (-0.84, 0.84):
    add_beam((-0.86, sy, 0.25), (0.86, sy, DECK_Z - 0.10), 0.06, 0.10, pine_posts)
    add_beam((0.86, sy, 0.25), (-0.86, sy, DECK_Z - 0.10), 0.06, 0.10, pine_posts)
add_beam((-0.86, -0.84, 0.25), (-0.86, 0.84, DECK_Z - 0.10), 0.06, 0.10, pine_posts)
add_beam((-0.86, 0.84, 0.25), (-0.86, -0.84, DECK_Z - 0.10), 0.06, 0.10, pine_posts)

# 2. Plancher caillebotis pin marin surélevé (Z = 1.82)
add_box((0.0, 0.0, DECK_Z - 0.08), (1.96, 1.94, 0.12), pine_posts)
for i in range(9):
    add_box((0.0, -0.88 + i * 0.22, DECK_Z + 0.015), (2.04, 0.19, 0.045), pine_cladding)

# 3. Échelle d'accès inclinée côté +X (x = 0.90 -> 1.42) avec marches antidérapantes et rampes
for sy in (-0.30, 0.30):
    add_beam((1.38, sy, 0.0), (0.94, sy, DECK_Z + 0.04), 0.055, 0.10, pine_posts)
    add_beam((1.42, sy, 0.86), (0.98, sy, DECK_Z + 0.92), 0.04, 0.04, white_paint)
    add_beam((1.38, sy, 0.02), (1.42, sy, 0.86), 0.04, 0.04, white_paint)
for step in range(6):
    t = (step + 0.6) / 6.2
    sx = 1.38 + (0.94 - 1.38) * t
    sz = t * DECK_Z
    add_box((sx, 0.0, sz), (0.14, 0.56, 0.038), pine_cladding)

# 4. Cabine ouverte MNS : garde-corps bardés bois + mains courantes blanches + tablette
RAIL_TOP = DECK_Z + 1.02
# Panneaux bardage mi-hauteur sur 3 côtés (-X, -Y, +Y) + demi-garde-corps devant l'échelle
add_box((-0.90, 0.0, DECK_Z + 0.50), (0.06, 1.76, 0.94), pine_cladding)
add_box((0.0, -0.88, DECK_Z + 0.50), (1.82, 0.06, 0.94), pine_cladding)
add_box((0.0, 0.88, DECK_Z + 0.50), (1.82, 0.06, 0.94), pine_cladding)
# Mains courantes & tablette d'observation côté lac (-Y)
add_box((-0.90, 0.0, RAIL_TOP), (0.12, 1.92, 0.055), white_paint)
add_box((0.0, -0.88, RAIL_TOP), (1.94, 0.24, 0.055), white_paint)  # Tablette MNS
add_box((0.0, 0.88, RAIL_TOP), (1.94, 0.12, 0.055), white_paint)
# Assise haute de surveillance intérieure
add_box((-0.35, 0.35, DECK_Z + 0.62), (0.48, 0.42, 0.05), white_paint)
add_cyl((-0.35, 0.35, DECK_Z + 0.31), 0.035, 0.62, dark_metal, n=8)

# 5. Toiture monopente côtière inclinée (débord pare-soleil vers le lac -Y)
Z_BACK, Z_FRONT = 3.74, 4.04
add_beam((-0.96, -1.04, Z_FRONT - 0.08), (-0.96, 1.00, Z_BACK - 0.08), 0.08, 0.12, white_paint)
add_beam((0.96, -1.04, Z_FRONT - 0.08), (0.96, 1.00, Z_BACK - 0.08), 0.08, 0.12, white_paint)
add_beam((-1.04, -1.02, Z_FRONT - 0.06), (1.04, -1.02, Z_FRONT - 0.06), 0.08, 0.14, white_paint)
add_beam((-1.04, 0.98, Z_BACK - 0.06), (1.04, 0.98, Z_BACK - 0.06), 0.08, 0.14, white_paint)
# Couverture bleu marin à 7 nervures (tôle/toile tendue)
add_mesh([(-1.05, -1.05, Z_FRONT), (1.05, -1.05, Z_FRONT), (1.05, 1.02, Z_BACK), (-1.05, 1.02, Z_BACK)], [(0, 1, 2, 3)], roof_canvas)
for i in range(7):
    rx = -0.96 + i * 0.32
    add_beam((rx, -1.05, Z_FRONT + 0.025), (rx, 1.02, Z_BACK + 0.025), 0.04, 0.035, white_paint)

# 6. Signalétique & équipements de sauvetage MNS (bouée couronne, bouée tube, panneau, mât drapeau)
# Panneau « SECOURS · MNS » sur la façade lac (-Y)
add_box((0.0, -0.935, DECK_Z + 0.56), (1.42, 0.04, 0.42), navy_blue)
add_box((0.0, -0.96, DECK_Z + 0.74), (1.36, 0.015, 0.04), rescue_red)
add_box((0.0, -0.96, DECK_Z + 0.38), (1.36, 0.015, 0.04), rescue_red)

curve = bpy.data.curves.new('MNS_SECOURS', 'FONT')
curve.body = 'SECOURS · MNS'
curve.align_x = 'CENTER'
curve.align_y = 'CENTER'
curve.size = 0.16
curve.extrude = 0.005
curve.resolution_u = 3
txt_ob = bpy.data.objects.new('MNS_SECOURS', curve)
bpy.context.scene.collection.objects.link(txt_ob)
txt_ob.location = (0.0, -0.965, DECK_Z + 0.56)
txt_ob.rotation_euler = (math.pi * 0.5, 0.0, 0.0)
txt_ob.data.materials.append(materials[white_paint])
bpy.context.view_layer.update()
if txt_ob.dimensions.x > 0:
    txt_ob.scale.x = 1.24 / txt_ob.dimensions.x

# Bouée couronne rouge/blanche accrochée côté -X
add_lifebuoy((-0.99, 0.0, DECK_Z + 0.54), R=0.30, r=0.065, axis='X')
# Bouée tube de sauvetage orange posée contre le montant avant droit
add_cyl((0.76, -0.78, DECK_Z + 0.54), 0.065, 0.96, rescue_orange, n=10)
# Mégaphone blanc/rouge sur la tablette
add_cyl((0.36, -0.84, RAIL_TOP + 0.11), 0.035, 0.24, rescue_red, n=10, axis='Y', r_top=0.095)

# Mât drapeau baignade alu (culmine à Z = 4.44 m exact!) + flamme verte triangulaire ondulée
add_cyl((-0.94, -0.94, 3.16), 0.022, 2.56, steel_galv, n=10)
add_cyl((-0.94, -0.94, 4.43), 0.038, 0.04, rescue_red, n=10)
# Flamme triangulaire ondulée (baignade surveillée)
fv = [
    (-0.92, -0.94, 4.38), (-0.92, -0.94, 3.92),
    (-0.56, -0.90, 4.26), (-0.56, -0.90, 4.02),
    (-0.22, -0.97, 4.15),
]
add_mesh(fv, [(0, 2, 3, 1), (2, 4, 3)], flag_green, smooth=True)

# Créer les meshes + UVs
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
    for poly in me.polygons:
        nrm = poly.normal
        ax = max(range(3), key=lambda a: abs(nrm[a]))
        sgn = 1.0 if nrm[ax] >= 0 else -1.0
        for li in poly.loop_indices:
            p = me.vertices[me.loops[li].vertex_index].co
            u, v = (p.y * sgn, p.z) if ax == 0 else ((-p.x * sgn, p.z) if ax == 1 else (p.x * sgn, p.y))
            uv_l.data[li].uv = (u * 0.9, v * 0.9)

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
print(f'POSTE_SECOURS_HQ_DONE tris={tris} kb={OUT_GLB.stat().st_size/1024:.1f}KB')
