r"""
Optimise et exporte 3 nouveaux véhicules HQ autonomes (Draco + WebP, <= 1 200 Ko, 0 KHR_materials_transmission)
+ 1 pack de 2 véhicules rétro (Vegetation.fbx) pour le calque 10 Vie :

  1. public_v2/models/car_vw_golf_r_variant.glb     (Volkswagen Golf R Variant 2025 HQ)
  2. public_v2/models/car_vw_crafter_van.glb        (Volkswagen Crafter Utilitaire / Van HQ)
  3. public_v2/models/car_mercedes_ss_roadster.glb  (Mercedes-Benz SS Roadster Vintage HQ)
  4. public_v2/props_v2/vehicules_retro_hq.glb      (Retro_Sedan + Retro_Patrol)

Usage :
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python tools/build_new_vehicles_hq.py
"""
import os
import bpy
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
MODELS_DIR = os.path.join(ROOT, 'public_v2', 'models')
PROPS_DIR = os.path.join(ROOT, 'public_v2', 'props_v2')
os.makedirs(MODELS_DIR, exist_ok=True)
os.makedirs(PROPS_DIR, exist_ok=True)

VOITURES_DIR = r'C:\IA\3D\ASSETS\Voitures'
VEG_FBX = r'C:\IA\3D\ASSETS\decors\Vegetation\Vegetation\Models\Vegetation.fbx'
VEG_TEX = r'C:\IA\3D\ASSETS\decors\Vegetation\Vegetation\Textures'


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def ensure_rgba_and_cap_textures(max_tex=384):
    """Convertit toute image 1-canal/grayscale en RGBA 4-canaux (requis par WebP) et redimensionne."""
    remap = {}
    for img in list(bpy.data.images):
        try:
            w, h = img.size[0], img.size[1]
            if w == 0 or h == 0:
                continue
            cs = img.colorspace_settings.name
            if w > max_tex or h > max_tex:
                sc = max_tex / max(w, h)
                nw = max(32, int(round(w * sc)))
                nh = max(32, int(round(h * sc)))
                img.scale(nw, nh)
                w, h = nw, nh
            # Recréer une image RGBA 4-canaux propre pour éliminer toute image 1-canal refusée par WebP
            px = np.empty(w * h * 4, dtype=np.float32)
            img.pixels.foreach_get(px)
            new_img = bpy.data.images.new(f'{img.name}_rgba', width=w, height=h, alpha=True, float_buffer=False)
            new_img.colorspace_settings.name = cs if cs in ('sRGB', 'Non-Color') else 'sRGB'
            new_img.pixels.foreach_set(np.clip(px, 0.0, 1.0))
            new_img.pack()
            remap[img] = new_img
        except Exception as exc:
            print(f'[VEHICLES_HQ] Warn image {img.name}: {exc}')

    for mat in bpy.data.materials:
        if not mat.node_tree:
            continue
        for n in mat.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image in remap:
                n.image = remap[n.image]

    for old_img in list(remap.keys()):
        try:
            bpy.data.images.remove(old_img)
        except Exception:
            pass


def strip_all_transmission_and_cap_textures(max_tex=384):
    """Purge KHR_materials_transmission, force Alpha=1 sur toute carrosserie/pneu, garde vitres semi-transparentes."""
    ensure_rgba_and_cap_textures(max_tex=max_tex)

    for mat in list(bpy.data.materials):
        if not mat.node_tree:
            continue
        mn = mat.name.lower()
        is_glass = (
            any(k in mn for k in ('glass', 'windshield', 'window', 'vitre', 'glaze', 'clear_lens'))
            and not any(k in mn for k in ('stop', 'body', 'paint', 'metal', 'chrome', 'tire', 'rubber', 'wood', 'carpet', 'interior'))
        )
        for n in mat.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                tr_inp = n.inputs.get('Transmission Weight') or n.inputs.get('Transmission')
                if tr_inp is not None:
                    if tr_inp.is_linked:
                        for lk in list(tr_inp.links):
                            mat.node_tree.links.remove(lk)
                    tr_inp.default_value = 0.0
                al_inp = n.inputs.get('Alpha')
                if is_glass:
                    if not n.inputs['Base Color'].is_linked:
                        n.inputs['Base Color'].default_value = (0.06, 0.09, 0.12, 1.0)
                    if not n.inputs['Roughness'].is_linked:
                        n.inputs['Roughness'].default_value = 0.08
                    if al_inp is not None and not al_inp.is_linked:
                        al_inp.default_value = 0.36
                else:
                    # Carrosserie, pneus, chromes, intérieur : strictement opaques (évite le bug ghost X-ray)
                    if al_inp is not None and not al_inp.is_linked:
                        al_inp.default_value = 1.0
                for opt in ('Coat Weight', 'Sheen Weight'):
                    if opt in n.inputs and not n.inputs[opt].is_linked:
                        n.inputs[opt].default_value = min(0.35, n.inputs[opt].default_value)


