"""Optimize the 7 calibrated Hero car GLBs from public/models/ into one showroom-grade,
single-fetch instancing pack without tearing UV seams or low-poly glass/tires:

  public/cars_v2/sanguinet_cars_lod1.glb

Architecture:
- 7 cars: Car_0 (Golf R Variant 2025), Car_1 (Golf R32 Mk4), Car_2 (Mercedes C W202),
          Car_3 (VW Crafter Van), Car_4 (Aston Martin Vanquish),
          Car_5 (Ferrari 308 GTS), Car_6 (Ferrari Testarossa)
- Each car -> 2 meshes:
    * Car_i_Body   (full body mesh untouched <= 8,000 tris, shared LOD_Body white PBR -> tinted per instanceColor)
    * Car_i_Detail (per-material capped detail mesh, shared LOD_Detail vertex-colored PBR -> glass, tires, rims, lights, trim)
- Strictly 0 embedded textures, 2 shared materials total, centered chassis, grounded minY=0, forward=+Z (Three.js), Draco level 6.
- Writes ONLY scratch files to artifact scratch/cars_v2/ and final pack to LAC_Sanguinet_V2/public/cars_v2/ (never touches V1 or junctions).

Run via:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python tools/build_cars_pack_v2.py
"""

import os
import math
import bpy
import bmesh
from mathutils import Matrix, Vector

V2_ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
MODELS_DIR = os.path.join(V2_ROOT, "public_v2", "models")
OUT_DIR = os.path.join(V2_ROOT, "public_v2", "cars_v2")
OUT_PACK = os.path.join(OUT_DIR, "sanguinet_cars_lod1.glb")
SCRATCH_DIR = os.path.abspath(
    r"C:\Users\funky\.gemini\antigravity\brain\4d55f14a-466f-431f-8423-20da8235c674\scratch\cars_v2"
)

os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(SCRATCH_DIR, exist_ok=True)

CARS = [
    "explorer_car.glb",
    "car_golf_r32.glb",
    "car_mercedes_w202.glb",
    "explorer_van.glb",
    "car_aston_vanquish.glb",
    "car_ferrari_308.glb",
    "car_ferrari_testarossa.glb",
]

# Linear RGBA vertex colors for LOD_Detail (glTF COLOR_0 is linear)
ROLE_LINEAR_COL = {
    "glass":     (0.016, 0.036, 0.068, 1.0),
    "tire":      (0.012, 0.012, 0.015, 1.0),
    "rim":       (0.460, 0.500, 0.560, 1.0),
    "chrome":    (0.680, 0.720, 0.780, 1.0),
    "silver":    (0.460, 0.500, 0.550, 1.0),
    "headlight": (0.940, 0.890, 0.720, 1.0),
    "taillight": (0.720, 0.012, 0.018, 1.0),
    "turnlight": (0.820, 0.220, 0.015, 1.0),
    "trim":      (0.028, 0.032, 0.040, 1.0),
}

INTERIOR_TOKENS = (
    "interior", "seat", "carpet", "leather", "fabric", "airbag", "speaker",
    "dash", "cluster", "pedal", "shifter", "ceiling", "floor", "curtains",
    "stitches", "cupholder", "display", "dsiplay", "ambiet", "speedometer", "seatb",
)


def reset_empty():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def classify_mat(mat_name):
    n = (mat_name or "").lower()
    if any(k in n for k in ("redglass", "taillight", "rearlams_red", "glow_red", "ref_e_red", "red_plastic", "red")):
        if "carpaint" not in n and "body" not in n:
            return "taillight"
    if any(k in n for k in ("orangeglass", "turn", "indicator")):
        return "turnlight"
    if any(k in n for k in ("headlight", "light1", "lights", "ref_white", "glow_white", "glow", "rearlams_white", "parkinglights", "camlights")):
        if "glass" not in n:
            return "headlight"
    if any(k in n for k in ("glass", "windows", "windowshape")):
        return "glass"
    if any(k in n for k in ("carpaint", "car paint", "car_paint")) or n in ("body", "paint"):
        return "body"
    if any(k in n for k in ("tire", "tyre", "tarmac_tyre", "gum", "rubber")):
        return "tire"
    if any(k in n for k in ("rim", "disk", "brakedisk", "brake", "signshape")):
        return "rim"
    if any(k in n for k in ("chrome", "chrom", "mirror", "sq_chrome", "st_chroime")):
        return "chrome"
    if "silver" in n:
        return "silver"
    if (
        (n == "int" or n.startswith(("int_", "int#")) or any(k in n for k in INTERIOR_TOKENS))
        and "exterior" not in n
        and "doorshape" not in n
    ):
        return "interior"
    return "trim"


