r"""
Génère les packs HQ multi-domaines (Draco + WebP, 0 KHR_materials_transmission, 0 vertex-color parasite)
à partir de C:\IA\3D\ASSETS\decors\3D_Retro_World 0.01 et Vegetation.fbx :

  1. public_v2/props_v2/voirie_routes_hq.glb              (18 modules : 5 routes + 13 trottoirs/bordures)
  2. public_v2/props_v2/mobilier_signalisation_hq.glb     (32 props : lampadaires, panneaux routiers/station, drapeaux, mobilier bois)
  3. public_v2/props_v2/details_camping_nature_hq.glb     (34 props : camping/bivouac, souches, troncs moussus, bois mort forestier)
  4. public_v2/props_v2/batiments_station_chalets_hq.glb  (18 éléments : kit boutique/station + chalet bois + tour de guet)
  5. public_v2/props_v2/arbres_foret_landes_hq.glb        (14 végétaux : 10 grands arbres forestiers + 4 taillis/buissons)

Usage :
  "C:\Program Files\Blender Foundation\Blender 5.3\blender.exe" --background --python tools/build_all_domains_packs.py
"""
import os
import bpy
import numpy as np

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
OUT_DIR = os.path.join(ROOT, 'public_v2', 'props_v2')
os.makedirs(OUT_DIR, exist_ok=True)

RETRO_GLTF = r'C:\IA\3D\ASSETS\decors\3D_Retro_World 0.01\3D_Retro_World 0.01\GLTF'
VEG_FBX = r'C:\IA\3D\ASSETS\decors\Vegetation\Vegetation\Models\Vegetation.fbx'
VEG_TEX = r'C:\IA\3D\ASSETS\decors\Vegetation\Vegetation\Textures'


def reset_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def strip_color_attrs(mesh_data):
    while len(mesh_data.color_attributes) > 0:
        mesh_data.color_attributes.remove(mesh_data.color_attributes[0])


def normalize_object(obj, target_size, axis='max'):
    """Applique matrix_world, centre XY, pose minZ=0 et normalise selon axis ('z', 'xy', 'max')."""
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
    dims = mx - mn
    if axis == 'z':
        span = max(float(dims[2]), 1e-4)
    elif axis == 'xy':
        span = max(float(dims[0]), float(dims[1]), 1e-4)
    else:
        span = max(float(dims.max()), 1e-4)
    sc = target_size / span
    cx = 0.5 * float(mn[0] + mx[0])
    cy = 0.5 * float(mn[1] + mx[1])
    min_z = float(mn[2])
    npts = (wpts - np.array([cx, cy, min_z], dtype=np.float32)) * sc
    me.vertices.foreach_set('co', npts.ravel())
    me.update()
    obj.matrix_world.identity()


def next_lower_pot(n, max_size=512, min_size=128):
    """Renvoie une puissance de 2 stricte (128/256/512/1024) bornée."""
    target = min(max_size, max(min_size, n))
    p = min_size
    while p * 2 <= target:
        p *= 2
    return p


def resize_pack_image(img, max_size=512, gamma=1.08):
    w, h = img.size[0], img.size[1]
    if w == 0 or h == 0:
        return img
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
    has_a = bool(arr[:, 3].min() < 0.99)
    fresh = bpy.data.images.new(f'{img.name}_pot', width=w, height=h, alpha=has_a, float_buffer=False)
    fresh.colorspace_settings.name = 'sRGB'
    fresh.pixels.foreach_set(np.clip(arr.ravel(), 0.0, 1.0))
    fresh.pack()
    return fresh


