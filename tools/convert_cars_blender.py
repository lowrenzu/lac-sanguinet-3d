"""Batch-convert & optimize cars from C:/IA/3D/ASSETS/Voitures into Draco-compressed Web GLBs.
Run via:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python tools/convert_cars_blender.py
"""

import math
import os
import sys
import zipfile
import bpy
from mathutils import Vector

ASSETS_DIR = os.path.abspath(r"C:\IA\3D\ASSETS\Voitures")
OUT_DIR = os.path.abspath(r"C:\IA\3D\LAC_Sanguinet\public\models")
TMP_DIR = os.path.abspath(r"C:\Users\funky\.gemini\antigravity\brain\ce937fbd-12cb-4ea0-8884-b253bda685b9\scratch\car_convert")

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TMP_DIR, exist_ok=True)

CARS = [
    {
        "id": "car_ferrari_testarossa",
        "kind": "obj",
        "src": os.path.join(ASSETS_DIR, "1986-ferrari-testarossa", "source", "ferrari-testarossa", "Ferrari_Testarossa_1986.obj"),
        "tex_dirs": [os.path.join(ASSETS_DIR, "1986-ferrari-testarossa", "textures")],
        "target_len": 4.48,
        "target_tris": 48000,
        "paint_rgb": (0.78, 0.04, 0.07),      # Ferrari Rosso Corsa
        "interior_rgb": (0.44, 0.25, 0.13),   # Cuir fauve Ferrari
    },
    {
        "id": "car_ferrari_308",
        "kind": "obj",
        "src": os.path.join(ASSETS_DIR, "1986-ferrari-308-gts", "source", "Ferrari_308_GTS_1986.obj"),
        "tex_dirs": [os.path.join(ASSETS_DIR, "1986-ferrari-308-gts", "textures")],
        "target_len": 4.23,
        "target_tris": 46000,
        "paint_rgb": (0.82, 0.06, 0.08),      # Ferrari 308 Rosso
        "interior_rgb": (0.48, 0.28, 0.14),   # Cuir tan Magnum
    },
    {
        "id": "car_aston_vanquish",
        "kind": "fbx",
        "src": os.path.join(ASSETS_DIR, "2014-aston-martin-vanquish-volante", "source", "aston.fbx"),
        "tex_dirs": [os.path.join(ASSETS_DIR, "2014-aston-martin-vanquish-volante", "textures")],
        "target_len": 4.72,
        "target_tris": 50000,
        "paint_rgb": (0.12, 0.22, 0.34),      # Bleu Aston métallisé
        "interior_rgb": (0.38, 0.24, 0.16),   # Cuir cognac
    },
    {
        "id": "car_mercedes_w202",
        "kind": "obj",
        "src": os.path.join(ASSETS_DIR, "1997-mercedes-c-class-w202", "source", "Mercedes-Benz_C-class_(Mk1)_(W202)_sedan_1997.obj"),
        "tex_dirs": [os.path.join(ASSETS_DIR, "1997-mercedes-c-class-w202", "textures")],
        "target_len": 4.49,
        "target_tris": 44000,
        "paint_rgb": (0.64, 0.68, 0.72),      # Gris Argent Mercedes
        "interior_rgb": (0.20, 0.20, 0.22),   # Intérieur anthracite
    },
    {
        "id": "car_golf_r32",
        "kind": "zip_fbx",
        "src": os.path.join(ASSETS_DIR, "2002-volkswagen-golf-r32-mk4", "source", "FINAL_MODEL_IV_R32.zip"),
        "fbx_name": "FINAL_MODEL_IV_R32.fbx",
        "tex_dirs": [os.path.join(ASSETS_DIR, "2002-volkswagen-golf-r32-mk4", "textures")],
        "target_len": 4.15,
        "target_tris": 50000,
        "paint_rgb": (0.04, 0.20, 0.62),      # Bleu R32 Deep Blue Pearl
        "interior_rgb": (0.16, 0.17, 0.19),
    },
    {
        "id": "car_golf_cart",
        "kind": "zip_fbx",
        "src": os.path.join(ASSETS_DIR, "golf-car", "source", "162494_5495c78e4bf22.zip"),
        "fbx_name": "GariaMonaco.FBX",
        "tex_dirs": [os.path.join(ASSETS_DIR, "golf-car", "textures")],
        "target_len": 2.42,
        "target_tris": 36000,
        "paint_rgb": (0.94, 0.94, 0.96),      # Blanc nacré Garia
        "interior_rgb": (0.45, 0.30, 0.18),   # Sièges beige/cuir
    },
]


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def set_bsdf(mat, color, roughness=0.4, metallic=0.0, alpha=1.0, emission=None, emission_strength=0.0):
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

    # Don't overwrite Base Color if an image texture is already linked (except for glass/missing)
    bc = bsdf.inputs["Base Color"]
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