def normalize_scene_to_length(target_length_m):
    """Détache, bake toutes les transforms dans les vertices, centre XY, pose minZ=0 et scale à target_length_m."""
    bpy.context.view_layer.update()
    # Supprimer tout mesh sans face (points guides / rig) qui fausserait la boîte englobante
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and len(o.data.polygons) == 0:
            bpy.data.objects.remove(o, do_unlink=True)
    meshes = [o for o in bpy.data.objects if o.type == 'MESH' and len(o.data.polygons) > 0]
    if not meshes:
        return
    # Détacher tous les meshes en conservant leur matrix_world exacte, rendre chaque mesh unique, puis supprimer les empties
    for o in meshes:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
        if o.data.users > 1:
            o.data = o.data.copy()
    for o in list(bpy.data.objects):
        if o.type != 'MESH':
            bpy.data.objects.remove(o, do_unlink=True)

    bpy.context.view_layer.update()
    mins = np.array([1e9, 1e9, 1e9], dtype=np.float64)
    maxs = np.array([-1e9, -1e9, -1e9], dtype=np.float64)
    world_pts_map = {}
    for o in meshes:
        mw = np.array(o.matrix_world, dtype=np.float64)
        coords = np.empty(len(o.data.vertices) * 3, dtype=np.float32)
        o.data.vertices.foreach_get('co', coords)
        pts = coords.reshape((-1, 3)).astype(np.float64) @ mw[:3, :3].T + mw[:3, 3]
        world_pts_map[o] = pts
        mins = np.minimum(mins, pts.min(axis=0))
        maxs = np.maximum(maxs, pts.max(axis=0))

    span_xy = max(float(maxs[0] - mins[0]), float(maxs[1] - mins[1]), 1e-4)
    sc = target_length_m / span_xy
    cx = 0.5 * (mins[0] + maxs[0])
    cy = 0.5 * (mins[1] + maxs[1])
    min_z = mins[2]
    offset = np.array([cx, cy, min_z], dtype=np.float64)

    for o, pts in world_pts_map.items():
        npts = ((pts - offset) * sc).astype(np.float32)
        o.data.vertices.foreach_set('co', npts.ravel())
        o.data.update()
        o.matrix_world.identity()

    dims_after = (maxs - mins) * sc
    print(f'[VEHICLES_HQ] Dimensions finales : {dims_after[0]:.2f} x {dims_after[1]:.2f} x {dims_after[2]:.2f} m')


def decimate_if_heavy(max_total_tris=55000):
    meshes = [o for o in bpy.data.objects if o.type == 'MESH']
    total_tris = sum(sum(max(0, len(p.vertices) - 2) for p in o.data.polygons) for o in meshes)
    print(f'[VEHICLES_HQ] Total tris avant décimation : {total_tris}')
    if total_tris <= max_total_tris:
        return
    ratio = max(0.18, min(0.85, max_total_tris / float(total_tris)))
    for o in meshes:
        ntris = sum(max(0, len(p.vertices) - 2) for p in o.data.polygons)
        if ntris < 400:
            continue
        mod = o.modifiers.new(name='DecimateHQ', type='DECIMATE')
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = o
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception:
            o.modifiers.remove(mod)
    after_tris = sum(sum(max(0, len(p.vertices) - 2) for p in o.data.polygons) for o in meshes)
    print(f'[VEHICLES_HQ] Total tris après décimation ({ratio:.2f}) : {after_tris}')


def export_car_glb(out_path, quality=76):
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        export_apply=True,
        export_yup=True,
        export_materials='EXPORT',
        export_image_format='WEBP',
        export_image_quality=quality,
        export_texcoords=True,
        export_normals=True,
        export_vertex_color='NONE',
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=13,
        export_draco_normal_quantization=9,
        export_draco_texcoord_quantization=11,
        export_animations=False,
        export_cameras=False,
        export_lights=False,
    )
    kb = os.path.getsize(out_path) / 1024.0
    print(f'[VEHICLES_HQ] Exported {os.path.basename(out_path)}: {kb:.1f} KB')
    return kb


def build_standalone_car(src_rel, out_name, target_len, max_tris=48000, max_tex=384, quality=74):
    reset_scene()
    src = os.path.join(VOITURES_DIR, src_rel)
    bpy.ops.import_scene.gltf(filepath=src)
    # Supprimer caméras/lumières & animations importées
    for act in list(bpy.data.actions):
        bpy.data.actions.remove(act)
    for o in list(bpy.data.objects):
        if o.animation_data:
            o.animation_data_clear()
        if o.type in ('CAMERA', 'LIGHT'):
            bpy.data.objects.remove(o, do_unlink=True)
    # Purger vertex colors
    for o in bpy.data.objects:
        if o.type == 'MESH':
            while len(o.data.color_attributes) > 0:
                o.data.color_attributes.remove(o.data.color_attributes[0])
    decimate_if_heavy(max_total_tris=max_tris)
    strip_all_transmission_and_cap_textures(max_tex=max_tex)
    normalize_scene_to_length(target_len)
    bpy.ops.outliner.orphans_purge(do_recursive=True)
    out_path = os.path.join(MODELS_DIR, out_name)
    kb = export_car_glb(out_path, quality=quality)
    # Si jamais > 1450 KB, re-exporter avec textures 256px
    if kb > 1450:
        strip_all_transmission_and_cap_textures(max_tex=256)
        export_car_glb(out_path, quality=68)


