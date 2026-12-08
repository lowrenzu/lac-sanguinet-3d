"""Procedurally generate 6 showroom-grade Sanguinet / Landes 3D house archetypes
into one compact Draco-compressed instancing pack:

  public/houses_v2/sanguinet_houses_lod1.glb

Architecture:
- 6 archetypes (front = -Y in Blender -> +Z in Three.js after export_yup=True):
    House_0: Villa Landaise Traditionnelle R+0 (auvent bois, volets battants, chaines d'angle)
    House_1: Villa Cote d'Argent Contemporaine R+0 (large baie vitree, garage sectionnel, porche)
    House_2: Maison Forestiere Pin des Landes R+0 (toit 2 pentes pignon bois, pergola 3 poteaux)
    House_3: Maison de Bourg Landaise R+1 (bandeau pierre, garde-corps fer forge, portes-fenetres)
    House_4: Villa Arcachonnaise / Basque R+1 (toit pignon debordant aisseliers, balcon etage bois)
    House_5: Annexe / Garage / Cabanon Landais (petite emprise, toit 2 pentes, porte garage + fenetre)
- Each house -> 5 shared-material sub-meshes (30 meshes total, 5 materials, 0 images):
    * House_i_Wall   (plaster walls, metric 2m UVs, NO COLOR_0 -> tinted via instanceColor)
    * House_i_Roof   (fall-line slope UVs * 0.28, NO COLOR_0 -> tinted via instanceColor)
    * House_i_Accent (3D shutters, doors, wood posts/pergola/gable cladding, NO COLOR_0 -> tinted via instanceColor)
    * House_i_Trim   (stone plinth down to Z=-0.35, quoins, sills, frames, fascia, ridge/hip caps, gutters, iron rails, chimney -> COLOR_0)
    * House_i_Glass  (0.12m recessed 3D panes, NO COLOR_0 -> reflective & night-emissive in Three.js)

Run via:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python tools/build_houses_pack_v2.py
"""

import os
import math
import bpy
import bmesh
from mathutils import Vector, Matrix

V2_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
OUT_DIR = os.path.join(V2_ROOT, "public_v2", "houses_v2")
OUT_PACK = os.path.join(OUT_DIR, "sanguinet_houses_lod1.glb")
SCRATCH_DIR = os.path.abspath(
    r"C:\Users\funky\.gemini\antigravity\brain\4d55f14a-466f-431f-8423-20da8235c674\scratch\houses_v2"
)

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(SCRATCH_DIR, exist_ok=True)

# Linear RGBA vertex colors for House_i_Trim
TRIM_COL = {
    "plinth":    (0.42, 0.38, 0.32, 1.0),   # soubassement pierre calcaire
    "stone":     (0.74, 0.70, 0.62, 1.0),   # appuis, linteaux, chaines d'angle, bandeau
    "frame":     (0.86, 0.84, 0.80, 1.0),   # menuiseries & meneaux blancs
    "frame_dk":  (0.06, 0.07, 0.09, 1.0),   # menuiseries gris anthracite contemporain
    "fascia":    (0.78, 0.75, 0.69, 1.0),   # bandeau rive / sous-face
    "fascia_dk": (0.10, 0.12, 0.15, 1.0),   # rive anthracite
    "fascia_wd": (0.28, 0.16, 0.08, 1.0),   # rive bois fonce
    "ridge":     (0.56, 0.24, 0.14, 1.0),   # faitieres & aretiers terre cuite
    "zinc":      (0.32, 0.35, 0.39, 1.0),   # gouttieres & descentes zinc
    "iron":      (0.03, 0.035, 0.04, 1.0),  # garde-corps fer forge & pentures
    "garage":    (0.68, 0.69, 0.71, 1.0),   # porte de garage sectionnelle nervuree
    "chimney":   (0.70, 0.65, 0.58, 1.0),   # souche cheminee enduite
    "pot":       (0.46, 0.19, 0.11, 1.0),   # mitron terre cuite
    "step":      (0.48, 0.45, 0.40, 1.0),   # marche perron pierre
}


def reset_empty():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def add_quad_uv(bm, uv_layer, p0, p1, p2, p3, uv0, uv1, uv2, uv3, col_layer=None, rgba=None):
    vs = [bm.verts.new(p) for p in (p0, p1, p2, p3)]
    f = bm.faces.new(vs)
    f.smooth = False
    uvs = (uv0, uv1, uv2, uv3)
    for idx, lp in enumerate(f.loops):
        lp[uv_layer].uv = uvs[idx]
        if col_layer is not None and rgba is not None:
            lp[col_layer] = rgba
    return f


def add_tri_uv(bm, uv_layer, p0, p1, p2, uv0, uv1, uv2, col_layer=None, rgba=None):
    vs = [bm.verts.new(p) for p in (p0, p1, p2)]
    f = bm.faces.new(vs)
    f.smooth = False
    uvs = (uv0, uv1, uv2)
    for idx, lp in enumerate(f.loops):
        lp[uv_layer].uv = uvs[idx]
        if col_layer is not None and rgba is not None:
            lp[col_layer] = rgba
    return f


def add_box(bm, uv_layer, cx, cy, cz, sx, sy, sz, rot_z=0.0, rot_x=0.0, uv_scale=0.5, col_layer=None, rgba=None):
    hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
    # Vertices in local box space
    pts = [
        Vector((-hx, -hy, -hz)), Vector((hx, -hy, -hz)), Vector((hx, hy, -hz)), Vector((-hx, hy, -hz)),
        Vector((-hx, -hy,  hz)), Vector((hx, -hy,  hz)), Vector((hx, hy,  hz)), Vector((-hx, hy,  hz)),
    ]
    mat = Matrix.Translation((cx, cy, cz)) @ Matrix.Rotation(rot_z, 4, "Z") @ Matrix.Rotation(rot_x, 4, "X")
    wpts = [mat @ p for p in pts]
    faces = [
        (0, 1, 5, 4, sx, sz),  # -Y front
        (1, 2, 6, 5, sy, sz),  # +X right
        (2, 3, 7, 6, sx, sz),  # +Y back
        (3, 0, 4, 7, sy, sz),  # -X left
        (4, 5, 6, 7, sx, sy),  # +Z top
        (3, 2, 1, 0, sx, sy),  # -Z bottom
    ]
    for a, b, c, d, uw, vh in faces:
        u1 = max(0.05, uw * uv_scale)
        v1 = max(0.05, vh * uv_scale)
        add_quad_uv(
            bm, uv_layer, wpts[a], wpts[b], wpts[c], wpts[d],
            (0.0, 0.0), (u1, 0.0), (u1, v1), (0.0, v1),
            col_layer=col_layer, rgba=rgba,
        )


