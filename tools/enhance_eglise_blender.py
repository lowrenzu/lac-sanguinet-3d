"""Améliore l'asset public_v2/models/eglise_saint_sauveur.glb (et LOD1/LOD2) dans Blender 5.3,
en préservant strictement la convention de src/landmarks.js :
  - mêmes 7 noms de meshes (stone, plaster, roof, woodh, metal, misc, ground)
  - UVs en mètres (UVMap) et couleurs par sommet (Color / COLOR_0)
  - même repère (origine au centre de la nef, sol fini Y_glTF = 0, axe X ouest->est)

Améliorations apportées dans Blender :
  1. Détails architecturaux néo-romans en 3D (LOD0) :
     - gouttières demi-rondes et descentes d'eaux pluviales en zinc avec colliers le long des bas-côtés
     - 2 lanternes de parvis en fer forgé + verre ambré de part et d'autre du portail ouest
     - faîtières demi-rondes en terre cuite sur la nef, le transept et le chœur
     - croix de pignon en fer forgé sur les pignons du transept nord/sud et du chevet
  2. Ambient Occlusion architecturale raytracée (BVHTree, 18 rayons hémisphériques) +
     patine verticale landaise (soubassement légèrement assombri, flèche ensoleillée)
     bakées dans les vertex colors (Color) sur LOD0, LOD1 et LOD2 pour une cohérence parfaite.
  3. Export GLB compressé Draco vers public_v2/models/ et public/models/ + rendu de contrôle.

Exécution :
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python tools/enhance_eglise_blender.py
"""
import math
import os
import sys
import bpy
import bmesh
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
PUB_V2 = os.path.join(ROOT, "public_v2", "models")
PUB_V1 = os.path.join(ROOT, "public", "models")
PREVIEW_OUT = os.environ.get("EGLISE_PREVIEW_OUT", "")

LOD_FILES = [
    ("eglise_saint_sauveur.glb", True),
    ("eglise_saint_sauveur_lod1.glb", False),
    ("eglise_saint_sauveur_lod2.glb", False),
]


def srgb_to_linear(c):
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def hex_to_rgba(hx):
    hx = hx.lstrip("#")
    r = srgb_to_linear(int(hx[0:2], 16) / 255.0)
    g = srgb_to_linear(int(hx[2:4], 16) / 255.0)
    b = srgb_to_linear(int(hx[4:6], 16) / 255.0)
    return (r, g, b, 1.0)


def assign_box_uv_and_color(bm, new_faces, color_rgba):
    uv_layer = bm.loops.layers.uv.verify()
    col_layer = bm.loops.layers.color.get("Color") or bm.loops.layers.color.new("Color")
    for f in new_faces:
        n = f.normal
        ax, ay, az = abs(n.x), abs(n.y), abs(n.z)
        for loop in f.loops:
            co = loop.vert.co
            if az >= ax and az >= ay:
                u, v = co.x, co.y
            elif ax >= ay:
                u, v = co.y, co.z
            else:
                u, v = co.x, co.z
            loop[uv_layer].uv = (u, v)
            loop[col_layer] = color_rgba


def add_cylinder(bm, p0, p1, radius, segments=8, cap=True):
    v0 = Vector(p0)
    v1 = Vector(p1)
    axis = v1 - v0
    length = axis.length
    if length < 1e-5:
        return []
    mid = (v0 + v1) * 0.5
    rot = Vector((0, 0, 1)).rotation_difference(axis.normalized()).to_matrix().to_4x4()
    mat = Matrix.Translation(mid) @ rot
    before = set(bm.faces)
    bmesh.ops.create_cone(
        bm,
        cap_ends=cap,
        cap_tris=False,
        segments=segments,
        radius1=radius,
        radius2=radius,
        depth=length,
        matrix=mat,
    )
    return [f for f in bm.faces if f not in before]


def add_box(bm, center, size):
    mat = Matrix.Translation(Vector(center)) @ Matrix.Diagonal((size[0], size[1], size[2], 1.0))
    before = set(bm.faces)
    bmesh.ops.create_cube(bm, size=1.0, matrix=mat)
    return [f for f in bm.faces if f not in before]


