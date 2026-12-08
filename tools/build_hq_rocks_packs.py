r"""
Génère 2 packs GLB de rochers, blocs & galets réalistes HQ (Draco + WebP, 0 KHR_materials_transmission)
pour la Bibliothèque 3D & Strates 3D du Lac de Cazaux-Sanguinet :

  1. public_v2/props_v2/rochers_berges_hq.glb
     - 10 rochers PBR 3D_Retro_World (Rock_02..Rock_08, RockB_01..RockB_03)
     - 6 rochers de berge photogrammétriques (ground_cover_foliage_showcase.glb)

  2. public_v2/props_v2/rochers_moussus_hq.glb
     - 11 rochers minéraux côtiers (Vegetation.fbx : Rock, Rock_01..Rock_10)
     - 11 rochers moussus de forêt/berge (Vegetation.fbx : Rock_V, Rock_01_V..Rock_10_V)
     - Normal maps de micro-relief synthétisées par filtre Sobel sur les textures photo

Usage :
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python tools/build_hq_rocks_packs.py
"""
import os
import bpy
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT_DIR = os.path.join(ROOT, 'public_v2', 'props_v2')
os.makedirs(OUT_DIR, exist_ok=True)

RETRO_ROCKS_DIR = r'C:\IA\3D\ASSETS\decors\3D_Retro_World 0.01\3D_Retro_World 0.01\GLTF\Rocks'
VEG_DIR = r'C:\IA\3D\ASSETS\decors\Vegetation'
SHOWCASE_GLB = os.path.join(VEG_DIR, 'ground_cover_foliage_showcase.glb')
VEG_FBX = os.path.join(VEG_DIR, 'Vegetation', 'Models', 'Vegetation.fbx')
VEG_FBX_TEX = os.path.join(VEG_DIR, 'Vegetation', 'Textures')


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def strip_color_attrs(mesh_data):
    while len(mesh_data.color_attributes) > 0:
        mesh_data.color_attributes.remove(mesh_data.color_attributes[0])


def normalize_object(obj, target_max_dim):
    """Applique matrix_world, centre XY, pose minZ=0 et met la plus grande dimension à target_max_dim."""
    bpy.context.view_layer.update()
    me = obj.data
    mw = obj.matrix_world.copy()
    coords = np.empty(len(me.vertices) * 3, dtype=np.float32)
    me.vertices.foreach_get('co', coords)
    pts = coords.reshape((-1, 3))
    mat = np.array(mw, dtype=np.float32)
    wpts = pts @ mat[:3, :3].T + mat[:3, 3]
    mn = wpts.min(axis=0)
    mx = wpts.max(axis=0)
    span = max(float((mx - mn).max()), 1e-4)
    sc = target_max_dim / span
    cx = 0.5 * float(mn[0] + mx[0])
    cy = 0.5 * float(mn[1] + mx[1])
    min_z = float(mn[2])
    npts = (wpts - np.array([cx, cy, min_z], dtype=np.float32)) * sc
    me.vertices.foreach_set('co', npts.ravel())
    me.update()
    obj.matrix_world.identity()


