"""Générateur Blender 5.3 des 4 packs d'arbres & arbustes réalistes HQ (Draco + WebP, < 2 Mo chacun)
à partir de C:\\IA\\3D\\ASSETS :
  1. public_v2/props_v2/arbres_foret_ete_hq.glb     (22 arbres + 5 arbustes été — Gravel Rally HQ)
  2. public_v2/props_v2/arbres_foret_automne_hq.glb (12 arbres automne/printemps — Gravel Rally HQ)
  3. public_v2/props_v2/arbres_coniferes_hq.glb     (19 conifères LOD0 HQ — 3D Retro World)
  4. public_v2/props_v2/arbres_feuillus_hq.glb      (13 feuillus + 4 buissons LOD0 HQ — 3D Retro World)

Usage :
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python tools/build_hq_trees_packs.py
"""
import os
import re
import pathlib
import bpy
import numpy as np
from mathutils import Vector, Matrix

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / 'public_v2' / 'props_v2'
OUT_DIR.mkdir(parents=True, exist_ok=True)

GRAVEL_GLB = pathlib.Path(r'C:\IA\3D\ASSETS\Voitures\gravel-rally-tree-pack-27-trees-3-seasons\source\gravel_rally_tree_pack.glb')
RETRO_DIR = pathlib.Path(r'C:\IA\3D\ASSETS\decors\3D_Retro_World 0.01\3D_Retro_World 0.01\GLTF\Vegetation')

GRAVEL_SUMMER = [
    ('Tall black pine (summer)', 'Gravel_Tall_Black_Pine_Summer'),
    ('Pine (summer)', 'Gravel_Pine_Summer'),
    ('Black pine (summer)', 'Gravel_Black_Pine_Summer'),
    ('Plantation pine (summer)', 'Gravel_Plantation_Pine_Summer'),
    ('Oak (summer)', 'Gravel_Oak_Summer'),
    ('Birch (summer)', 'Gravel_Birch_Summer'),
    ('Beech (summer)', 'Gravel_Beech_Summer'),
    ('Plane (summer)', 'Gravel_Plane_Summer'),
    ('Poplar (summer)', 'Gravel_Poplar_Summer'),
    ('Willow (summer)', 'Gravel_Willow_Summer'),
    ('Cypress (summer)', 'Gravel_Cypress_Summer'),
    ('Hedge cypress (summer)', 'Gravel_Hedge_Cypress_Summer'),
    ('Walnut (summer)', 'Gravel_Walnut_Summer'),
    ('Locust (summer)', 'Gravel_Locust_Summer'),
    ('Hornbeam (summer)', 'Gravel_Hornbeam_Summer'),
    ('Juniper (summer)', 'Gravel_Juniper_Summer'),
    ('Fruit tree (summer)', 'Gravel_Fruit_Tree_Summer'),
    ('Hazel (summer)', 'Gravel_Hazel_Summer'),
    ('Sapling (summer)', 'Gravel_Sapling_Summer'),
    ('Bare oak (summer)', 'Gravel_Bare_Oak'),
    ('Bare locust (summer)', 'Gravel_Bare_Locust'),
    ('Dead pine (summer)', 'Gravel_Dead_Pine'),
    # 5 arbustes / haies réalistes HQ
    ('Bush (summer)', 'Gravel_Bush_Summer'),
    ('Broom (summer)', 'Gravel_Broom_Summer'),
    ('Thicket (summer)', 'Gravel_Thicket_Summer'),
    ('Scrub (summer)', 'Gravel_Scrub_Summer'),
    ('Bramble (summer)', 'Gravel_Bramble_Summer'),
]

GRAVEL_AUTUMN = [
    ('Oak (autumn)', 'Gravel_Oak_Autumn'),
    ('Birch (autumn)', 'Gravel_Birch_Autumn'),
    ('Beech (autumn)', 'Gravel_Beech_Autumn'),
    ('Plane (autumn)', 'Gravel_Plane_Autumn'),
    ('Poplar (autumn)', 'Gravel_Poplar_Autumn'),
    ('Willow (autumn)', 'Gravel_Willow_Autumn'),
    ('Walnut (autumn)', 'Gravel_Walnut_Autumn'),
    ('Locust (autumn)', 'Gravel_Locust_Autumn'),
    ('Hornbeam (autumn)', 'Gravel_Hornbeam_Autumn'),
    ('Fruit tree (autumn)', 'Gravel_Fruit_Tree_Autumn'),
    ('Hazel (autumn)', 'Gravel_Hazel_Autumn'),
    ('Fruit tree (spring)', 'Gravel_Fruit_Tree_Spring'),
]