def detail_poly_cap(filename, role, mat_name):
    mlow = (mat_name or "").lower()
    if role == "glass":
        return 2200
    if role in ("headlight", "taillight", "turnlight"):
        return 1800
    if role == "tire":
        return 2200
    if role == "rim":
        return 1600
    if (
        (filename == "car_aston_vanquish.glb" and "plastic" in mlow)
        or (filename == "car_ferrari_testarossa.glb" and "black" in mlow)
    ):
        return 3800
    return 2600


def decimate_detail_obj(obj, max_polys):
    n = len(obj.data.polygons)
    if n <= max_polys or n < 180:
        return

    # 1. Simplify coplanar micro-tessellation + sub-centimeter grille density without moving silhouette vertices
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    raw_xs = [v.co.x for v in bm.verts]
    raw_ys = [v.co.y for v in bm.verts]
    raw_zs = [v.co.z for v in bm.verts]
    pad = 0.03
    lim = (min(raw_xs) - pad, max(raw_xs) + pad, min(raw_ys) - pad, max(raw_ys) + pad, min(raw_zs) - pad, max(raw_zs) + pad)

    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.002)
    bmesh.ops.dissolve_limit(bm, angle_limit=math.radians(7.0), verts=bm.verts, edges=bm.edges)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    for step_dist in (0.006, 0.011, 0.016):
        if len(bm.faces) <= max_polys:
            break
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=step_dist)
        bad_f = [f for f in bm.faces if f.calc_area() < 1e-7 or len(f.verts) < 3]
        if bad_f:
            bmesh.ops.delete(bm, geom=bad_f, context="FACES")

    for f in bm.faces:
        f.material_index = 0
        f.smooth = True
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()

    n_after = len(obj.data.polygons)
    if n_after <= max_polys or n_after < 180:
        return

    # 2. Gentle collapse only on whatever remains, clamping any extrapolated vertex to raw bbox + 3cm
    ratio = max(0.28, min(0.98, float(max_polys) / float(n_after)))
    mod = obj.modifiers.new(name="LODDec", type="DECIMATE")
    mod.decimate_type = "COLLAPSE"
    mod.ratio = ratio
    mod.use_collapse_triangulate = True
    depsgraph = bpy.context.evaluated_depsgraph_get()
    eval_obj = obj.evaluated_get(depsgraph)
    new_mesh = bpy.data.meshes.new_from_object(eval_obj, preserve_all_data_layers=True, depsgraph=depsgraph)
    old_mesh = obj.data
    obj.modifiers.clear()
    for v in new_mesh.vertices:
        v.co.x = max(lim[0], min(lim[1], v.co.x))
        v.co.y = max(lim[2], min(lim[3], v.co.y))
        v.co.z = max(lim[4], min(lim[5], v.co.z))
    for p in new_mesh.polygons:
        p.material_index = 0
        p.use_smooth = True
    obj.data = new_mesh
    if old_mesh.users == 0:
        bpy.data.meshes.remove(old_mesh)


def make_bsdf_mat(name, base_col=(1.0, 1.0, 1.0), roughness=0.26, metallic=0.38, use_vcol=False):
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


def join_objects(objs, target_name):
    assert objs, f"No objects to join for {target_name}"
    bpy.ops.object.select_all(action="DESELECT")
    for o in objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    if len(objs) > 1:
        bpy.ops.object.join()
    out_obj = bpy.context.view_layer.objects.active
    out_obj.name = target_name
    out_obj.data.name = target_name
    return out_obj


def bake_sub_bmesh(src_bm, keep_face_fn, mesh_name, weld_dist=0.0):
    sub = src_bm.copy()
    drop_faces = [f for f in sub.faces if not keep_face_fn(f)]
    if drop_faces:
        bmesh.ops.delete(sub, geom=drop_faces, context="FACES")
    loose_verts = [v for v in sub.verts if not v.link_faces]
    if loose_verts:
        bmesh.ops.delete(sub, geom=loose_verts, context="VERTS")
    if len(sub.faces) == 0:
        sub.free()
        return None
    if weld_dist > 0.0:
        bmesh.ops.remove_doubles(sub, verts=sub.verts, dist=weld_dist)
    for f in sub.faces:
        f.material_index = 0
        f.smooth = True
    mesh = bpy.data.meshes.new(mesh_name)
    sub.to_mesh(mesh)
    sub.free()
    mesh.validate(clean_customdata=False)
    while len(mesh.color_attributes):
        mesh.color_attributes.remove(mesh.color_attributes[0])
    obj = bpy.data.objects.new(mesh_name, mesh)
    bpy.context.collection.objects.link(obj)
    return obj