def synth_normal_from_image(src_img, name, size=256, strength=2.4):
    """Synthétise une normal map tangente (OpenGL) depuis la luminance d'une texture pierre."""
    w0, h0 = src_img.size[0], src_img.size[1]
    px = np.empty(w0 * h0 * 4, dtype=np.float32)
    src_img.pixels.foreach_get(px)
    arr = px.reshape((h0, w0, 4))
    # Sous-échantillonnage rapide si > size
    step_y = max(1, h0 // size)
    step_x = max(1, w0 // size)
    sub = arr[::step_y, ::step_x, :3]
    h, w = sub.shape[0], sub.shape[1]
    lum = 0.299 * sub[:, :, 0] + 0.587 * sub[:, :, 1] + 0.114 * sub[:, :, 2]

    # Gradient Sobel
    gx = (
        np.roll(lum, -1, axis=1) - np.roll(lum, 1, axis=1)
    ) * strength
    gy = (
        np.roll(lum, -1, axis=0) - np.roll(lum, 1, axis=0)
    ) * strength
    nz = np.ones_like(lum)
    nx = -gx
    ny = -gy
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    out = np.empty((h, w, 4), dtype=np.float32)
    out[:, :, 0] = np.clip(nx * inv_len * 0.5 + 0.5, 0.0, 1.0)
    out[:, :, 1] = np.clip(ny * inv_len * 0.5 + 0.5, 0.0, 1.0)
    out[:, :, 2] = np.clip(nz * inv_len * 0.5 + 0.5, 0.0, 1.0)
    out[:, :, 3] = 1.0

    nimg = bpy.data.images.new(name, width=w, height=h, alpha=False, float_buffer=False)
    nimg.colorspace_settings.name = 'Non-Color'
    nimg.pixels.foreach_set(out.ravel())
    nimg.pack()
    return nimg


def next_lower_pot(n, max_size=512, min_size=128):
    target = min(max_size, max(min_size, n))
    p = min_size
    while p * 2 <= target:
        p *= 2
    return p


def resize_and_lift_rock_image(img, max_size=512, gamma=1.10):
    w, h = img.size[0], img.size[1]
    nw = next_lower_pot(w, max_size=max_size, min_size=128)
    nh = next_lower_pot(h, max_size=max_size, min_size=128)
    if w != nw or h != nh:
        img.scale(nw, nh)
        w, h = nw, nh
    px = np.empty(w * h * 4, dtype=np.float32)
    img.pixels.foreach_get(px)
    arr = px.reshape((-1, 4))
    if gamma != 1.0:
        arr[:, :3] = np.power(np.clip(arr[:, :3], 0.0, 1.0), 1.0 / gamma)
    fresh = bpy.data.images.new(f'{img.name}_pot', width=w, height=h, alpha=False, float_buffer=False)
    fresh.colorspace_settings.name = 'sRGB'
    fresh.pixels.foreach_set(np.clip(arr.ravel(), 0.0, 1.0))
    fresh.pack()
    return fresh


def make_rock_pbr_material(name, base_img, normal_img=None, roughness=0.88, normal_strength=0.85):
    mat = bpy.data.materials.new(name=name)
    mat.use_backface_culling = True
    nt = mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Metallic'].default_value = 0.0
    bsdf.inputs['Roughness'].default_value = roughness
    if 'Specular IOR Level' in bsdf.inputs:
        bsdf.inputs['Specular IOR Level'].default_value = 0.30

    tex_c = nt.nodes.new('ShaderNodeTexImage')
    tex_c.image = base_img
    nt.links.new(tex_c.outputs['Color'], bsdf.inputs['Base Color'])

    if normal_img is not None:
        tex_n = nt.nodes.new('ShaderNodeTexImage')
        tex_n.image = normal_img
        nmap = nt.nodes.new('ShaderNodeNormalMap')
        nmap.inputs['Strength'].default_value = normal_strength
        nt.links.new(tex_n.outputs['Color'], nmap.inputs['Color'])
        nt.links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])

    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    return mat


def export_glb(filepath, quality=84):
    bpy.ops.export_scene.gltf(
        filepath=filepath,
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
        export_cameras=False,
        export_lights=False,
    )
    kb = os.path.getsize(filepath) / 1024.0
    print(f'[HQ_ROCKS] Exported {os.path.basename(filepath)}: {kb:.1f} KB')
    return kb