RETRO_CONIFERS = [
    ('Scoth_Pine_A', 'Trees/Scoth Pine/Scoth_Pine_A.glb', 15.0),
    ('Scoth_Pine_C', 'Trees/Scoth Pine/Scoth_Pine_C.glb', 13.5),
    ('Scoth_Pine_D', 'Trees/Scoth Pine/Scoth_Pine_D.glb', 12.0),
    ('Scoth_Pine_F', 'Trees/Scoth Pine/Scoth_Pine_F.glb', 16.0),
    ('Scoth_Pine_G', 'Trees/Scoth Pine/Scoth_Pine_G.glb', 11.0),
    ('Douglas_Fir_A', 'Trees/Douglas Fir/Douglas_Fir_A.glb', 17.5),
    ('Douglas_Fir_B', 'Trees/Douglas Fir/Douglas_Fir_B.glb', 16.0),
    ('Douglas_Fir_C', 'Trees/Douglas Fir/Douglas_Fir_C.glb', 14.5),
    ('Douglas_Fir_D', 'Trees/Douglas Fir/Douglas_Fir_D.glb', 13.0),
    ('Douglas_Fir_E', 'Trees/Douglas Fir/Douglas_Fir_E.glb', 11.5),
    ('Douglas_Fir_F', 'Trees/Douglas Fir/Douglas_Fir_F.glb', 15.5),
    ('Douglas_Fir_G', 'Trees/Douglas Fir/Douglas_Fir_G.glb', 9.5),
    ('Picea_Abies_A', 'Trees/Picea Abies/Picea_Abies_A.glb', 16.5),
    ('Picea_Abies_B', 'Trees/Picea Abies/Picea_Abies_B.glb', 15.0),
    ('Picea_Abies_C', 'Trees/Picea Abies/Picea_Abies_C.glb', 13.5),
    ('Picea_Abies_D', 'Trees/Picea Abies/Picea_Abies_D.glb', 12.0),
    ('Picea_Abies_E', 'Trees/Picea Abies/Picea_Abies_E.glb', 10.5),
    ('Picea_Abies_F', 'Trees/Picea Abies/Picea_Abies_F.glb', 14.0),
    ('Picea_Abies_G', 'Trees/Picea Abies/Picea_Abies_G.glb', 8.5),
]

RETRO_BROADLEAF = [
    ('Oak_A', 'Trees/Oak_A.glb', 13.0),
    ('Oak_C', 'Trees/Oak_C.glb', 10.5),
    ('OakBreakA', 'Trees/OakBreakA.glb', 9.0),
    ('OakBreakB', 'Trees/OakBreakB.glb', 8.5),
    ('Birch_A', 'Trees/Birch_A.glb', 11.5),
    ('Birch_B', 'Trees/Birch_B.glb', 10.0),
    ('Birch_C', 'Trees/Birch_C.glb', 8.5),
    ('Eucalyptus_A', 'Trees/Eucalyptus_A.glb', 14.0),
    ('Eucalyptus_B', 'Trees/Eucalyptus_B.glb', 12.5),
    ('Eucalyptus_C', 'Trees/Eucalyptus_C.glb', 10.5),
    ('Mate_A', 'Trees/Mate_A.glb', 9.5),
    ('Mate_B', 'Trees/Mate_B.glb', 8.5),
    ('Mate_C', 'Trees/Mate_C.glb', 7.5),
    ('Bush_B', 'Vegetation/Bush_A/Bush_b.glb', 1.35),
    ('Bush_D', 'Vegetation/Bush_A/Bush_D.glb', 1.50),
    ('Bush_E', 'Vegetation/Bush_A/Bush_E.glb', 1.10),
    ('Bush_F', 'Vegetation/Bush_A/Bush_F.glb', 1.85),
]


def purge_orphans():
    for _ in range(4):
        try:
            bpy.ops.outliner.orphans_purge(do_local_ids=True, do_linked_ids=True, do_recursive=True)
        except Exception:
            break