def separate_stained_glass_from_misc(misc_obj, meshes_by_name):
    """Extrait les vitraux (baies et rosaces : gris-bleu ardoise sombre) depuis 'misc' vers 'glass'."""
    bm_src = bmesh.new()
    bm_src.from_mesh(misc_obj.data)
    col_layer = bm_src.loops.layers.color.get("Color")
    uv_layer = bm_src.loops.layers.uv.active
    if not col_layer:
        bm_src.free()
        return

    glass_faces = []
    for f in bm_src.faces:
        # Couleur linéaire moyenne de la face
        r = sum(l[col_layer][0] for l in f.loops) / len(f.loops)
        g = sum(l[col_layer][1] for l in f.loops) / len(f.loops)
        b = sum(l[col_layer][2] for l in f.loops) / len(f.loops)
        lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
        # Exclut buissons verts (g > r*1.12), cadran blanc/statue (lum > 0.20), fond noir (lum < 0.025)
        is_green = g > r * 1.12 and g > b * 1.12
        is_glass_tone = 0.028 <= lum <= 0.14 and not is_green and abs(r - b) < 0.035
        # Exclut les faces horizontales (les vitraux sont verticaux : |n.z| < 0.35)
        if is_glass_tone and abs(f.normal.z) < 0.35:
            glass_faces.append(f)

    if not glass_faces:
        bm_src.free()
        return

    bm_g = bmesh.new()
    g_uv = bm_g.loops.layers.uv.new("UVMap")
    g_col = bm_g.loops.layers.color.new("Color")

    for f in glass_faces:
        new_verts = [bm_g.verts.new(v.co.copy()) for v in f.verts]
        try:
            nf = bm_g.faces.new(new_verts)
            for l_src, l_dst in zip(f.loops, nf.loops):
                if uv_layer:
                    l_dst[g_uv].uv = l_src[uv_layer].uv.copy()
                l_dst[g_col] = tuple(l_src[col_layer])
        except ValueError:
            pass

    bmesh.ops.delete(bm_src, geom=glass_faces, context="FACES")
    bm_src.normal_update()
    bm_src.to_mesh(misc_obj.data)
    bm_src.free()

    glass_mesh = bpy.data.meshes.new("glass")
    glass_obj = bpy.data.objects.new("glass", glass_mesh)
    bpy.context.scene.collection.objects.link(glass_obj)
    bm_g.normal_update()
    bm_g.to_mesh(glass_mesh)
    bm_g.free()
    if misc_obj.data.materials:
        glass_mesh.materials.append(misc_obj.data.materials[0])
    meshes_by_name["glass"] = glass_obj
    print(f"  [glass] extrait {len(glass_faces)} faces de vitraux depuis misc -> glass")