def relink_missing_textures(tex_dirs):
    # Index all image files by lowercase basename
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


def downscale_images(max_dim=1024):
    for img in list(bpy.data.images):
        try:
            w, h = img.size[0], img.size[1]
            if w <= 0 or h <= 0:
                continue
            if max(w, h) > max_dim:
                scale = max_dim / float(max(w, h))
                img.scale(max(1, int(w * scale)), max(1, int(h * scale)))
                img.pack()
        except Exception:
            pass


def polish_materials(cfg):
    paint = cfg["paint_rgb"]
    interior = cfg["interior_rgb"]
    for mat in bpy.data.materials:
        if not mat:
            continue
        n = mat.name.lower()
        if any(k in n for k in ("carpaint", "body", "paint", "exterior", "coat", "red_paint", "ferrari", "chassis_paint")):
            set_bsdf(mat, paint, roughness=0.20, metallic=0.58)
        elif any(k in n for k in ("clearglass", "darkglass", "glass", "window", "windshield", "vitr")):
            # Clear semi-transparent glass so interior lights & seats shine through!
            col = (0.08, 0.12, 0.16) if "dark" in n else (0.14, 0.20, 0.24)
            set_bsdf(mat, col, roughness=0.06, metallic=0.10, alpha=0.36)
        elif "redglass" in n or "taillight" in n or "rear_light" in n or "brake_light" in n:
            set_bsdf(mat, (0.78, 0.04, 0.04), roughness=0.15, metallic=0.1, emission=(0.95, 0.06, 0.05), emission_strength=0.9)
        elif "orangeglass" in n or "turn" in n or "indicator" in n:
            set_bsdf(mat, (0.92, 0.38, 0.04), roughness=0.18, metallic=0.1, emission=(1.0, 0.45, 0.04), emission_strength=0.55)
        elif "headlight" in n or "front_light" in n or "light_on" in n:
            set_bsdf(mat, (0.98, 0.96, 0.88), roughness=0.12, metallic=0.1, emission=(1.0, 0.95, 0.82), emission_strength=1.2)
        elif any(k in n for k in ("chrome", "mirror")):
            set_bsdf(mat, (0.86, 0.88, 0.90), roughness=0.12, metallic=0.92)
        elif any(k in n for k in ("rim", "wheel_metal", "alloy", "hub", "brakedisk", "disk")):
            set_bsdf(mat, (0.72, 0.74, 0.78), roughness=0.24, metallic=0.82)
        elif any(k in n for k in ("tire", "tyre", "rubber")):
            set_bsdf(mat, (0.06, 0.06, 0.07), roughness=0.88, metallic=0.04)
        elif any(k in n for k in ("interior", "seat", "leather", "dash", "console", "cabin", "carpet", "steer")):
            set_bsdf(mat, interior, roughness=0.68, metallic=0.05)
        elif n in ("black", "trim", "grille", "plastic", "chassis", "mattemetal"):
            set_bsdf(mat, (0.09, 0.095, 0.11), roughness=0.55, metallic=0.20)
        elif n == "red":
            set_bsdf(mat, (0.78, 0.05, 0.06), roughness=0.25, metallic=0.35)
        elif n == "yellow":
            set_bsdf(mat, (0.92, 0.74, 0.06), roughness=0.28, metallic=0.20)
        elif n == "white":
            set_bsdf(mat, (0.92, 0.93, 0.95), roughness=0.30, metallic=0.10)
        elif n == "green":
            set_bsdf(mat, (0.10, 0.55, 0.18), roughness=0.32, metallic=0.15)
        elif n == "blue":
            set_bsdf(mat, (0.08, 0.25, 0.65), roughness=0.28, metallic=0.35)


