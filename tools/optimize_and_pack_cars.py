"""Optimize all 9 cars from C:/IA/3D/ASSETS/Voitures (+ Sanguinet Cabrio) into:
1. Fast, low-draw-call Hero GLBs in public/models/ (Draco + 512px WebP, ~22k-32k tris, 1 mesh per car).
2. A single ultra-fast Traffic & Parked Car Pack `public/models/sanguinet_cars_lod1.glb` containing
   7 real cars (`Car_0`..`Car_6`), each split into 2 primitives (`Car_i_Body` paintable + `Car_i_Detail` vertex-colored)
   at ~3,200 exterior triangles per car for 60 FPS instanced parking & AI traffic across Sanguinet.

Run via:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python tools/optimize_and_pack_cars.py
"""

import math
import os
import sys
import zipfile
import bpy
import bmesh
from mathutils import Vector

ASSETS_DIR = os.path.abspath(r"C:\IA\3D\ASSETS\Voitures")
OUT_DIR = os.path.abspath(r"C:\IA\3D\LAC_Sanguinet\public\models")
TMP_DIR = os.path.abspath(r"C:\Users\funky\.gemini\antigravity\brain\d9ee4951-3f4d-4e09-a1e5-f40146e64559\scratch\car_opt")

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TMP_DIR, exist_ok=True)

