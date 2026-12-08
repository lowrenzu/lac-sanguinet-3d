"""Améliore public_v2/models/eglise_saint_sauveur.glb (et LOD1/LOD2) dans Blender 5.3 Cycles OptiX :
  1. Réapplique tous les détails architecturaux 3D de tools/enhance_eglise_blender.py
     (gouttières zinc, 2 lanternes de parvis + mesh 'lantern', séparation 'glass', faîtières, croix).
  2. Bake une VRAIE illumination globale indirecte + occlusion céleste raytracée Cycles OptiX
     (64 samples, dôme ciel neutre omnidirectionnel + sol sable réfléchissant, sans soleil directionnel
     figé pour conserver 100 % de l'éclairage dynamique heure/météo de Sanguinet 3D) dans Color.
  3. Exporte en GLB compressé Draco vers public_v2/models/ et public/models/ (même convention landmarks.js).

Usage :
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python tools/bake_eglise_cycles_gi.py
"""
import math
import os
import sys
import time
import bpy
import bmesh
from mathutils import Vector, Matrix

TOOLS_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(TOOLS_DIR, ".."))
PUB_V2 = os.path.join(ROOT, "public_v2", "models")
PUB_V1 = os.path.join(ROOT, "public", "models")

sys.path.insert(0, TOOLS_DIR)
from enhance_eglise_blender import (  # noqa: E402
    add_architectural_details,
    separate_stained_glass_from_misc,
)

LOD_FILES = [
    ("eglise_saint_sauveur.glb", True, 64),
    ("eglise_saint_sauveur_lod1.glb", False, 32),
    ("eglise_saint_sauveur_lod2.glb", False, 24),
]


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


