r"""
Génère 2 packs GLB d'herbes réalistes HQ (Draco + WebP, 0 KHR_materials_transmission)
pour la Bibliothèque 3D & Strates 3D du Lac de Cazaux-Sanguinet :

  1. public_v2/props_v2/herbes_prairie_4k_hq.glb
     - 17 touffes photogrammétriques vertes (Poly Haven grass_medium_01_4k.blend)
     - 11 touffes sèches / été landais (même géométrie 3D + texture dry_diff_4k)
     - Textures PBR 1024px : BaseColor+Alpha (MASK, double-sided), Normal, Roughness

  2. public_v2/props_v2/herbes_landes_hq.glb
     - 5 herbes & fleurs de prairie 3D_Retro_World (Grass_B/D/E, WhiteClover_B, Senacio_A)
       LOD0 uniquement, vertex colors wind-mask purgés, albédo lumineux
     - 8 touffes & nappes prairie/laîches dorées à épis (Vegetation.fbx : Grass_P / Grass_P_01)
     - 2 touffes d'oyats dunaires en épis (realistic_wheat.glb)

Usage :
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python tools/build_hq_grass_packs.py
"""
import os
import math
import bpy
import numpy as np
from mathutils import Vector

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT_DIR = os.path.join(ROOT, 'public_v2', 'props_v2')
os.makedirs(OUT_DIR, exist_ok=True)

POLYHAVEN_BLEND = r'C:\IA\3D\Textures\grass_medium_01_4k.blend\grass_medium_01_4k.blend'
POLYHAVEN_TEX = r'C:\IA\3D\Textures\grass_medium_01_4k.blend\textures'
RETRO_VEG_DIR = r'C:\IA\3D\ASSETS\decors\3D_Retro_World 0.01\3D_Retro_World 0.01\GLTF\Vegetation\Vegetation'
VEG_DIR = r'C:\IA\3D\ASSETS\decors\Vegetation'
VEG_FBX = os.path.join(VEG_DIR, 'Vegetation', 'Models', 'Vegetation.fbx')
VEG_FBX_TEX = os.path.join(VEG_DIR, 'Vegetation', 'Textures')


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def export_glb(filepath, max_tex_size=1024, export_vc='NONE'):
    bpy.ops.export_scene.gltf(
        filepath=filepath,
        export_format='GLB',
        export_apply=True,
        export_yup=True,
        export_materials='EXPORT',
        export_image_format='WEBP',
        export_image_quality=84,
        export_texcoords=True,
        export_normals=True,
        export_vertex_color=export_vc,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=13,
        export_draco_normal_quantization=9,
        export_draco_texcoord_quantization=11,
        export_cameras=False,
        export_lights=False,
    )
    kb = os.path.getsize(filepath) / 1024.0
    print(f'[HQ_GRASS] Exported {os.path.basename(filepath)}: {kb:.1f} KB')
    return kb


def strip_color_attrs(mesh_data):
    while len(mesh_data.color_attributes) > 0:
        mesh_data.color_attributes.remove(mesh_data.color_attributes[0])


def normalize_object(obj, target_height_m):
    """Applique les transforms, centre XY, pose minZ à 0 et met à l'échelle à target_height_m."""
    bpy.context.view_layer.update()
    me = obj.data
    mw = obj.matrix_world.copy()
    coords = np.empty(len(me.vertices) * 3, dtype=np.float32)
    me.vertices.foreach_get('co', coords)
    pts = coords.reshape((-1, 3))
    # Transformer en monde
    mat = np.array(mw, dtype=np.float32)
    wpts = pts @ mat[:3, :3].T + mat[:3, 3]
    mn = wpts.min(axis=0)
    mx = wpts.max(axis=0)
    h = max(float(mx[2] - mn[2]), 1e-4)
    sc = target_height_m / h
    cx = 0.5 * float(mn[0] + mx[0])
    cy = 0.5 * float(mn[1] + mx[1])
    min_z = float(mn[2])
    npts = (wpts - np.array([cx, cy, min_z], dtype=np.float32)) * sc
    me.vertices.foreach_set('co', npts.ravel())
    me.update()
    obj.matrix_world.identity()