def add_oriented_prism(bm, uv_layer, p0, p1, width, height, col_layer=None, rgba=None):
    """Box connecting p0 to p1 in 3D with cross-section (width horizontal perp, height Z-like)."""
    dvec = p1 - p0
    length = dvec.length
    if length < 1e-4:
        return
    tdir = dvec / length
    up_ref = Vector((0, 0, 1)) if abs(tdir.z) < 0.95 else Vector((1, 0, 0))
    right = tdir.cross(up_ref).normalized() * (width * 0.5)
    up = right.cross(tdir).normalized() * (height * 0.5)
    c_verts = [
        p0 - right - up, p0 + right - up, p0 + right + up, p0 - right + up,
        p1 - right - up, p1 + right - up, p1 + right + up, p1 - right + up,
    ]
    quads = [
        (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0),
        (3, 0, 1, 2), (4, 7, 6, 5),
    ]
    for a, b, c, d in quads:
        add_quad_uv(
            bm, uv_layer, c_verts[a], c_verts[b], c_verts[c], c_verts[d],
            (0.0, 0.0), (1.0, 0.0), (1.0, 1.0), (0.0, 1.0),
            col_layer=col_layer, rgba=rgba,
        )


def add_wall_strip_with_openings(
    bm_wall, uv_wall,
    bm_trim, uv_trim, col_trim,
    bm_glass, uv_glass,
    bm_acc, uv_acc,
    p0, p1, z_bot, z_top, openings,
    frame_rgba=TRIM_COL["frame"],
):
    """
    Build one facade rectangle from p0->p1 (CCW seen from +Z) with z_bot..z_top,
    subdivided cleanly into solid wall panels around any recessed openings.
    openings: list of dicts { u_c, w, z0, z1, kind='window'|'french'|'door'|'garage', shutter=True }
    """
    dx = p1.x - p0.x
    dy = p1.y - p0.y
    L = math.hypot(dx, dy)
    if L < 0.1 or z_top <= z_bot + 0.05:
        return
    T = Vector((dx / L, dy / L, 0.0))
    Z = Vector((0.0, 0.0, 1.0))
    # Outward normal = T x Z
    N = Vector((T.y, -T.x, 0.0))
    yaw = math.atan2(-T.x, T.y)  # box -Y aligns with N? wait check: N=(T.y, -T.x)
    # Use world coordinates directly via p0 + T*u + N*off + Z*z so zero rotation confusion!

    def wp(u, off_n, z):
        return Vector((p0.x, p0.y, 0.0)) + T * u + N * off_n + Z * z

    def wall_rect(u0, u1, zb, zt):
        if u1 - u0 < 0.02 or zt - zb < 0.02:
            return
        add_quad_uv(
            bm_wall, uv_wall,
            wp(u0, 0.0, zb), wp(u1, 0.0, zb), wp(u1, 0.0, zt), wp(u0, 0.0, zt),
            (u0 * 0.5, zb * 0.5), (u1 * 0.5, zb * 0.5), (u1 * 0.5, zt * 0.5), (u0 * 0.5, zt * 0.5),
        )

    def box_local(bm_dst, uv_dst, u_c, off_n, z_c, su, sn, sz, cl=None, rgba=None):
        hu, hn, hz = su * 0.5, sn * 0.5, sz * 0.5
        def p(du, dn, dz):
            return wp(u_c + du, off_n + dn, z_c + dz)
        pts = [
            p(-hu, -hn, -hz), p(hu, -hn, -hz), p(hu, hn, -hz), p(-hu, hn, -hz),
            p(-hu, -hn,  hz), p(hu, -hn,  hz), p(hu, hn,  hz), p(-hu, hn,  hz),
        ]
        # Note: +off_n is outward N (= front), T is +X-local
        faces = [
            (1, 0, 4, 5, su, sz),  # -N
            (2, 1, 5, 6, sn, sz),  # +T
            (3, 2, 6, 7, su, sz),  # +N (outward!)
            (0, 3, 7, 4, sn, sz),  # -T
            (4, 7, 6, 5, su, sn),  # +Z
            (0, 1, 2, 3, su, sn),  # -Z
        ]
        for a, b, c, d, uw, vh in faces:
            add_quad_uv(
                bm_dst, uv_dst, pts[a], pts[b], pts[c], pts[d],
                (0.0, 0.0), (max(0.05, uw * 0.5), 0.0), (max(0.05, uw * 0.5), max(0.05, vh * 0.5)), (0.0, max(0.05, vh * 0.5)),
                col_layer=cl, rgba=rgba,
            )

    if not openings:
        wall_rect(0.0, L, z_bot, z_top)
        return

    ops = sorted(openings, key=lambda o: o["u_c"])
    cur_u = 0.0
    depth = 0.14
    for op in ops:
        ou0 = max(0.18, op["u_c"] - op["w"] * 0.5)
        ou1 = min(L - 0.18, op["u_c"] + op["w"] * 0.5)
        oz0 = max(z_bot, op["z0"])
        oz1 = min(z_top - 0.14, op["z1"])
        if ou0 <= cur_u + 0.04 or ou1 <= ou0 + 0.2:
            continue
        # Solid wall left of opening
        wall_rect(cur_u, ou0, z_bot, z_top)
        # Solid wall above and below opening
        wall_rect(ou0, ou1, oz1, z_top)
        wall_rect(ou0, ou1, z_bot, oz0)
        cur_u = ou1

        # Recessed reveal quads (top, bottom, left, right) in wall/trim so opening is watertight 3D!
        # Top soffit (-Z), bottom sill reveal (+Z), left jamb (+T), right jamb (-T)
        add_quad_uv(bm_wall, uv_wall, wp(ou1, 0.0, oz1), wp(ou0, 0.0, oz1), wp(ou0, -depth, oz1), wp(ou1, -depth, oz1),
                    (0, 0), (1, 0), (1, 0.15), (0, 0.15))
        add_quad_uv(bm_wall, uv_wall, wp(ou0, 0.0, oz0), wp(ou1, 0.0, oz0), wp(ou1, -depth, oz0), wp(ou0, -depth, oz0),
                    (0, 0), (1, 0), (1, 0.15), (0, 0.15))
        add_quad_uv(bm_wall, uv_wall, wp(ou0, -depth, oz0), wp(ou0, 0.0, oz0), wp(ou0, 0.0, oz1), wp(ou0, -depth, oz1),
                    (0, 0), (0.15, 0), (0.15, 1), (0, 1))
        add_quad_uv(bm_wall, uv_wall, wp(ou1, 0.0, oz0), wp(ou1, -depth, oz0), wp(ou1, -depth, oz1), wp(ou1, 0.0, oz1),
                    (0, 0), (0.15, 0), (0.15, 1), (0, 1))

        # Back plane & mullions/frames at -0.11m inset
        kind = op.get("kind", "window")
        uc = 0.5 * (ou0 + ou1)
        ow = ou1 - ou0
        oh = oz1 - oz0
        zc = 0.5 * (oz0 + oz1)

        if kind == "door":
            # Solid oak/painted door slab recessed 0.11m + glazed top transom + stone lintel + threshold step
            box_local(bm_acc, uv_acc, uc, -0.11, oz0 + oh * 0.42, ow - 0.08, 0.05, oh * 0.84)
            add_quad_uv(bm_glass, uv_glass,
                        wp(ou0 + 0.06, -0.10, oz0 + oh * 0.84), wp(ou1 - 0.06, -0.10, oz0 + oh * 0.84),
                        wp(ou1 - 0.06, -0.10, oz1 - 0.05), wp(ou0 + 0.06, -0.10, oz1 - 0.05),
                        (0, 0), (1, 0), (1, 1), (0, 1))
            box_local(bm_trim, uv_trim, uc, 0.01, oz1 + 0.06, ow + 0.18, 0.07, 0.11, col_trim, TRIM_COL["stone"])
            box_local(bm_trim, uv_trim, uc, 0.24, z_bot + 0.08, ow + 0.34, 0.50, 0.16, col_trim, TRIM_COL["step"])
            if z_bot < 0.45:
                box_local(bm_trim, uv_trim, uc, 0.44, z_bot + 0.04, ow + 0.50, 0.42, 0.08, col_trim, TRIM_COL["step"])
        elif kind == "garage":
            # Ribbed sectional garage door recessed 0.12m + stone lintel
            box_local(bm_trim, uv_trim, uc, -0.11, zc, ow - 0.04, 0.05, oh - 0.04, col_trim, TRIM_COL["garage"])
            # 4 horizontal relief slats on garage door
            for r_i in range(1, 5):
                rz = oz0 + (oh * r_i) / 5.0
                box_local(bm_trim, uv_trim, uc, -0.075, rz, ow - 0.06, 0.025, 0.035, col_trim, TRIM_COL["frame_dk"])
            box_local(bm_trim, uv_trim, uc, 0.01, oz1 + 0.06, ow + 0.22, 0.08, 0.14, col_trim, TRIM_COL["stone"])
        else:
            # Recessed window / French window glass + frame + mullions + stone sill + lintel
            add_quad_uv(bm_glass, uv_glass,
                        wp(ou0 + 0.03, -0.12, oz0 + 0.03), wp(ou1 - 0.03, -0.12, oz0 + 0.03),
                        wp(ou1 - 0.03, -0.12, oz1 - 0.03), wp(ou0 + 0.03, -0.12, oz1 - 0.03),
                        (0, 0), (1, 0), (1, 1), (0, 1))
            # Outer perimeter casing at -0.10m + center mullion + transom bar
            box_local(bm_trim, uv_trim, ou0 + 0.035, -0.10, zc, 0.07, 0.05, oh, col_trim, frame_rgba)
            box_local(bm_trim, uv_trim, ou1 - 0.035, -0.10, zc, 0.07, 0.05, oh, col_trim, frame_rgba)
            box_local(bm_trim, uv_trim, uc, -0.10, oz1 - 0.035, ow, 0.05, 0.07, col_trim, frame_rgba)
            box_local(bm_trim, uv_trim, uc, -0.10, oz0 + 0.035, ow, 0.05, 0.07, col_trim, frame_rgba)
            box_local(bm_trim, uv_trim, uc, -0.095, zc, 0.05, 0.05, oh - 0.04, col_trim, frame_rgba)
            if ow > 2.0:
                box_local(bm_trim, uv_trim, uc - ow * 0.24, -0.095, zc, 0.045, 0.05, oh - 0.04, col_trim, frame_rgba)
                box_local(bm_trim, uv_trim, uc + ow * 0.24, -0.095, zc, 0.045, 0.05, oh - 0.04, col_trim, frame_rgba)
            elif kind != "french":
                box_local(bm_trim, uv_trim, uc, -0.095, zc + 0.05, ow - 0.06, 0.04, 0.04, col_trim, frame_rgba)

            # Protruding stone sill & lintel
            if kind != "french":
                box_local(bm_trim, uv_trim, uc, 0.025, oz0 - 0.03, ow + 0.16, 0.18, 0.07, col_trim, TRIM_COL["stone"])
            else:
                box_local(bm_trim, uv_trim, uc, 0.04, oz0 - 0.04, ow + 0.24, 0.22, 0.09, col_trim, TRIM_COL["stone"])
                if op.get("railing", False):
                    # Wrought-iron balcony railing anchored across French window
                    rw = ow + 0.14
                    box_local(bm_trim, uv_trim, uc, 0.12, oz0 + 0.92, rw, 0.04, 0.04, col_trim, TRIM_COL["iron"])
                    box_local(bm_trim, uv_trim, uc, 0.12, oz0 + 0.12, rw, 0.03, 0.03, col_trim, TRIM_COL["iron"])
                    nb = max(5, int(round(rw / 0.18)))
                    for bi in range(nb):
                        bu = uc - rw * 0.47 + (bi / max(1, nb - 1)) * (rw * 0.94)
                        box_local(bm_trim, uv_trim, bu, 0.12, oz0 + 0.52, 0.025, 0.025, 0.80, col_trim, TRIM_COL["iron"])

            box_local(bm_trim, uv_trim, uc, 0.01, oz1 + 0.045, ow + 0.14, 0.06, 0.09, col_trim, TRIM_COL["stone"])

            # 3D Louvered shutters flanking the window
            if op.get("shutter", False):
                sw = min(0.42, ow * 0.44)
                for s_sign in (-1, 1):
                    su = (ou0 - sw * 0.5 - 0.02) if s_sign < 0 else (ou1 + sw * 0.5 + 0.02)
                    box_local(bm_acc, uv_acc, su, 0.025, zc, sw, 0.045, oh - 0.02)
                    # Horizontal Z-bars & iron pintles on shutter
                    box_local(bm_acc, uv_acc, su, 0.052, oz0 + oh * 0.22, sw - 0.04, 0.018, 0.055)
                    box_local(bm_acc, uv_acc, su, 0.052, oz0 + oh * 0.78, sw - 0.04, 0.018, 0.055)
                    box_local(bm_trim, uv_trim, su - s_sign * sw * 0.12, 0.055, oz0 + oh * 0.22, sw * 0.65, 0.015, 0.028, col_trim, TRIM_COL["iron"])
                    box_local(bm_trim, uv_trim, su - s_sign * sw * 0.12, 0.055, oz0 + oh * 0.78, sw * 0.65, 0.015, 0.028, col_trim, TRIM_COL["iron"])

    if cur_u < L - 0.02:
        wall_rect(cur_u, L, z_bot, z_top)