HERO_CARS = [
    {
        "id": "explorer_car",
        "lod1_idx": 0,
        "label": "VW Golf R Variant 2025",
        "kind": "glb",
        "src": os.path.join(ASSETS_DIR, "2025_volkswagen_golf_r_variant.glb"),
        "tex_dirs": [],
        "target_len": 4.64,
        "target_tris": 32000,
        "paint_rgb": (0.04, 0.18, 0.58),      # VW Lapiz Blue Metallic
        "interior_rgb": (0.14, 0.15, 0.17),
    },
    {
        "id": "car_golf_r32",
        "lod1_idx": 1,
        "label": "VW Golf R32 Mk4",
        "kind": "zip_fbx",
        "src": os.path.join(ASSETS_DIR, "2002-volkswagen-golf-r32-mk4", "source", "FINAL_MODEL_IV_R32.zip"),
        "fbx_name": "FINAL_MODEL_IV_R32.fbx",
        "tex_dirs": [os.path.join(ASSETS_DIR, "2002-volkswagen-golf-r32-mk4", "textures")],
        "target_len": 4.15,
        "target_tris": 28000,
        "paint_rgb": (0.05, 0.22, 0.65),      # Deep Blue Pearl
        "interior_rgb": (0.16, 0.17, 0.19),
    },
    {
        "id": "car_mercedes_w202",
        "lod1_idx": 2,
        "label": "Mercedes C-Class W202",
        "kind": "obj",
        "src": os.path.join(ASSETS_DIR, "1997-mercedes-c-class-w202", "source", "Mercedes-Benz_C-class_(Mk1)_(W202)_sedan_1997.obj"),
        "tex_dirs": [os.path.join(ASSETS_DIR, "1997-mercedes-c-class-w202", "textures")],
        "target_len": 4.49,
        "target_tris": 28000,
        "paint_rgb": (0.66, 0.70, 0.74),      # Brilliant Silver
        "interior_rgb": (0.20, 0.20, 0.22),
    },
    {
        "id": "explorer_van",
        "lod1_idx": 3,
        "label": "VW Crafter",
        "kind": "glb",
        "src": os.path.join(ASSETS_DIR, "volkswagen-crafter", "source", "crafter_custom.glb"),
        "tex_dirs": [os.path.join(ASSETS_DIR, "volkswagen-crafter", "textures")],
        "target_len": 5.90,
        "target_tris": 32000,
        "paint_rgb": (0.86, 0.88, 0.90),      # Candy White / Light Silver
        "interior_rgb": (0.16, 0.16, 0.18),
    },
    {
        "id": "car_aston_vanquish",
        "lod1_idx": 4,
        "label": "Aston Martin Vanquish",
        "kind": "fbx",
        "src": os.path.join(ASSETS_DIR, "2014-aston-martin-vanquish-volante", "source", "aston.fbx"),
        "tex_dirs": [
            os.path.join(ASSETS_DIR, "2014-aston-martin-vanquish-volante", "source"),
            os.path.join(ASSETS_DIR, "2014-aston-martin-vanquish-volante", "textures"),
        ],
        "target_len": 4.72,
        "target_tris": 30000,
        "paint_rgb": (0.12, 0.24, 0.36),      # Mariana Blue
        "interior_rgb": (0.38, 0.24, 0.16),
    },
    {
        "id": "car_ferrari_308",
        "lod1_idx": 5,
        "label": "Ferrari 308 GTS 86",
        "kind": "obj",
        "src": os.path.join(ASSETS_DIR, "1986-ferrari-308-gts", "source", "Ferrari_308_GTS_1986.obj"),
        "tex_dirs": [os.path.join(ASSETS_DIR, "1986-ferrari-308-gts", "textures")],
        "target_len": 4.23,
        "target_tris": 28000,
        "paint_rgb": (0.82, 0.06, 0.08),      # Rosso Corsa
        "interior_rgb": (0.48, 0.28, 0.14),
    },
    {
        "id": "car_ferrari_testarossa",
        "lod1_idx": 6,
        "label": "Ferrari Testarossa 86",
        "kind": "obj",
        "src": os.path.join(ASSETS_DIR, "1986-ferrari-testarossa", "source", "ferrari-testarossa", "Ferrari_Testarossa_1986.obj"),
        "tex_dirs": [os.path.join(ASSETS_DIR, "1986-ferrari-testarossa", "textures")],
        "target_len": 4.48,
        "target_tris": 30000,
        "paint_rgb": (0.78, 0.04, 0.07),      # Rosso Corsa
        "interior_rgb": (0.44, 0.25, 0.13),
    },
    {
        "id": "explorer_roadster",
        "lod1_idx": None,
        "label": "Mercedes-Benz SS Roadster",
        "kind": "glb",
        "src": os.path.join(ASSETS_DIR, "mercedes-benz-ss-roadster-wwwvecarzcom", "source", "Mercedes-Benz_SS_Roadster_001.glb"),
        "tex_dirs": [os.path.join(ASSETS_DIR, "mercedes-benz-ss-roadster-wwwvecarzcom", "textures")],
        "target_len": 4.72,
        "target_tris": 30000,
        "paint_rgb": (0.78, 0.10, 0.14),      # Classic Crimson / Silver Roadster
        "interior_rgb": (0.46, 0.30, 0.18),
    },
    {
        "id": "car_golf_cart",
        "lod1_idx": None,
        "label": "Voiturette Garia",
        "kind": "zip_fbx",
        "src": os.path.join(ASSETS_DIR, "golf-car", "source", "162494_5495c78e4bf22.zip"),
        "fbx_name": "GariaMonaco.FBX",
        "tex_dirs": [os.path.join(ASSETS_DIR, "golf-car", "textures")],
        "target_len": 2.42,
        "target_tris": 22000,
        "paint_rgb": (0.94, 0.94, 0.96),
        "interior_rgb": (0.45, 0.30, 0.18),
    },
]


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def world_bbox(meshes):
    mn = Vector((1e18, 1e18, 1e18))
    mx = Vector((-1e18, -1e18, -1e18))
    for obj in meshes:
        for corner in obj.bound_box:
            w = obj.matrix_world @ Vector(corner)
            mn.x = min(mn.x, w.x); mn.y = min(mn.y, w.y); mn.z = min(mn.z, w.z)
            mx.x = max(mx.x, w.x); mx.y = max(mx.y, w.y); mx.z = max(mx.z, w.z)
    return mn, mx


def dedup_materials():
    """Merge duplicate `.001`, `.002` materials to reduce draw calls."""
    canon = {}
    for mat in list(bpy.data.materials):
        if not mat:
            continue
        base = mat.name.split(".")[0]
        if base not in canon:
            canon[base] = mat
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        for i, mat in enumerate(obj.data.materials):
            if mat:
                base = mat.name.split(".")[0]
                if base in canon and canon[base] != mat:
                    obj.data.materials[i] = canon[base]