def build_berges_rocks_pack():
    """Pack 1 : 10 rochers 3D_Retro_World + 6 rochers de berge photogrammétriques."""
    reset_scene()
    kept = []
    shared_mats = {}

    RETRO_SPECS = [
        ('Rock_02',  'Rock_02.glb',  1.35),
        ('Rock_03',  'Rock_03.glb',  1.15),
        ('Rock_04',  'Rock_04.glb',  1.50),
        ('Rock_05',  'Rock_05.glb',  1.25),
        ('Rock_06',  'Rock_06.glb',  1.45),
        ('Rock_07',  'Rock_07.glb',  1.10),
        ('Rock_08',  'Rock_08.glb',  1.65),
        ('RockB_01', 'RockB_01.glb', 2.40),
        ('RockB_02', 'RockB_02.glb', 2.15),
        ('RockB_03', 'RockB_03.glb', 2.65),
    ]

    for slot_name, fname, target_dim in RETRO_SPECS:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(RETRO_ROCKS_DIR, fname))
        new_objs = [o for o in bpy.data.objects if o not in before]
        mesh_objs = [o for o in new_objs if o.type == 'MESH']
        keep = mesh_objs[0]
        mw = keep.matrix_world.copy()
        keep.parent = None
        keep.matrix_world = mw
        for o in new_objs:
            if o != keep:
                bpy.data.objects.remove(o, do_unlink=True)

        strip_color_attrs(keep.data)
        normalize_object(keep, target_dim)

        for i, m in enumerate(list(keep.data.materials)):
            if m is None:
                continue
            key = m.name.split('.')[0]
            if key in shared_mats:
                keep.data.materials[i] = shared_mats[key]
                continue
            src_img = None
            if m.node_tree:
                for n in m.node_tree.nodes:
                    if n.type == 'TEX_IMAGE' and n.image is not None:
                        src_img = n.image
                        break
            if src_img is not None:
                src_img = resize_and_lift_rock_image(src_img, max_size=512, gamma=1.12)
                nimg = synth_normal_from_image(src_img, f'{key}_Normal', size=256, strength=2.6)
                clean_mat = make_rock_pbr_material(f'PBR_{key}', src_img, nimg, roughness=0.88, normal_strength=0.90)
                shared_mats[key] = clean_mat
                keep.data.materials[i] = clean_mat

        keep.data.validate(verbose=False)
        keep.name = slot_name
        keep.data.name = f'{slot_name}_Mesh'
        kept.append(keep)

    # --- 6 rochers de berge photogrammétriques (ground_cover_foliage_showcase.glb) ---
    SHOWCASE_SPECS = {
        'Rock_8':     ('ShoreRock_C', 1.25),
        'Rock.001_1': ('ShoreRock_D', 1.35),
        'Rock.004_4': ('ShoreRock_E', 1.55),
        'Rock.005_5': ('ShoreRock_F', 1.75),
        'Rock.006_6': ('ShoreRock_G', 1.90),
        'Rock.007_7': ('ShoreRock_H', 1.60),
    }

    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=SHOWCASE_GLB)
    sc_new = [o for o in bpy.data.objects if o not in before]

    # Trouver les meshes enfants des parents nommés Rock_8, Rock.001_1, etc.
    showcase_mat = None
    picked = set()
    for o in sc_new:
        if o.type != 'MESH':
            continue
        pname = o.parent.name if o.parent else o.name
        key_match = None
        if pname in SHOWCASE_SPECS:
            key_match = pname
        elif o.name in SHOWCASE_SPECS:
            key_match = o.name
        if not key_match:
            continue
        slot_name, target_dim = SHOWCASE_SPECS[key_match]
        # Éviter les doublons si plusieurs objets partagent le même nom
        if any(k.name == slot_name for k in kept):
            continue

        if showcase_mat is None:
            for m in o.data.materials:
                if m and m.node_tree:
                    b_img = None
                    n_img = None
                    for n in m.node_tree.nodes:
                        if n.type == 'TEX_IMAGE' and n.image is not None:
                            if n.image.colorspace_settings.name == 'Non-Color' or 'nor' in n.image.name.lower():
                                n_img = n.image
                            else:
                                b_img = n.image
                    if b_img is not None:
                        b_img = resize_and_lift_rock_image(b_img, max_size=512, gamma=1.08)
                        if n_img is not None:
                            w, h = n_img.size[0], n_img.size[1]
                            nw = next_lower_pot(w, max_size=256, min_size=128)
                            nh = next_lower_pot(h, max_size=256, min_size=128)
                            if w != nw or h != nh:
                                n_img.scale(nw, nh)
                            npx = np.empty(nw * nh * 4, dtype=np.float32)
                            n_img.pixels.foreach_get(npx)
                            nf = bpy.data.images.new('ShoreRock_Nrm_POT', width=nw, height=nh, alpha=False, float_buffer=False)
                            nf.colorspace_settings.name = 'Non-Color'
                            nf.pixels.foreach_set(np.clip(npx, 0.0, 1.0))
                            nf.pack()
                            n_img = nf
                        else:
                            n_img = synth_normal_from_image(b_img, 'ShoreRock_Normal', size=256, strength=2.4)
                        showcase_mat = make_rock_pbr_material('ShoreRock_Photo_PBR', b_img, n_img, roughness=0.86, normal_strength=0.90)
                        break

        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
        o.data = o.data.copy()
        strip_color_attrs(o.data)
        normalize_object(o, target_dim)
        if showcase_mat is not None:
            o.data.materials.clear()
            o.data.materials.append(showcase_mat)
        o.data.validate(verbose=False)
        o.name = slot_name
        o.data.name = f'{slot_name}_Mesh'
        kept.append(o)
        picked.add(o)

    for o in sc_new:
        if o not in picked:
            bpy.data.objects.remove(o, do_unlink=True)
    for o in list(bpy.data.objects):
        if o not in kept:
            bpy.data.objects.remove(o, do_unlink=True)
    bpy.ops.outliner.orphans_purge(do_recursive=True)

    print(f'[HQ_ROCKS] Pack 1 Berges & Retro prêt : {len(kept)} rochers')
    export_glb(os.path.join(OUT_DIR, 'rochers_berges_hq.glb'), quality=84)