def stamp_role_vcol(obj, rgba):
    mesh = obj.data
    while len(mesh.color_attributes):
        mesh.color_attributes.remove(mesh.color_attributes[0])
    ca = mesh.color_attributes.new(name="Col", type="FLOAT_COLOR", domain="CORNER")
    r, g, b, a = rgba
    n = len(ca.data)
    if n:
        ca.data.foreach_set("color", [r, g, b, a] * n)
    mesh.color_attributes.active_color = ca
    mesh.color_attributes.render_color_index = 0


def process_car(idx, filename):
    reset_empty()
    src = os.path.join(MODELS_DIR, filename)
    bpy.ops.import_scene.gltf(filepath=src)

    orig_objs = [o for o in bpy.context.scene.objects if o.type == "MESH" and len(o.data.polygons) > 0]
    for o in list(bpy.context.scene.objects):
        if o not in orig_objs:
            bpy.data.objects.remove(o, do_unlink=True)

    body_objs = []
    detail_buckets = {}  # (role, mname) -> [obj, ...]
    raw_body = 0
    raw_det = 0

    for obj in orig_objs:
        mw = obj.matrix_world
        mats = obj.data.materials
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        bmesh.ops.transform(bm, matrix=mw, verts=bm.verts)
        if mw.is_negative:
            bmesh.ops.reverse_faces(bm, faces=bm.faces)
        bmesh.ops.triangulate(bm, faces=bm.faces)

        # Resolve per-material role and prune outliers + interior cleanly on shared-topology bmesh
        mat_info = {}
        bad_faces = []
        used_mat_indices = set()
        for f in bm.faces:
            fc = f.calc_center_median()
            if abs(fc.x) > 1.8 or abs(fc.y) > 3.6 or fc.z < -0.5 or fc.z > 2.8:
                bad_faces.append(f)
                continue
            mi = f.material_index
            if mi not in mat_info:
                m = mats[mi] if (mats and mi < len(mats)) else None
                mname = m.name if m else ""
                mat_info[mi] = (classify_mat(mname), mname)
            role, _ = mat_info[mi]
            if role == "interior":
                bad_faces.append(f)
                continue
            used_mat_indices.add(mi)

        if bad_faces:
            bmesh.ops.delete(bm, geom=bad_faces, context="FACES")
        loose = [v for v in bm.verts if not v.link_faces]
        if loose:
            bmesh.ops.delete(bm, geom=loose, context="VERTS")

        # Body bucket (keeps all body materials for this car together with shared topology)
        body_mat_indices = {mi for mi in used_mat_indices if mat_info[mi][0] == "body"}
        if body_mat_indices:
            bobj = bake_sub_bmesh(
                bm,
                lambda f, bms=body_mat_indices: f.material_index in bms,
                f"tmp_body_{idx}_{len(body_objs)}",
                weld_dist=0.0002,
            )
            if bobj:
                raw_body += len(bobj.data.polygons)
                body_objs.append(bobj)

        # Detail buckets separated by material slot name (role + mname) so glass/tires are never crushed by trim
        for mi in sorted(used_mat_indices):
            role, mname = mat_info[mi]
            if role in ("body", "interior"):
                continue
            dobj = bake_sub_bmesh(
                bm,
                lambda f, target_mi=mi: f.material_index == target_mi,
                f"tmp_det_{idx}_{mi}",
                weld_dist=0.0,
            )
            if dobj:
                raw_det += len(dobj.data.polygons)
                detail_buckets.setdefault((role, mname), []).append(dobj)

        bm.free()

    # Remove original imported meshes/empty hierarchy
    for o in orig_objs:
        if o.name in bpy.data.objects:
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.outliner.orphans_purge(do_recursive=True)

    # Assemble Body (keep untouched whenever <= 8,000 tris)
    o_body = join_objects(body_objs, f"Car_{idx}_Body")
    if len(o_body.data.polygons) > 8000:
        decimate_detail_obj(o_body, 7500)
    while len(o_body.data.color_attributes):
        o_body.data.color_attributes.remove(o_body.data.color_attributes[0])
    for p in o_body.data.polygons:
        p.use_smooth = True

    # Process each detail bucket individually with per-role cap, stamp vertex color, then join
    processed_det_objs = []
    for (role, mname), objs in detail_buckets.items():
        dobj = join_objects(objs, f"det_{idx}_{role}_{len(processed_det_objs)}")
        if len(dobj.data.polygons) > 2200:
            cap = detail_poly_cap(filename, role, mname)
            decimate_detail_obj(dobj, cap)
        rgba = ROLE_LINEAR_COL.get(role, ROLE_LINEAR_COL["trim"])
        stamp_role_vcol(dobj, rgba)
        for p in dobj.data.polygons:
            p.use_smooth = True
        processed_det_objs.append(dobj)

    o_det = join_objects(processed_det_objs, f"Car_{idx}_Detail")
    if len(o_det.data.color_attributes):
        ca = o_det.data.color_attributes[0]
        o_det.data.color_attributes.active_color = ca
        o_det.data.color_attributes.render_color_index = 0

    if filename == "car_aston_vanquish.glb":
        rot_x = Matrix.Rotation(math.pi, 4, "X")
        for o in (o_body, o_det):
            o.data.transform(rot_x)

    # Center chassis cleanly (5th-95th percentile midpoint; ignore < 0.05m offsets like Crafter door)
    bpy.context.view_layer.update()
    pts = [v.co.copy() for o in (o_body, o_det) for v in o.data.vertices]
    xs = sorted(p.x for p in pts)
    ys = sorted(p.y for p in pts)
    p05 = max(0, int(len(pts) * 0.05))
    p95 = min(len(pts) - 1, int(len(pts) * 0.95))
    mid_x = (xs[p05] + xs[p95]) * 0.5
    mid_y = (ys[p05] + ys[p95]) * 0.5
    shift_x = -mid_x if abs(mid_x) > 0.05 else 0.0
    shift_y = -mid_y if abs(mid_y) > 0.05 else 0.0
    min_z = min(p.z for p in pts)
    max_z = max(p.z for p in pts)
    tmat = Matrix.Translation(Vector((shift_x, shift_y, -min_z)))
    for o in (o_body, o_det):
        o.data.transform(tmat)

    mat_b = make_bsdf_mat("LOD_Body", (1.0, 1.0, 1.0), roughness=0.24, metallic=0.42, use_vcol=False)
    mat_d = make_bsdf_mat("LOD_Detail", (1.0, 1.0, 1.0), roughness=0.34, metallic=0.24, use_vcol=True)
    o_body.data.materials.clear()
    o_det.data.materials.clear()
    for p in o_body.data.polygons:
        p.material_index = 0
        p.use_smooth = True
    for p in o_det.data.polygons:
        p.material_index = 0
        p.use_smooth = True
    o_body.data.materials.append(mat_b)
    o_det.data.materials.append(mat_d)
    o_body.data.validate(clean_customdata=False)
    o_det.data.validate(clean_customdata=False)

    part_path = os.path.join(SCRATCH_DIR, f"car_{idx}.glb")
    bpy.ops.object.select_all(action="DESELECT")
    o_body.select_set(True)
    o_det.select_set(True)
    bpy.ops.export_scene.gltf(
        filepath=part_path,
        use_selection=True,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_attributes=True,
        export_vertex_color="ACTIVE",
        export_materials="EXPORT",
    )
    pts2 = [v.co for o in (o_body, o_det) for v in o.data.vertices]
    print(
        f"[Car_{idx}] {filename}: raw=({raw_body}/{raw_det}) -> "
        f"out=({len(o_body.data.polygons)}/{len(o_det.data.polygons)}) "
        f"X=[{min(p.x for p in pts2):.2f},{max(p.x for p in pts2):.2f}] "
        f"Y=[{min(p.y for p in pts2):.2f},{max(p.y for p in pts2):.2f}] "
        f"Z=[{min(p.z for p in pts2):.3f},{max_z-min_z:.2f}] shift=({shift_x:.2f},{shift_y:.2f})"
    )
    return part_path