def relink_missing_textures(tex_dirs):
    lookup = {}
    for d in tex_dirs:
        if not d or not os.path.isdir(d):
            continue
        for root, _, files in os.walk(d):
            for fn in files:
                low = fn.lower()
                if low.endswith((".png", ".jpg", ".jpeg", ".webp", ".tga", ".bmp")):
                    lookup[low] = os.path.join(root, fn)

    for img in list(bpy.data.images):
        if img.packed_file is not None:
            continue
        fp = bpy.path.abspath(img.filepath) if img.filepath else ""
        if fp and os.path.isfile(fp):
            continue
        base = os.path.basename(img.filepath.replace("\\", "/")).lower() if img.filepath else img.name.lower()
        cand = lookup.get(base)
        if not cand:
            stem = os.path.splitext(base)[0]
            for k, v in lookup.items():
                if os.path.splitext(k)[0] == stem:
                    cand = v
                    break
        if cand and os.path.isfile(cand):
            img.filepath = cand
            try:
                img.reload()
            except Exception:
                pass


def downscale_images(max_dim=512):
    for img in list(bpy.data.images):
        try:
            w, h = img.size[0], img.size[1]
            if w <= 0 or h <= 0:
                continue
            if max(w, h) > max_dim:
                sc = max_dim / float(max(w, h))
                img.scale(max(1, int(w * sc)), max(1, int(h * sc)))
                img.pack()
        except Exception:
            pass


def is_interior_tag(tag):
    t = tag.lower()
    if any(k in t for k in ("int#", "int_", "i_", "4_salon", "4_kreslo", "interior", "seat", "carpet", "steer", "pedal", "airbag", "speaker", "curtain", "sun_visor", "cupholder", "stitches", "roofliner", "ceiling", "torpedo", "divbok", "divkant", "divspinka")):
        if not any(x in t for x in ("exterior", "ext_", "window", "windshield", "glass")):
            return True
    return False


def classify_role(mat_name, obj_name=""):
    tag = f"{mat_name} {obj_name}".lower()
    if any(k in tag for k in ("redglass", "taillight", "rear_light", "brake_light", "rearlams_red", "rearlight", "number_stop")):
        return "taillight"
    if any(k in tag for k in ("orangeglass", "turn", "indicator", "uk_povorota")):
        return "turnlight"
    if any(k in tag for k in ("headlight", "front_light", "light_on", "headlamp", "lamp.0", "led")):
        if "glass" not in mat_name.lower():
            return "headlight"
    if any(k in tag for k in ("clearglass", "darkglass", "windowglass", "d_glass", "glass", "window", "windshield", "vitr", "steklo")):
        return "glass"
    if any(k in tag for k in ("carpaint", "car paint", "car_paint", "chassis_paint", "paint_black", "plst_korps.001")) or mat_name.lower() in ("body", "paint"):
        return "body"
    if "exterior_color" in obj_name.lower() and "chrome" not in tag and "glass" not in tag:
        return "body"
    if any(k in tag for k in ("tire", "tyre", "rubber", "rezina", "gum", "dunlop")):
        return "tire"
    if any(k in tag for k in ("rim", "wheel_metal", "alloy", "hub", "brakedisk", "disk", "alumimat", "koleso")) and "tire" not in tag:
        return "rim"
    if any(k in tag for k in ("chrome", "chrom", "mirror", "zerkalo", "alumigl")):
        return "chrome"
    if is_interior_tag(tag) or mat_name.lower() in ("int", "dash", "cluster", "door"):
        return "interior"
    return "trim"


def set_bsdf(mat, color, roughness=0.4, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0, force_color=False):
    mat.use_nodes = True
    nt = mat.node_tree
    bsdf = None
    for n in nt.nodes:
        if n.type == "BSDF_PRINCIPLED":
            bsdf = n
            break
    if bsdf is None:
        nt.nodes.clear()
        out = nt.nodes.new("ShaderNodeOutputMaterial")
        bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
        nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    bc = bsdf.inputs["Base Color"]
    if force_color and bc.is_linked:
        for lk in list(bc.links):
            nt.links.remove(lk)
    if not bc.is_linked:
        bc.default_value = (color[0], color[1], color[2], 1.0)
    if not bsdf.inputs["Roughness"].is_linked:
        bsdf.inputs["Roughness"].default_value = roughness
    if not bsdf.inputs["Metallic"].is_linked:
        bsdf.inputs["Metallic"].default_value = metallic
    if alpha < 0.99:
        bsdf.inputs["Alpha"].default_value = alpha
        if hasattr(mat, "blend_method"):
            mat.blend_method = "BLEND"
    if emission is not None and "Emission Color" in bsdf.inputs:
        bsdf.inputs["Emission Color"].default_value = (emission[0], emission[1], emission[2], 1.0)
        bsdf.inputs["Emission Strength"].default_value = emission_strength