def synth_normal_pot(src_img, name, size=256, strength=2.2):
    """Synthétise une normal map tangente (OpenGL) en puissance de 2 stricte depuis la luminance."""
    w0, h0 = src_img.size[0], src_img.size[1]
    if w0 == 0 or h0 == 0:
        return None
    px = np.empty(w0 * h0 * 4, dtype=np.float32)
    src_img.pixels.foreach_get(px)
    arr = px.reshape((h0, w0, 4))
    step_y = max(1, h0 // size)
    step_x = max(1, w0 // size)
    sub = arr[::step_y, ::step_x, :3]
    # Recadrer exactement à puissance de 2
    h = next_lower_pot(sub.shape[0], max_size=size, min_size=64)
    w = next_lower_pot(sub.shape[1], max_size=size, min_size=64)
    sub = sub[:h, :w, :]
    lum = 0.299 * sub[:, :, 0] + 0.587 * sub[:, :, 1] + 0.114 * sub[:, :, 2]

    gx = (np.roll(lum, -1, axis=1) - np.roll(lum, 1, axis=1)) * strength
    gy = (np.roll(lum, -1, axis=0) - np.roll(lum, 1, axis=0)) * strength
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


def clean_material_no_trans(mat, shared_cache, max_tex=512, gamma=1.08, force_mask=False, double_sided=False, add_normal=True, normal_strength=0.65):
    """Nettoie/partage un matériau : 0 transmission, POT strict, normal map PBR Sobel, MASK si feuillage."""
    if mat is None:
        return None
    key = mat.name.split('.')[0]
    if key in shared_cache:
        return shared_cache[key]

    src_img = None
    has_alpha = False
    base_col = (0.65, 0.65, 0.65, 1.0)
    metallic = 0.0
    roughness = 0.78

    if mat.node_tree:
        for n in mat.node_tree.nodes:
            if n.type == 'BSDF_PRINCIPLED':
                bc = n.inputs['Base Color'].default_value
                base_col = (bc[0], bc[1], bc[2], 1.0)
                metallic = float(n.inputs['Metallic'].default_value)
                roughness = float(n.inputs['Roughness'].default_value)
            elif n.type == 'TEX_IMAGE' and n.image is not None and src_img is None:
                if n.image.colorspace_settings.name != 'Non-Color':
                    src_img = n.image
                    if n.outputs['Alpha'].is_linked:
                        has_alpha = True

    if src_img is not None:
        src_img = resize_pack_image(src_img, max_size=max_tex, gamma=gamma)
        if force_mask:
            has_alpha = True

    new_mat = bpy.data.materials.new(name=f'PBR_{key}')
    new_mat.use_backface_culling = not (double_sided or force_mask or has_alpha)
    nt = new_mat.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Metallic'].default_value = min(0.85, max(0.0, metallic))
    bsdf.inputs['Roughness'].default_value = min(0.95, max(0.25, roughness))
    if 'Transmission Weight' in bsdf.inputs:
        bsdf.inputs['Transmission Weight'].default_value = 0.0

    if src_img is not None:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = src_img
        nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
        if has_alpha or force_mask:
            amask = nt.nodes.new('ShaderNodeMath')
            amask.operation = 'GREATER_THAN'
            amask.inputs[1].default_value = 0.40
            nt.links.new(tex.outputs['Alpha'], amask.inputs[0])
            nt.links.new(amask.outputs['Value'], bsdf.inputs['Alpha'])
            bsdf.inputs['Metallic'].default_value = 0.0
            bsdf.inputs['Roughness'].default_value = max(0.78, roughness)
        elif add_normal:
            nimg = synth_normal_pot(src_img, f'Nrm_{key}', size=min(256, max_tex), strength=2.2)
            if nimg is not None:
                tn = nt.nodes.new('ShaderNodeTexImage')
                tn.image = nimg
                nmap = nt.nodes.new('ShaderNodeNormalMap')
                nmap.inputs['Strength'].default_value = normal_strength
                nt.links.new(tn.outputs['Color'], nmap.inputs['Color'])
                nt.links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
    else:
        bsdf.inputs['Base Color'].default_value = base_col

    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    shared_cache[key] = new_mat
    return new_mat


def load_fbx_texture_mat(mat_name, tex_filename, shared_cache, max_tex=256, gamma=1.08, force_mask=False, double_sided=False, roughness=0.82, add_normal=True):
    if mat_name in shared_cache:
        return shared_cache[mat_name]
    tex_path = os.path.join(VEG_TEX, tex_filename)
    img = bpy.data.images.load(tex_path, check_existing=False) if os.path.exists(tex_path) else None
    if img is not None:
        img = resize_pack_image(img, max_size=max_tex, gamma=gamma)
    m = bpy.data.materials.new(name=f'FBX_{mat_name}')
    m.use_backface_culling = not (double_sided or force_mask)
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Metallic'].default_value = 0.0
    bsdf.inputs['Roughness'].default_value = roughness
    if img is not None:
        tex = nt.nodes.new('ShaderNodeTexImage')
        tex.image = img
        nt.links.new(tex.outputs['Color'], bsdf.inputs['Base Color'])
        if force_mask:
            amask = nt.nodes.new('ShaderNodeMath')
            amask.operation = 'GREATER_THAN'
            amask.inputs[1].default_value = 0.38
            nt.links.new(tex.outputs['Alpha'], amask.inputs[0])
            nt.links.new(amask.outputs['Value'], bsdf.inputs['Alpha'])
        elif add_normal:
            nimg = synth_normal_pot(img, f'Nrm_FBX_{mat_name}', size=min(256, max_tex), strength=2.3)
            if nimg is not None:
                tn = nt.nodes.new('ShaderNodeTexImage')
                tn.image = nimg
                nmap = nt.nodes.new('ShaderNodeNormalMap')
                nmap.inputs['Strength'].default_value = 0.70
                nt.links.new(tn.outputs['Color'], nmap.inputs['Color'])
                nt.links.new(nmap.outputs['Normal'], bsdf.inputs['Normal'])
    nt.links.new(bsdf.outputs['BSDF'], out.inputs['Surface'])
    shared_cache[mat_name] = m
    return m


def import_retro_single(rel_path, slot_name, target_size, axis, shared_mats, max_tex=512, gamma=1.08, double_sided=False):
    """Importe un GLB de 3D_Retro_World, joint ses meshes LOD0 en un seul objet normalisé."""
    abs_path = os.path.join(RETRO_GLTF, rel_path)
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=abs_path)
    new_objs = [o for o in bpy.data.objects if o not in before]
    mesh_objs = [o for o in new_objs if o.type == 'MESH' and not any(k in o.name.upper() for k in ('LOD1', 'LOD2', 'LOD3'))]
    if not mesh_objs:
        mesh_objs = [o for o in new_objs if o.type == 'MESH']
    if not mesh_objs:
        raise RuntimeError(f'Aucun mesh dans {rel_path}')

    # Détacher et nettoyer chaque mesh
    for o in mesh_objs:
        mw = o.matrix_world.copy()
        o.parent = None
        o.matrix_world = mw
        o.data = o.data.copy()
        strip_color_attrs(o.data)
        for i, m in enumerate(list(o.data.materials)):
            if m is not None:
                o.data.materials[i] = clean_material_no_trans(m, shared_mats, max_tex=max_tex, gamma=gamma, double_sided=double_sided)

    if len(mesh_objs) > 1:
        bpy.ops.object.select_all(action='DESELECT')
        for o in mesh_objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = mesh_objs[0]
        bpy.ops.object.join()
        keep = bpy.context.view_layer.objects.active
    else:
        keep = mesh_objs[0]

    for o in new_objs:
        if o != keep and o.name in bpy.data.objects:
            bpy.data.objects.remove(o, do_unlink=True)

    normalize_object(keep, target_size, axis=axis)
    keep.data.validate(verbose=False)
    keep.name = slot_name
    keep.data.name = f'{slot_name}_Mesh'
    return keep


def export_glb(filepath, quality=82):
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
    print(f'[ALL_DOMAINS] Exported {os.path.basename(filepath)}: {kb:.1f} KB')
    return kb


def build_voirie_pack():
    """Pack 1 : 03 Voirie — 5 routes + 13 trottoirs/bordures modulaires HQ."""
    reset_scene()
    shared_mats = {}
    kept = []

    SPECS = [
        ('Roads/Road_01.glb', 'Road_01', 8.0, 'xy'),
        ('Roads/Road_02.glb', 'Road_02', 8.0, 'xy'),
        ('Roads/Road_04.glb', 'Road_04', 8.0, 'xy'),
        ('Roads/Road_05.glb', 'Road_05', 8.0, 'xy'),
        ('Roads/Road_06.glb', 'Road_06', 8.0, 'xy'),
    ] + [
        (f'Props/Gas_Station/Pavement_{i}.glb', f'Pavement_{i:02d}', 3.0, 'xy')
        for i in range(13)
    ]

    for rel, slot, sz, ax in SPECS:
        kept.append(import_retro_single(rel, slot, sz, ax, shared_mats, max_tex=512, gamma=1.08))

    bpy.ops.outliner.orphans_purge(do_recursive=True)
    print(f'[ALL_DOMAINS] Pack Voirie prêt : {len(kept)} objets')
    export_glb(os.path.join(OUT_DIR, 'voirie_routes_hq.glb'), quality=82)


def build_mobilier_pack():
    """Pack 2 : 08 Mobilier — lampadaires, 16 panneaux routiers/station, drapeaux, mobilier bois."""
    reset_scene()
    shared_mats = {}
    kept = []

    RETRO_SPECS = [
        ('Props/Gas_Station/Lamp_01.glb',           'Retro_Lamp_01',      1.10, 'xy', False),
        ('Props/Gas_Station/Lamp_02.glb',           'Retro_Lamp_02',      1.20, 'xy', False),
        ('Props/Gas_Station/Lamp_03.glb',           'Retro_Lamp_03',      1.10, 'xy', False),
        ('Props/Gas_Station/Flag_Red.glb',          'Flag_Red',           3.2, 'z', True),
        ('Props/Gas_Station/Flag_Yellow.glb',       'Flag_Yellow',        3.2, 'z', True),
        ('Props/Gas_Station/Flag_Black.glb',        'Flag_Black',         3.2, 'z', True),
        ('Props/Gas_Station/Light_Sign.glb',        'Light_Sign',         3.8, 'z', False),
        ('Props/Gas_Station/Number_Sign.glb',       'Number_Sign',        3.6, 'z', False),
        ('Props/Gas_Station/Gas_Pilar.glb',         'Gas_Pilar',          4.6, 'z', False),
        ('Props/Gas_Station/Gas_Pump_Base.glb',     'Gas_Pump_Base',      2.4, 'xy', False),
        ('Props/Gas_Station/Gas _Pump_Handler.glb', 'Gas_Pump_Handler',   0.55, 'max', False),
        ('Roads/Tower_01.glb',                      'Road_Tower_01',      6.5, 'z', False),
    ] + [
        (f'Roads/Sign_{i:02d}.glb', f'Road_Sign_{i:02d}', 2.45, 'z', False)
        for i in range(1, 10)
    ] + [
        (f'Props/Gas_Station/Sign_{i:02d}.glb', f'Station_Sign_{i:02d}', 2.15, 'z', False)
        for i in range(1, 8)
    ]

    for rel, slot, sz, ax, ds in RETRO_SPECS:
        kept.append(import_retro_single(rel, slot, sz, ax, shared_mats, max_tex=256, gamma=1.10, double_sided=ds))

    # Mobilier bois de Vegetation.fbx (Table, Kitchen_table.001, Stove, Chair Cylinder.014, Chair Cube.001)
    FBX_MOB = {
        'Table':             ('Wood_Table_Small', 'Table.png',         0.76, 'z'),
        'Kitchen_table.001': ('Wood_Table_Long',  'Kitchen_table.png', 0.85, 'z'),
        'Stove':             ('Camp_Stove_Iron',  'Stove.png',         0.95, 'z'),
        'Cylinder.014':      ('Wood_Stool',       'Chair.png',         0.52, 'z'),
        'Cube.001':          ('Wood_Chair',       'Chair_01.png',      0.86, 'z'),
    }
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=VEG_FBX)
    fbx_new = [o for o in bpy.data.objects if o not in before]
    fbx_mats = {}
    for o in fbx_new:
        if o.type == 'MESH' and o.name in FBX_MOB:
            slot, tex, sz, ax = FBX_MOB[o.name]
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
            o.data = o.data.copy()
            strip_color_attrs(o.data)
            normalize_object(o, sz, axis=ax)
            m = load_fbx_texture_mat(slot, tex, fbx_mats, max_tex=256, roughness=0.78)
            o.data.materials.clear()
            o.data.materials.append(m)
            o.data.validate(verbose=False)
            o.name = slot
            o.data.name = f'{slot}_Mesh'
            kept.append(o)
        else:
            bpy.data.objects.remove(o, do_unlink=True)

    bpy.ops.outliner.orphans_purge(do_recursive=True)
    print(f'[ALL_DOMAINS] Pack Mobilier prêt : {len(kept)} objets')
    export_glb(os.path.join(OUT_DIR, 'mobilier_signalisation_hq.glb'), quality=80)