def clean_materials_and_images(max_tex=512):
    for mat in list(bpy.data.materials):
        if mat.users == 0:
            bpy.data.materials.remove(mat)
            continue
        if not mat.use_nodes or not mat.node_tree:
            continue
        bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf:
            continue
        # Zéro KHR_materials_transmission (règle budget perf GPU)
        for inp_name in ('Transmission Weight', 'Transmission', 'Coat Weight', 'Sheen Weight'):
            if inp_name in bsdf.inputs:
                bsdf.inputs[inp_name].default_value = 0.0
        bsdf.inputs['Metallic'].default_value = 0.0
        mn = mat.name.lower()
        is_bark = any(k in mn for k in ('bark', 'trunk', 'wood', 'stem'))
        has_alpha_link = bsdf.inputs['Alpha'].is_linked
        if not is_bark and (has_alpha_link or any(k in mn for k in ('leaf', 'leaves', 'needle', 'branch', 'foliage', 'bush', 'juniper', 'twig'))):
            bsdf.inputs['Roughness'].default_value = max(0.76, bsdf.inputs['Roughness'].default_value)
            mat.use_backface_culling = False
            if hasattr(mat, 'blend_method'):
                mat.blend_method = 'CLIP'
            if hasattr(mat, 'alpha_threshold'):
                mat.alpha_threshold = 0.42
            # Rebrancher directement TEX_IMAGE.Alpha -> BSDF.Alpha pour que l'exporteur glTF
            # conserve intactes les Vertex Colors (COLOR_0) saisonnières (été / automne / printemps)
            tex_node = next((n for n in mat.node_tree.nodes if n.type == 'TEX_IMAGE' and n.image), None)
            if tex_node:
                for lk in list(bsdf.inputs['Alpha'].links):
                    mat.node_tree.links.remove(lk)
                mat.node_tree.links.new(tex_node.outputs['Alpha'], bsdf.inputs['Alpha'])
        else:
            bsdf.inputs['Roughness'].default_value = max(0.84, bsdf.inputs['Roughness'].default_value)
            if hasattr(mat, 'blend_method'):
                mat.blend_method = 'OPAQUE'
            # Débrancher Alpha sur l'écorce pour éviter tout faux masque
            for lk in list(bsdf.inputs['Alpha'].links):
                mat.node_tree.links.remove(lk)
            bsdf.inputs['Alpha'].default_value = 1.0

    # Réduire les textures géantes (> max_tex) tout en gardant leur ratio d'aspect
    for img in list(bpy.data.images):
        if img.users == 0:
            bpy.data.images.remove(img)
            continue
        try:
            w, h = img.size[0], img.size[1]
            if w > 0 and h > 0 and max(w, h) > max_tex:
                sc = max_tex / float(max(w, h))
                nw = max(32, int(round(w * sc)))
                nh = max(32, int(round(h * sc)))
                img.scale(nw, nh)
                img.pack()
        except Exception:
            pass


def normalize_mesh_to_origin(obj, target_height=None):
    """Applique la transformation monde sur le mesh, puis recale sa base exactement à (0, 0, 0)."""
    bpy.context.view_layer.update()
    mw = obj.matrix_world.copy()
    obj.parent = None
    obj.matrix_world = Matrix.Identity(4)
    obj.data.transform(mw)

    verts = obj.data.vertices
    if not verts:
        return
    xs = [v.co.x for v in verts]
    ys = [v.co.y for v in verts]
    zs = [v.co.z for v in verts]
    cx = 0.5 * (min(xs) + max(xs))
    cy = 0.5 * (min(ys) + max(ys))
    min_z = min(zs)
    h = max(1e-4, max(zs) - min_z)
    sc = (target_height / h) if target_height else 1.0

    mat_fix = Matrix.Diagonal((sc, sc, sc, 1.0)) @ Matrix.Translation((-cx, -cy, -min_z))
    obj.data.transform(mat_fix)
    obj.data.update()


def build_gravel_pack(selection, out_name, max_tex=512, tex_q=76):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(GRAVEL_GLB))
    bpy.context.view_layer.update()

    keep_map = dict(selection)
    kept_objs = []
    for o in list(bpy.context.scene.objects):
        if o.type == 'MESH' and o.name in keep_map:
            kept_objs.append(o)
        else:
            bpy.data.objects.remove(o, do_unlink=True)

    for o in kept_objs:
        new_name = keep_map[o.name]
        # Décimation très légère uniquement sur le saule pleureur (23 872 -> ~11 000 tris) pour rester sous le budget GLB
        if len(o.data.polygons) > 12000:
            mod = o.modifiers.new('LightOpt', 'DECIMATE')
            mod.ratio = 0.50
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=mod.name)
        normalize_mesh_to_origin(o)
        o.name = new_name
        o.data.name = new_name

    purge_orphans()
    clean_materials_and_images(max_tex=max_tex)
    purge_orphans()

    out_path = OUT_DIR / out_name
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        use_selection=True,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_vertex_color='ACTIVE',
        export_materials='EXPORT',
        export_image_format='WEBP',
        export_image_quality=tex_q,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    kb = out_path.stat().st_size / 1024.0
    print(f'[HQ_TREES] {out_name}: {kb:.1f} KB | {len(kept_objs)} arbres')


