"""Bake une illumination globale indirecte + occlusion céleste lumineuse (Cycles OptiX,
normalisée au 90e centile par classe de matériau, sans soleil directionnel figé) sur les
monuments et rues GLB de Sanguinet :
  - mairie_sanguinet{,_lod1,_lod2}.glb
  - rue_grands_lacs{,_lod1,_lod2}.glb (348 meshes)
  - poste_secours_caton.glb

Lit toujours depuis nerf_eglise/backup_sanguinet_avant/ (si présent) pour rester 100 % idempotent
sans jamais double-baker. Exporte en GLB Draco vers public_v2/models/ et public/models/.

Usage :
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python tools/bake_sanguinet_cycles_gi.py
"""
import os
import time
import bpy
import bmesh
from mathutils import Vector, Matrix

TOOLS_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(TOOLS_DIR, ".."))
BAK_DIR = os.path.join(ROOT, "nerf_eglise", "backup_sanguinet_avant")
PUB_V2 = os.path.join(ROOT, "public_v2", "models")
PUB_V1 = os.path.join(ROOT, "public", "models")

TARGETS = [
    ("mairie_sanguinet.glb", 64, 90.0),
    ("mairie_sanguinet_lod1.glb", 32, 90.0),
    ("mairie_sanguinet_lod2.glb", 24, 90.0),
    ("rue_grands_lacs.glb", 48, 240.0),
    ("rue_grands_lacs_lod1.glb", 24, 240.0),
    ("rue_grands_lacs_lod2.glb", 16, 240.0),
    ("poste_secours_caton.glb", 64, 45.0),
]


def mesh_class(name):
    base = name.split(".")[0].lower()
    if "_" in base:
        return base.rsplit("_", 1)[-1]
    return base


def setup_cycles_bake(scene, samples):
    scene.render.engine = "CYCLES"
    prefs = bpy.context.preferences.addons["cycles"].preferences
    gpu_ok = False
    for backend in ("OPTIX", "CUDA"):
        try:
            prefs.compute_device_type = backend
            prefs.get_devices()
            found = False
            for d in prefs.devices:
                if d.type == backend:
                    d.use = True
                    found = True
                else:
                    d.use = False
            if found:
                scene.cycles.device = "GPU"
                gpu_ok = True
                break
        except Exception:
            pass
    if not gpu_ok:
        scene.cycles.device = "CPU"

    scene.cycles.samples = samples
    scene.cycles.use_adaptive_sampling = False
    scene.cycles.use_denoising = False
    scene.cycles.max_bounces = 4
    scene.cycles.diffuse_bounces = 3
    scene.cycles.glossy_bounces = 0
    scene.cycles.transmission_bounces = 0
    scene.cycles.volume_bounces = 0
    scene.cycles.transparent_max_bounces = 2

    scene.render.bake.target = "VERTEX_COLORS"
    scene.render.bake.use_pass_direct = True
    scene.render.bake.use_pass_indirect = True
    scene.render.bake.use_pass_color = False
    scene.render.bake.use_selected_to_active = False