def push_roof_tri_fallline(bm, uv, p0, p1, p2, eave_a, eave_b, eave_z, inward_xy):
    ex = eave_b.x - eave_a.x
    ey = eave_b.y - eave_a.y
    elen = math.hypot(ex, ey) or 1.0
    ux, uy = ex / elen, ey / elen
    def uv_of(p):
        u_c = ((p.x - eave_a.x) * ux + (p.y - eave_a.y) * uy) * 0.28
        vh = (p.x - eave_a.x) * inward_xy.x + (p.y - eave_a.y) * inward_xy.y
        v_c = math.hypot(vh, p.z - eave_z) * 0.28
        return (u_c, v_c)
    add_tri_uv(bm, uv, p0, p1, p2, uv_of(p0), uv_of(p1), uv_of(p2))


def push_roof_quad_fallline(bm, uv, p0, p1, p2, p3, eave_a, eave_b, eave_z, inward_xy):
    push_roof_tri_fallline(bm, uv, p0, p1, p2, eave_a, eave_b, eave_z, inward_xy)
    push_roof_tri_fallline(bm, uv, p0, p2, p3, eave_a, eave_b, eave_z, inward_xy)


def build_hipped_roof(bm_roof, uv_roof, bm_trim, uv_trim, col_trim, w, d, eave_z, peak_z, overhang=0.45, fascia_col=TRIM_COL["fascia"]):
    hw, hd = w * 0.5, d * 0.5
    ew, ed = hw + overhang, hd + overhang
    ridge_half = max(0.25, ew - ed * 0.92)
    r0 = Vector((-ridge_half, 0.0, peak_z))
    r1 = Vector(( ridge_half, 0.0, peak_z))

    c_fl = Vector((-ew, -ed, eave_z))
    c_fr = Vector(( ew, -ed, eave_z))
    c_br = Vector(( ew,  ed, eave_z))
    c_bl = Vector((-ew,  ed, eave_z))

    # 4 roof slopes with exact fall-line UVs
    push_roof_quad_fallline(bm_roof, uv_roof, c_fl, c_fr, r1, r0, c_fl, c_fr, eave_z, Vector((0, 1)))
    push_roof_tri_fallline(bm_roof, uv_roof, c_fr, c_br, r1, c_fr, c_br, eave_z, Vector((-1, 0)))
    push_roof_quad_fallline(bm_roof, uv_roof, c_br, c_bl, r0, r1, c_br, c_bl, eave_z, Vector((0, -1)))
    push_roof_tri_fallline(bm_roof, uv_roof, c_bl, c_fl, r0, c_bl, c_fl, eave_z, Vector((1, 0)))

    # Soffit & perimeter fascia
    soff_z = eave_z - 0.10
    add_quad_uv(bm_trim, uv_trim, Vector((-ew, -ed, soff_z)), Vector((-ew, ed, soff_z)), Vector((ew, ed, soff_z)), Vector((ew, -ed, soff_z)),
                (0, 0), (1, 0), (1, 1), (0, 1), col_trim, fascia_col)
    for pa, pb in ((c_fl, c_fr), (c_fr, c_br), (c_br, c_bl), (c_bl, c_fl)):
        d2 = (pb - pa).normalized()
        n2 = Vector((d2.y, -d2.x, 0.0))
        add_oriented_prism(bm_trim, uv_trim, pa + n2 * 0.02 - Vector((0, 0, 0.05)), pb + n2 * 0.02 - Vector((0, 0, 0.05)), 0.06, 0.14, col_trim, fascia_col)

    # Terracotta ridge + 4 hip caps
    add_oriented_prism(bm_trim, uv_trim, r0 + Vector((-0.04, 0, 0.04)), r1 + Vector((0.04, 0, 0.04)), 0.22, 0.12, col_trim, TRIM_COL["ridge"])
    for corner, rpt in ((c_fl, r0), (c_fr, r1), (c_br, r1), (c_bl, r0)):
        add_oriented_prism(bm_trim, uv_trim, corner + Vector((0, 0, 0.03)), rpt + Vector((0, 0, 0.03)), 0.16, 0.09, col_trim, TRIM_COL["ridge"])

    # Zinc gutters (front & back) + 4 vertical downspouts
    for gy, y_sign in ((-ed - 0.06, -1), (ed + 0.06, 1)):
        add_oriented_prism(bm_trim, uv_trim, Vector((-ew, gy, eave_z - 0.09)), Vector((ew, gy, eave_z - 0.09)), 0.11, 0.08, col_trim, TRIM_COL["zinc"])
    for sx in (-hw + 0.12, hw - 0.12):
        for sy_w, sy_e in ((-hd - 0.05, -ed - 0.05), (hd + 0.05, ed + 0.05)):
            add_oriented_prism(bm_trim, uv_trim, Vector((sx, sy_e, eave_z - 0.10)), Vector((sx, sy_w, eave_z - 0.22)), 0.07, 0.07, col_trim, TRIM_COL["zinc"])
            add_oriented_prism(bm_trim, uv_trim, Vector((sx, sy_w, eave_z - 0.20)), Vector((sx, sy_w, 0.02)), 0.07, 0.07, col_trim, TRIM_COL["zinc"])