def polish_materials(cfg):
    paint = cfg["paint_rgb"]
    interior = cfg["interior_rgb"]
    for mat in bpy.data.materials:
        if not mat:
            continue
        role = classify_role(mat.name)
        n = mat.name.lower()
        if role == "body":
            # Force clean paint color & rename with CarPaint prefix so Three.js custom paint finds it!
            if "carpaint" not in n and "body" not in n:
                mat.name = f"CarPaint_{mat.name}"
            set_bsdf(mat, paint, roughness=0.20, metallic=0.58, force_color=("paint_black" in n))
        elif role == "glass":
            col = (0.08, 0.12, 0.16) if "dark" in n or "d_glass" in n else (0.12, 0.18, 0.23)
            set_bsdf(mat, col, roughness=0.06, metallic=0.10, alpha=0.38, force_color=True)
        elif role == "taillight":
            set_bsdf(mat, (0.80, 0.04, 0.05), roughness=0.15, metallic=0.1, emission=(0.95, 0.06, 0.05), emission_strength=0.9)
        elif role == "turnlight":
            set_bsdf(mat, (0.92, 0.38, 0.04), roughness=0.18, metallic=0.1, emission=(1.0, 0.45, 0.04), emission_strength=0.55)
        elif role == "headlight":
            set_bsdf(mat, (0.98, 0.96, 0.88), roughness=0.12, metallic=0.1, emission=(1.0, 0.95, 0.82), emission_strength=1.1)
        elif role == "chrome":
            set_bsdf(mat, (0.85, 0.87, 0.90), roughness=0.12, metallic=0.92, force_color=("mirror_fara" in n or "chrom.003" in n))
        elif role == "rim":
            set_bsdf(mat, (0.72, 0.74, 0.78), roughness=0.24, metallic=0.82)
        elif role == "tire":
            set_bsdf(mat, (0.06, 0.06, 0.07), roughness=0.88, metallic=0.04)
        elif role == "interior":
            set_bsdf(mat, interior, roughness=0.68, metallic=0.05)
        elif n in ("black", "trim", "grille", "plastic", "chassis", "mattemetal", "black_m"):
            set_bsdf(mat, (0.09, 0.095, 0.11), roughness=0.55, metallic=0.20)


def remove_ground_planes():
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        return
    mn, mx = world_bbox(meshes)
    size = mx - mn
    max_xy = max(size.x, size.y, 1e-5)
    to_del = []
    for obj in meshes:
        lname = obj.name.lower()
        mat_names = " ".join((m.name.lower() for m in obj.data.materials if m))
        if any(k in lname or k in mat_names for k in ("ground_ao", "shadow_plane", "floor_ao", "internal_ground", "tire_ground")):
            if len(obj.data.polygons) <= 64 or "ground" in lname:
                to_del.append(obj)
                continue
        omn, omx = world_bbox([obj])
        osz = omx - omn
        if osz.z < max_xy * 0.01 and max(osz.x, osz.y) > max_xy * 0.75 and omn.z <= mn.z + size.z * 0.05:
            if len(obj.data.polygons) <= 64:
                to_del.append(obj)
    for obj in to_del:
        bpy.data.objects.remove(obj, do_unlink=True)
    # Also strip tire_ground faces inside multi-material meshes (Roadster)
    for obj in [o for o in bpy.context.scene.objects if o.type == "MESH"]:
        bad_slots = {i for i, m in enumerate(obj.data.materials) if m and "tire_ground" in m.name.lower()}
        if bad_slots:
            bm = bmesh.new()
            bm.from_mesh(obj.data)
            rm = [f for f in bm.faces if f.material_index in bad_slots]
            if rm:
                bmesh.ops.delete(bm, geom=rm, context="FACES")
                bm.to_mesh(obj.data)
            bm.free()