def dedup_materials_by_image():
    """Fusionne les matériaux identiques issus d'imports séparés pour éviter de dupliquer les textures."""
    canonical = {}
    for mat in list(bpy.data.materials):
        if not mat.use_nodes or not mat.node_tree:
            continue
        img_sig = []
        for n in mat.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image:
                # Signature par nom de base (sans .001) + dimensions
                base_n = re.sub(r'\.\d+$', '', n.image.name)
                img_sig.append((base_n, tuple(n.image.size[:])))
        if not img_sig:
            continue
        base_m = re.sub(r'\.\d+$', '', mat.name)
        key = (base_m, tuple(sorted(img_sig)))
        if key not in canonical:
            canonical[key] = mat
        else:
            target = canonical[key]
            for o in bpy.data.objects:
                if o.type != 'MESH':
                    continue
                for idx, sl in enumerate(o.material_slots):
                    if sl.material == mat:
                        o.data.materials[idx] = target


def enhance_retro_textures_and_normals(max_tex=512):
    """Améliore les textures sombres de 3D_Retro_World (calibration luminosité/contraste sRGB)
    et ajoute une normal map d'écorce synthétisée sur les matériaux de tronc qui n'en ont pas."""
    enhanced_imgs = set()

    def lift_image(img, gain=1.32, gamma=0.86, sat=1.08):
        if img.name in enhanced_imgs:
            return
        enhanced_imgs.add(img.name)
        w, h = img.size[0], img.size[1]
        if w <= 0 or h <= 0:
            return
        px = np.array(img.pixels[:], dtype=np.float32).reshape(h, w, 4)
        rgb = np.clip(px[:, :, :3], 0.0, 1.0)
        # Rehaussement doux non-destructif (relève les ombres sombres sans brûler les blancs)
        rgb = np.power(rgb, gamma) * gain
        lum = (0.299 * rgb[:, :, 0] + 0.587 * rgb[:, :, 1] + 0.114 * rgb[:, :, 2])[:, :, None]
        rgb = np.clip(lum + (rgb - lum) * sat, 0.0, 1.0)
        px[:, :, :3] = rgb
        img.pixels.foreach_set(px.ravel())
        img.pack()

    def make_bark_normal(src_img):
        nname = f'{src_img.name}_nrm'
        if nname in bpy.data.images:
            return bpy.data.images[nname]
        w, h = src_img.size[0], src_img.size[1]
        if w <= 0 or h <= 0:
            return None
        px = np.array(src_img.pixels[:], dtype=np.float32).reshape(h, w, 4)
        lum = 0.299 * px[:, :, 0] + 0.587 * px[:, :, 1] + 0.114 * px[:, :, 2]
        gx = (np.roll(lum, -1, axis=1) - np.roll(lum, 1, axis=1)) * 2.2
        gy = (np.roll(lum, -1, axis=0) - np.roll(lum, 1, axis=0)) * 2.2
        nz = np.ones_like(gx)
        inv = 1.0 / np.sqrt(gx * gx + gy * gy + nz * nz + 1e-8)
        nrm = np.ones((h, w, 4), dtype=np.float32)
        nrm[:, :, 0] = (-gx * inv) * 0.5 + 0.5
        nrm[:, :, 1] = (-gy * inv) * 0.5 + 0.5
        nrm[:, :, 2] = (nz * inv) * 0.5 + 0.5
        im = bpy.data.images.new(nname, width=w, height=h, alpha=True, float_buffer=False)
        im.colorspace_settings.name = 'Non-Color'
        im.pixels.foreach_set(np.clip(nrm, 0.0, 1.0).ravel())
        im.pack()
        return im

    for mat in list(bpy.data.materials):
        if mat.users == 0 or not mat.use_nodes or not mat.node_tree:
            continue
        nt = mat.node_tree
        bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf:
            continue
        mn = mat.name.lower()
        is_bark = any(k in mn for k in ('bark', 'trunk', 'wood', 'stem', 'break'))

        # Trouver l'image albedo liée à Base Color
        alb_node = None
        if bsdf.inputs['Base Color'].is_linked:
            src = bsdf.inputs['Base Color'].links[0].from_node
            if src.type == 'TEX_IMAGE' and src.image:
                alb_node = src
            elif src.type == 'MIX':
                for inp in src.inputs:
                    if inp.is_linked and inp.links[0].from_node.type == 'TEX_IMAGE':
                        alb_node = inp.links[0].from_node
                        break
                # Supprimer tout nœud Mix/Attribute résiduel sur Retro World : brancher Albedo direct !
                if alb_node:
                    nt.links.new(alb_node.outputs['Color'], bsdf.inputs['Base Color'])

        if alb_node and alb_node.image:
            if is_bark:
                # Écorce naturelle lumineuse + relief normal map
                is_birch = 'birch' in mn
                lift_image(alb_node.image, gain=1.18 if is_birch else 1.38, gamma=0.88, sat=1.05)
                if not bsdf.inputs['Normal'].is_linked:
                    nrm_img = make_bark_normal(alb_node.image)
                    if nrm_img:
                        tn = nt.nodes.new('ShaderNodeTexImage')
                        tn.image = nrm_img
                        nm = nt.nodes.new('ShaderNodeNormalMap')
                        nm.inputs['Strength'].default_value = 0.72
                        nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
                        nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
            else:
                # Feuillage riche, lisible et naturel (corrige le rendu trop sombre des packs Retro World)
                lift_image(alb_node.image, gain=1.42, gamma=0.82, sat=1.12)