def build_gable_roof(bm_roof, uv_roof, bm_wall, uv_wall, bm_acc, uv_acc, bm_trim, uv_trim, col_trim, w, d, wall_h, eave_z, peak_z, overhang=0.52, gable_wood=False, fascia_col=TRIM_COL["fascia_wd"]):
    hw, hd = w * 0.5, d * 0.5
    ew, ed = hw + overhang * 0.85, hd + overhang
    r0 = Vector((-ew, 0.0, peak_z))
    r1 = Vector(( ew, 0.0, peak_z))

    c_fl = Vector((-ew, -ed, eave_z))
    c_fr = Vector(( ew, -ed, eave_z))
    c_br = Vector(( ew,  ed, eave_z))
    c_bl = Vector((-ew,  ed, eave_z))

    # 2 main roof slopes running full width
    push_roof_quad_fallline(bm_roof, uv_roof, c_fl, c_fr, r1, r0, c_fl, c_fr, eave_z, Vector((0, 1)))
    push_roof_quad_fallline(bm_roof, uv_roof, c_br, c_bl, r0, r1, c_br, c_bl, eave_z, Vector((0, -1)))

    # Underside roof soffit deck so eaves look solid from street level
    for sgn, yb, yt in ((-1, -ed, 0.0), (1, 0.0, ed)):
        p_a = Vector((-ew, yb, eave_z - 0.07 if sgn < 0 else peak_z - 0.07))
        p_b = Vector(( ew, yb, eave_z - 0.07 if sgn < 0 else peak_z - 0.07))
        p_c = Vector(( ew, yt, peak_z - 0.07 if sgn < 0 else eave_z - 0.07))
        p_d = Vector((-ew, yt, peak_z - 0.07 if sgn < 0 else eave_z - 0.07))
        add_quad_uv(bm_trim, uv_trim, p_a, p_d, p_c, p_b, (0, 0), (1, 0), (1, 1), (0, 1), col_trim, fascia_col)

    # Gable triangles at X = +hw and X = -hw overlapping cleanly with wall_h - 0.04 up to peak_z - 0.02
    z_gable_bot = wall_h - 0.04
    z_gable_top = peak_z - 0.02
    g_bm, g_uv = (bm_acc, uv_acc) if gable_wood else (bm_wall, uv_wall)
    # Right gable (+X)
    add_tri_uv(g_bm, g_uv, Vector((hw, -hd, z_gable_bot)), Vector((hw, hd, z_gable_bot)), Vector((hw, 0.0, z_gable_top)),
               (0.0, 0.0), (d * 0.5, 0.0), (d * 0.25, (z_gable_top - z_gable_bot) * 0.5))
    # Left gable (-X)
    add_tri_uv(g_bm, g_uv, Vector((-hw, hd, z_gable_bot)), Vector((-hw, -hd, z_gable_bot)), Vector((-hw, 0.0, z_gable_top)),
               (0.0, 0.0), (d * 0.5, 0.0), (d * 0.25, (z_gable_top - z_gable_bot) * 0.5))

    # Ridge cap + wooden bargeboards along gable edges
    add_oriented_prism(bm_trim, uv_trim, r0 + Vector((-0.03, 0, 0.04)), r1 + Vector((0.03, 0, 0.04)), 0.22, 0.12, col_trim, TRIM_COL["ridge"])
    for x_side, x_sign in ((-ew, -1), (ew, 1)):
        ra = Vector((x_side, -ed, eave_z - 0.04))
        rb = Vector((x_side,  ed, eave_z - 0.04))
        rp = Vector((x_side, 0.0, peak_z - 0.03))
        add_oriented_prism(bm_acc, uv_acc, ra, rp, 0.09, 0.18)
        add_oriented_prism(bm_acc, uv_acc, rb, rp, 0.09, 0.18)

    # Eave fascia + gutters + downspouts
    for gy, y_sign in ((-ed, -1), (ed, 1)):
        add_oriented_prism(bm_trim, uv_trim, Vector((-ew, gy, eave_z - 0.05)), Vector((ew, gy, eave_z - 0.05)), 0.06, 0.13, col_trim, fascia_col)
        add_oriented_prism(bm_trim, uv_trim, Vector((-ew, gy + y_sign * 0.06, eave_z - 0.09)), Vector((ew, gy + y_sign * 0.06, eave_z - 0.09)), 0.11, 0.08, col_trim, TRIM_COL["zinc"])
    for sx in (-hw + 0.15, hw - 0.15):
        for sy_w, sy_e in ((-hd - 0.05, -ed - 0.05), (hd + 0.05, ed + 0.05)):
            add_oriented_prism(bm_trim, uv_trim, Vector((sx, sy_e, eave_z - 0.10)), Vector((sx, sy_w, eave_z - 0.22)), 0.07, 0.07, col_trim, TRIM_COL["zinc"])
            add_oriented_prism(bm_trim, uv_trim, Vector((sx, sy_w, eave_z - 0.20)), Vector((sx, sy_w, 0.02)), 0.07, 0.07, col_trim, TRIM_COL["zinc"])