def build_retro_vehicles_pack():
    """Pack de 2 véhicules rétro de Vegetation.fbx (Retro_Sedan + Retro_Patrol)."""
    reset_scene()
    bpy.ops.import_scene.fbx(filepath=VEG_FBX)

    TEX_MAP = {
        'Car_ex':         ('Car_ex.png',         0.35, 0.35),
        'Car_in':         ('Car_in.png',         0.0,  0.80),
        'Car_sheriff':    ('Car_sheriff.png',    0.35, 0.35),
        'Car_sheriff_In': ('Car_sheriff_In.png', 0.0,  0.80),
    }
    mat_cache = {}

    def get_fbx_mat(base_name):
        if base_name in mat_cache:
            return mat_cache[base_name]
        m = bpy.data.materials.new(name=f'RetroCar_{base_name}')
        nt = m.node_tree
        nt.nodes.clear()
        out = nt.nodes.new('ShaderNodeOutputMaterial')
        bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
        if 'glass' in base_name.lower():
            bsdf.inputs['Base Color'].default_value = (0.08, 0.12, 0.16, 1.0)
            bsdf.inputs['Roughness'].default_value = 0.08
            bsdf.inputs['Alpha'].default_value = 0.45
        elif base_name in TEX_MAP:
            tfile, met, rgh = TEX_MAP[base_name]
            img = bpy.data.images.load(os.path.join(VEG_TEX, tfile), check_existing=False)
            if img.size[0] > 512 or img.size[1] > 512:
                img.scale(512, 512)
            img.colorspace_settings.name = 'sRGB'
            img.pack()
            tex = nt.nodes.new('ShaderNodeTexImage')
            tex.image = img
            nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
            bsdf.inputs['Metallic'].default_value = met
            bsdf.inputs['Roughness'].default_value = rgh
        nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
        mat_cache[base_name] = m
        return m

    WANT = {
        'Car':         ('Retro_Sedan',  4.65),
        'Car_sheriff': ('Retro_Patrol', 4.95),
    }
    kept = []
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o.name in WANT:
            slot, target_len = WANT[o.name]
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
            o.data = o.data.copy()
            while len(o.data.color_attributes) > 0:
                o.data.color_attributes.remove(o.data.color_attributes[0])
            # Normaliser à target_len
            coords = np.empty(len(o.data.vertices) * 3, dtype=np.float32)
            o.data.vertices.foreach_get('co', coords)
            pts = coords.reshape((-1, 3))
            marr = np.array(mw, dtype=np.float32)
            wpts = pts @ marr[:3, :3].T + marr[:3, 3]
            mn, mx = wpts.min(axis=0), wpts.max(axis=0)
            span = max(float(mx[0] - mn[0]), float(mx[1] - mn[1]), 1e-4)
            sc = target_len / span
            cx, cy, min_z = 0.5 * float(mn[0] + mx[0]), 0.5 * float(mn[1] + mx[1]), float(mn[2])
            o.data.vertices.foreach_set('co', ((wpts - np.array([cx, cy, min_z], dtype=np.float32)) * sc).ravel())
            o.data.update()
            o.matrix_world.identity()

            for i, m in enumerate(list(o.data.materials)):
                if m is not None:
                    o.data.materials[i] = get_fbx_mat(m.name.split('.')[0])
            o.data.validate(verbose=False)
            o.name = slot
            o.data.name = f'{slot}_Mesh'
            kept.append(o)
        else:
            bpy.data.objects.remove(o, do_unlink=True)

    bpy.ops.outliner.orphans_purge(do_recursive=True)
    export_car_glb(os.path.join(PROPS_DIR, 'vehicules_retro_hq.glb'), quality=82)


if __name__ == '__main__':
    build_standalone_car('2025_volkswagen_golf_r_variant.glb', 'car_vw_golf_r_variant.glb', 4.64, max_tris=42000, max_tex=384, quality=74)
    build_standalone_car(os.path.join('volkswagen-crafter', 'source', 'crafter_custom.glb'), 'car_vw_crafter_van.glb', 5.98, max_tris=42000, max_tex=384, quality=74)
    build_standalone_car(os.path.join('mercedes-benz-ss-roadster-wwwvecarzcom', 'source', 'Mercedes-Benz_SS_Roadster_001.glb'), 'car_mercedes_ss_roadster.glb', 5.25, max_tris=48000, max_tex=384, quality=76)
    build_retro_vehicles_pack()
    print('VEHICLES_HQ_COMPLETE')