def build_mossy_rocks_pack():
    """Pack 2 : 22 rochers minéraux & moussus (Vegetation.fbx : Rock..Rock_10 + variantes _V)."""
    reset_scene()
    kept = []

    # (nom_objet_fbx, slot_name, texture_png, target_max_dim)
    FBX_ROCK_SPECS = [
        # 11 rochers minéraux côtiers
        ('Rock',     'CliffRock_01', 'Rock.png',      1.80),
        ('Rock_01',  'CliffRock_02', 'Rock_01.png',   2.10),
        ('Rock_02',  'CliffRock_03', 'Rock_02.png',   2.60),
        ('Rock_03',  'CliffRock_04', 'Rock_03.png',   2.80),
        ('Rock_04',  'CliffRock_05', 'Rock_04.png',   1.90),
        ('Rock_05',  'CliffRock_06', 'Rock_05.png',   1.35),
        ('Rock_06',  'CliffRock_07', 'Rock_06.png',   1.65),
        ('Rock_07',  'CliffRock_08', 'Rock_07.png',   1.10),
        ('Rock_08',  'CliffRock_09', 'Rock_08.png',   1.05),
        ('Rock_09',  'CliffRock_10', 'Rock_09.png',   3.10),
        ('Rock_10',  'CliffRock_11', 'Rock_10.png',   2.25),
        # 11 rochers moussus de sous-bois / berge (_V)
        ('Rock_V',    'MossRock_01', 'Rock_V.png',    1.80),
        ('Cube.008',  'MossRock_02', 'Rock_01_V.png', 2.10),
        ('Rock_02_V', 'MossRock_03', 'Rock_02_V.png', 2.60),
        ('Rock_03_V', 'MossRock_04', 'Rock_03_V.png', 2.80),
        ('Rock_04_V', 'MossRock_05', 'Rock_04_V.png', 1.90),
        ('Rock_05_V', 'MossRock_06', 'Rock_05_V.png', 1.35),
        ('Rock_06_V', 'MossRock_07', 'Rock_06_V.png', 1.65),
        ('Rock_07_V', 'MossRock_08', 'Rock_07_V.png', 1.10),
        ('Rock_08_V', 'MossRock_09', 'Rock_08_V.png', 1.05),
        ('Rock_09_V', 'MossRock_10', 'Rock_09_V.png', 3.10),
        ('Rock_10_V', 'MossRock_11', 'Rock_10_V.png', 2.25),
    ]
    spec_map = {s[0]: s for s in FBX_ROCK_SPECS}

    bpy.ops.import_scene.fbx(filepath=VEG_FBX)
    all_objs = list(bpy.data.objects)

    for o in all_objs:
        if o.type == 'MESH' and o.name in spec_map:
            _, slot_name, tex_name, target_dim = spec_map[o.name]
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
            o.data = o.data.copy()
            strip_color_attrs(o.data)
            normalize_object(o, target_dim)

            # Lissage doux pour éviter les facettes dures tout en gardant les arêtes rocheuses
            for poly in o.data.polygons:
                poly.use_smooth = True

            tex_path = os.path.join(VEG_FBX_TEX, tex_name)
            img = bpy.data.images.load(tex_path, check_existing=False)
            img = resize_and_lift_rock_image(img, max_size=256, gamma=1.08)
            nimg = synth_normal_from_image(img, f'{slot_name}_Nrm', size=256, strength=2.6)
            mat = make_rock_pbr_material(f'{slot_name}_PBR', img, nimg, roughness=0.88, normal_strength=0.85)

            o.data.materials.clear()
            o.data.materials.append(mat)
            o.data.validate(verbose=False)
            o.name = slot_name
            o.data.name = f'{slot_name}_Mesh'
            kept.append(o)
        else:
            bpy.data.objects.remove(o, do_unlink=True)

    bpy.ops.outliner.orphans_purge(do_recursive=True)
    print(f'[HQ_ROCKS] Pack 2 Minéraux & Moussus prêt : {len(kept)} rochers')
    export_glb(os.path.join(OUT_DIR, 'rochers_moussus_hq.glb'), quality=80)


if __name__ == '__main__':
    build_berges_rocks_pack()
    build_mossy_rocks_pack()
    print('HQ_ROCKS_PACKS_COMPLETE')