def add_chimney(bm_trim, uv_trim, col_trim, cx, cy, z_bot, z_top):
    cw = 0.62
    add_box(bm_trim, uv_trim, cx, cy, 0.5 * (z_bot + z_top), cw, cw, z_top - z_bot, col_layer=col_trim, rgba=TRIM_COL["chimney"])
    add_box(bm_trim, uv_trim, cx, cy, z_top + 0.04, cw + 0.12, cw + 0.12, 0.08, col_layer=col_trim, rgba=TRIM_COL["stone"])
    add_box(bm_trim, uv_trim, cx, cy, z_top + 0.17, 0.24, 0.24, 0.22, col_layer=col_trim, rgba=TRIM_COL["pot"])


def add_quoins(bm_trim, uv_trim, col_trim, hw, hd, z_bot, z_top):
    """Add alternating stone corner quoins on all 4 vertical building corners."""
    qh = 0.32
    n_steps = max(2, int((z_top - z_bot) / 0.44))
    for k in range(n_steps):
        qz = z_bot + 0.24 + k * ((z_top - z_bot - 0.34) / max(1, n_steps - 1))
        long_x = (k % 2 == 0)
        sx = 0.44 if long_x else 0.24
        sy = 0.24 if long_x else 0.44
        for sx_sign in (-1, 1):
            for sy_sign in (-1, 1):
                add_box(
                    bm_trim, uv_trim,
                    sx_sign * (hw - sx * 0.5 + 0.025),
                    sy_sign * (hd - sy * 0.5 + 0.025),
                    qz, sx, sy, qh,
                    col_layer=col_trim, rgba=TRIM_COL["stone"],
                )