def compose_rgba_image(name, rgb_path, alpha_path, size=1024, lift_gamma=1.0, sat_boost=1.0):
    """Compose une image RGBA redimensionnée en combinant RGB + canal Alpha (luminance)."""
    img_rgb = bpy.data.images.load(rgb_path, check_existing=False)
    img_a = bpy.data.images.load(alpha_path, check_existing=False)
    img_rgb.scale(size, size)
    img_a.scale(size, size)

    rgb = np.empty(size * size * 4, dtype=np.float32)
    img_rgb.pixels.foreach_get(rgb)
    rgb = rgb.reshape((-1, 4))

    alp = np.empty(size * size * 4, dtype=np.float32)
    img_a.pixels.foreach_get(alp)
    alp = alp.reshape((-1, 4))

    # Rehausser légèrement l'albédo si besoin
    col = np.clip(rgb[:, :3], 0.0, 1.0)
    if lift_gamma != 1.0:
        col = np.power(col, 1.0 / lift_gamma)
    if sat_boost != 1.0:
        lum = (0.299 * col[:, 0] + 0.587 * col[:, 1] + 0.114 * col[:, 2])[:, None]
        col = np.clip(lum + (col - lum) * sat_boost, 0.0, 1.0)

    out = np.empty((size * size, 4), dtype=np.float32)
    out[:, :3] = col
    out[:, 3] = np.clip(alp[:, 0], 0.0, 1.0)

    new_img = bpy.data.images.new(name, width=size, height=size, alpha=True, float_buffer=False)
    new_img.colorspace_settings.name = 'sRGB'
    new_img.pixels.foreach_set(out.ravel())
    new_img.pack()

    bpy.data.images.remove(img_rgb)
    bpy.data.images.remove(img_a)
    return new_img


def load_resized_noncolor(name, filepath, size=512):
    img = bpy.data.images.load(filepath, check_existing=False)
    img.scale(size, size)
    px = np.empty(size * size * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    new_img = bpy.data.images.new(name, width=size, height=size, alpha=False, float_buffer=False)
    new_img.colorspace_settings.name = 'Non-Color'
    new_img.pixels.foreach_set(np.clip(px, 0.0, 1.0))
    new_img.pack()
    bpy.data.images.remove(img)
    return new_img


def make_pbr_grass_material(name, rgba_img, normal_img=None, rough_img=None, roughness=0.82, alpha_cutoff=0.42):
    mat = bpy.data.materials.new(name=name)
    mat.use_backface_culling = False
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Metallic'].default_value = 0.0
    bsdf.inputs['Roughness'].default_value = roughness
    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = 0.25

    tex_c = nt.nodes.new('ShaderNodeTexImage')
    tex_c.image = rgba_img
    nt.links.new(tex_c.outputs['Color'], bsdf.inputs['Base Color'])

    # Blender 4.2+/5.x glTF exporter : Math GREATER_THAN sur Alpha -> alphaMode='MASK' + alphaCutoff
    alpha_mask = nt.nodes.new('ShaderNodeMath')
    alpha_mask.operation = 'GREATER_THAN'
    alpha_mask.inputs[1].default_value = alpha_cutoff
    nt.links.new(tex_c.outputs['Alpha'], alpha_mask.inputs[0])
    nt.links.new(alpha_mask.outputs['Value'], bsdf.inputs['Alpha'])

    if normal_img is not None:
        tex_n = nt.nodes.new('ShaderNodeTexImage')
        tex_n.image = normal_img
        nmap = nt.nodes.new('ShaderNodeNormalMap')
        nmap.inputs['Strength'].default_value = 0.65
        nt.links.new(tex_n.outputs['Color'], nmap.inputs['Color'])
        nt.links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])

    if rough_img is not None:
        tex_r = nt.nodes.new('ShaderNodeTexImage')
        tex_r.image = rough_img
        nt.links.new(tex_r.outputs['Color'], bsdf.inputs['Roughness'])

    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat


def build_polyhaven_grass_pack():
    """Pack 1 : 28 touffes photogrammétriques Poly Haven (17 vertes + 11 sèches landaises)."""
    reset_scene()

    # Préparer les 4 textures PBR partagées (compactes & haute définition)
    img_green = compose_rgba_image(
        'PH_Grass_Green_RGBA',
        os.path.join(POLYHAVEN_TEX, 'grass_medium_01_diff_4k.jpg'),
        os.path.join(POLYHAVEN_TEX, 'grass_medium_01_alpha_4k.png'),
        size=1024,
        lift_gamma=1.12,
        sat_boost=1.08,
    )
    img_dry = compose_rgba_image(
        'PH_Grass_Dry_RGBA',
        os.path.join(POLYHAVEN_TEX, 'grass_medium_01_dry_diff_4k.png'),
        os.path.join(POLYHAVEN_TEX, 'grass_medium_01_alpha_4k.png'),
        size=1024,
        lift_gamma=1.10,
        sat_boost=1.05,
    )
    img_nor = load_resized_noncolor(
        'PH_Grass_Normal',
        os.path.join(POLYHAVEN_TEX, 'grass_medium_01_nor_gl_4k.exr'),
        size=512,
    )
    img_rgh = load_resized_noncolor(
        'PH_Grass_Rough',
        os.path.join(POLYHAVEN_TEX, 'grass_medium_01_rough_4k.exr'),
        size=512,
    )

    mat_green = make_pbr_grass_material('PH_Grass_Green', img_green, img_nor, img_rgh, roughness=0.80, alpha_cutoff=0.40)
    mat_dry = make_pbr_grass_material('PH_Grass_Dry', img_dry, img_nor, img_rgh, roughness=0.86, alpha_cutoff=0.40)

    # Utiliser LOD1 pour les 3 grandes touffes (~2300 tris, super fluides et ultra propres)
    # et LOD0 pour toutes les autres (30 à 2300 tris)
    SPECS = [
        # (src_obj_name, out_green_name, out_dry_name_or_None, target_height_m)
        ('grass_medium_01_large_a_LOD1', 'PH_Grass_Large_A', 'PH_DryGrass_Large_A', 0.42),
        ('grass_medium_01_large_b_LOD1', 'PH_Grass_Large_B', 'PH_DryGrass_Large_B', 0.46),
        ('grass_medium_01_large_c_LOD1', 'PH_Grass_Large_C', 'PH_DryGrass_Large_C', 0.38),
        ('grass_medium_01_mid_a_LOD0',   'PH_Grass_Mid_A',   'PH_DryGrass_Mid_A',   0.44),
        ('grass_medium_01_mid_b_LOD0',   'PH_Grass_Mid_B',   'PH_DryGrass_Mid_B',   0.36),
        ('grass_medium_01_mid_c_LOD0',   'PH_Grass_Mid_C',   'PH_DryGrass_Mid_C',   0.32),
        ('grass_medium_01_small_a_LOD0', 'PH_Grass_Small_A', 'PH_DryGrass_Small_A', 0.28),
        ('grass_medium_01_small_b_LOD0', 'PH_Grass_Small_B', 'PH_DryGrass_Small_B', 0.24),
        ('grass_medium_01_tall_a_LOD0',  'PH_Grass_Tall_A',  'PH_DryGrass_Tall_A',  0.62),
        ('grass_medium_01_tall_b_LOD0',  'PH_Grass_Tall_B',  'PH_DryGrass_Tall_B',  0.56),
        ('grass_medium_01_tall_c_LOD0',  'PH_Grass_Tall_C',  'PH_DryGrass_Tall_C',  0.48),
        ('grass_medium_01_tiny_a_LOD0',  'PH_Grass_Tiny_A',  None,                  0.24),
        ('grass_medium_01_tiny_b_LOD0',  'PH_Grass_Tiny_B',  None,                  0.18),
        ('grass_medium_01_tiny_c_LOD0',  'PH_Grass_Tiny_C',  None,                  0.20),
        ('grass_medium_01_tiny_d_LOD0',  'PH_Grass_Tiny_D',  None,                  0.16),
        ('grass_medium_01_tiny_e_LOD0',  'PH_Grass_Tiny_E',  None,                  0.17),
        ('grass_medium_01_tiny_f_LOD0',  'PH_Grass_Tiny_F',  None,                  0.16),
    ]

    want_names = [s[0] for s in SPECS]
    with bpy.data.libraries.load(POLYHAVEN_BLEND, link=False) as (data_from, data_to):
        data_to.objects = [n for n in data_from.objects if n in want_names]

    loaded_map = {o.name: o for o in data_to.objects if o is not None}
    scene = bpy.context.scene
    created = 0

    for src_name, green_name, dry_name, target_h in SPECS:
        src = loaded_map.get(src_name)
        if src is None:
            raise RuntimeError(f'Objet Poly Haven introuvable : {src_name}')
        scene.collection.objects.link(src)
        src.data = src.data.copy()
        strip_color_attrs(src.data)
        normalize_object(src, target_h)
        src.data.materials.clear()
        src.data.materials.append(mat_green)
        src.data.validate(verbose=False)
        src.name = green_name
        src.data.name = f'{green_name}_Mesh'
        created += 1

        if dry_name:
            dry_obj = src.copy()
            dry_obj.data = src.data.copy()
            dry_obj.data.materials.clear()
            dry_obj.data.materials.append(mat_dry)
            dry_obj.name = dry_name
            dry_obj.data.name = f'{dry_name}_Mesh'
            scene.collection.objects.link(dry_obj)
            created += 1

    print(f'[HQ_GRASS] Pack 1 Poly Haven prêt : {created} touffes')
    out_path = os.path.join(OUT_DIR, 'herbes_prairie_4k_hq.glb')
    export_glb(out_path, max_tex_size=1024, export_vc='NONE')