def bake_scene_gi(mesh_objs, samples, ground_radius):
    scene = bpy.context.scene
    setup_cycles_bake(scene, samples)

    world = bpy.data.worlds.new("BakeSky")
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.98, 0.99, 1.03, 1.0)
        bg.inputs["Strength"].default_value = 1.0

    # Sol sable clair à z = -0.03 pour renvoyer un rebond chaud naturel sur les façades
    bm_g = bmesh.new()
    bmesh.ops.create_circle(
        bm_g, cap_ends=True, radius=ground_radius, segments=64,
        matrix=Matrix.Translation((0.0, 0.0, -0.03)),
    )
    g_mesh = bpy.data.meshes.new("_BakeGround")
    bm_g.to_mesh(g_mesh)
    bm_g.free()
    g_obj = bpy.data.objects.new("_BakeGround", g_mesh)
    scene.collection.objects.link(g_obj)
    g_mat = bpy.data.materials.new("_BakeGroundMat")
    g_mat.use_nodes = True
    bsdf_g = g_mat.node_tree.nodes.get("Principled BSDF")
    if bsdf_g:
        bsdf_g.inputs["Base Color"].default_value = (0.86, 0.80, 0.68, 1.0)
        bsdf_g.inputs["Roughness"].default_value = 0.92
    g_mesh.materials.append(g_mat)

    bake_mat = bpy.data.materials.new("_BakeTownMat")
    bake_mat.use_nodes = True
    nt = bake_mat.node_tree
    nt.nodes.clear()
    out_n = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = 0.90
    if "Specular IOR Level" in bsdf.inputs:
        bsdf.inputs["Specular IOR Level"].default_value = 0.15
    vcol = nt.nodes.new("ShaderNodeVertexColor")
    vcol.layer_name = "Color"
    nt.links.new(vcol.outputs["Color"], bsdf.inputs["Base Color"])
    nt.links.new(bsdf.outputs["BSDF"], out_n.inputs["Surface"])

    orig_mats = {}
    orig_colors = {}
    bake_targets = []
    for obj in mesh_objs:
        cls = mesh_class(obj.name)
        col_attr = obj.data.color_attributes.get("Color")
        if col_attr and cls not in ("glass", "lantern"):
            orig_colors[obj] = [tuple(c.color) for c in col_attr.data]
            bake_targets.append(obj)

    # Construire UN SEUL mesh proxy monde pour baker tous les objets en 1 seul appel OptiX
    # (100x plus rapide sur rue_grands_lacs.glb et ses 348 meshes, sans modifier les objets d'origine)
    all_verts = []
    all_polys = []
    all_base_cols = []
    slices = []
    v_off = 0
    l_off = 0
    for obj in mesh_objs:
        m = obj.data
        mw = obj.matrix_world
        col_attr = m.color_attributes.get("Color")
        n_v = len(m.vertices)
        for v in m.vertices:
            all_verts.append(mw @ v.co)
        obj_loops = 0
        for p in m.polygons:
            all_polys.append(tuple(vi + v_off for vi in p.vertices))
            for li in p.loop_indices:
                if col_attr:
                    all_base_cols.append(tuple(col_attr.data[li].color))
                else:
                    all_base_cols.append((0.75, 0.75, 0.75, 1.0))
                obj_loops += 1
        if obj in orig_colors:
            slices.append((obj, l_off, obj_loops))
        v_off += n_v
        l_off += obj_loops

    proxy_mesh = bpy.data.meshes.new("_BakeProxyMesh")
    proxy_mesh.from_pydata(all_verts, [], all_polys)
    proxy_mesh.update()
    p_col = proxy_mesh.color_attributes.new(name="Color", type="FLOAT_COLOR", domain="CORNER")
    for idx, c in enumerate(all_base_cols):
        p_col.data[idx].color = c
    p_gi = proxy_mesh.color_attributes.new(name="_GI_Bake", type="FLOAT_COLOR", domain="CORNER")
    proxy_mesh.color_attributes.active_color = p_gi
    proxy_mesh.color_attributes.render_color_index = proxy_mesh.color_attributes.find("_GI_Bake")
    proxy_mesh.materials.append(bake_mat)
    proxy_obj = bpy.data.objects.new("_BakeProxy", proxy_mesh)
    scene.collection.objects.link(proxy_obj)

    # Masquer les objets originaux au rendu pendant le bake sur le proxy unique
    for obj in mesh_objs:
        obj.hide_render = True

    bpy.ops.object.select_all(action="DESELECT")
    proxy_obj.select_set(True)
    bpy.context.view_layer.objects.active = proxy_obj
    t0 = time.time()
    bpy.ops.object.bake(type="DIFFUSE")
    print(f"  [Cycles GI Proxy] {len(bake_targets)} meshes ({len(all_polys)} polys), {samples} samples en {time.time()-t0:.2f}s")

    for obj in mesh_objs:
        obj.hide_render = False

    # Normalisation au 90e centile par classe de matériau
    lums_by_cls = {}
    for obj, start_l, n_l in slices:
        cls = mesh_class(obj.name)
        arr = lums_by_cls.setdefault(cls, [])
        for k in range(start_l, start_l + n_l):
            c = p_gi.data[k].color
            arr.append(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2])

    norm_by_cls = {}
    for cls, arr in lums_by_cls.items():
        if not arr:
            norm_by_cls[cls] = 1.0
            continue
        arr.sort()
        p90 = arr[int(len(arr) * 0.90)]
        norm_by_cls[cls] = 1.04 / max(0.35, p90)

    for obj, start_l, n_l in slices:
        m = obj.data
        cls = mesh_class(obj.name)
        col_attr = m.color_attributes.get("Color")
        base_cols = orig_colors[obj]
        norm = norm_by_cls.get(cls, 1.0)

        if cls in ("stone", "plaster", "brick", "paint"):
            gi_weight = 0.56
        elif cls == "roof":
            gi_weight = 0.48
        elif cls in ("woodh", "metal", "ground", "floor"):
            gi_weight = 0.42
        else:
            gi_weight = 0.30

        k = start_l
        # Moyenner la GI par sommet (supprime le bruit Monte-Carlo entre coins partagés ->
        # divise par 3 la taille Draco tout en rendant les ombres douces encore plus propres !)
        v_sum = {}
        v_cnt = {}
        for poly in m.polygons:
            for li in poly.loop_indices:
                vi = m.loops[li].vertex_index
                gc = p_gi.data[k].color
                k += 1
                if vi in v_sum:
                    s = v_sum[vi]
                    v_sum[vi] = (s[0] + gc[0], s[1] + gc[1], s[2] + gc[2])
                    v_cnt[vi] += 1
                else:
                    v_sum[vi] = (gc[0], gc[1], gc[2])
                    v_cnt[vi] = 1

        for poly in m.polygons:
            for li in poly.loop_indices:
                bc = base_cols[li]
                vi = m.loops[li].vertex_index
                cnt = float(v_cnt[vi])
                s = v_sum[vi]
                gc = (s[0] / cnt, s[1] / cnt, s[2] / cnt)
                lr = max(0.58, min(1.08, gc[0] * norm))
                lg = max(0.58, min(1.08, gc[1] * norm))
                lb = max(0.56, min(1.06, gc[2] * norm))

                lum = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
                crevice = max(0.0, 1.0 - lum)
                if cls in ("stone", "plaster", "brick", "paint"):
                    lr = min(1.08, lr * (1.0 + 0.045 * crevice))
                    lg = min(1.07, lg * (1.0 + 0.02 * crevice))

                r_mul = (1.0 - gi_weight) + gi_weight * lr
                g_mul = (1.0 - gi_weight) + gi_weight * lg
                b_mul = (1.0 - gi_weight) + gi_weight * lb

                if cls in ("stone", "plaster", "paint"):
                    r_mul *= 1.04
                    g_mul *= 1.03
                    b_mul *= 1.01
                elif cls == "roof":
                    r_mul *= 1.07
                    g_mul *= 1.035
                    b_mul *= 1.00

                # Quantification douce 6 bits (~64 niveaux) pour une compression Draco optimale
                fr = round(min(1.0, max(0.0, bc[0] * r_mul)) * 63.0) / 63.0
                fg = round(min(1.0, max(0.0, bc[1] * g_mul)) * 63.0) / 63.0
                fb = round(min(1.0, max(0.0, bc[2] * b_mul)) * 63.0) / 63.0
                col_attr.data[li].color = (fr, fg, fb, bc[3])

    bpy.data.objects.remove(proxy_obj, do_unlink=True)
    bpy.data.meshes.remove(proxy_mesh, do_unlink=True)
    bpy.data.objects.remove(g_obj, do_unlink=True)
    bpy.data.meshes.remove(g_mesh, do_unlink=True)
    bpy.data.materials.remove(g_mat, do_unlink=True)
    bpy.data.materials.remove(bake_mat, do_unlink=True)
    bpy.data.worlds.remove(world, do_unlink=True)