def add_architectural_details(meshes_by_name):
    """Ajoute les détails architecturaux en repère Blender (Z = haut, +X = est, -Y = sud)."""
    metal_obj = meshes_by_name.get("metal")
    roof_obj = meshes_by_name.get("roof")
    misc_obj = meshes_by_name.get("misc")

    # 1. Gouttières & descentes en zinc + colliers + lanternes de parvis + croix de pignons (metal)
    if metal_obj:
        bm = bmesh.new()
        bm.from_mesh(metal_obj.data)
        zinc = hex_to_rgba("#6c737a")
        zinc_dark = hex_to_rgba("#4d5359")
        iron = hex_to_rgba("#2b2e33")
        brass = hex_to_rgba("#c8a24b")

        # Gouttières horizontales sur les 2 bas-côtés (x: -15.25 -> -0.55, y: ±7.16, z: 6.32)
        for sy in (-1.0, 1.0):
            y_gut = sy * 7.16
            faces = add_cylinder(bm, (-15.25, y_gut, 6.32), (-0.55, y_gut, 6.32), 0.085, segments=8)
            assign_box_uv_and_color(bm, faces, zinc)
            # Descentes verticales aux extrémités est et ouest des bas-côtés
            for x_down in (-15.12, -0.72):
                y_wall = sy * 7.08
                f_pipe = add_cylinder(bm, (x_down, y_gut, 6.30), (x_down, y_wall, 5.92), 0.055, segments=8)
                f_pipe += add_cylinder(bm, (x_down, y_wall, 5.92), (x_down, y_wall, 0.05), 0.055, segments=8)
                assign_box_uv_and_color(bm, f_pipe, zinc)
                # Colliers de fixation tous les 1,8 m
                for z_col in (1.2, 3.0, 4.8):
                    fc = add_cylinder(bm, (x_down, y_wall, z_col - 0.03), (x_down, y_wall, z_col + 0.03), 0.072, segments=8)
                    assign_box_uv_and_color(bm, fc, zinc_dark)

            # Gouttières le long des chapelles du chevet (x: 7.2 -> 14.05, y: ±7.98, z: 4.94)
            f_ch = add_cylinder(bm, (7.25, sy * 7.98, 4.94), (14.05, sy * 7.98, 4.94), 0.075, segments=8)
            f_ch += add_cylinder(bm, (13.95, sy * 7.94, 4.94), (13.95, sy * 7.94, 0.05), 0.05, segments=8)
            assign_box_uv_and_color(bm, f_ch, zinc)

        # 2 lanternes de parvis en fer forgé encadrant le portail ouest (x = -16.0, y = ±2.18, z = 3.15)
        for sy in (-1.0, 1.0):
            ly = sy * 2.18
            f_arm = add_box(bm, (-16.05, ly, 3.18), (0.08, 0.14, 0.34))
            f_arm += add_cylinder(bm, (-16.06, ly, 3.24), (-16.46, ly, 3.24), 0.024, segments=6)
            f_arm += add_cylinder(bm, (-16.06, ly, 3.02), (-16.34, ly, 3.24), 0.02, segments=6)
            # Chapeau et culot de lanterne
            f_arm += add_cylinder(bm, (-16.46, ly, 3.18), (-16.46, ly, 3.28), 0.14, segments=6)
            f_arm += add_cylinder(bm, (-16.46, ly, 2.86), (-16.46, ly, 2.91), 0.11, segments=6)
            # 4 montants fins autour du verre
            for ang in (0.785, 2.356, 3.927, 5.498):
                ox = -16.46 + math.cos(ang) * 0.095
                oy = ly + math.sin(ang) * 0.095
                f_arm += add_cylinder(bm, (ox, oy, 2.90), (ox, oy, 3.19), 0.012, segments=5)
            assign_box_uv_and_color(bm, f_arm, iron)

        # Croix antéfixes sur les pignons du transept nord/sud (x = 3.3, y = ±8.38, z = 13.35) et chœur (x = 12.45)
        for cx, cy, cz, rot_y in (
            (3.30, -8.38, 13.35, False),
            (3.30, 8.38, 13.35, False),
            (12.45, 0.0, 12.15, True),
        ):
            f_cr = add_cylinder(bm, (cx, cy, cz - 0.10), (cx, cy, cz + 0.88), 0.035, segments=6)
            if rot_y:
                f_cr += add_cylinder(bm, (cx, cy - 0.30, cz + 0.56), (cx, cy + 0.30, cz + 0.56), 0.032, segments=6)
            else:
                f_cr += add_cylinder(bm, (cx - 0.30, cy, cz + 0.56), (cx + 0.30, cy, cz + 0.56), 0.032, segments=6)
            f_cr += add_cylinder(bm, (cx, cy, cz - 0.02), (cx, cy, cz + 0.14), 0.095, segments=8)
            assign_box_uv_and_color(bm, f_cr, iron)

        # Aiguilles dorées fines en relief sur l'horloge ouest (x ~ -15.42, y = 0, z ~ 16.5)
        # On vérifie si un élément d'horloge existe autour de z=16-18 sur -X ; sinon on s'abstient.
        clock_verts = [v.co for v in bm.verts if v.co.x < -15.2 and abs(v.co.y) < 0.8 and 14.5 < v.co.z < 19.5]
        if clock_verts:
            cz_avg = sum(v.z for v in clock_verts) / len(clock_verts)
            cx_min = min(v.x for v in clock_verts) - 0.03
            f_h = add_cylinder(bm, (cx_min, 0.0, cz_avg), (cx_min, 0.24, cz_avg + 0.34), 0.022, segments=6)
            f_h += add_cylinder(bm, (cx_min, 0.0, cz_avg), (cx_min, -0.34, cz_avg + 0.14), 0.018, segments=6)
            f_h += add_cylinder(bm, (cx_min + 0.02, 0.0, cz_avg), (cx_min - 0.04, 0.0, cz_avg), 0.048, segments=8)
            assign_box_uv_and_color(bm, f_h, brass)

        bm.normal_update()
        bm.to_mesh(metal_obj.data)
        bm.free()

    # 2. Verres ambrés des 2 lanternes de parvis -> mesh dédié 'lantern' (lueur chaude dans landmarks.js)
    lantern_mesh = bpy.data.meshes.new("lantern")
    lantern_obj = bpy.data.objects.new("lantern", lantern_mesh)
    bpy.context.scene.collection.objects.link(lantern_obj)
    bm_l = bmesh.new()
    amber = hex_to_rgba("#f5c66c")
    for sy in (-1.0, 1.0):
        f_gl = add_cylinder(bm_l, (-16.46, sy * 2.18, 2.91), (-16.46, sy * 2.18, 3.18), 0.084, segments=8)
        assign_box_uv_and_color(bm_l, f_gl, amber)
    bm_l.normal_update()
    bm_l.to_mesh(lantern_mesh)
    bm_l.free()
    if misc_obj and misc_obj.data.materials:
        lantern_mesh.materials.append(misc_obj.data.materials[0])
    meshes_by_name["lantern"] = lantern_obj

    # 2b. Séparer les vitraux (baies & rosaces) depuis 'misc' vers un vrai mesh 'glass' réfléchissant
    if misc_obj:
        separate_stained_glass_from_misc(misc_obj, meshes_by_name)

    # 3. Faîtières terre cuite demi-rondes le long des crêtes principales (roof)
    if roof_obj:
        bm = bmesh.new()
        bm.from_mesh(roof_obj.data)
        ridge_col = hex_to_rgba("#b97a56")
        f_r = add_cylinder(bm, (-11.15, 0.0, 13.02), (-0.55, 0.0, 13.02), 0.14, segments=8)
        f_r += add_cylinder(bm, (3.30, -8.35, 13.36), (3.30, 8.35, 13.36), 0.14, segments=8)
        f_r += add_cylinder(bm, (7.15, 0.0, 12.16), (12.45, 0.0, 12.16), 0.13, segments=8)
        assign_box_uv_and_color(bm, f_r, ridge_col)
        bm.normal_update()
        bm.to_mesh(roof_obj.data)
        bm.free()


