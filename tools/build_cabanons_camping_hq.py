"""Génère dans Blender 5.3 le pack d'assets HQ des cabanons & cottages de camping landais :
  1) public_v2/props_v2/cabanons_camping_landes_hq.glb (Draco, 5 archétypes posables Bibliothèque + Oréades) :
     - Cabanon_Bois_Landais      : Chalet pin des Landes bardage vertical miel, terrasse couverte à garde-corps ajouré, toit ardoise
     - Cottage_Oceane_Terrasse   : Cabane Océane bardage côtier bleu-gris doux & couvre-joints blancs, pergola bois, double baie vitrée
     - Paillote_Chaume_Landaise  : Cottage Paillote bardage bois sablé, toit débordant en chaume/roseau & terrasse sur pilotis
     - Cottage_Premium_Solaire   : Cottage Taos contemporain bois brûlé sombre, toit monopente à panneaux photovoltaïques & brise-soleil
     - Cabanon_Rangement_Bois    : Cabanon de parcelle en pin avec porte à pentures, lucarne et toit 2 pans
  2) public_v2/models/mobil_home.glb : version unitaire Draco (remplace l'ancien cube de 1,9 Ko dans tous les campings du lac).

Orientation : avant (terrasse + baie vitrée) = -Y Blender -> +Z Three.js (export_yup=True), posé à Z=0 (min.y = 0).
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_PACK = os.path.join(ROOT, "public_v2", "props_v2", "cabanons_camping_landes_hq.glb")
OUT_MOBIL = os.path.join(ROOT, "public_v2", "models", "mobil_home.glb")
os.makedirs(os.path.dirname(OUT_PACK), exist_ok=True)


def srgb_to_lin(c):
    return tuple(((x / 12.92) if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c) + (1.0,)


KEYS = [
    "pine_warm", "pine_rib", "deck_wood", "deck_dark",
    "oceane_blue", "oceane_sage", "sand_wood", "sand_rib",
    "charred_wd", "charred_rib", "trim_white", "trim_anth",
    "roof_slate", "roof_zinc", "roof_thatch", "thatch_dk",
    "solar_cell", "solar_frame", "plinth", "glass",
]

SRGB_PAL = {
    "pine_warm":   (0.66, 0.46, 0.26),
    "pine_rib":    (0.52, 0.35, 0.19),
    "deck_wood":   (0.60, 0.44, 0.28),
    "deck_dark":   (0.38, 0.26, 0.17),
    "oceane_blue": (0.42, 0.60, 0.68),
    "oceane_sage": (0.53, 0.64, 0.54),
    "sand_wood":   (0.80, 0.73, 0.59),
    "sand_rib":    (0.68, 0.60, 0.47),
    "charred_wd":  (0.25, 0.21, 0.18),
    "charred_rib": (0.18, 0.15, 0.13),
    "trim_white":  (0.93, 0.93, 0.91),
    "trim_anth":   (0.19, 0.21, 0.24),
    "roof_slate":  (0.27, 0.30, 0.34),
    "roof_zinc":   (0.74, 0.77, 0.80),
    "roof_thatch": (0.65, 0.54, 0.35),
    "thatch_dk":   (0.50, 0.41, 0.26),
    "solar_cell":  (0.11, 0.18, 0.30),
    "solar_frame": (0.64, 0.67, 0.71),
    "plinth":      (0.33, 0.31, 0.28),
    "glass":       (0.15, 0.26, 0.36),
}

PAL = {k: k for k in KEYS}
ATLAS_COLS = 4
ATLAS_ROWS = 5


def build_atlas_image():
    W, H = 256, 320
    tw, th = W // ATLAS_COLS, H // ATLAS_ROWS
    img = bpy.data.images.new("Cabanons_Landais_Atlas", width=W, height=H, alpha=False)
    px = [1.0] * (W * H * 4)
    for idx, key in enumerate(KEYS):
        cx0 = (idx % ATLAS_COLS) * tw
        cy0 = (idx // ATLAS_COLS) * th
        br, bg, bb = SRGB_PAL[key]
        is_wood = any(w in key for w in ("pine", "deck", "oceane", "sand", "charred"))
        is_thatch = "thatch" in key
        is_solar = key == "solar_cell"
        for dy in range(th):
            for dx in range(tw):
                m = 1.0
                if is_wood:
                    grain = math.sin(dx * 0.55 + math.sin(dy * 0.18) * 1.6) * 0.045 + math.cos(dy * 0.35) * 0.02
                    plank = -0.055 if (dx % 16 == 0) else 0.0
                    m = 1.0 + grain + plank
                elif is_thatch:
                    straw = math.sin(dx * 1.7 + dy * 0.4) * 0.065 + math.cos(dx * 3.1 - dy * 0.9) * 0.045
                    m = 1.0 + straw
                elif is_solar:
                    grid_line = (dx % 16 == 0) or (dy % 16 == 0)
                    m = 1.55 if grid_line else (0.96 + 0.04 * math.sin(dx * 0.4))
                r = max(0.0, min(1.0, br * m))
                g = max(0.0, min(1.0, bg * m))
                b = max(0.0, min(1.0, bb * m))
                p_i = ((cy0 + dy) * W + (cx0 + dx)) * 4
                px[p_i] = r
                px[p_i + 1] = g
                px[p_i + 2] = b
                px[p_i + 3] = 1.0
    img.pixels.foreach_set(px)
    img.pack()
    return img


def swatch_uv_box(key):
    idx = KEYS.index(key) if key in KEYS else 0
    c = idx % ATLAS_COLS
    r = idx // ATLAS_COLS
    pad_u = 3.0 / 256.0
    pad_v = 3.0 / 320.0
    u0 = c / ATLAS_COLS + pad_u
    u1 = (c + 1) / ATLAS_COLS - pad_u
    v0 = r / ATLAS_ROWS + pad_v
    v1 = (r + 1) / ATLAS_ROWS - pad_v
    return u0, v0, u1, v1


def make_mat(name, atlas_img, roughness=0.78, metallic=0.04):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    tex = nt.nodes.new("ShaderNodeTexImage")
    tex.image = atlas_img
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    m.use_backface_culling = True
    return m


def add_quad(bm, uv_l, col_l, p0, p1, p2, p3, key, uv_scale=0.5):
    vs = [bm.verts.new(p) for p in (p0, p1, p2, p3)]
    try:
        f = bm.faces.new(vs)
    except ValueError:
        return
    f.smooth = False
    u0, v0, u1, v1 = swatch_uv_box(key)
    uvs = ((u0, v0), (u1, v0), (u1, v1), (u0, v1))
    for i, lp in enumerate(f.loops):
        lp[uv_l].uv = uvs[i]


def add_tri(bm, uv_l, col_l, p0, p1, p2, key, uv_scale=0.5):
    vs = [bm.verts.new(p) for p in (p0, p1, p2)]
    try:
        f = bm.faces.new(vs)
    except ValueError:
        return
    f.smooth = False
    u0, v0, u1, v1 = swatch_uv_box(key)
    uvs = ((u0, v0), (u1, v0), (0.5 * (u0 + u1), v1))
    for i, lp in enumerate(f.loops):
        lp[uv_l].uv = uvs[i]


def add_box(bm, uv_l, col_l, cx, cy, cz, sx, sy, sz, rgba, rx=0.0, ry=0.0, rz=0.0, skip_bottom=True):
    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
    pts = [
        Vector((-hx, -hy, -hz)), Vector((hx, -hy, -hz)), Vector((hx, hy, -hz)), Vector((-hx, hy, -hz)),
        Vector((-hx, -hy,  hz)), Vector((hx, -hy,  hz)), Vector((hx, hy,  hz)), Vector((-hx, hy,  hz)),
    ]
    mat = (
        Matrix.Translation((cx, cy, cz))
        @ Matrix.Rotation(rz, 4, "Z")
        @ Matrix.Rotation(ry, 4, "Y")
        @ Matrix.Rotation(rx, 4, "X")
    )
    w = [mat @ p for p in pts]
    faces = [
        (0, 1, 5, 4),  # -Y front
        (1, 2, 6, 5),  # +X right
        (2, 3, 7, 6),  # +Y back
        (3, 0, 4, 7),  # -X left
        (4, 5, 6, 7),  # +Z top
    ]
    if not skip_bottom:
        faces.append((3, 2, 1, 0))
    for a, b, c, d in faces:
        add_quad(bm, uv_l, col_l, w[a], w[b], w[c], w[d], rgba)


def add_gable_prism(bm, uv_l, col_l, L, W, z_base, z_eave, z_ridge, wall_col, rib_col, trim_col, batten_step=0.42):
    hx, hy = L * 0.5, W * 0.5
    # Corps principal
    add_box(bm, uv_l, col_l, 0.0, 0.0, 0.5 * (z_base + z_eave), L, W, z_eave - z_base, wall_col)
    # Pignons gauche (-X) et droit (+X)
    if z_ridge > z_eave + 0.02:
        add_tri(
            bm, uv_l, col_l,
            Vector((-hx,  hy, z_eave)), Vector((-hx, -hy, z_eave)), Vector((-hx, 0.0, z_ridge)),
            wall_col,
        )
        add_tri(
            bm, uv_l, col_l,
            Vector(( hx, -hy, z_eave)), Vector(( hx,  hy, z_eave)), Vector(( hx, 0.0, z_ridge)),
            wall_col,
        )
    # Chaînes / poteaux d'angle menuisés
    for sx in (-hx, hx):
        for sy in (-hy, hy):
            add_box(bm, uv_l, col_l, sx, sy, 0.5 * (z_base + z_eave), 0.11, 0.11, z_eave - z_base + 0.01, trim_col)
    # Couvre-joints verticaux de bardage (relief architectural 3D réel)
    if batten_step > 0:
        nx = max(2, int(L / batten_step))
        for i in range(1, nx):
            x = -hx + (i / nx) * L
            for sy in (-hy - 0.012, hy + 0.012):
                add_box(bm, uv_l, col_l, x, sy, 0.5 * (z_base + z_eave), 0.035, 0.024, z_eave - z_base, rib_col)
        ny = max(2, int(W / batten_step))
        for j in range(1, ny):
            y = -hy + (j / ny) * W
            h_here = z_eave + max(0.0, (z_ridge - z_eave) * (1.0 - abs(y) / hy))
            for sx in (-hx - 0.012, hx + 0.012):
                add_box(bm, uv_l, col_l, sx, y, 0.5 * (z_base + h_here), 0.024, 0.035, h_here - z_base, rib_col)


def add_pitched_roof(bm, uv_l, col_l, L, y_front, y_back, z_eave, z_ridge, roof_col, fascia_col, thick=0.11, overhang_x=0.32):
    y_mid = 0.5 * (y_front + y_back)
    L_tot = L + 2.0 * overhang_x
    for side, y_edge in ((-1.0, y_front), (1.0, y_back)):
        dy = abs(y_edge - y_mid)
        dz = z_ridge - z_eave
        slope_len = math.hypot(dy, dz)
        ang = math.atan2(dz, dy) * (-side)
        cy = 0.5 * (y_mid + y_edge)
        cz = 0.5 * (z_eave + z_ridge) + 0.5 * thick
        add_box(bm, uv_l, col_l, 0.0, cy, cz, L_tot, slope_len + 0.14, thick, roof_col, rx=ang, skip_bottom=False)
        # Bandeau de rive / gouttière
        add_box(bm, uv_l, col_l, 0.0, y_edge, z_eave + 0.02, L_tot + 0.02, 0.06, 0.13, fascia_col)
    # Faîtage
    add_box(bm, uv_l, col_l, 0.0, y_mid, z_ridge + thick + 0.02, L_tot + 0.04, 0.20, 0.08, fascia_col)


def add_french_door(bm_body, uv_b, col_b, bm_gl, uv_g, col_g, cx, y_wall, z0, w, h, frame_col, shutter_col=None):
    # Cadre dormant en relief sur façade avant (-Y)
    add_box(bm_body, uv_b, col_b, cx, y_wall - 0.025, z0 + h - 0.04, w + 0.12, 0.07, 0.08, frame_col)
    add_box(bm_body, uv_b, col_b, cx, y_wall - 0.025, z0 + 0.03, w + 0.14, 0.09, 0.06, frame_col)
    for sx in (-0.5 * w - 0.03, 0.0, 0.5 * w + 0.03):
        add_box(bm_body, uv_b, col_b, cx + sx, y_wall - 0.022, z0 + 0.5 * h, 0.06, 0.06, h, frame_col)
    # Traverse horizontale fine
    add_box(bm_body, uv_b, col_b, cx, y_wall - 0.020, z0 + 0.42 * h, w, 0.045, 0.045, frame_col)
    # Vitrage réflectif légèrement en retrait
    add_box(bm_gl, uv_g, col_g, cx, y_wall + 0.01, z0 + 0.5 * h, w - 0.04, 0.03, h - 0.08, PAL["glass"])
    if shutter_col is not None:
        sw = min(0.42, 0.28 * w)
        for sgn in (-1.0, 1.0):
            add_box(bm_body, uv_b, col_b, cx + sgn * (0.5 * w + 0.5 * sw + 0.05), y_wall - 0.025, z0 + 0.5 * h, sw, 0.04, h - 0.04, shutter_col)


def add_veranda_deck(bm, uv_l, col_l, L_deck, y_wall, deck_d, z_deck, deck_col, rail_col, n_posts=3, z_post_top=2.55):
    y_front = y_wall - deck_d
    y_center = y_wall - 0.5 * deck_d
    # Soubassement pilotis bois
    for px in (-0.46 * L_deck, 0.0, 0.46 * L_deck):
        for py in (y_wall - 0.18, y_front + 0.18):
            add_box(bm, uv_l, col_l, px, py, 0.5 * z_deck, 0.14, 0.14, z_deck, PAL["deck_dark"])
    # Platelage bois rainuré (lames parallèles)
    n_planks = max(6, int(deck_d / 0.24))
    plank_d = (deck_d - 0.04) / n_planks
    for k in range(n_planks):
        py = y_front + (k + 0.5) * (deck_d / n_planks)
        add_box(bm, uv_l, col_l, 0.0, py, z_deck + 0.035, L_deck, plank_d * 0.90, 0.07, deck_col, skip_bottom=False)
    # Ceinture de terrasse + escalier d'accès 2 marches à droite/centre
    add_box(bm, uv_l, col_l, 0.0, y_front + 0.04, z_deck - 0.03, L_deck + 0.04, 0.08, 0.14, rail_col, skip_bottom=False)
    step_x = 0.24 * L_deck
    add_box(bm, uv_l, col_l, step_x, y_front - 0.22, 0.55 * z_deck, 1.35, 0.36, 0.08, deck_col, skip_bottom=False)
    add_box(bm, uv_l, col_l, step_x, y_front - 0.48, 0.25 * z_deck, 1.35, 0.36, 0.08, deck_col, skip_bottom=False)
    # Poteaux porteurs d'auvent + garde-corps à barreaux bois (avec passage ouvert devant l'escalier)
    post_xs = [-0.47 * L_deck + i * (0.94 * L_deck / max(1, n_posts - 1)) for i in range(n_posts)]
    for px in post_xs:
        add_box(bm, uv_l, col_l, px, y_front + 0.08, 0.5 * (z_deck + z_post_top), 0.11, 0.11, z_post_top - z_deck, rail_col)
    z_rail = z_deck + 0.88
    # Garde-corps latéraux gauche et droit
    for sx in (-0.48 * L_deck, 0.48 * L_deck):
        add_box(bm, uv_l, col_l, sx, y_center, z_rail, 0.07, deck_d - 0.12, 0.06, rail_col)
        add_box(bm, uv_l, col_l, sx, y_center, z_deck + 0.46, 0.05, deck_d - 0.12, 0.05, rail_col)
    # Garde-corps frontal côté gauche (laisse l'ouverture escalier à droite)
    left_w = 0.58 * L_deck
    left_cx = -0.5 * L_deck + 0.5 * left_w + 0.04
    add_box(bm, uv_l, col_l, left_cx, y_front + 0.08, z_rail, left_w, 0.07, 0.06, rail_col)
    add_box(bm, uv_l, col_l, left_cx, y_front + 0.08, z_deck + 0.24, left_w, 0.05, 0.05, rail_col)
    n_bal = max(4, int(left_w / 0.24))
    for b in range(n_bal):
        bx = left_cx - 0.45 * left_w + (b / max(1, n_bal - 1)) * (0.90 * left_w)
        add_box(bm, uv_l, col_l, bx, y_front + 0.08, z_deck + 0.55, 0.04, 0.04, 0.62, rail_col)


def finalize_node(name, bm_body, bm_glass, mat_body, mat_glass):
    parent = bpy.data.objects.new(name, None)
    bpy.context.collection.objects.link(parent)

    for suffix, bm, mat in (("Body", bm_body, mat_body), ("Glass", bm_glass, mat_glass)):
        if len(bm.faces) == 0:
            bm.free()
            continue
        bm.normal_update()
        me = bpy.data.meshes.new(f"{name}_{suffix}")
        bm.to_mesh(me)
        bm.free()
        if me.color_attributes and "Color" in me.color_attributes:
            me.color_attributes.active_color = me.color_attributes["Color"]
            me.color_attributes.render_color_index = me.color_attributes.find("Color")
        obj = bpy.data.objects.new(f"{name}_{suffix}", me)
        obj.data.materials.append(mat)
        obj.parent = parent
        bpy.context.collection.objects.link(obj)
    return parent


def new_bm():
    bm = bmesh.new()
    uv = bm.loops.layers.uv.verify()
    return bm, uv, None


def build_cabanon_bois_landais(mat_body, mat_glass):
    bm, uv, col = new_bm()
    bmg, uvg, colg = new_bm()
    L, W, deck_d = 8.2, 4.0, 2.35
    z0, ze, zr = 0.34, 2.74, 3.52
    add_box(bm, uv, col, 0.0, 0.0, 0.5 * z0, L * 0.94, W * 0.92, z0, PAL["plinth"])
    add_gable_prism(bm, uv, col, L, W, z0, ze, zr, PAL["pine_warm"], PAL["pine_rib"], PAL["deck_dark"], batten_step=0.44)
    add_veranda_deck(bm, uv, col, L * 0.96, -0.5 * W, deck_d, z0, PAL["deck_wood"], PAL["deck_dark"], n_posts=4, z_post_top=2.52)
    # Toit 2 pans ardoise prolongeant l'auvent au-dessus de toute la terrasse bois !
    add_pitched_roof(bm, uv, col, L, -0.5 * W - deck_d - 0.18, 0.5 * W + 0.28, 2.50, zr, PAL["roof_slate"], PAL["trim_anth"], thick=0.11, overhang_x=0.34)
    # Grande baie vitrée + 2 fenêtres à volets bois foncé
    add_french_door(bm, uv, col, bmg, uvg, colg, 0.45, -0.5 * W, z0 + 0.05, 2.15, 2.05, PAL["trim_anth"])
    add_french_door(bm, uv, col, bmg, uvg, colg, -2.35, -0.5 * W, z0 + 0.88, 1.15, 1.15, PAL["trim_anth"], shutter_col=PAL["deck_dark"])
    add_french_door(bm, uv, col, bmg, uvg, colg, 2.75, -0.5 * W, z0 + 0.88, 0.95, 1.15, PAL["trim_anth"], shutter_col=PAL["deck_dark"])
    return finalize_node("Cabanon_Bois_Landais", bm, bmg, mat_body, mat_glass)


def build_cottage_oceane(mat_body, mat_glass):
    bm, uv, col = new_bm()
    bmg, uvg, colg = new_bm()
    L, W, deck_d = 8.0, 4.0, 2.30
    z0, ze, zr = 0.34, 2.72, 3.38
    add_box(bm, uv, col, 0.0, 0.0, 0.5 * z0, L * 0.94, W * 0.92, z0, PAL["plinth"])
    add_gable_prism(bm, uv, col, L, W, z0, ze, zr, PAL["oceane_blue"], PAL["trim_white"], PAL["trim_white"], batten_step=0.46)
    add_veranda_deck(bm, uv, col, L * 0.94, -0.5 * W, deck_d, z0, PAL["deck_wood"], PAL["trim_white"], n_posts=3, z_post_top=2.56)
    # Pergola claire à claire-voie au-dessus de la terrasse
    y_f = -0.5 * W - deck_d + 0.08
    add_box(bm, uv, col, 0.0, y_f, 2.58, L * 0.94, 0.10, 0.12, PAL["trim_white"])
    for k in range(11):
        lx = -0.44 * L + (k / 10.0) * (0.88 * L)
        add_box(bm, uv, col, lx, -0.5 * W - 0.5 * deck_d, 2.66, 0.06, deck_d, 0.08, PAL["deck_wood"])
    add_pitched_roof(bm, uv, col, L, -0.5 * W - 0.30, 0.5 * W + 0.30, ze, zr, PAL["roof_zinc"], PAL["trim_white"], thick=0.10, overhang_x=0.30)
    add_french_door(bm, uv, col, bmg, uvg, colg, 0.30, -0.5 * W, z0 + 0.05, 2.10, 2.05, PAL["trim_white"])
    add_french_door(bm, uv, col, bmg, uvg, colg, -2.30, -0.5 * W, z0 + 0.86, 1.15, 1.15, PAL["trim_white"], shutter_col=PAL["oceane_sage"])
    add_french_door(bm, uv, col, bmg, uvg, colg, 2.65, -0.5 * W, z0 + 0.86, 0.95, 1.15, PAL["trim_white"])
    return finalize_node("Cottage_Oceane_Terrasse", bm, bmg, mat_body, mat_glass)


def build_paillote_chaume(mat_body, mat_glass):
    bm, uv, col = new_bm()
    bmg, uvg, colg = new_bm()
    L, W, deck_d = 7.8, 4.0, 2.40
    z0, ze, zr = 0.38, 2.68, 3.68
    add_box(bm, uv, col, 0.0, 0.0, 0.5 * z0, L * 0.92, W * 0.90, z0, PAL["deck_dark"])
    add_gable_prism(bm, uv, col, L, W, z0, ze, zr, PAL["sand_wood"], PAL["sand_rib"], PAL["pine_rib"], batten_step=0.52)
    add_veranda_deck(bm, uv, col, L * 0.96, -0.5 * W, deck_d, z0, PAL["deck_wood"], PAL["pine_rib"], n_posts=4, z_post_top=2.44)
    # Épaisse toiture de chaume/roseau des Landes couvrant cottage + auvent de terrasse
    add_pitched_roof(bm, uv, col, L, -0.5 * W - deck_d - 0.24, 0.5 * W + 0.36, 2.42, zr, PAL["roof_thatch"], PAL["thatch_dk"], thick=0.22, overhang_x=0.42)
    add_french_door(bm, uv, col, bmg, uvg, colg, 0.20, -0.5 * W, z0 + 0.05, 2.20, 2.02, PAL["pine_rib"])
    add_french_door(bm, uv, col, bmg, uvg, colg, -2.35, -0.5 * W, z0 + 0.84, 1.10, 1.12, PAL["pine_rib"], shutter_col=PAL["pine_warm"])
    return finalize_node("Paillote_Chaume_Landaise", bm, bmg, mat_body, mat_glass)


def build_cottage_premium_solaire(mat_body, mat_glass):
    bm, uv, col = new_bm()
    bmg, uvg, colg = new_bm()
    L, W, deck_d = 9.0, 4.2, 2.35
    z0, ze = 0.34, 2.92
    add_box(bm, uv, col, 0.0, 0.0, 0.5 * z0, L * 0.95, W * 0.92, z0, PAL["plinth"])
    add_gable_prism(bm, uv, col, L, W, z0, ze, ze, PAL["charred_wd"], PAL["charred_rib"], PAL["trim_anth"], batten_step=0.38)
    # Bandeau bois miel chaleureux encadrant la loggia avant
    add_box(bm, uv, col, -2.8, -0.5 * W - 0.03, 0.5 * (z0 + ze), 2.4, 0.08, ze - z0, PAL["pine_warm"])
    add_veranda_deck(bm, uv, col, L * 0.96, -0.5 * W, deck_d, z0, PAL["deck_wood"], PAL["trim_anth"], n_posts=4, z_post_top=2.84)
    # Casquette architecturale + brise-soleil bois au-dessus de la terrasse
    add_box(bm, uv, col, 0.0, -0.15, ze + 0.10, L + 0.45, W + 0.65, 0.20, PAL["trim_anth"], skip_bottom=False)
    add_box(bm, uv, col, 0.0, -0.5 * W - deck_d + 0.08, 2.88, L + 0.35, 0.14, 0.16, PAL["trim_anth"])
    for k in range(13):
        lx = -0.46 * L + (k / 12.0) * (0.92 * L)
        add_box(bm, uv, col, lx, -0.5 * W - 0.5 * deck_d, 2.88, 0.05, deck_d - 0.10, 0.10, PAL["pine_warm"])
    # 6 panneaux solaires photovoltaïques inclinés sur le toit
    for ix in range(3):
        for iy in range(2):
            px = -2.6 + ix * 2.6
            py = -0.85 + iy * 1.75
            add_box(bm, uv, col, px, py, ze + 0.25, 2.25, 1.42, 0.05, PAL["solar_frame"], rx=-0.12)
            add_box(bm, uv, col, px, py, ze + 0.27, 2.15, 1.32, 0.04, PAL["solar_cell"], rx=-0.12)
    # Grande baie panoramique coulissante 3 vantaux
    add_french_door(bm, uv, col, bmg, uvg, colg, 0.85, -0.5 * W, z0 + 0.05, 3.20, 2.18, PAL["trim_anth"])
    add_french_door(bm, uv, col, bmg, uvg, colg, -2.75, -0.5 * W, z0 + 0.85, 1.25, 1.20, PAL["trim_anth"])
    return finalize_node("Cottage_Premium_Solaire", bm, bmg, mat_body, mat_glass)


def build_cabanon_rangement(mat_body, mat_glass):
    bm, uv, col = new_bm()
    bmg, uvg, colg = new_bm()
    L, W = 2.2, 1.85
    z0, ze, zr = 0.08, 2.02, 2.46
    add_box(bm, uv, col, 0.0, 0.0, 0.5 * z0, L + 0.08, W + 0.08, z0, PAL["plinth"])
    add_gable_prism(bm, uv, col, L, W, z0, ze, zr, PAL["pine_warm"], PAL["pine_rib"], PAL["deck_dark"], batten_step=0.36)
    add_pitched_roof(bm, uv, col, L, -0.5 * W - 0.18, 0.5 * W + 0.18, ze, zr, PAL["roof_slate"], PAL["deck_dark"], thick=0.08, overhang_x=0.18)
    # Porte bois à barres en Z & pentures noires + petite lucarne vitrée
    add_box(bm, uv, col, -0.25, -0.5 * W - 0.02, z0 + 0.90, 0.88, 0.05, 1.76, PAL["deck_wood"])
    for hz in (z0 + 0.35, z0 + 1.45):
        add_box(bm, uv, col, -0.45, -0.5 * W - 0.045, hz, 0.38, 0.02, 0.05, PAL["trim_anth"])
    add_french_door(bm, uv, col, bmg, uvg, colg, 0.58, -0.5 * W, z0 + 1.02, 0.46, 0.52, PAL["deck_dark"])
    return finalize_node("Cabanon_Rangement_Bois", bm, bmg, mat_body, mat_glass)


def export_glb(filepath, use_selection=False):
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format="GLB",
        export_image_format="WEBP",
        export_image_quality=88,
        use_selection=use_selection,
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    atlas_img = build_atlas_image()
    mat_body = make_mat("Cabanon_Landais_Body", atlas_img, roughness=0.80, metallic=0.04)
    mat_glass = make_mat("Cabanon_Landais_Glass", atlas_img, roughness=0.12, metallic=0.22)

    n1 = build_cabanon_bois_landais(mat_body, mat_glass)
    n2 = build_cottage_oceane(mat_body, mat_glass)
    n3 = build_paillote_chaume(mat_body, mat_glass)
    n4 = build_cottage_premium_solaire(mat_body, mat_glass)
    n5 = build_cabanon_rangement(mat_body, mat_glass)

    # Espacer les 5 racines dans le pack (loadPack recentre chaque noeud sur son bbox min.y=0)
    offsets = [-24.0, -12.0, 0.0, 12.0, 22.0]
    for node, ox in zip((n1, n2, n3, n4, n5), offsets):
        node.location.x = ox
    bpy.context.view_layer.update()
    export_glb(OUT_PACK, use_selection=False)

    # Export unitaire centré à l'origine pour public_v2/models/mobil_home.glb
    bpy.ops.object.select_all(action="DESELECT")
    n1.location.x = 0.0
    bpy.context.view_layer.update()
    n1.select_set(True)
    for ch in n1.children:
        ch.select_set(True)
    export_glb(OUT_MOBIL, use_selection=True)

    kb_pack = os.path.getsize(OUT_PACK) / 1024.0
    kb_mob = os.path.getsize(OUT_MOBIL) / 1024.0
    print(f"[OK] {OUT_PACK} ({kb_pack:.1f} KB)")
    print(f"[OK] {OUT_MOBIL} ({kb_mob:.1f} KB)")


if __name__ == "__main__":
    main()