def build_retro_pack(specs, out_name, max_tex=512, tex_q=80):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    exported_names = []

    for node_name, rel_path, target_h in specs:
        src = RETRO_DIR / rel_path
        if not src.exists():
            print(f'  [WARN] Introuvable: {src}')
            continue
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=str(src))
        bpy.context.view_layer.update()
        new_objs = [o for o in bpy.data.objects if o not in before]

        # Garder UNIQUEMENT LOD0 (rejeter LOD1/LOD2/LOD3/Billboard)
        mesh_objs = [o for o in new_objs if o.type == 'MESH']
        lod0_meshes = [o for o in mesh_objs if not re.search(r'LOD[1-9]|Billboard', o.name, re.I)]
        if not lod0_meshes and mesh_objs:
            lod0_meshes = [max(mesh_objs, key=lambda m: len(m.data.polygons))]

        keep_set = set(lod0_meshes)
        # Appliquer les transforms monde sur chaque mesh LOD0 puis joindre en 1 seul objet nommé
        for o in lod0_meshes:
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = Matrix.Identity(4)
            o.data.transform(mw)

        for o in new_objs:
            if o not in keep_set:
                bpy.data.objects.remove(o, do_unlink=True)

        bpy.ops.object.select_all(action='DESELECT')
        for o in lod0_meshes:
            o.select_set(True)
        bpy.context.view_layer.objects.active = lod0_meshes[0]
        if len(lod0_meshes) > 1:
            bpy.ops.object.join()
        merged = bpy.context.view_layer.objects.active
        # CRITIQUE : purger les Vertex Colors de masque de vent (canal bleu sur tronc !)
        while len(merged.data.color_attributes) > 0:
            merged.data.color_attributes.remove(merged.data.color_attributes[0])
        normalize_mesh_to_origin(merged, target_height=target_h)
        merged.name = node_name
        merged.data.name = node_name
        exported_names.append(node_name)

    dedup_materials_by_image()
    purge_orphans()
    clean_materials_and_images(max_tex=max_tex)
    enhance_retro_textures_and_normals(max_tex=max_tex)
    purge_orphans()

    out_path = OUT_DIR / out_name
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=str(out_path),
        use_selection=True,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_vertex_color='NONE',
        export_materials='EXPORT',
        export_image_format='WEBP',
        export_image_quality=tex_q,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    kb = out_path.stat().st_size / 1024.0
    print(f'[HQ_TREES] {out_name}: {kb:.1f} KB | {len(exported_names)} arbres')


if __name__ == '__main__':
    build_gravel_pack(GRAVEL_SUMMER, 'arbres_foret_ete_hq.glb', max_tex=512, tex_q=76)
    build_gravel_pack(GRAVEL_AUTUMN, 'arbres_foret_automne_hq.glb', max_tex=512, tex_q=76)
    build_retro_pack(RETRO_CONIFERS, 'arbres_coniferes_hq.glb', max_tex=512, tex_q=76)
    build_retro_pack(RETRO_BROADLEAF, 'arbres_feuillus_hq.glb', max_tex=512, tex_q=76)
    print('HQ_TREES_PACKS_COMPLETE')