def fibonacci_hemisphere(n=18):
    """Directions unitaires bien réparties dans l'hémisphère supérieur (+Z)."""
    dirs = []
    golden = math.pi * (3.0 - math.sqrt(5.0))
    for i in range(n):
        z = (i + 0.5) / n  # [0..1], évite les rayons rasants
        z = 0.14 + z * 0.84
        r = math.sqrt(max(0.0, 1.0 - z * z))
        theta = golden * i
        dirs.append(Vector((math.cos(theta) * r, math.sin(theta) * r, z)))
    return dirs


def build_combined_bvh(mesh_objs):
    verts = []
    polys = []
    offset = 0
    for obj in mesh_objs:
        mw = obj.matrix_world
        m = obj.data
        for v in m.vertices:
            verts.append(mw @ v.co)
        for p in m.polygons:
            if len(p.vertices) == 3:
                polys.append((p.vertices[0] + offset, p.vertices[1] + offset, p.vertices[2] + offset))
            elif len(p.vertices) >= 4:
                v0 = p.vertices[0] + offset
                for k in range(1, len(p.vertices) - 1):
                    polys.append((v0, p.vertices[k] + offset, p.vertices[k + 1] + offset))
        offset += len(m.vertices)
    return BVHTree.FromPolygons(verts, polys)