def build_house_archetype(idx):
    # Create 5 bmeshes per house
    bm_wall = bmesh.new();  uv_wall  = bm_wall.loops.layers.uv.new("UVMap")
    bm_roof = bmesh.new();  uv_roof  = bm_roof.loops.layers.uv.new("UVMap")
    bm_acc  = bmesh.new();  uv_acc   = bm_acc.loops.layers.uv.new("UVMap")
    bm_trim = bmesh.new();  uv_trim  = bm_trim.loops.layers.uv.new("UVMap"); col_trim = bm_trim.loops.layers.color.new("Col")
    bm_gls  = bmesh.new();  uv_gls   = bm_gls.loops.layers.uv.new("UVMap")

    def add_perimeter_walls(w, d, z_bot, z_top, f_ops, r_ops, b_ops, l_ops, frame_rgba=TRIM_COL["frame"]):
        hw, hd = w * 0.5, d * 0.5
        c_fl = Vector((-hw, -hd, 0))
        c_fr = Vector(( hw, -hd, 0))
        c_br = Vector(( hw,  hd, 0))
        c_bl = Vector((-hw,  hd, 0))
        split_z = 2.95 if z_top > 4.5 else None
        for p0, p1, ops in ((c_fl, c_fr, f_ops), (c_fr, c_br, r_ops), (c_br, c_bl, b_ops), (c_bl, c_fl, l_ops)):
            if split_z is not None:
                low_ops = [o for o in ops if o["z0"] < split_z - 0.1]
                high_ops = [o for o in ops if o["z0"] >= split_z - 0.1]
                add_wall_strip_with_openings(
                    bm_wall, uv_wall, bm_trim, uv_trim, col_trim, bm_gls, uv_gls, bm_acc, uv_acc,
                    p0, p1, z_bot, split_z, low_ops, frame_rgba=frame_rgba,
                )
                add_wall_strip_with_openings(
                    bm_wall, uv_wall, bm_trim, uv_trim, col_trim, bm_gls, uv_gls, bm_acc, uv_acc,
                    p0, p1, split_z, z_top, high_ops, frame_rgba=frame_rgba,
                )
            else:
                add_wall_strip_with_openings(
                    bm_wall, uv_wall, bm_trim, uv_trim, col_trim, bm_gls, uv_gls, bm_acc, uv_acc,
                    p0, p1, z_bot, z_top, ops, frame_rgba=frame_rgba,
                )

    def add_plinth_and_roof_base(w, d):
        # Foundation buried cleanly down to Z = -0.35 m
        add_box(bm_trim, uv_trim, 0, 0, 0.005, w + 0.08, d + 0.08, 0.71, col_layer=col_trim, rgba=TRIM_COL["plinth"])

    if idx == 0:
        # House_0: Villa Landaise Traditionnelle (R+0)
        w, d, wh = 11.0, 8.2, 3.2
        add_plinth_and_roof_base(w, d)
        add_perimeter_walls(
            w, d, 0.34, wh,
            f_ops=[
                {"u_c": 2.2, "w": 1.25, "z0": 1.00, "z1": 2.38, "shutter": True},
                {"u_c": 5.5, "w": 1.25, "z0": 0.34, "z1": 2.48, "kind": "door"},
                {"u_c": 8.8, "w": 1.25, "z0": 1.00, "z1": 2.38, "shutter": True},
            ],
            r_ops=[{"u_c": 2.3, "w": 1.15, "z0": 1.00, "z1": 2.35, "shutter": True}, {"u_c": 5.9, "w": 1.15, "z0": 1.00, "z1": 2.35, "shutter": True}],
            b_ops=[{"u_c": 2.5, "w": 1.25, "z0": 1.00, "z1": 2.38, "shutter": True}, {"u_c": 5.5, "w": 2.20, "z0": 0.38, "z1": 2.42, "kind": "french"}, {"u_c": 8.5, "w": 1.25, "z0": 1.00, "z1": 2.38, "shutter": True}],
            l_ops=[{"u_c": 2.3, "w": 1.15, "z0": 1.00, "z1": 2.35, "shutter": True}, {"u_c": 5.9, "w": 1.15, "z0": 1.00, "z1": 2.35, "shutter": True}],
        )
        add_quoins(bm_trim, uv_trim, col_trim, w * 0.5, d * 0.5, 0.36, wh - 0.12)
        build_hipped_roof(bm_roof, uv_roof, bm_trim, uv_trim, col_trim, w, d, wh - 0.02, wh + 1.85, overhang=0.45)
        # Front covered timber porch (auvent landais) at Y = -d/2
        hd = d * 0.5
        for px in (-1.25, 1.25):
            add_box(bm_acc, uv_acc, px, -hd - 1.25, 1.22, 0.14, 0.14, 2.44)
        add_box(bm_acc, uv_acc, 0.0, -hd - 1.25, 2.42, 2.8, 0.14, 0.14)
        p_a = Vector((-1.6, -hd - 1.45, 2.36))
        p_b = Vector(( 1.6, -hd - 1.45, 2.36))
        p_c = Vector(( 1.6, -hd + 0.05, 2.95))
        p_d = Vector((-1.6, -hd + 0.05, 2.95))
        push_roof_quad_fallline(bm_roof, uv_roof, p_a, p_b, p_c, p_d, p_a, p_b, 2.36, Vector((0, 1)))
        add_oriented_prism(bm_trim, uv_trim, p_a - Vector((0, 0, 0.04)), p_b - Vector((0, 0, 0.04)), 0.05, 0.10, col_trim, TRIM_COL["fascia"])
        add_chimney(bm_trim, uv_trim, col_trim, 2.1, 0.4, wh + 0.8, wh + 2.45)

    elif idx == 1:
        # House_1: Villa Cote d'Argent Contemporaine (R+0)
        w, d, wh = 12.0, 8.6, 3.3
        add_plinth_and_roof_base(w, d)
        add_perimeter_walls(
            w, d, 0.34, wh,
            f_ops=[
                {"u_c": 2.3, "w": 2.60, "z0": 0.34, "z1": 2.48, "kind": "garage"},
                {"u_c": 5.5, "w": 1.15, "z0": 0.34, "z1": 2.50, "kind": "door"},
                {"u_c": 9.1, "w": 3.00, "z0": 0.42, "z1": 2.50, "kind": "french"},
            ],
            r_ops=[{"u_c": 2.8, "w": 1.40, "z0": 0.95, "z1": 2.42}, {"u_c": 6.2, "w": 1.40, "z0": 0.95, "z1": 2.42}],
            b_ops=[{"u_c": 3.0, "w": 1.60, "z0": 0.95, "z1": 2.42}, {"u_c": 6.4, "w": 2.80, "z0": 0.42, "z1": 2.50, "kind": "french"}, {"u_c": 9.8, "w": 1.40, "z0": 0.95, "z1": 2.42}],
            l_ops=[{"u_c": 2.8, "w": 1.40, "z0": 0.95, "z1": 2.42}, {"u_c": 6.2, "w": 1.20, "z0": 1.15, "z1": 2.42}],
            frame_rgba=TRIM_COL["frame_dk"],
        )
        build_hipped_roof(bm_roof, uv_roof, bm_trim, uv_trim, col_trim, w, d, wh - 0.02, wh + 1.75, overhang=0.42, fascia_col=TRIM_COL["fascia_dk"])
        # Contemporary flat entrance canopy above front door
        hd = d * 0.5
        add_box(bm_trim, uv_trim, -0.5, -hd - 0.55, 2.66, 2.1, 1.15, 0.11, col_layer=col_trim, rgba=TRIM_COL["fascia_dk"])
        add_chimney(bm_trim, uv_trim, col_trim, -2.0, 0.3, wh + 0.8, wh + 2.35)

    elif idx == 2:
        # House_2: Maison Forestiere Pin des Landes (R+0, 2-slope gable, pergola)
        w, d, wh = 10.5, 8.0, 3.2
        add_plinth_and_roof_base(w, d)
        add_perimeter_walls(
            w, d, 0.34, wh,
            f_ops=[
                {"u_c": 2.0, "w": 1.20, "z0": 1.00, "z1": 2.36, "shutter": True},
                {"u_c": 5.25, "w": 2.40, "z0": 0.38, "z1": 2.42, "kind": "french"},
                {"u_c": 8.4, "w": 1.20, "z0": 1.00, "z1": 2.36, "shutter": True},
            ],
            r_ops=[{"u_c": 2.3, "w": 1.15, "z0": 1.00, "z1": 2.36, "shutter": True}, {"u_c": 5.7, "w": 1.15, "z0": 1.00, "z1": 2.36, "shutter": True}],
            b_ops=[{"u_c": 2.4, "w": 1.20, "z0": 1.00, "z1": 2.36, "shutter": True}, {"u_c": 5.25, "w": 1.20, "z0": 0.34, "z1": 2.46, "kind": "door"}, {"u_c": 8.2, "w": 1.20, "z0": 1.00, "z1": 2.36, "shutter": True}],
            l_ops=[{"u_c": 2.3, "w": 1.15, "z0": 1.00, "z1": 2.36, "shutter": True}, {"u_c": 5.7, "w": 1.15, "z0": 1.00, "z1": 2.36, "shutter": True}],
        )
        build_gable_roof(bm_roof, uv_roof, bm_wall, uv_wall, bm_acc, uv_acc, bm_trim, uv_trim, col_trim, w, d, wh, wh - 0.22, wh + 1.92, overhang=0.55, gable_wood=True)
        # Front 3D pine pergola (3 posts + beams + 7 rafters)
        hd = d * 0.5
        for px in (-1.85, 0.0, 1.85):
            add_box(bm_acc, uv_acc, px, -hd - 1.55, 1.28, 0.13, 0.13, 2.56)
        add_box(bm_acc, uv_acc, 0.0, -hd - 1.55, 2.58, 4.0, 0.14, 0.16)
        for rx_i in range(7):
            rx = -1.8 + rx_i * 0.60
            add_box(bm_acc, uv_acc, rx, -hd - 0.82, 2.70, 0.07, 1.72, 0.12)
        add_chimney(bm_trim, uv_trim, col_trim, 1.8, -0.5, wh + 0.8, wh + 2.45)

    elif idx == 3:
        # House_3: Maison de Bourg Landaise (R+1)
        w, d, wh = 10.8, 8.4, 5.8
        add_plinth_and_roof_base(w, d)
        add_perimeter_walls(
            w, d, 0.34, wh,
            f_ops=[
                # Ground floor
                {"u_c": 2.2, "w": 1.25, "z0": 0.98, "z1": 2.38, "shutter": True},
                {"u_c": 5.4, "w": 1.30, "z0": 0.34, "z1": 2.52, "kind": "door"},
                {"u_c": 8.6, "w": 1.25, "z0": 0.98, "z1": 2.38, "shutter": True},
                # Upper floor French windows with iron railings
                {"u_c": 2.2, "w": 1.25, "z0": 3.30, "z1": 5.15, "kind": "french", "shutter": True, "railing": True},
                {"u_c": 5.4, "w": 1.25, "z0": 3.30, "z1": 5.15, "kind": "french", "shutter": True, "railing": True},
                {"u_c": 8.6, "w": 1.25, "z0": 3.30, "z1": 5.15, "kind": "french", "shutter": True, "railing": True},
            ],
            r_ops=[
                {"u_c": 2.4, "w": 1.15, "z0": 0.98, "z1": 2.36, "shutter": True},
                {"u_c": 6.0, "w": 1.15, "z0": 0.98, "z1": 2.36, "shutter": True},
                {"u_c": 2.4, "w": 1.15, "z0": 3.45, "z1": 5.05, "shutter": True},
                {"u_c": 6.0, "w": 1.15, "z0": 3.45, "z1": 5.05, "shutter": True},
            ],
            b_ops=[
                {"u_c": 2.3, "w": 1.25, "z0": 0.98, "z1": 2.38, "shutter": True},
                {"u_c": 5.4, "w": 2.10, "z0": 0.38, "z1": 2.46, "kind": "french"},
                {"u_c": 8.5, "w": 1.25, "z0": 0.98, "z1": 2.38, "shutter": True},
                {"u_c": 2.3, "w": 1.25, "z0": 3.45, "z1": 5.05, "shutter": True},
                {"u_c": 5.4, "w": 1.25, "z0": 3.45, "z1": 5.05, "shutter": True},
                {"u_c": 8.5, "w": 1.25, "z0": 3.45, "z1": 5.05, "shutter": True},
            ],
            l_ops=[
                {"u_c": 2.4, "w": 1.15, "z0": 0.98, "z1": 2.36, "shutter": True},
                {"u_c": 6.0, "w": 1.15, "z0": 0.98, "z1": 2.36, "shutter": True},
                {"u_c": 2.4, "w": 1.15, "z0": 3.45, "z1": 5.05, "shutter": True},
                {"u_c": 6.0, "w": 1.15, "z0": 3.45, "z1": 5.05, "shutter": True},
            ],
        )
        add_quoins(bm_trim, uv_trim, col_trim, w * 0.5, d * 0.5, 0.36, wh - 0.14)
        # Horizontal stone floor belt band at z = 2.95 m
        add_box(bm_trim, uv_trim, 0, 0, 2.95, w + 0.08, d + 0.08, 0.13, col_layer=col_trim, rgba=TRIM_COL["stone"])
        build_hipped_roof(bm_roof, uv_roof, bm_trim, uv_trim, col_trim, w, d, wh - 0.02, wh + 2.05, overhang=0.45)
        add_chimney(bm_trim, uv_trim, col_trim, 2.4, 0.3, wh + 0.8, wh + 2.65)

    elif idx == 4:
        # House_4: Villa Arcachonnaise / Basque (R+1, overhanging gable + timber balcony)
        w, d, wh = 11.4, 8.8, 5.9
        add_plinth_and_roof_base(w, d)
        add_perimeter_walls(
            w, d, 0.34, wh,
            f_ops=[
                {"u_c": 2.2, "w": 1.25, "z0": 0.98, "z1": 2.40, "shutter": True},
                {"u_c": 5.7, "w": 1.25, "z0": 0.34, "z1": 2.52, "kind": "door"},
                {"u_c": 9.2, "w": 1.25, "z0": 0.98, "z1": 2.40, "shutter": True},
                {"u_c": 2.2, "w": 1.25, "z0": 3.50, "z1": 5.15, "shutter": True},
                {"u_c": 5.7, "w": 2.30, "z0": 3.18, "z1": 5.20, "kind": "french"},
                {"u_c": 9.2, "w": 1.25, "z0": 3.50, "z1": 5.15, "shutter": True},
            ],
            r_ops=[
                {"u_c": 2.5, "w": 1.20, "z0": 0.98, "z1": 2.38, "shutter": True},
                {"u_c": 6.3, "w": 1.20, "z0": 0.98, "z1": 2.38, "shutter": True},
                {"u_c": 2.5, "w": 1.20, "z0": 3.50, "z1": 5.10, "shutter": True},
                {"u_c": 6.3, "w": 1.20, "z0": 3.50, "z1": 5.10, "shutter": True},
            ],
            b_ops=[
                {"u_c": 2.4, "w": 1.25, "z0": 0.98, "z1": 2.40, "shutter": True},
                {"u_c": 5.7, "w": 2.20, "z0": 0.38, "z1": 2.46, "kind": "french"},
                {"u_c": 9.0, "w": 1.25, "z0": 0.98, "z1": 2.40, "shutter": True},
                {"u_c": 2.4, "w": 1.25, "z0": 3.50, "z1": 5.10, "shutter": True},
                {"u_c": 9.0, "w": 1.25, "z0": 3.50, "z1": 5.10, "shutter": True},
            ],
            l_ops=[
                {"u_c": 2.5, "w": 1.20, "z0": 0.98, "z1": 2.38, "shutter": True},
                {"u_c": 6.3, "w": 1.20, "z0": 0.98, "z1": 2.38, "shutter": True},
                {"u_c": 2.5, "w": 1.20, "z0": 3.50, "z1": 5.10, "shutter": True},
                {"u_c": 6.3, "w": 1.20, "z0": 3.50, "z1": 5.10, "shutter": True},
            ],
        )
        build_gable_roof(bm_roof, uv_roof, bm_wall, uv_wall, bm_acc, uv_acc, bm_trim, uv_trim, col_trim, w, d, wh, wh - 0.24, wh + 2.15, overhang=0.62, gable_wood=True)
        # Upper-floor 3D timber balcony supported by two front posts (doubles as front ground porch!)
        hd = d * 0.5
        bal_y = -hd - 1.25
        add_box(bm_acc, uv_acc, 0.0, -hd - 0.65, 3.08, 3.8, 1.32, 0.14)
        for px in (-1.75, 1.75):
            add_box(bm_acc, uv_acc, px, bal_y, 1.54, 0.14, 0.14, 3.08)
            add_box(bm_acc, uv_acc, px, bal_y, 3.60, 0.12, 0.12, 1.00)
        # Timber balcony railing (top rail + bottom rail + balusters)
        add_box(bm_acc, uv_acc, 0.0, bal_y, 4.08, 3.65, 0.09, 0.08)
        for side_x in (-1.75, 1.75):
            add_box(bm_acc, uv_acc, side_x, -hd - 0.62, 4.08, 0.08, 1.28, 0.08)
        for bi in range(13):
            bx = -1.55 + bi * (3.10 / 12.0)
            add_box(bm_acc, uv_acc, bx, bal_y, 3.58, 0.045, 0.045, 0.88)
        add_chimney(bm_trim, uv_trim, col_trim, -2.1, 0.4, wh + 0.8, wh + 2.75)

    else:
        # House_5: Annexe / Garage / Cabanon Landais (small footprint)
        w, d, wh = 5.2, 4.2, 2.7
        add_plinth_and_roof_base(w, d)
        add_perimeter_walls(
            w, d, 0.32, wh,
            f_ops=[{"u_c": 2.6, "w": 2.50, "z0": 0.32, "z1": 2.34, "kind": "garage"}],
            r_ops=[{"u_c": 2.1, "w": 1.00, "z0": 0.92, "z1": 2.12, "shutter": True}],
            b_ops=[],
            l_ops=[{"u_c": 2.1, "w": 0.90, "z0": 0.32, "z1": 2.22, "kind": "door"}],
        )
        build_gable_roof(bm_roof, uv_roof, bm_wall, uv_wall, bm_acc, uv_acc, bm_trim, uv_trim, col_trim, w, d, wh, wh - 0.12, wh + 1.15, overhang=0.32, gable_wood=False)

    # Every primitive already uses exact outward CCW winding; do NOT call recalc_face_normals on open shells.
    return bm_wall, bm_roof, bm_acc, bm_trim, bm_gls