def build_details_camping_nature_pack():
    """Pack 3 : 07 Détails — camping/bivouac, souches, troncs moussus & bois mort forestier."""
    reset_scene()
    shared_mats = {}
    kept = []

    # 1. Camping & Station details (3D_Retro_World)
    RETRO_DETAILS = [
        ('Props/Camp/Bag.glb',           'Camp_Bag',           0.58, 'max'),
        ('Props/Camp/Bonfire.glb',       'Camp_Bonfire',       1.25, 'xy'),
        ('Props/Camp/Cooker.glb',        'Camp_Cooker',        0.48, 'max'),
        ('Props/Camp/IceBox_Cover.glb',  'Camp_IceBox_Cover',  0.65, 'xy'),
        ('Props/Camp/Lantern.glb',       'Camp_Lantern',       0.36, 'z'),
        ('Props/Camp/Pan_A.glb',         'Camp_Pan_A',         0.42, 'max'),
        ('Props/Camp/Pan_B.glb',         'Camp_Pan_B',         0.42, 'max'),
        ('Props/Camp/SleepingBag.glb',   'Camp_SleepingBag',   1.85, 'max'),
        ('Props/Camp/ThermalBottle.glb', 'Camp_ThermalBottle', 0.30, 'z'),
        ('Props/Gas_Station/Trash.glb',     'Station_Trash_Pile', 0.85, 'xy'),
        ('Props/Gas_Station/Trash_Box.glb', 'Station_Trash_Box',  0.68, 'max'),
    ]
    for rel, slot, sz, ax in RETRO_DETAILS:
        kept.append(import_retro_single(rel, slot, sz, ax, shared_mats, max_tex=256, gamma=1.10))

    # 2. Forest floor props (3D_Retro_World *_Props.glb — 9 bois morts/souches/branches)
    PROP_PACKS = [
        ('Vegetation/Trees/Douglas Fir/Douglas_Fir_Props.glb', 'Douglas_Log'),
        ('Vegetation/Trees/Picea Abies/Picea_Abies_Props.glb', 'Spruce_Log'),
        ('Vegetation/Trees/Scoth Pine/Scoth_Pine_Props.glb',   'Pine_Log'),
    ]
    for rel, prefix in PROP_PACKS:
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=os.path.join(RETRO_GLTF, rel))
        new_objs = [o for o in bpy.data.objects if o not in before]
        meshes = sorted([o for o in new_objs if o.type == 'MESH'], key=lambda x: x.name)
        picked = set()
        for idx, o in enumerate(meshes, start=1):
            slot = f'{prefix}_{idx:02d}'
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
            o.data = o.data.copy()
            strip_color_attrs(o.data)
            for i, m in enumerate(list(o.data.materials)):
                if m is not None:
                    o.data.materials[i] = clean_material_no_trans(m, shared_mats, max_tex=256, gamma=1.18, double_sided=True)
            normalize_object(o, 1.85 + 0.35 * idx, axis='max')
            o.data.validate(verbose=False)
            o.name = slot
            o.data.name = f'{slot}_Mesh'
            kept.append(o)
            picked.add(o)
        for o in new_objs:
            if o not in picked:
                bpy.data.objects.remove(o, do_unlink=True)

    # 3. Camping props + troncs moussus & souches (Vegetation.fbx)
    FBX_DETAILS = {
        'Backpack':   ('Camp_Backpack_A',   'Backpack.png',    0.65, 'z',   False),
        'Backpack_01':('Camp_Backpack_B',   'Backpack_01.png', 0.60, 'z',   False),
        'Axe':        ('Woodcutter_Axe',    'Axe.png',         0.75, 'max', False),
        'Shovel':     ('Camp_Shovel',       'Shovel.png',      1.15, 'max', False),
        'firewood':   ('Firewood_Stack',    'firewood.png',    0.95, 'max', False),
        'camp_bed':   ('Camp_Bed_Folded',   'camp_bed.png',    0.85, 'max', False),
        'Box':        ('Wood_Crate',        'Box.png',         0.62, 'max', False),
        'Trunk':      ('Forest_Log_A',      'Trunk.png',       3.20, 'max', False),
        'Trunk.001':  ('Forest_Stump_A',    'Trunk.png',       0.95, 'xy',  False),
        'Trunk_01':   ('Forest_Log_B',      'Trunk_01.png',    3.60, 'max', False),
        'Trunk_01_V': ('Forest_Log_Moss_A', 'Trunk_01_V.png',  3.60, 'max', False),
        'Trunk_02':   ('Forest_Log_C',      'Trunk_02.png',    4.40, 'max', False),
        'Trunk_02_V': ('Forest_Log_Moss_B', 'Trunk_02_V.png',  4.40, 'max', False),
        'Trunk_P':    ('Forest_Stump_B',    'Trunk_P.png',     0.58, 'z',   False),
    }
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=VEG_FBX)
    fbx_new = [o for o in bpy.data.objects if o not in before]
    fbx_mats = {}
    for o in fbx_new:
        if o.type == 'MESH' and o.name in FBX_DETAILS:
            slot, tex, sz, ax, fmask = FBX_DETAILS[o.name]
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
            o.data = o.data.copy()
            strip_color_attrs(o.data)
            normalize_object(o, sz, axis=ax)
            m = load_fbx_texture_mat(slot, tex, fbx_mats, max_tex=256, force_mask=fmask, roughness=0.86)
            o.data.materials.clear()
            o.data.materials.append(m)
            o.data.validate(verbose=False)
            o.name = slot
            o.data.name = f'{slot}_Mesh'
            kept.append(o)
        else:
            bpy.data.objects.remove(o, do_unlink=True)

    bpy.ops.outliner.orphans_purge(do_recursive=True)
    print(f'[ALL_DOMAINS] Pack Détails Camping & Nature prêt : {len(kept)} objets')
    export_glb(os.path.join(OUT_DIR, 'details_camping_nature_hq.glb'), quality=78)