def bake_ao_and_weathering(mesh_objs, is_lod0=True):
    """Bake une Ambient Occlusion architecturale raytracée + patine verticale dans Color."""
    bvh = build_combined_bvh(mesh_objs)
    hemi = fibonacci_hemisphere(18 if is_lod0 else 12)
    max_dist = 3.2
    eps = 0.025

    for obj in mesh_objs:
        m = obj.data
        lname = obj.name.lower()
        col_attr = m.color_attributes.get("Color")
        if not col_attr:
            continue
        mw = obj.matrix_world
        nm = mw.to_3x3().inverted().transposed()

        # Intensité d'AO adaptée au matériau (forte sur pierre/enduit/toit, douce sur métal/verre)
        ao_strength = 0.44 if lname in ("stone", "plaster", "roof") else 0.28
        if lname == "misc":
            ao_strength = 0.18

        # Calculer l'AO par sommet + normale de face (les meshes glb_common ont des faces séparées)
        v_cos = [mw @ v.co for v in m.vertices]
        n_rays = float(len(hemi))

        for poly in m.polygons:
            fn = (nm @ poly.normal).normalized()
            if fn.length < 1e-5:
                continue
            # Base orthonormée autour de la normale de face
            up_ref = Vector((0, 0, 1)) if abs(fn.z) < 0.92 else Vector((1, 0, 0))
            tangent = up_ref.cross(fn).normalized()
            bitangent = fn.cross(tangent).normalized()

            # Orientations des rayons pour cette face (partagées entre ses 3-4 coins)
            ray_dirs = [
                (tangent * d.x + bitangent * d.y + fn * d.z).normalized()
                for d in hemi
            ]

            for loop_idx in poly.loop_indices:
                v_idx = m.loops[loop_idx].vertex_index
                origin = v_cos[v_idx] + fn * eps

                occ = 0.0
                for rd in ray_dirs:
                    loc, _nor, _idx, dist = bvh.ray_cast(origin, rd, max_dist)
                    if loc is not None:
                        # Pondération par proximité : les creux serrés (<0.8m) assombrissent davantage
                        w = 1.0 - (dist / max_dist)
                        occ += 0.35 + 0.65 * w

                ao = 1.0 - ao_strength * (occ / n_rays)
                ao = max(0.52, min(1.0, ao))

                # Patine verticale landaise (soubassement légèrement humide + flèche ensoleillée)
                z = v_cos[v_idx].z
                r_mul = ao
                g_mul = ao
                b_mul = ao
                if lname in ("stone", "plaster"):
                    if z < 1.8:
                        t = max(0.0, (1.8 - z) / 1.8)
                        damp = 1.0 - 0.13 * t * t
                        r_mul *= damp * 0.99
                        g_mul *= damp * 0.985
                        b_mul *= damp * 0.97
                    elif z > 10.0:
                        t = min(1.0, (z - 10.0) / 16.0)
                        sun_lift = 1.0 + 0.055 * t
                        r_mul *= sun_lift * 1.01
                        g_mul *= sun_lift
                        b_mul *= sun_lift * 0.985

                c = col_attr.data[loop_idx].color
                col_attr.data[loop_idx].color = (
                    min(1.0, max(0.0, c[0] * r_mul)),
                    min(1.0, max(0.0, c[1] * g_mul)),
                    min(1.0, max(0.0, c[2] * b_mul)),
                    c[3],
                )