def bmesh_to_obj(name, bm, mat, keep_vcol=False):
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    mesh.validate(clean_customdata=False)
    for p in mesh.polygons:
        p.material_index = 0
        p.use_smooth = False
    if keep_vcol:
        if len(mesh.color_attributes):
            ca = mesh.color_attributes[0]
            mesh.color_attributes.active_color = ca
            mesh.color_attributes.render_color_index = 0
    else:
        while len(mesh.color_attributes):
            mesh.color_attributes.remove(mesh.color_attributes[0])
    mesh.materials.append(mat)
    mesh.validate(clean_customdata=False)
    obj = bpy.data.objects.new(name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def make_bsdf(name, base_col=(1.0, 1.0, 1.0), roughness=0.85, metallic=0.02, use_vcol=False):
    mat = bpy.data.materials.new(name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    if use_vcol:
        vcol = nt.nodes.new("ShaderNodeVertexColor")
        vcol.layer_name = "Col"
        nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = (base_col[0], base_col[1], base_col[2], 1.0)
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])
    return mat


def main():
    reset_empty()

    mat_wall   = make_bsdf("House_Wall",   (1.0, 1.0, 1.0), roughness=0.90, metallic=0.02, use_vcol=False)
    mat_roof   = make_bsdf("House_Roof",   (1.0, 1.0, 1.0), roughness=0.80, metallic=0.02, use_vcol=False)
    mat_accent = make_bsdf("House_Accent", (1.0, 1.0, 1.0), roughness=0.60, metallic=0.06, use_vcol=False)
    mat_trim   = make_bsdf("House_Trim",   (1.0, 1.0, 1.0), roughness=0.74, metallic=0.14, use_vcol=True)
    mat_glass  = make_bsdf("House_Glass",  (0.12, 0.20, 0.28), roughness=0.10, metallic=0.28, use_vcol=False)

    total_tris = 0
    for idx in range(6):
        bm_w, bm_r, bm_a, bm_t, bm_g = build_house_archetype(idx)
        objs = [
            bmesh_to_obj(f"House_{idx}_Wall",   bm_w, mat_wall,   keep_vcol=False),
            bmesh_to_obj(f"House_{idx}_Roof",   bm_r, mat_roof,   keep_vcol=False),
            bmesh_to_obj(f"House_{idx}_Accent", bm_a, mat_accent, keep_vcol=False),
            bmesh_to_obj(f"House_{idx}_Trim",   bm_t, mat_trim,   keep_vcol=True),
            bmesh_to_obj(f"House_{idx}_Glass",  bm_g, mat_glass,  keep_vcol=False),
        ]
        tris = sum(sum(max(1, len(p.vertices) - 2) for p in o.data.polygons) for o in objs)
        total_tris += tris
        zs = [v.co.z for o in objs for v in o.data.vertices]
        print(f"[House_{idx}] tris={tris:4d} Z=[{min(zs):.2f},{max(zs):.2f}]")

    bpy.ops.outliner.orphans_purge(do_recursive=True)
    bpy.ops.export_scene.gltf(
        filepath=OUT_PACK,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_texcoords=True,
        export_attributes=True,
        export_vertex_color="ACTIVE",
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f"SAVED HOUSE PACK: {OUT_PACK} ({os.path.getsize(OUT_PACK) / 1024:.1f} KB, total_tris={total_tris})")


if __name__ == "__main__":
    main()