def build_batiments_pack():
    """Pack 4 : 09 Bâtiments — 16 éléments station/commerce modulaire + chalet bois + tour de guet."""
    reset_scene()
    shared_mats = {}
    kept = []

    RETRO_BAT = [
        ('Props/Gas_Store/Door_A.glb',           'Store_Door_A',           3.0, 'z'),
        ('Props/Gas_Store/Door_B.glb',           'Store_Door_B',           3.0, 'z'),
        ('Props/Gas_Store/Wall_2x3_A.glb',       'Store_Wall_2x3',         3.0, 'z'),
        ('Props/Gas_Store/Wall_4x3_A.glb',       'Store_Wall_4x3_A',       3.0, 'z'),
        ('Props/Gas_Store/Wall_4x3_B.glb',       'Store_Wall_4x3_B',       3.0, 'z'),
        ('Props/Gas_Store/Wall_Pillar.glb',      'Store_Pillar',           3.0, 'z'),
        ('Props/Gas_Store/Window_4x3_A.glb',     'Store_Window_A',         3.0, 'z'),
        ('Props/Gas_Store/Window_4x3_B.glb',     'Store_Window_B',         3.0, 'z'),
        ('Props/Gas_Store/Roof_Base_Center.glb', 'Store_Roof_Base_Center', 4.0, 'xy'),
        ('Props/Gas_Store/Roof_Base_Corner.glb', 'Store_Roof_Base_Corner', 4.0, 'xy'),
        ('Props/Gas_Store/Roof_Center.glb',      'Store_Roof_Center',      4.0, 'xy'),
        ('Props/Gas_Store/Roof_Corner.glb',      'Store_Roof_Corner',      4.0, 'xy'),
        ('Props/Gas_Store/Roof_Top.glb',         'Store_Roof_Top',         4.0, 'xy'),
        ('Props/Gas_Station/GasRoof_0.glb',      'Canopy_Roof_Center',     4.0, 'xy'),
        ('Props/Gas_Station/GasRoof_1.glb',      'Canopy_Roof_Edge',       4.0, 'xy'),
        ('Props/Gas_Station/GasRoof_2.glb',      'Canopy_Roof_Corner',     4.0, 'xy'),
    ]
    for rel, slot, sz, ax in RETRO_BAT:
        kept.append(import_retro_single(rel, slot, sz, ax, shared_mats, max_tex=256, gamma=1.08))

    # Chalet bois & Tour de guet forestière de Vegetation.fbx
    FBX_MAT_TEX = {
        'Wood':      'Wood.png',
        'Wood_01':   'Wood_01.png',
        'Wood_02':   'Wood_02.png',
        'Wood_03':   'Wood_03.png',
        'Wood_04':   'Wood_04.png',
        'Rooftiles': 'Rooftiles.png',
        'Rooftile':  'Rooftile.png',
    }
    FBX_BATS = {
        'Cube':     ('Chalet_Bois_Forestier', 6.2,  'z'),
        'Cube.046': ('Mirador_Tour_Bois',     14.5, 'z'),
    }
    before = set(bpy.data.objects)
    bpy.ops.import_scene.fbx(filepath=VEG_FBX)
    fbx_new = [o for o in bpy.data.objects if o not in before]
    fbx_mats = {}
    for o in fbx_new:
        if o.type == 'MESH' and o.name in FBX_BATS:
            slot, sz, ax = FBX_BATS[o.name]
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
            o.data = o.data.copy()
            strip_color_attrs(o.data)
            normalize_object(o, sz, axis=ax)
            for i, m in enumerate(list(o.data.materials)):
                if m is None:
                    continue
                base = m.name.split('.')[0]
                tex = FBX_MAT_TEX.get(base, 'Wood.png')
                o.data.materials[i] = load_fbx_texture_mat(base, tex, fbx_mats, max_tex=256, roughness=0.84)
            o.data.validate(verbose=False)
            o.name = slot
            o.data.name = f'{slot}_Mesh'
            kept.append(o)
        else:
            bpy.data.objects.remove(o, do_unlink=True)

    bpy.ops.outliner.orphans_purge(do_recursive=True)
    print(f'[ALL_DOMAINS] Pack Bâtiments & Chalets prêt : {len(kept)} objets')
    export_glb(os.path.join(OUT_DIR, 'batiments_station_chalets_hq.glb'), quality=82)