def bake_cycles_gi_into_vertex_colors(mesh_objs, is_lod0, samples):
    """Bake une GI + AO céleste omnidirectionnelle Cycles OptiX dans l'attribut Color."""
    scene = bpy.context.scene
    setup_cycles_bake(scene, samples)

    # Dôme ciel omnidirectionnel neutre-légèrement frais (aucun soleil directionnel figé !)
    world = bpy.data.worlds.new("BakeSky")
    scene.world = world
    world.use_nodes = True
    nt_w = world.node_tree
    bg = nt_w.nodes.get("Background")
    if bg:
        bg.inputs["Color"].default_value = (0.98, 0.99, 1.03, 1.0)
        bg.inputs["Strength"].default_value = 1.0

    # Sol sable clair temporaire à z = -0.03 pour renvoyer un rebond lumineux chaud sur les murs verticaux
    bm_g = bmesh.new()
    bmesh.ops.create_circle(bm_g, cap_ends=True, radius=70.0, segments=48, matrix=Matrix.Translation((0.0, 0.0, -0.03)))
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

    # Matériau Cycles temporaire lisant Color (afin que les rebonds indirects portent les vraies teintes pierre/tuiles)
    bake_mat = bpy.data.materials.new("_BakeChurchMat")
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

    # Sauvegarder couleurs d'origine + matériaux d'origine
    orig_mats = {}
    orig_colors = {}
    bake_targets = []
    for obj in mesh_objs:
        orig_mats[obj] = list(obj.data.materials)
        obj.data.materials.clear()
        obj.data.materials.append(bake_mat)
        lname = obj.name.lower()
        col_attr = obj.data.color_attributes.get("Color")
        if col_attr and lname not in ("lantern", "glass"):
            orig_colors[obj] = [tuple(c.color) for c in col_attr.data]
            bake_targets.append(obj)

    # Préparer l'attribut cible _GI_Bake sur chaque mesh cible
    for obj in bake_targets:
        m = obj.data
        gi_attr = m.color_attributes.new(name="_GI_Bake", type="FLOAT_COLOR", domain="CORNER")
        m.color_attributes.active_color = gi_attr
        m.color_attributes.render_color_index = m.color_attributes.find("_GI_Bake")

    # Sélectionner tous les meshes cibles et lancer le bake Cycles OptiX
    bpy.ops.object.select_all(action="DESELECT")
    for obj in bake_targets:
        obj.select_set(True)
    if bake_targets:
        bpy.context.view_layer.objects.active = bake_targets[0]
        t0 = time.time()
        bpy.ops.object.bake(type="DIFFUSE")
        print(f"  [Cycles GI Bake] {len(bake_targets)} meshes, {samples} samples en {time.time()-t0:.2f}s")

    # Combiner la couleur d'origine avec le facteur GI+AO Cycles normalisé au 92e centile
    # (garantit que les murs/toits exposés restent à 100 % lumineux et que seules les vraies cavités s'assombrissent)
    for obj in bake_targets:
        m = obj.data
        lname = obj.name.lower()
        col_attr = m.color_attributes.get("Color")
        gi_attr = m.color_attributes.get("_GI_Bake")
        base_cols = orig_colors[obj]
        mw = obj.matrix_world
        v_z = [(mw @ v.co).z for v in m.vertices]

        # Normalisation robuste au 90e centile de luminance sur ce mesh
        lums = sorted(0.2126 * c.color[0] + 0.7152 * c.color[1] + 0.0722 * c.color[2] for c in gi_attr.data)
        p90 = lums[int(len(lums) * 0.90)] if lums else 1.0
        norm = 1.04 / max(0.35, p90)

        # Intensité douce : creux bien dessinés sans jamais ternir la pierre blonde
        if lname in ("stone", "plaster"):
            gi_weight = 0.58
        elif lname == "roof":
            gi_weight = 0.50
        elif lname in ("woodh", "metal", "ground"):
            gi_weight = 0.42
        else:
            gi_weight = 0.30

        for poly in m.polygons:
            for li in poly.loop_indices:
                bc = base_cols[li]
                gc = gi_attr.data[li].color
                lr = max(0.58, min(1.08, gc[0] * norm))
                lg = max(0.58, min(1.08, gc[1] * norm))
                lb = max(0.56, min(1.06, gc[2] * norm))

                # Rebond chaud pierre calcaire dans les cavités (jamais gris froid)
                lum = 0.2126 * lr + 0.7152 * lg + 0.0722 * lb
                crevice = max(0.0, 1.0 - lum)
                if lname in ("stone", "plaster"):
                    lr = min(1.08, lr * (1.0 + 0.05 * crevice))
                    lg = min(1.07, lg * (1.0 + 0.02 * crevice))

                r_mul = (1.0 - gi_weight) + gi_weight * lr
                g_mul = (1.0 - gi_weight) + gi_weight * lg
                b_mul = (1.0 - gi_weight) + gi_weight * lb

                # Éclat pierre blonde landaise + patine verticale très subtile
                z = v_z[m.loops[li].vertex_index]
                if lname in ("stone", "plaster"):
                    r_mul *= 1.05
                    g_mul *= 1.04
                    b_mul *= 1.01
                    if z < 1.3:
                        t = max(0.0, (1.3 - z) / 1.3)
                        damp = 1.0 - 0.045 * t * t
                        r_mul *= damp
                        g_mul *= damp
                        b_mul *= damp * 0.99
                    elif z > 10.0:
                        t = min(1.0, (z - 10.0) / 18.0)
                        lift = 1.0 + 0.05 * t
                        r_mul *= lift
                        g_mul *= lift
                        b_mul *= lift * 0.995
                elif lname == "roof":
                    r_mul *= 1.08
                    g_mul *= 1.04
                    b_mul *= 1.00

                col_attr.data[li].color = (
                    min(1.0, max(0.0, bc[0] * r_mul)),
                    min(1.0, max(0.0, bc[1] * g_mul)),
                    min(1.0, max(0.0, bc[2] * b_mul)),
                    bc[3],
                )

        # Supprimer l'attribut temporaire et remettre Color actif
        m.color_attributes.remove(gi_attr)
        c_idx = m.color_attributes.find("Color")
        if c_idx >= 0:
            m.color_attributes.active_color_index = c_idx
            m.color_attributes.render_color_index = c_idx

    # Restaurer les matériaux d'origine et nettoyer les objets temporaires
    for obj, mats in orig_mats.items():
        obj.data.materials.clear()
        for mt in mats:
            obj.data.materials.append(mt)
    bpy.data.objects.remove(g_obj, do_unlink=True)
    bpy.data.meshes.remove(g_mesh, do_unlink=True)
    bpy.data.materials.remove(g_mat, do_unlink=True)
    bpy.data.materials.remove(bake_mat, do_unlink=True)
    bpy.data.worlds.remove(world, do_unlink=True)


def process_lod(filename, is_lod0, samples):
    # Lire depuis public/models/ (fraîchement régénéré propre par build_eglise_saint_sauveur.py)
    src = os.path.join(PUB_V1, filename)
    if not os.path.exists(src):
        src = os.path.join(PUB_V2, filename)
    if not os.path.exists(src):
        print(f"[skip] introuvable : {filename}")
        return

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)

    mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    meshes_by_name = {o.name.lower(): o for o in mesh_objs}

    if is_lod0:
        add_architectural_details(meshes_by_name)
    elif "misc" in meshes_by_name:
        separate_stained_glass_from_misc(meshes_by_name["misc"], meshes_by_name)

    mesh_objs = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    bake_cycles_gi_into_vertex_colors(mesh_objs, is_lod0=is_lod0, samples=samples)

    # Export Draco vers public_v2/models/ et public/models/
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

    out_kb = os.path.getsize(os.path.join(PUB_V2, filename)) / 1024.0
    total_polys = sum(len(o.data.polygons) for o in mesh_objs)
    print(f"[OK] {filename:32s} | {total_polys:6d} polys | {out_kb:6.1f} KB")


def main():
    t_all = time.time()
    for fname, is_lod0, samples in LOD_FILES:
        process_lod(fname, is_lod0, samples)
    print(f"DONE: Cycles GI+AO bake terminé pour LOD0/LOD1/LOD2 en {time.time()-t_all:.1f}s")


if __name__ == "__main__":
    main()