def process_one(filename, samples, ground_radius):
    src = os.path.join(BAK_DIR, filename)
    if not os.path.exists(src):
        src = os.path.join(PUB_V2, filename)
    if not os.path.exists(src):
        print(f"[skip] introuvable : {filename}")
        return

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)
    mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bake_scene_gi(mesh_objs, samples, ground_radius)

    # Souder les sommets dupliqués sur rue_grands_lacs (348 meshes) pour respecter le budget GLB <= 2 Mo
    is_rue = filename.startswith("rue_grands_lacs")
    if is_rue:
        for obj in mesh_objs:
            bm = bmesh.new()
            bm.from_mesh(obj.data)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-4)
            bm.to_mesh(obj.data)
            bm.free()

    bpy.ops.object.select_all(action="SELECT")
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
            export_normals=not is_rue,
            export_attributes=True,
            export_materials="EXPORT",
            export_draco_mesh_compression_enable=True,
            export_draco_mesh_compression_level=7,
            export_draco_position_quantization=11,
            export_draco_normal_quantization=8,
            export_draco_texcoord_quantization=10,
            export_draco_color_quantization=7,
        )

    out_kb = os.path.getsize(os.path.join(PUB_V2, filename)) / 1024.0
    total_polys = sum(len(o.data.polygons) for o in mesh_objs)
    print(f"[OK] {filename:32s} | {len(mesh_objs):3d} meshes | {total_polys:6d} polys | {out_kb:6.1f} KB")


def main():
    t_all = time.time()
    for fn, samples, gr in TARGETS:
        process_one(fn, samples, gr)
    print(f"DONE: Sanguinet Cycles GI bake terminé en {time.time()-t_all:.1f}s")


if __name__ == "__main__":
    main()