def lift_image_srgb(img, gain_rgb=(1.35, 1.38, 1.25), gamma=1.18, max_size=512):
    """Éclaircit les textures sombres de 3D_Retro_World tout en préservant l'alpha."""
    w, h = img.size[0], img.size[1]
    if w > max_size or h > max_size:
        scale = max_size / max(w, h)
        nw = max(64, int(round(w * scale)))
        nh = max(64, int(round(h * scale)))
        img.scale(nw, nh)
        w, h = nw, nh
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    arr = px.reshape((-1, 4))
    rgb = np.clip(arr[:, :3], 0.0, 1.0)
    rgb = np.power(rgb, 1.0 / gamma)
    rgb[:, 0] = np.clip(rgb[:, 0] * gain_rgb[0], 0.0, 1.0)
    rgb[:, 1] = np.clip(rgb[:, 1] * gain_rgb[1], 0.0, 1.0)
    rgb[:, 2] = np.clip(rgb[:, 2] * gain_rgb[2], 0.0, 1.0)
    arr[:, :3] = rgb
    img.pixels.foreach_set(arr.ravel())
    img.pack()


def build_landes_meadow_pack():
    """Pack 2 : 15 herbes, trèfles, séneçons, laîches dorées et oyats HQ."""
    reset_scene()
    scene = bpy.context.scene
    kept_objects = []

    # --- 1. 3D_Retro_World : Grass_B/D/E, WhiteClover_B, Senacio_A (LOD0 uniquement, 0 vertex color) ---
    RETRO_SPECS = [
        ('Grass_B',       os.path.join(RETRO_VEG_DIR, 'Grass_A', 'Grass_B.glb'), 0.48),
        ('Grass_D',       os.path.join(RETRO_VEG_DIR, 'Grass_A', 'Grass_D.glb'), 0.44),
        ('Grass_E',       os.path.join(RETRO_VEG_DIR, 'Grass_A', 'Grass_E.glb'), 0.54),
        ('WhiteClover_B', os.path.join(RETRO_VEG_DIR, 'WhiteClover_B.glb'),      0.32),
        ('Senacio_A',     os.path.join(RETRO_VEG_DIR, 'Senacio_A.glb'),          0.52),
    ]

    shared_retro_mats = {}

    for slot_name, glb_path, target_h in RETRO_SPECS:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=glb_path)
        new_objs = [o for o in bpy.data.objects if o not in before]
        mesh_objs = [o for o in new_objs if o.type == 'MESH']
        # Garder uniquement LOD0 (éliminer LOD1 pour ne jamais superposer)
        lod0 = [o for o in mesh_objs if 'LOD0' in o.name.upper()]
        if not lod0:
            lod0 = mesh_objs[:1]
        keep = lod0[0]

        # Détacher du parent en conservant matrix_world
        mw = keep.matrix_world.copy()
        keep.parent = None
        keep.matrix_world = mw

        # Supprimer tous les autres objets importés
        for o in new_objs:
            if o != keep:
                bpy.data.objects.remove(o, do_unlink=True)

        strip_color_attrs(keep.data)
        normalize_object(keep, target_h)

        # Nettoyer & partager les matériaux (éviter doublons de texture)
        for i, m in enumerate(list(keep.data.materials)):
            if m is None:
                continue
            key = m.name.split('.')[0]
            if key in shared_retro_mats:
                keep.data.materials[i] = shared_retro_mats[key]
                continue
            # Trouver l'image BaseColor existante
            src_img = None
            if m.node_tree:
                for n in m.node_tree.nodes:
                    if n.type == 'TEX_IMAGE' and n.image is not None:
                        src_img = n.image
                        break
            if src_img is not None:
                lift_image_srgb(src_img, gain_rgb=(1.32, 1.38, 1.24), gamma=1.18, max_size=512)
                clean_mat = make_pbr_grass_material(f'Retro_{key}', src_img, roughness=0.80, alpha_cutoff=0.40)
                shared_retro_mats[key] = clean_mat
                keep.data.materials[i] = clean_mat

        keep.data.validate(verbose=False)
        keep.name = slot_name
        keep.data.name = f'{slot_name}_Mesh'
        kept_objects.append(keep)

    # --- 2. Vegetation.fbx : 8 touffes & nappes prairie verte / laîches dorées à épis ---
    img_sedge = bpy.data.images.load(os.path.join(VEG_FBX_TEX, 'Grass_P.png'), check_existing=False)
    img_sedge.colorspace_settings.name = 'sRGB'
    img_sedge.pack()
    img_meadow = bpy.data.images.load(os.path.join(VEG_FBX_TEX, 'Grass_P_01.png'), check_existing=False)
    img_meadow.colorspace_settings.name = 'sRGB'
    img_meadow.pack()

    mat_sedge = make_pbr_grass_material('Sedge_Golden_PBR', img_sedge, roughness=0.84, alpha_cutoff=0.38)
    mat_meadow = make_pbr_grass_material('Meadow_Green_PBR', img_meadow, roughness=0.80, alpha_cutoff=0.38)

    FBX_SPECS = {
        'Grass_P.001': ('Meadow_Green_Clump_A', mat_meadow, 0.52),
        'Grass_P.004': ('Meadow_Green_Clump_B', mat_meadow, 0.68),
        'Grass_P.006': ('Meadow_Green_Cluster', mat_meadow, 0.62),
        'Grass_P.014': ('Meadow_Green_Carpet',  mat_meadow, 0.58),
        'Grass_P.002': ('Sedge_Dry_Clump_A',    mat_sedge,  0.65),
        'Grass_P.003': ('Sedge_Dry_Clump_B',    mat_sedge,  0.82),
        'Grass_P.005': ('Sedge_Dry_Cluster',    mat_sedge,  0.76),
        'Grass_P.007': ('Sedge_Dry_Carpet',     mat_sedge,  0.72),
    }

    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=VEG_FBX)
    fbx_new = [o for o in bpy.data.objects if o not in before]
    for o in fbx_new:
        if o.type == 'MESH' and o.name in FBX_SPECS:
            slot_name, mat, target_h = FBX_SPECS[o.name]
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
            strip_color_attrs(o.data)
            normalize_object(o, target_h)
            o.data.materials.clear()
            o.data.materials.append(mat)
            o.data.validate(verbose=False)
            o.name = slot_name
            o.data.name = f'{slot_name}_Mesh'
            kept_objects.append(o)
        else:
            bpy.data.objects.remove(o, do_unlink=True)

    # --- 3. realistic_wheat.glb : 2 touffes d'oyats dunaires en épis ---
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=os.path.join(VEG_DIR, 'realistic_wheat.glb'))
    wheat_new = [o for o in bpy.data.objects if o not in before]
    wheat_meshes = [o for o in wheat_new if o.type == 'MESH']

    # Récupérer la texture wheat et créer un matériau propre double-sided MASK
    wheat_img = None
    for o in wheat_meshes:
        for m in o.data.materials:
            if m and m.node_tree:
                for n in m.node_tree.nodes:
                    if n.type == 'TEX_IMAGE' and n.image is not None:
                        wheat_img = n.image
                        break
            if wheat_img:
                break
        if wheat_img:
            break

    mat_wheat = None
    if wheat_img is not None:
        if wheat_img.size[0] > 512 or wheat_img.size[1] > 512:
            wheat_img.scale(512, 512)
        wheat_img.pack()
        mat_wheat = make_pbr_grass_material('Dune_Oyat_PBR', wheat_img, roughness=0.84, alpha_cutoff=0.38)

    # Détacher les 5 meshes par tri count : le plus riche (~539 tris) -> DuneGrass_Tall,
    # un autre riche (~265 tris) -> DuneGrass_Sparse
    wheat_meshes.sort(key=lambda o: len(o.data.polygons), reverse=True)
    wheat_picks = []
    if len(wheat_meshes) >= 2:
        wheat_picks = [
            (wheat_meshes[0], 'DuneGrass_Tall', 1.15),
            (wheat_meshes[1], 'DuneGrass_Sparse', 0.88),
        ]

    picked_set = {p[0] for p in wheat_picks}
    for obj, slot_name, target_h in wheat_picks:
        mw = obj.matrix_world.copy()
        obj.parent = None
        obj.matrix_world = mw
        strip_color_attrs(obj.data)
        normalize_object(obj, target_h)
        if mat_wheat is not None:
            obj.data.materials.clear()
            obj.data.materials.append(mat_wheat)
        obj.data.validate(verbose=False)
        obj.name = slot_name
        obj.data.name = f'{slot_name}_Mesh'
        kept_objects.append(obj)

    for o in wheat_new:
        if o not in picked_set:
            bpy.data.objects.remove(o, do_unlink=True)

    # Nettoyer les blocs orphelins
    for o in list(bpy.data.objects):
        if o not in kept_objects:
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.outliner.orphans_purge(do_recursive=True)

    print(f'[HQ_GRASS] Pack 2 Landes & Prairie prêt : {len(kept_objects)} touffes')
    out_path = os.path.join(OUT_DIR, 'herbes_landes_hq.glb')
    export_glb(out_path, max_tex_size=512, export_vc='NONE')


if __name__ == '__main__':
    build_polyhaven_grass_pack()
    build_landes_meadow_pack()
    print('HQ_GRASS_PACKS_COMPLETE')