def world_bbox(meshes):
    mn = Vector((1e18, 1e18, 1e18))
    mx = Vector((-1e18, -1e18, -1e18))
    for obj in meshes:
        for corner in obj.bound_box:
            w = obj.matrix_world @ Vector(corner)
            mn.x = min(mn.x, w.x); mn.y = min(mn.y, w.y); mn.z = min(mn.z, w.z)
            mx.x = max(mx.x, w.x); mx.y = max(mx.y, w.y); mx.z = max(mx.z, w.z)
    return mn, mx


def remove_ground_planes():
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        return
    mn, mx = world_bbox(meshes)
    size = mx - mn
    max_xy = max(size.x, size.y, 0.001)
    to_del = []
    for obj in meshes:
        lname = obj.name.lower()
        mat_names = " ".join((m.name.lower() for m in obj.data.materials if m))
        # Explicit ground AO / shadow catcher plane
        if any(k in lname or k in mat_names for k in ("ground_ao", "shadow_plane", "floor_ao", "internal_ground")):
            to_del.append(obj)
            continue
        # Very thin wide flat plane sitting at very bottom
        omn, omx = world_bbox([obj])
        osz = omx - omn
        if osz.z < max_xy * 0.008 and max(osz.x, osz.y) > max_xy * 0.75 and omn.z <= mn.z + size.z * 0.05:
            if len(obj.data.polygons) <= 32:
                to_del.append(obj)
    for obj in to_del:
        print(f"  Removing ground/AO plane: {obj.name}")
        bpy.data.objects.remove(obj, do_unlink=True)


def decimate_scene(target_tris):
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    total_tris = sum(len(o.data.polygons) * 2 for o in meshes)
    print(f"  Initial est. tris: {total_tris:,} (target: {target_tris:,})")
    if total_tris <= target_tris * 1.15:
        return
    ratio = max(0.10, min(0.85, float(target_tris) / float(total_tris)))
    bpy.ops.object.select_all(action="DESELECT")
    for obj in meshes:
        if len(obj.data.polygons) < 400:
            continue
        mod = obj.modifiers.new(name="WebDecimate", type="DECIMATE")
        mod.ratio = ratio
        mod.use_collapse_triangulate = False
        bpy.context.view_layer.objects.active = obj
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception as e:
            print(f"  Decimate warn on {obj.name}: {e}")
    after_tris = sum(len(o.data.polygons) * 2 for o in meshes)
    print(f"  Post-decimate est. tris: {after_tris:,}")