def main():
    parts = []
    for idx, fn in enumerate(CARS):
        parts.append(process_car(idx, fn))

    reset_empty()
    for p in parts:
        bpy.ops.import_scene.gltf(filepath=p)

    # Unify into exactly 2 shared materials across all 14 meshes
    mat_body = make_bsdf_mat("LOD_Body", (1.0, 1.0, 1.0), roughness=0.24, metallic=0.42, use_vcol=False)
    mat_detail = make_bsdf_mat("LOD_Detail", (1.0, 1.0, 1.0), roughness=0.34, metallic=0.24, use_vcol=True)

    for obj in bpy.context.scene.objects:
        if obj.type != "MESH":
            continue
        obj.data.materials.clear()
        if obj.name.endswith("_Body") or "_Body." in obj.name:
            while len(obj.data.color_attributes):
                obj.data.color_attributes.remove(obj.data.color_attributes[0])
            obj.data.materials.append(mat_body)
        else:
            if len(obj.data.color_attributes):
                obj.data.color_attributes.active_color = obj.data.color_attributes[0]
                obj.data.color_attributes.render_color_index = 0
            obj.data.materials.append(mat_detail)

    bpy.ops.outliner.orphans_purge(do_recursive=True)

    bpy.ops.export_scene.gltf(
        filepath=OUT_PACK,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_normals=True,
        export_attributes=True,
        export_vertex_color="ACTIVE",
        export_materials="EXPORT",
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f"SAVED COMPACT PACK: {OUT_PACK} ({os.path.getsize(OUT_PACK) / 1024:.1f} KB)")


if __name__ == "__main__":
    main()
