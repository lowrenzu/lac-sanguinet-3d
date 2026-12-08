"""Amélioration PBR HQ Blender 5.3 de :
  - public_v2/models/pharmacie_sanguinet.glb (+ _lod1)
  - public_v2/models/credit_agricole_sanguinet.glb (+ _lod1)

Préserve 100 % de l'architecture, des enseignes Street View et des emprises d'origine,
et remplace les matériaux plats non texturés (toitures terre cuite, pierre/enduit,
ferronneries noires, arbustes, croix lumineuse pharmacie & logo Crédit Agricole) par
des textures PBR Albedo + Normal + Roughness calibrées, exportées en Draco + WebP.

Usage :
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python tools/upgrade_commerces_hq.py
"""
import math
import pathlib
import shutil
import bpy
import numpy as np

ROOT = pathlib.Path(__file__).resolve().parent.parent
MODELS = ROOT / 'public_v2' / 'models'
BACKUPS = ROOT / 'tools' / '_sauvegardes'
BACKUPS.mkdir(parents=True, exist_ok=True)


def hex_to_srgb(h):
    return np.array([int(h[i:i + 2], 16) / 255.0 for i in (1, 3, 5)], dtype=np.float32)


def srgb_to_linear(h):
    c = hex_to_srgb(h)
    return tuple(float(x / 12.92 if x < 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c)


def tileable_fbm(n, seed):
    rng = np.random.default_rng(seed)
    yy, xx = np.mgrid[0:n, 0:n]
    u = xx / n * 2.0 * math.pi
    v = yy / n * 2.0 * math.pi
    acc = np.zeros((n, n), dtype=np.float32)
    amp = 0.55
    for freq in (4, 10, 24, 52):
        layer = np.zeros((n, n), dtype=np.float32)
        for _ in range(4):
            kx = int(rng.integers(1, max(2, freq)))
            ky = int(rng.integers(1, max(2, freq)))
            ph = float(rng.uniform(0, 2 * math.pi))
            sx = 1 if rng.random() > 0.5 else -1
            layer += np.sin(kx * u + sx * ky * v + ph)
        acc += (layer / 4.0) * amp
        amp *= 0.52
    acc -= acc.min()
    acc /= max(1e-6, acc.max())
    return acc


def height_to_normal(hmap, strength=2.2):
    gx = (np.roll(hmap, -1, axis=1) - np.roll(hmap, 1, axis=1)) * 0.5 * strength
    gy = (np.roll(hmap, -1, axis=0) - np.roll(hmap, 1, axis=0)) * 0.5 * strength
    nz = np.ones_like(gx)
    inv = 1.0 / np.sqrt(gx * gx + gy * gy + nz * nz + 1e-8)
    out = np.ones((*hmap.shape, 4), dtype=np.float32)
    out[:, :, 0] = (-gx * inv) * 0.5 + 0.5
    out[:, :, 1] = (-gy * inv) * 0.5 + 0.5
    out[:, :, 2] = (nz * inv) * 0.5 + 0.5
    return out


def pack_img(name, rgba, is_data=False):
    h, w, _ = rgba.shape
    im = bpy.data.images.new(name, width=w, height=h, alpha=True, float_buffer=False)
    im.colorspace_settings.name = 'Non-Color' if is_data else 'sRGB'
    im.pixels.foreach_set(np.clip(rgba, 0.0, 1.0).astype(np.float32).ravel())
    im.pack()
    return im


def apply_procedural_pbr(mat, kind, base_hex, rough=0.84, metal=0.0, nrm_strength=0.58, seed=10):
    nt = mat.node_tree
    bsdf = next((n for n in nt.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not bsdf:
        return
    n = 512
    rng = np.random.default_rng(seed)
    base = hex_to_srgb(base_hex)
    fbm = tileable_fbm(n, seed)
    fine = rng.normal(0.0, 0.016, (n, n)).astype(np.float32)
    rgba = np.ones((n, n, 4), dtype=np.float32)
    hmap = fbm.copy()

    if kind == 'terracotta_tiles':
        yy, xx = np.mgrid[0:n, 0:n]
        cols, rows = 10, 6
        cw, rh = n / cols, n / rows
        cx = (xx % cw) / cw
        cy = (yy % rh) / rh
        ci = (xx / cw).astype(np.int32)
        ri = (yy / rh).astype(np.int32)
        # Profil bombé de tuiles canal + recouvrement horizontal
        arch = np.sin(cx * math.pi)
        overlap = np.clip((cy - 0.06) / 0.10, 0.0, 1.0)
        tile_var = (((ci * 37 + ri * 83) % 19) / 19.0 - 0.5) * 0.14
        moss = np.clip((fbm - 0.75) * 3.0, 0.0, 1.0)
        col = base[None, None, :] + tile_var[:, :, None] * np.array([1.0, 0.65, 0.45], dtype=np.float32)
        col = col * (0.82 + 0.24 * arch[:, :, None]) * (0.78 + 0.22 * overlap[:, :, None])
        col = col * (1.0 - 0.16 * moss[:, :, None]) + np.array([0.34, 0.30, 0.20], dtype=np.float32) * (0.16 * moss[:, :, None])
        rgba[:, :, :3] = col + fine[:, :, None] * 0.65
        hmap = arch * 0.70 + overlap * 0.20 + fbm * 0.10

    elif kind == 'plaster':
        trowel = 0.65 * fbm + 0.35 * np.clip(0.5 + fine * 5.5, 0.0, 1.0)
        rgba[:, :, :3] = base[None, None, :] + (trowel - 0.5)[:, :, None] * 0.085
        hmap = trowel

    elif kind == 'stone':
        rgba[:, :, :3] = base[None, None, :] + (fbm - 0.5)[:, :, None] * 0.11 + fine[:, :, None]
        hmap = fbm * 0.75 + np.clip(0.5 + fine * 5.0, 0.0, 1.0) * 0.25

    elif kind == 'foliage':
        leaves = 0.6 * fbm + 0.4 * tileable_fbm(n, seed + 99)
        col = base[None, None, :] + (leaves - 0.5)[:, :, None] * np.array([0.12, 0.18, 0.08], dtype=np.float32)
        rgba[:, :, :3] = col + fine[:, :, None] * 0.8
        hmap = leaves

    for lk in list(bsdf.inputs['Base Color'].links):
        nt.links.remove(lk)
    alb = pack_img(f'{mat.name}_{kind}_alb', rgba, is_data=False)
    ta = nt.nodes.new('ShaderNodeTexImage')
    ta.image = alb
    nt.links.new(ta.outputs['Color'], bsdf.inputs['Base Color'])

    for lk in list(bsdf.inputs['Normal'].links):
        nt.links.remove(lk)
    nrm = pack_img(f'{mat.name}_{kind}_nrm', height_to_normal(hmap, 2.5), is_data=True)
    tn = nt.nodes.new('ShaderNodeTexImage')
    tn.image = nrm
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nm.inputs['Strength'].default_value = nrm_strength
    nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])

    bsdf.inputs['Roughness'].default_value = rough
    bsdf.inputs['Metallic'].default_value = metal


def ensure_cubic_uvs(obj, scale=0.45):
    me = obj.data
    if not me.uv_layers:
        uv_l = me.uv_layers.new(name='UVMap')
    else:
        uv_l = me.uv_layers.active
    for poly in me.polygons:
        nrm = poly.normal
        ax = max(range(3), key=lambda a: abs(nrm[a]))
        sgn = 1.0 if nrm[ax] >= 0 else -1.0
        for li in poly.loop_indices:
            p = me.vertices[me.loops[li].vertex_index].co
            u, v = (p.y * sgn, p.z) if ax == 0 else ((-p.x * sgn, p.z) if ax == 1 else (p.x * sgn, p.y))
            uv_l.data[li].uv = (u * scale, v * scale)


def upgrade_building(filename, config):
    src_path = MODELS / filename
    lod1_path = MODELS / filename.replace('.glb', '_lod1.glb')
    bak_path = BACKUPS / filename.replace('.glb', '_v1_backup.glb')
    if not bak_path.exists():
        shutil.copyfile(src_path, bak_path)

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=str(bak_path))
    bpy.context.view_layer.update()

    # Appliquer les transformations d'objet pour obtenir des AABB propres (zéro min_z négatif artificiel)
    bpy.ops.object.select_all(action='DESELECT')
    for o in bpy.context.scene.objects:
        if o.type == 'MESH':
            o.select_set(True)
    if bpy.context.selected_objects:
        bpy.context.view_layer.objects.active = bpy.context.selected_objects[0]
        bpy.ops.object.transform_apply(location=False, rotation=True, scale=True)

    # S'assurer qu'aucun matériau n'a KHR_materials_transmission + améliorer matériaux plats
    re_uv_mats = set()
    for mat in list(bpy.data.materials):
        if not mat.use_nodes or not mat.node_tree:
            continue
        bsdf = next((n for n in mat.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bsdf:
            continue
        for inp in ('Transmission Weight', 'Transmission'):
            if inp in bsdf.inputs:
                bsdf.inputs[inp].default_value = 0.0

        spec = config.get(mat.name)
        if not spec:
            # Garder les textures existantes intactes, juste s'assurer que les vitrages alpha restent propres
            if bsdf.inputs['Alpha'].default_value < 0.95:
                mat.use_backface_culling = False
                if hasattr(mat, 'blend_method'):
                    mat.blend_method = 'BLEND'
            continue

        mode = spec['mode']
        if mode in ('terracotta_tiles', 'plaster', 'stone', 'foliage'):
            apply_procedural_pbr(
                mat, mode, spec['hex'],
                rough=spec.get('rough', 0.84),
                metal=spec.get('metal', 0.0),
                nrm_strength=spec.get('nrm', 0.6),
                seed=spec.get('seed', 10),
            )
            re_uv_mats.add((mat.name, spec.get('uv_scale', 0.45)))
        elif mode == 'metal':
            bsdf.inputs['Base Color'].default_value = (*srgb_to_linear(spec['hex']), 1.0)
            bsdf.inputs['Roughness'].default_value = spec.get('rough', 0.36)
            bsdf.inputs['Metallic'].default_value = spec.get('metal', 0.74)
        elif mode == 'glow':
            bsdf.inputs['Base Color'].default_value = (*srgb_to_linear(spec['hex']), 1.0)
            bsdf.inputs['Emission Color'].default_value = (*srgb_to_linear(spec['hex']), 1.0)
            bsdf.inputs['Emission Strength'].default_value = spec.get('strength', 0.9)
            bsdf.inputs['Roughness'].default_value = 0.25
        elif mode == 'glass':
            bsdf.inputs['Base Color'].default_value = (*srgb_to_linear(spec['hex']), 1.0)
            bsdf.inputs['Roughness'].default_value = 0.07
            bsdf.inputs['Metallic'].default_value = 0.22
            bsdf.inputs['Alpha'].default_value = spec.get('alpha', 0.38)
            if hasattr(mat, 'blend_method'):
                mat.blend_method = 'BLEND'
            mat.use_backface_culling = False

    re_uv_dict = dict(re_uv_mats)
    for o in bpy.context.scene.objects:
        if o.type != 'MESH' or not o.data.materials:
            continue
        m0 = o.data.materials[0]
        if m0 and m0.name in re_uv_dict:
            ensure_cubic_uvs(o, scale=re_uv_dict[m0.name])

    # Export LOD0 HQ (Draco + WebP)
    bpy.ops.object.select_all(action='SELECT')
    bpy.ops.export_scene.gltf(
        filepath=str(src_path),
        use_selection=True,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_image_format='WEBP',
        export_image_quality=82,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )

    # Export LOD1 léger
    for o in bpy.context.scene.objects:
        if o.type == 'MESH' and len(o.data.polygons) > 1000:
            mod = o.modifiers.new('LOD1', 'DECIMATE')
            mod.ratio = 0.45
    bpy.ops.export_scene.gltf(
        filepath=str(lod1_path),
        use_selection=True,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials='EXPORT',
        export_image_format='WEBP',
        export_image_quality=74,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f'[COMMERCES_HQ] {filename}: lod0={src_path.stat().st_size/1024:.1f}KB lod1={lod1_path.stat().st_size/1024:.1f}KB')


PHARMACIE_CFG = {
    'Material_23': {'mode': 'terracotta_tiles', 'hex': '#ab5837', 'rough': 0.80, 'nrm': 0.72, 'uv_scale': 0.42, 'seed': 101},
    'Material_2': {'mode': 'stone', 'hex': '#c8c0b0', 'rough': 0.86, 'nrm': 0.50, 'uv_scale': 0.35, 'seed': 102},
    'Material_20': {'mode': 'plaster', 'hex': '#eae3d4', 'rough': 0.84, 'nrm': 0.42, 'uv_scale': 0.32, 'seed': 103},
    'Material_17': {'mode': 'metal', 'hex': '#283038', 'rough': 0.36, 'metal': 0.72},
    'Material_19': {'mode': 'metal', 'hex': '#1f3b2e', 'rough': 0.44, 'metal': 0.25},
    'Material_21': {'mode': 'metal', 'hex': '#223e31', 'rough': 0.42, 'metal': 0.25},
    'Material_28': {'mode': 'glow', 'hex': '#18d468', 'strength': 1.25},  # Croix lumineuse verte pharmacie
    'Material_5': {'mode': 'glow', 'hex': '#fff4dc', 'strength': 0.65},   # Éclairage plafond intérieur
    'Material_18': {'mode': 'glass', 'hex': '#182b36', 'alpha': 0.46},
    'Material_26': {'mode': 'glass', 'hex': '#8ec2de', 'alpha': 0.30},
}

CREDIT_AGRICOLE_CFG = {
    'Material_29': {'mode': 'terracotta_tiles', 'hex': '#aa5736', 'rough': 0.80, 'nrm': 0.74, 'uv_scale': 0.46, 'seed': 201},
    'Material_1': {'mode': 'stone', 'hex': '#c7bfb0', 'rough': 0.86, 'nrm': 0.50, 'uv_scale': 0.35, 'seed': 202},
    'Material_12': {'mode': 'plaster', 'hex': '#eae3d5', 'rough': 0.82, 'nrm': 0.42, 'uv_scale': 0.32, 'seed': 203},
    'Material_13': {'mode': 'metal', 'hex': '#323a42', 'rough': 0.36, 'metal': 0.74},
    'Material_25': {'mode': 'glow', 'hex': '#0eb878', 'strength': 0.55},  # Enseigne verte Crédit Agricole
    'Material_20': {'mode': 'glow', 'hex': '#fff3da', 'strength': 0.65},  # Plafonniers intérieurs
    'Material_27': {'mode': 'glow', 'hex': '#fff3da', 'strength': 0.85},
    'Material_38': {'mode': 'foliage', 'hex': '#44763d', 'rough': 0.80, 'nrm': 0.55, 'uv_scale': 1.2, 'seed': 204},
    'Material_39': {'mode': 'foliage', 'hex': '#366131', 'rough': 0.82, 'nrm': 0.55, 'uv_scale': 1.2, 'seed': 205},
    'Material_42': {'mode': 'foliage', 'hex': '#4c8044', 'rough': 0.78, 'nrm': 0.55, 'uv_scale': 1.2, 'seed': 206},
    'Material_4': {'mode': 'glass', 'hex': '#1a303c', 'alpha': 0.44},
    'Material_14': {'mode': 'glass', 'hex': '#8dc8d4', 'alpha': 0.28},
}

if __name__ == '__main__':
    upgrade_building('pharmacie_sanguinet.glb', PHARMACIE_CFG)
    upgrade_building('credit_agricole_sanguinet.glb', CREDIT_AGRICOLE_CFG)
    print('COMMERCES_HQ_COMPLETE')