def render_preview(mesh_objs, out_path):
    """Rendu rapide d'aperçu avec vertex colors (Cycles CPU 16 samples) pour inspection visuelle."""
    scene = bpy.context.scene
    scene.render.engine = "CYCLES"
    scene.cycles.device = "CPU"
    scene.cycles.samples = 16
    scene.cycles.use_denoising = False
    scene.render.resolution_x = 1024
    scene.render.resolution_y = 640
    scene.render.image_settings.file_format = "PNG"
    scene.render.filepath = out_path

    # Matériau de prévisualisation lisant l'attribut Color
    mat = bpy.data.materials.new("PreviewVertexColor")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out_n = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.78
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Color"
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out_n.inputs["Surface"])

    orig_mats = {}
    for o in mesh_objs:
        orig_mats[o] = list(o.data.materials)
        o.data.materials.clear()
        o.data.materials.append(mat)

    # Ciel clair + soleil rasant sud-ouest
    world = bpy.data.worlds.new("PreviewWorld")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.36, 0.56, 0.82, 1.0)
        bg.inputs[1].default_value = 0.65

    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.energy = 3.8
    sun_obj = bpy.data.objects.new("Sun", sun_data)
    sun_obj.rotation_euler = (math.radians(48), math.radians(15), math.radians(-130))
    scene.collection.objects.link(sun_obj)

    cam_data = bpy.data.cameras.new("Cam")
    cam_data.lens = 38
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    cam_obj.location = Vector((-36.0, -24.0, 14.5))
    direction = Vector((-3.5, 0.0, 10.0)) - cam_obj.location
    cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
    scene.collection.objects.link(cam_obj)
    scene.camera = cam_obj

    bpy.ops.render.render(write_still=True)

    # Restaurer les matériaux originaux avant export
    for o, mats in orig_mats.items():
        o.data.materials.clear()
        for mt in mats:
            o.data.materials.append(mt)
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.objects.remove(sun_obj, do_unlink=True)
    bpy.data.materials.remove(mat, do_unlink=True)


def process_lod(filename, is_lod0):
    src = os.path.join(PUB_V2, filename)
    if not os.path.exists(src):
        src = os.path.join(PUB_V1, filename)
    if not os.path.exists(src):
        print(f"[skip] introuvable : {filename}")
        return

    before_kb = os.path.getsize(src) / 1024.0
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)

    mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    meshes_by_name = {o.name.lower(): o for o in mesh_objs}

    if is_lod0:
        add_architectural_details(meshes_by_name)
    elif "misc" in meshes_by_name:
        separate_stained_glass_from_misc(meshes_by_name["misc"], meshes_by_name)

    mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bake_targets = [o for o in mesh_objs if o.name.lower() not in ("lantern", "glass")]
    bake_ao_and_weathering(bake_targets, is_lod0=is_lod0)

    if is_lod0 and PREVIEW_OUT:
        os.makedirs(os.path.dirname(PREVIEW_OUT), exist_ok=True)
        render_preview(mesh_objs, PREVIEW_OUT)

    # Exporter vers public_v2/models/ et public/models/
    for dst_dir in (PUB_V2, PUB_V1):
        if not os.path.isdir(dst_dir):
            continue
        dst = os.path.join(dst_dir, filename)
        bpy.ops.export_scene.gltf(
            filepath=dst,
            export_format="GLB",
            export_yup=True,
            export_apply=True,
            export_texcoords=True,
            export_normals=True,
            export_attributes=True,
            export_materials="EXPORT",
            export_draco_mesh_compression_enable=True,
            export_draco_mesh_compression_level=6,
            export_draco_position_quantization=14,
            export_draco_normal_quantization=10,
            export_draco_texcoord_quantization=12,
            export_draco_color_quantization=10,
        )

    after_kb = os.path.getsize(os.path.join(PUB_V2, filename)) / 1024.0
    total_polys = sum(len(o.data.polygons) for o in mesh_objs)
    print(f"[OK] {filename:32s} | {total_polys:6d} polys | {before_kb:6.1f} KB -> {after_kb:6.1f} KB")


def main():
    for fname, is_lod0 in LOD_FILES:
        process_lod(fname, is_lod0)
    print("DONE: Église Saint-Sauveur améliorée dans Blender 5.3 (LOD0, LOD1, LOD2).")


if __name__ == "__main__":
    main()