def normalize_transform(target_len):
    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    if not meshes:
        return
    bpy.context.view_layer.update()
    mn, mx = world_bbox(meshes)
    sz = mx - mn
    print(f"  Raw bbox size (Blender XYZ): ({sz.x:.2f}, {sz.y:.2f}, {sz.z:.2f})")

    # Create a clean parent root to normalize scale/rotation/grounding
    root = bpy.data.objects.new("CarRoot", None)
    bpy.context.collection.objects.link(root)
    top_objs = [o for o in bpy.context.scene.objects if o.parent is None and o != root]
    for o in top_objs:
        o.parent = root

    # Ensure longest horizontal axis is Blender Y (which exports to glTF Z)
    if sz.x > sz.y:
        root.rotation_euler.z = math.pi * 0.5
        bpy.context.view_layer.update()

    mn, mx = world_bbox(meshes)
    sz = mx - mn
    scale = target_len / max(sz.y, sz.x, 0.001)
    root.scale = (scale, scale, scale)
    bpy.context.view_layer.update()

    mn, mx = world_bbox(meshes)
    center = (mn + mx) * 0.5
    root.location.x -= center.x
    root.location.y -= center.y
    root.location.z -= mn.z
    bpy.context.view_layer.update()

    # Diagnostics: check redglass/taillight vs headlight Y-coordinate (per-polygon so merged OBJs work!)
    tail_ys = []
    head_ys = []
    tire_zs = []
    for obj in meshes:
        mats = obj.data.materials
        if not mats:
            continue
        mw = obj.matrix_world
        for poly in obj.data.polygons:
            if poly.material_index >= len(mats):
                continue
            m = mats[poly.material_index]
            if not m:
                continue
            mn_l = m.name.lower()
            wc = mw @ poly.center
            if any(k in mn_l for k in ("redglass", "taillight", "rear_light", "brake")):
                tail_ys.append(wc.y)
            elif any(k in mn_l for k in ("headlight", "front_light", "clearglass")):
                if "headlight" in mn_l or "front_light" in mn_l:
                    head_ys.append(wc.y)
            elif "tire" in mn_l or "tyre" in mn_l:
                tire_zs.append(wc.z)

    # Check upside-down via tire Z vs center Z
    mn, mx = world_bbox(meshes)
    mid_z = 0.5 * (mn.z + mx.z)
    if tire_zs and (sum(tire_zs) / len(tire_zs)) > mid_z:
        root.rotation_euler.x += math.pi
        bpy.context.view_layer.update()
        mn, mx = world_bbox(meshes)
        center = (mn + mx) * 0.5
        root.location.x -= center.x
        root.location.y -= center.y
        root.location.z -= mn.z
        bpy.context.view_layer.update()
        print("  Auto-flipped upright (tires were on top)")

    # In Blender, glTF +Z (forward in Three.js) corresponds to Blender -Y!
    # So taillights should be at Blender +Y (glTF -Z), and headlights at Blender -Y (glTF +Z).
    flip = False
    tail_mean = (sum(tail_ys) / len(tail_ys)) if tail_ys else None
    head_mean = (sum(head_ys) / len(head_ys)) if head_ys else None
    if tail_mean is not None and tail_mean < -0.15:
        flip = True
    elif head_mean is not None and head_mean > 0.15:
        flip = True
    if flip:
        root.rotation_euler.z += math.pi
        bpy.context.view_layer.update()
        mn, mx = world_bbox(meshes)
        center = (mn + mx) * 0.5
        root.location.x -= center.x
        root.location.y -= center.y
        root.location.z -= mn.z
        bpy.context.view_layer.update()
        print("  Auto-flipped 180 deg to face glTF +Z (Blender -Y)")

    mn, mx = world_bbox(meshes)
    sz = mx - mn
    print(f"  Final normalized size (W={sz.x:.2f}m, L={sz.y:.2f}m, H={sz.z:.2f}m), tailMeanY={tail_mean}, headMeanY={head_mean}")


def convert_one(cfg):
    cid = cfg["id"]
    out_path = os.path.join(OUT_DIR, f"{cid}.glb")
    print(f"\n=== Converting {cid} ===")
    reset_scene()

    tex_dirs = list(cfg.get("tex_dirs", []))
    kind = cfg["kind"]
    src = cfg["src"]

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
        if not fbx_path:
            raise FileNotFoundError(f"FBX {cfg['fbx_name']} not found in {src}")
        bpy.ops.import_scene.fbx(filepath=fbx_path)
    elif kind == "fbx":
        bpy.ops.import_scene.fbx(filepath=src)
    elif kind == "obj":
        bpy.ops.wm.obj_import(filepath=src, forward_axis="NEGATIVE_Y", up_axis="Z")
    else:
        raise ValueError(kind)

    # Remove non-mesh helper lights/cameras from source scenes
    for obj in list(bpy.context.scene.objects):
        if obj.type in ("CAMERA", "LIGHT"):
            bpy.data.objects.remove(obj, do_unlink=True)

    relink_missing_textures(tex_dirs)
    remove_ground_planes()
    polish_materials(cfg)
    decimate_scene(cfg["target_tris"])
    normalize_transform(cfg["target_len"])
    downscale_images(1024)

    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=82,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    mb = os.path.getsize(out_path) / (1024 * 1024)
    print(f"  SAVED: {out_path} ({mb:.2f} MB)")


def main():
    only = sys.argv[sys.argv.index("--") + 1:] if "--" in sys.argv else []
    for cfg in CARS:
        if only and cfg["id"] not in only:
            continue
        try:
            convert_one(cfg)
        except Exception as e:
            print(f"ERROR on {cfg['id']}: {e}")
            import traceback
            traceback.print_exc()


if __name__ == "__main__":
    main()