def build_foret_landes_pack():
    """Pack 5 : 06 Arbres (+10 grands arbres) & 05 Plantes (+4 taillis/buissons) de Vegetation.fbx."""
    reset_scene()
    kept = []

    TEX_MAP = {
        'BarkDecidious': ('BarkDecidious.png', False, 0.90),
        'BarkPine':      ('BarkPine.png',      False, 0.90),
        'Branch':        ('Branch.png',        True,  0.80),
        'Branch_01':     ('Branch_01.png',     True,  0.80),
        'Branch_T':      ('Branch_T.png',      True,  0.80),
        'Branch_T_01':   ('Branch_T_01.png',   True,  0.80),
        'Branch_T2':     ('Branch_T2.png',     True,  0.80),
        'Branch_T2_01':  ('Branch_T2_01.png',  True,  0.80),
        'Branch_T3_01':  ('Branch_T3_01.png',  True,  0.80),
        'Branch_T4':     ('Branch_T4.png',     True,  0.80),
        'Branch_T4_01':  ('Branch_T4_01.png',  True,  0.80),
        'Tree_B':        ('Tree_B.png',        True,  0.82),
        'Tree_B_V':      ('Tree_B_V.png',      True,  0.82),
    }

    SPECS = {
        # 10 grands arbres forestiers (pins & feuillus d'été non enneigés)
        'Tree':        ('Landes_Feuillu_01', 14.0),
        'Tree_01_V':   ('Landes_Feuillu_02', 16.5),
        'Tree_02_V':   ('Landes_Feuillu_03', 10.5),
        'Tree_03_V':   ('Landes_Feuillu_04', 13.5),
        'Tree_04_V':   ('Landes_Feuillu_05', 15.0),
        'Tree_05_V':   ('Landes_Feuillu_06', 18.0),
        'Tree_06_V':   ('Landes_Feuillu_07', 16.0),
        'Tree_07_V':   ('Landes_Pin_01',     15.5),
        'Tree_08_V':   ('Landes_Pin_02',     18.5),
        'Tree_09':     ('Landes_Pin_03',     20.0),
        # 4 taillis, buissons & branches feuillues (05 Plantes)
        'Tree_B':      ('Taillis_Forestier_A', 2.4),
        'Tree_B.001':  ('Taillis_Forestier_B', 2.6),
        'Plane.014':   ('Massif_SousBois_A',   1.6),
        'Plane.016':   ('Haie_SousBois_B',     2.1),
    }

    bpy.ops.import_scene.fbx(filepath=VEG_FBX)
    fbx_mats = {}
    for o in list(bpy.data.objects):
        if o.type == 'MESH' and o.name in SPECS:
            slot, target_h = SPECS[o.name]
            mw = o.matrix_world.copy()
            o.parent = None
            o.matrix_world = mw
            o.data = o.data.copy()
            strip_color_attrs(o.data)
            normalize_object(o, target_h, axis='z')
            for i, m in enumerate(list(o.data.materials)):
                if m is None:
                    continue
                base = m.name.split('.')[0]
                tex_file, is_alpha, rgh = TEX_MAP.get(base, ('BarkDecidious.png', False, 0.88))
                o.data.materials[i] = load_fbx_texture_mat(
                    base, tex_file, fbx_mats, max_tex=512 if is_alpha else 256, gamma=1.14,
                    force_mask=is_alpha, double_sided=is_alpha, roughness=rgh, add_normal=(not is_alpha)
                )
            o.data.validate(verbose=False)
            o.name = slot
            o.data.name = f'{slot}_Mesh'
            kept.append(o)
        else:
            bpy.data.objects.remove(o, do_unlink=True)

    bpy.ops.outliner.orphans_purge(do_recursive=True)
    print(f'[ALL_DOMAINS] Pack Forêt Landes prêt : {len(kept)} végétaux')
    export_glb(os.path.join(OUT_DIR, 'arbres_foret_landes_hq.glb'), quality=80)


if __name__ == '__main__':
    build_voirie_pack()
    build_mobilier_pack()
    build_details_camping_nature_pack()
    build_batiments_pack()
    build_foret_landes_pack()
    print('ALL_DOMAINS_PACKS_COMPLETE')