def decimate_object_evaluated(obj, ratio):
    if ratio >= 0.96 or len(obj.data.polygons) < 150:
        return
    mod = obj.modifiers.new(name="WebDec", type="DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = max(0.03, min(0.95, ratio))
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj.evaluated_get(depsgraph)
    new_mesh = bpy.data.meshes.new_from_object(eval_obj, preserve_all_data_layers=True, depsgraph=depsgraph)
    old_mesh = obj.data
    obj.modifiers.clear()
    obj.data = new_mesh
    if old_mesh.users == 0:
        bpy.data.meshes.remove(old_mesh)


def bake_world_transforms_and_join(keep_names=()):
    """Apply world transforms onto mesh vertices and join all meshes (except keep_names) into 1 single mesh."""
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH" and len(o.data.polygons) > 0]
    if not meshes:
        return None

    # Ensure single-user mesh data and bake matrix_world directly into vertices
    for o in meshes:
        o.data = o.data.copy()
        mw = o.matrix_world.copy()
        o.data.transform(mw)
        if mw.is_negative:
            o.data.flip_normals()
        o.parent = None
        o.matrix_world.identity()

    # Remove empty objects
    for o in list(bpy.context.scene.objects):
        if o.type != "MESH":
            bpy.data.objects.remove(o, do_unlink=True)

    joinable = [o for o in meshes if o.name not in keep_names]
    if len(joinable) <= 1:
        return joinable[0] if joinable else None

    bpy.ops.object.select_all(action="DESELECT")
    for o in joinable:
        o.select_set(True)
    bpy.context.view_layer.objects.active = joinable[0]
    with bpy.context.temp_override(active_object=joinable[0], selected_objects=joinable, selected_editable_objects=joinable):
        bpy.ops.object.join()
    joined = bpy.context.view_layer.objects.active
    joined.name = "CarMesh"
    return joined


def normalize_and_orient_scene(target_len):
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        return
    bpy.context.view_layer.update()
    mn, mx = world_bbox(meshes)
    sz = mx - mn

    root = bpy.data.objects.new("CarRoot", None)
    bpy.context.collection.objects.link(root)
    for o in [x for x in bpy.context.scene.objects if x.parent is None and x != root]:
        o.parent = root

    if sz.x > sz.y:
        root.rotation_euler.z = math.pi * 0.5
        bpy.context.view_layer.update()

    mn, mx = world_bbox(meshes)
    sz = mx - mn
    sc = target_len / max(sz.y, sz.x, 1e-5)
    root.scale = (sc, sc, sc)
    bpy.context.view_layer.update()

    mn, mx = world_bbox(meshes)
    center = (mn + mx) * 0.5
    root.location.x -= center.x
    root.location.y -= center.y
    root.location.z -= mn.z
    bpy.context.view_layer.update()

    # Detect upside-down (tires higher than midpoint)
    tire_zs, rear_ys, front_ys = [], [], []
    for obj in meshes:
        mw = obj.matrix_world
        oname = obj.name.lower()
        mats = obj.data.materials
        # Sample up to 600 polygons per object for fast orientation detection
        polys = obj.data.polygons
        step = max(1, len(polys) // 600)
        for idx in range(0, len(polys), step):
            poly = polys[idx]
            mname = mats[poly.material_index].name if (mats and poly.material_index < len(mats) and mats[poly.material_index]) else ""
            role = classify_role(mname, oname)
            wc = mw @ poly.center
            if role == "tire":
                tire_zs.append(wc.z)
            if role == "taillight" or any(k in oname for k in ("rear", "trunk", "backdoor", "backleft", "backright")):
                rear_ys.append(wc.y)
            elif role == "headlight" or any(k in oname for k in ("headlamp", "radiator", "hood", "frontkit", "bumper_front")):
                front_ys.append(wc.y)

    mn, mx = world_bbox(meshes)
    if tire_zs and (sum(tire_zs) / len(tire_zs)) > 0.5 * (mn.z + mx.z):
        root.rotation_euler.x += math.pi
        bpy.context.view_layer.update()
        mn, mx = world_bbox(meshes)
        c = (mn + mx) * 0.5
        root.location.x -= c.x; root.location.y -= c.y; root.location.z -= mn.z
        bpy.context.view_layer.update()

    # Recompute front/rear Y in normalized space:
    # Blender -Y exports to Three.js +Z (forward)! So front MUST be < 0 and rear MUST be > 0!
    rear_ys, front_ys = [], []
    for obj in meshes:
        mw = obj.matrix_world
        oname = obj.name.lower()
        mats = obj.data.materials
        polys = obj.data.polygons
        step = max(1, len(polys) // 600)
        for idx in range(0, len(polys), step):
            poly = polys[idx]
            mname = mats[poly.material_index].name if (mats and poly.material_index < len(mats) and mats[poly.material_index]) else ""
            role = classify_role(mname, oname)
            wc = mw @ poly.center
            if role == "taillight" or any(k in oname for k in ("rear", "trunk", "backleft", "backright", "rearlight")):
                rear_ys.append(wc.y)
            elif role == "headlight" or any(k in oname for k in ("headlamp", "radiator", "hood01", "frontkit", "front_bumper")):
                front_ys.append(wc.y)

    rmean = (sum(rear_ys) / len(rear_ys)) if rear_ys else None
    fmean = (sum(front_ys) / len(front_ys)) if front_ys else None
    flip = False
    if rmean is not None and fmean is not None:
        if rmean < fmean:
            flip = True
    elif rmean is not None and rmean < -0.15:
        flip = True
    elif fmean is not None and fmean > 0.15:
        flip = True

    if flip:
        root.rotation_euler.z += math.pi
        bpy.context.view_layer.update()
        mn, mx = world_bbox(meshes)
        c = (mn + mx) * 0.5
        root.location.x -= c.x; root.location.y -= c.y; root.location.z -= mn.z
        bpy.context.view_layer.update()
        print(f"  Flipped 180 deg -> now faces Three.js +Z (was rearY={rmean}, frontY={fmean})")
    else:
        print(f"  Confirmed faces Three.js +Z (rearY={rmean}, frontY={fmean})")


def import_source_car(cfg):
    reset_scene()
    tex_dirs = list(cfg.get("tex_dirs", []))
    kind = cfg["kind"]
    src = cfg["src"]
    cid = cfg["id"]

    if kind == "zip_fbx":
        extract_dir = os.path.join(TMP_DIR, cid)
        os.makedirs(extract_dir, exist_ok=True)
        with zipfile.ZipFile(src, "r") as zf:
            zf.extractall(extract_dir)
        tex_dirs.insert(0, extract_dir)
        fbx_path = None
        for r, _, fs in os.walk(extract_dir):
            for fn in fs:
                if fn.lower() == cfg["fbx_name"].lower():
                    fbx_path = os.path.join(r, fn)
                    break
        bpy.ops.import_scene.fbx(filepath=fbx_path)
    elif kind == "fbx":
        bpy.ops.import_scene.fbx(filepath=src)
    elif kind == "obj":
        bpy.ops.wm.obj_import(filepath=src, forward_axis="NEGATIVE_Y", up_axis="Z")
    elif kind == "glb":
        bpy.ops.import_scene.gltf(filepath=src)

    for obj in list(bpy.context.scene.objects):
        if obj.type in ("CAMERA", "LIGHT"):
            bpy.data.objects.remove(obj, do_unlink=True)

    dedup_materials()
    relink_missing_textures(tex_dirs)
    remove_ground_planes()
    polish_materials(cfg)
    normalize_and_orient_scene(cfg["target_len"])


def extract_lod1_pair_data(lod1_idx):
    """Before joining/exporting Hero, build a clean exterior-only Body + vertex-colored Detail pair for LOD1."""
    ROLE_VCOL = {
        "glass":     (0.06, 0.10, 0.16, 1.0),
        "tire":      (0.05, 0.05, 0.06, 1.0),
        "rim":       (0.68, 0.71, 0.76, 1.0),
        "chrome":    (0.84, 0.87, 0.91, 1.0),
        "headlight": (0.98, 0.95, 0.84, 1.0),
        "taillight": (0.86, 0.05, 0.07, 1.0),
        "turnlight": (0.95, 0.44, 0.04, 1.0),
        "trim":      (0.10, 0.11, 0.13, 1.0),
    }

    bm_body = bmesh.new()
    bm_det = bmesh.new()
    col_layer_body = bm_body.loops.layers.color.new("Col")
    col_layer_det = bm_det.loops.layers.color.new("Col")

    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH" and len(o.data.polygons) > 0]
    for obj in meshes:
        if is_interior_tag(obj.name):
            continue
        mw = obj.matrix_world
        mats = obj.data.materials
        tmp_bm = bmesh.new()
        tmp_bm.from_mesh(obj.data)
        bmesh.ops.transform(tmp_bm, matrix=mw, verts=tmp_bm.verts)
        if mw.is_negative:
            bmesh.ops.reverse_faces(tmp_bm, faces=tmp_bm.faces)
        bmesh.ops.triangulate(tmp_bm, faces=tmp_bm.faces)

        for f in tmp_bm.faces:
            m = mats[f.material_index] if (mats and f.material_index < len(mats)) else None
            mname = m.name if m else ""
            role = classify_role(mname, obj.name)
            if role == "interior":
                continue
            if role == "body":
                nv = [bm_body.verts.new(v.co) for v in f.verts]
                try:
                    nf = bm_body.faces.new(nv)
                    nf.smooth = True
                    for lp in nf.loops:
                        lp[col_layer_body] = (1.0, 1.0, 1.0, 1.0)
                except ValueError:
                    pass
            else:
                rgba = ROLE_VCOL.get(role, (0.11, 0.12, 0.14, 1.0))
                nv = [bm_det.verts.new(v.co) for v in f.verts]
                try:
                    nf = bm_det.faces.new(nv)
                    nf.smooth = True
                    for lp in nf.loops:
                        lp[col_layer_det] = rgba
                except ValueError:
                    pass
        tmp_bm.free()

    bmesh.ops.remove_doubles(bm_body, verts=bm_body.verts, dist=0.0015)
    bmesh.ops.remove_doubles(bm_det, verts=bm_det.verts, dist=0.0015)

    # Save temporary LOD1 meshes to TMP_DIR so we can assemble all 7 into sanguinet_cars_lod1.glb at the end
    tmp_blend_scene = bpy.data.scenes.new(f"LOD1_{lod1_idx}")
    prev_scene = bpy.context.window.scene
    bpy.context.window.scene = tmp_blend_scene

    m_body = bpy.data.meshes.new(f"Car_{lod1_idx}_Body_Mesh")
    bm_body.to_mesh(m_body)
    bm_body.free()
    o_body = bpy.data.objects.new(f"Car_{lod1_idx}_Body", m_body)
    tmp_blend_scene.collection.objects.link(o_body)

    m_det = bpy.data.meshes.new(f"Car_{lod1_idx}_Detail_Mesh")
    bm_det.to_mesh(m_det)
    bm_det.free()
    o_det = bpy.data.objects.new(f"Car_{lod1_idx}_Detail", m_det)
    tmp_blend_scene.collection.objects.link(o_det)

    # Assign clean materials
    mat_b = bpy.data.materials.new("LOD_Body")
    set_bsdf(mat_b, (1.0, 1.0, 1.0), roughness=0.24, metallic=0.46)
    o_body.data.materials.append(mat_b)

    mat_d = bpy.data.materials.new("LOD_Detail")
    mat_d.use_nodes = True
    nt = mat_d.node_tree
    nt.nodes.clear()
    out_n = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf_n = nt.nodes.new("ShaderNodeBsdfPrincipled")
    vcol_n = nt.nodes.new("ShaderNodeVertexColor")
    vcol_n.layer_name = "Col"
    bsdf_n.inputs["Roughness"].default_value = 0.28
    bsdf_n.inputs["Metallic"].default_value = 0.25
    nt.links.new(vcol_n.outputs["Color"], bsdf_n.inputs["Base Color"])
    nt.links.new(bsdf_n.outputs["BSDF"], out_n.inputs["Surface"])
    o_det.data.materials.append(mat_d)

    # Decimate exterior Body & Detail cleanly (~2200 tris each -> ~4400 crisp exterior tris per car!)
    if len(o_body.data.polygons) > 2200:
        decimate_object_evaluated(o_body, 2200.0 / len(o_body.data.polygons))
    if len(o_det.data.polygons) > 2400:
        decimate_object_evaluated(o_det, 2400.0 / len(o_det.data.polygons))

    lod1_part_path = os.path.join(TMP_DIR, f"lod1_car_{lod1_idx}.glb")
    bpy.ops.object.select_all(action="DESELECT")
    o_body.select_set(True)
    o_det.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=lod1_part_path,
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_attributes=True,
        export_materials="EXPORT",
    )
    print(f"  [LOD1 #{lod1_idx}] Body={len(o_body.data.polygons)}t, Detail={len(o_det.data.polygons)}t")

    bpy.context.window.scene = prev_scene
    bpy.data.scenes.remove(tmp_blend_scene, do_unlink=True)
    return lod1_part_path


def process_hero_car(cfg):
    cid = cfg["id"]
    out_path = os.path.join(OUT_DIR, f"{cid}.glb")
    print(f"\n=== Processing {cid} ({cfg['label']}) ===")
    import_source_car(cfg)

    lod1_path = None
    if cfg.get("lod1_idx") is not None:
        lod1_path = extract_lod1_pair_data(cfg["lod1_idx"])

    # Decimate heavy interior meshes harder than exterior before joining so exterior stays ultra-crisp!
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH" and len(o.data.polygons) > 0]
    total_polys = sum(len(o.data.polygons) for o in meshes)
    print(f"  Pre-decimate polys: {total_polys:,} across {len(meshes)} meshes")

    if len(meshes) > 1:
        for o in meshes:
            if is_interior_tag(o.name) and len(o.data.polygons) > 500:
                decimate_object_evaluated(o, min(0.22, 1800.0 / len(o.data.polygons)))

    joined = bake_world_transforms_and_join()
    if joined:
        cur_polys = len(joined.data.polygons)
        target = cfg["target_tris"]
        if cur_polys > target * 1.08:
            decimate_object_evaluated(joined, float(target) / float(cur_polys))
        print(f"  Final Hero mesh polys: {len(joined.data.polygons):,} (1 mesh)")

    downscale_images(512)

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=80,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    kb = os.path.getsize(out_path) / 1024.0
    print(f"  SAVED HERO: {out_path} ({kb:.1f} KB)")
    return lod1_path


def optimize_sanguinet_cabrio():
    """Join the 101 static body parts of car_sanguinet_cabrio.glb into 1 mesh while keeping the 4 Wheel_* nodes separate."""
    cab_path = os.path.join(OUT_DIR, "car_sanguinet_cabrio.glb")
    if not os.path.isfile(cab_path):
        return
    print("\n=== Optimizing car_sanguinet_cabrio.glb draw calls ===")
    reset_scene()
    bpy.ops.import_scene.gltf(filepath=cab_path)
    wheels = {"Wheel_FL", "Wheel_FR", "Wheel_RL", "Wheel_RR"}
    # Keep Wheel_* transforms intact, join only non-wheel meshes
    non_wheels = [o for o in bpy.context.scene.objects if o.type == "MESH" and o.name not in wheels]
    for o in non_wheels:
        o.data = o.data.copy()
        mw = o.matrix_world.copy()
        o.data.transform(mw)
        if mw.is_negative:
            o.data.flip_normals()
        o.parent = None
        o.matrix_world.identity()
    if len(non_wheels) > 1:
        bpy.ops.object.select_all(action="DESELECT")
        for o in non_wheels:
            o.select_set(True)
        bpy.context.view_layer.objects.active = non_wheels[0]
        with bpy.context.temp_override(active_object=non_wheels[0], selected_objects=non_wheels, selected_editable_objects=non_wheels):
            bpy.ops.object.join()
        bpy.context.view_layer.objects.active.name = "Cabrio_Chassis"
    bpy.ops.export_scene.gltf(
        filepath=cab_path,
        export_format="GLB",
        export_yup=True,
        export_apply=False,
        export_normals=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f"  SAVED Cabrio: {os.path.getsize(cab_path)/1024:.1f} KB (5 meshes instead of 105)")


def pack_all_lod1_cars(part_paths):
    out_pack = os.path.join(OUT_DIR, "sanguinet_cars_lod1.glb")
    print("\n=== Packing sanguinet_cars_lod1.glb ===")
    reset_scene()
    for p in part_paths:
        if p and os.path.isfile(p):
            bpy.ops.import_scene.gltf(filepath=p)
    dedup_materials()
    bpy.ops.export_scene.gltf(
        filepath=out_pack,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_attributes=True,
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    kb = os.path.getsize(out_pack) / 1024.0
    print(f"  SAVED LOD1 PACK: {out_pack} ({kb:.1f} KB)")


def main():
    lod1_parts = []
    for cfg in HERO_CARS:
        lp = process_hero_car(cfg)
        if lp:
            lod1_parts.append(lp)
    optimize_sanguinet_cabrio()
    pack_all_lod1_cars(lod1_parts)


if __name__ == "__main__":
    main()
