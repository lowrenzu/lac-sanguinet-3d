"""Split & optimize Port de Beaurivage GLB into LOD0 + LOD1 pairs <= 2048 KB each:
  - public_v2/models/port_beaurivage_port.glb       (LOD0: port, dike, boats, pier, ramp, roads, houses, car exteriors — NO transmission, NO invisible Int* car interiors, NO water plane)
  - public_v2/models/port_beaurivage_port_lod1.glb  (LOD1 > 340 m: macro port/dike/pier/boats/houses/roads, ~17 draw calls)
  - public_v2/models/port_beaurivage_veg.glb        (LOD0: GPU-instanced trees/bushes + roseau + lierre + feuillage)
  - public_v2/models/port_beaurivage_veg_lod1.glb   (LOD1 > 340 m: main tree canopies only, ~9 draw calls)

Eliminates:
  - KHR_materials_transmission (prevented 2x full-scene opaque render pass in Three.js!)
  - KHR_materials_clearcoat / ior / specular (downgrades tiny parts from MeshPhysicalMaterial to lean MeshStandardMaterial)
  - doubleSided on alphaMode=BLEND glass/light parts (prevents 2x back+front pass)
  - ~66 invisible car interior nodes (Int*, leather, carpet, stitches, ambient lights)
Reads from nerf_eglise/backup_quartiers_avant/port_beaurivage.glb when present for idempotency.
"""
import argparse
import io
import json
import os
import shutil
import struct
from PIL import Image

ORIG = 'public_v2/models/port_beaurivage.glb'
BACKUP = 'nerf_eglise/backup_quartiers_avant/port_beaurivage.glb'
OUT_PORT = 'public_v2/models/port_beaurivage_port.glb'
OUT_PORT_LOD1 = 'public_v2/models/port_beaurivage_port_lod1.glb'
OUT_VEG = 'public_v2/models/port_beaurivage_veg.glb'
OUT_VEG_LOD1 = 'public_v2/models/port_beaurivage_veg_lod1.glb'

VEG_KEYWORDS = (
    'pine', 'oak', 'locust', 'hornbeam', 'hazel', 'poplar', 'bush',
    'scrub', 'thicket', 'roseau', 'lierre', 'feuillage', 'tree', 'algue',
)
VEG_LOD1_KEEP = ('pine', 'oak', 'locust', 'hornbeam', 'hazel', 'poplar')
PORT_LOD1_KEEP = (
    'asphalt', 'bache', 'beton', 'bois', 'grass', 'gravel', 'hedge', 'house_shutter',
    'mat_voilier', 'metal', 'paint', 'pieu', 'plaster', 'roof', 'sable', 'vitre',
    'boat_01_geo_boat_sh_0', 'object_0',
)
SKIP_INTERIOR_PREFIXES = ('int#', 'int_', 'int ', 'int.', 'int')
STRIP_MAT_EXTS = (
    'KHR_materials_transmission',
    'KHR_materials_clearcoat',
    'KHR_materials_ior',
    'KHR_materials_specular',
)


def read_glb(path):
    with open(path, 'rb') as f:
        magic, version, length = struct.unpack('<III', f.read(12))
        assert magic == 0x46546C67 and version == 2
        jlen, jtype = struct.unpack('<II', f.read(8))
        assert jtype == 0x4E4F534A
        gltf = json.loads(f.read(jlen).decode('utf-8'))
        blen, btype = struct.unpack('<II', f.read(8))
        assert btype == 0x004E4942
        bin_data = f.read(blen)
    return gltf, bin_data


def compress_webp(raw_bytes, max_dim=512, quality=76):
    im = Image.open(io.BytesIO(raw_bytes))
    w, h = im.size
    if max(w, h) > max_dim:
        s = max_dim / float(max(w, h))
        im = im.resize((max(4, int(round(w * s))), max(4, int(round(h * s)))), Image.LANCZOS)
    buf = io.BytesIO()
    im.save(buf, format='WEBP', quality=quality, method=6)
    out = buf.getvalue()
    return out if len(out) < len(raw_bytes) else raw_bytes


def is_car_interior(name_low):
    if name_low == 'int' or name_low.startswith(('int#', 'int.', 'int_', 'int ')):
        return True
    return any(k in name_low for k in ('carpet', 'leather', 'stitch', 'airbag', 'ambiet', 'steering', 'dashboard'))


def sanitize_material(mat):
    m = json.loads(json.dumps(mat))
    ext = m.get('extensions')
    had_transmission = False
    if isinstance(ext, dict):
        had_transmission = 'KHR_materials_transmission' in ext
        for k in STRIP_MAT_EXTS:
            ext.pop(k, None)
        if not ext:
            m.pop('extensions', None)
    if had_transmission:
        # Remplace la transmission 2-passes par un verre PBR léger à 1 passe
        pbr = m.setdefault('pbrMetallicRoughness', {})
        bc = list(pbr.get('baseColorFactor', [0.14, 0.22, 0.28, 0.45]))
        bc[3] = min(bc[3], 0.48)
        pbr['baseColorFactor'] = bc
        pbr['roughnessFactor'] = min(pbr.get('roughnessFactor', 0.14), 0.14)
        pbr['metallicFactor'] = max(pbr.get('metallicFactor', 0.22), 0.22)
        m['alphaMode'] = 'BLEND'
    if m.get('alphaMode') == 'BLEND' and m.get('doubleSided'):
        m['doubleSided'] = False
    return m


def extract_subset_glb(gltf, bin_data, kept_node_indices, out_path, max_img_dim=512, img_quality=76):
    nodes = gltf.get('nodes', [])
    meshes = gltf.get('meshes', [])
    materials = gltf.get('materials', [])
    textures = gltf.get('textures', [])
    images = gltf.get('images', [])
    samplers = gltf.get('samplers', [])
    accessors = gltf.get('accessors', [])
    bvs = gltf.get('bufferViews', [])

    used_nodes = set()
    stack = list(kept_node_indices)
    while stack:
        ni = stack.pop()
        if ni in used_nodes:
            continue
        used_nodes.add(ni)
        for ch in nodes[ni].get('children', []):
            stack.append(ch)
    used_nodes = sorted(used_nodes)
    node_map = {old: new for new, old in enumerate(used_nodes)}

    used_meshes = set()
    used_accs = set()
    used_bvs = set()
    used_mats = set()
    used_texs = set()
    used_imgs = set()
    used_samps = set()

    for ni in used_nodes:
        n = nodes[ni]
        if 'mesh' in n:
            used_meshes.add(n['mesh'])
        ext = n.get('extensions', {}).get('EXT_mesh_gpu_instancing')
        if ext:
            for ai in ext.get('attributes', {}).values():
                used_accs.add(ai)

    for mi in sorted(used_meshes):
        m = meshes[mi]
        for p in m.get('primitives', []):
            if 'material' in p:
                used_mats.add(p['material'])
            if 'indices' in p:
                used_accs.add(p['indices'])
            for ai in p.get('attributes', {}).values():
                used_accs.add(ai)
            dr = p.get('extensions', {}).get('KHR_draco_mesh_compression')
            if dr and 'bufferView' in dr:
                used_bvs.add(dr['bufferView'])

    sanitized_mats = {mati: sanitize_material(materials[mati]) for mati in used_mats}

    def collect_tex(obj):
        if isinstance(obj, dict):
            if 'index' in obj and set(obj.keys()) <= {'index', 'texCoord', 'scale', 'strength', 'extensions'}:
                if isinstance(obj['index'], int) and 0 <= obj['index'] < len(textures):
                    used_texs.add(obj['index'])
            for v in obj.values():
                collect_tex(v)
        elif isinstance(obj, list):
            for v in obj:
                collect_tex(v)

    for mati in sorted(used_mats):
        collect_tex(sanitized_mats[mati])

    for ti in sorted(used_texs):
        t = textures[ti]
        if 'source' in t:
            used_imgs.add(t['source'])
        if 'sampler' in t:
            used_samps.add(t['sampler'])
        webp = t.get('extensions', {}).get('EXT_texture_webp')
        if webp and 'source' in webp:
            used_imgs.add(webp['source'])

    for ai in sorted(used_accs):
        a = accessors[ai]
        if 'bufferView' in a:
            used_bvs.add(a['bufferView'])
        sp = a.get('sparse')
        if sp:
            if 'indices' in sp and 'bufferView' in sp['indices']:
                used_bvs.add(sp['indices']['bufferView'])
            if 'values' in sp and 'bufferView' in sp['values']:
                used_bvs.add(sp['values']['bufferView'])

    img_bv_set = set()
    for ii in sorted(used_imgs):
        im = images[ii]
        if 'bufferView' in im:
            img_bv_set.add(im['bufferView'])
            used_bvs.add(im['bufferView'])

    used_meshes = sorted(used_meshes)
    used_mats = sorted(used_mats)
    used_texs = sorted(used_texs)
    used_imgs = sorted(used_imgs)
    used_samps = sorted(used_samps)
    used_accs = sorted(used_accs)
    used_bvs = sorted(used_bvs)

    mesh_map = {o: i for i, o in enumerate(used_meshes)}
    mat_map = {o: i for i, o in enumerate(used_mats)}
    tex_map = {o: i for i, o in enumerate(used_texs)}
    img_map = {o: i for i, o in enumerate(used_imgs)}
    samp_map = {o: i for i, o in enumerate(used_samps)}
    acc_map = {o: i for i, o in enumerate(used_accs)}
    bv_map = {o: i for i, o in enumerate(used_bvs)}

    new_bin = bytearray()
    new_bvs = []
    for old_bvi in used_bvs:
        bv = dict(bvs[old_bvi])
        off = bv.get('byteOffset', 0)
        length = bv['byteLength']
        chunk = bin_data[off:off + length]
        if old_bvi in img_bv_set:
            chunk = compress_webp(chunk, max_dim=max_img_dim, quality=img_quality)
        while len(new_bin) % 4 != 0:
            new_bin.append(0)
        bv['buffer'] = 0
        bv['byteOffset'] = len(new_bin)
        bv['byteLength'] = len(chunk)
        new_bin.extend(chunk)
        new_bvs.append(bv)
    while len(new_bin) % 4 != 0:
        new_bin.append(0)

    def remap_tex_refs(obj):
        if isinstance(obj, dict):
            out = {}
            for k, v in obj.items():
                if k == 'index' and set(obj.keys()) <= {'index', 'texCoord', 'scale', 'strength', 'extensions'} and isinstance(v, int) and v in tex_map:
                    out[k] = tex_map[v]
                else:
                    out[k] = remap_tex_refs(v)
            return out
        if isinstance(obj, list):
            return [remap_tex_refs(v) for v in obj]
        return obj

    new_nodes = []
    for ni in used_nodes:
        n = json.loads(json.dumps(nodes[ni]))
        if 'children' in n:
            n['children'] = [node_map[c] for c in n['children'] if c in node_map]
        if 'mesh' in n:
            n['mesh'] = mesh_map[n['mesh']]
        ext = n.get('extensions', {}).get('EXT_mesh_gpu_instancing')
        if ext and 'attributes' in ext:
            ext['attributes'] = {k: acc_map[v] for k, v in ext['attributes'].items()}
        new_nodes.append(n)

    new_meshes = []
    draw_prims = 0
    for mi in used_meshes:
        m = json.loads(json.dumps(meshes[mi]))
        for p in m.get('primitives', []):
            draw_prims += 1
            if 'material' in p:
                p['material'] = mat_map[p['material']]
            if 'indices' in p:
                p['indices'] = acc_map[p['indices']]
            if 'attributes' in p:
                p['attributes'] = {k: acc_map[v] for k, v in p['attributes'].items()}
            dr = p.get('extensions', {}).get('KHR_draco_mesh_compression')
            if dr and 'bufferView' in dr:
                dr['bufferView'] = bv_map[dr['bufferView']]
        new_meshes.append(m)

    new_mats = [remap_tex_refs(sanitized_mats[i]) for i in used_mats]
    new_texs = []
    for ti in used_texs:
        t = json.loads(json.dumps(textures[ti]))
        if 'source' in t:
            t['source'] = img_map[t['source']]
        if 'sampler' in t:
            t['sampler'] = samp_map[t['sampler']]
        webp = t.get('extensions', {}).get('EXT_texture_webp')
        if webp and 'source' in webp:
            webp['source'] = img_map[webp['source']]
        new_texs.append(t)

    new_imgs = []
    for ii in used_imgs:
        im = json.loads(json.dumps(images[ii]))
        if 'bufferView' in im:
            im['bufferView'] = bv_map[im['bufferView']]
        new_imgs.append(im)

    new_samps = [samplers[i] for i in used_samps]
    new_accs = []
    for ai in used_accs:
        a = json.loads(json.dumps(accessors[ai]))
        if 'bufferView' in a:
            a['bufferView'] = bv_map[a['bufferView']]
        sp = a.get('sparse')
        if sp:
            if 'indices' in sp and 'bufferView' in sp['indices']:
                sp['indices']['bufferView'] = bv_map[sp['indices']['bufferView']]
            if 'values' in sp and 'bufferView' in sp['values']:
                sp['values']['bufferView'] = bv_map[sp['values']['bufferView']]
        new_accs.append(a)

    orig_roots = gltf.get('scenes', [{}])[gltf.get('scene', 0)].get('nodes', [])
    new_roots = [node_map[r] for r in orig_roots if r in node_map]

    ext_used = [e for e in gltf.get('extensionsUsed', []) if e not in STRIP_MAT_EXTS]
    ext_req = [e for e in gltf.get('extensionsRequired', []) if e not in STRIP_MAT_EXTS]

    out_gltf = {
        'asset': gltf.get('asset', {'version': '2.0'}),
        'scene': 0,
        'scenes': [{'name': 'Scene', 'nodes': new_roots}],
        'nodes': new_nodes,
        'meshes': new_meshes,
        'materials': new_mats,
        'textures': new_texs,
        'images': new_imgs,
        'samplers': new_samps,
        'accessors': new_accs,
        'bufferViews': new_bvs,
        'buffers': [{'byteLength': len(new_bin)}],
    }
    if ext_used:
        out_gltf['extensionsUsed'] = ext_used
    if ext_req:
        out_gltf['extensionsRequired'] = ext_req

    json_bytes = json.dumps(out_gltf, separators=(',', ':')).encode('utf-8')
    while len(json_bytes) % 4 != 0:
        json_bytes += b' '

    total_len = 12 + 8 + len(json_bytes) + 8 + len(new_bin)
    with open(out_path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total_len))
        f.write(struct.pack('<II', len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack('<II', len(new_bin), 0x004E4942))
        f.write(new_bin)
    print(f'[OK] {out_path:48s} {os.path.getsize(out_path)/1024:7.1f} KB  (nodes={len(new_nodes):3d} prims={draw_prims:3d} mats={len(new_mats):3d} imgs={len(new_imgs):2d})')


def main():
    parser = argparse.ArgumentParser(description='Split & optimize Port de Beaurivage GLB into LOD0/LOD1 pairs.')
    parser.add_argument('--src', default=None, help='Source GLB (defaults to public_v2/models/port_beaurivage.glb when present)')
    args = parser.parse_args()

    os.makedirs(os.path.dirname(BACKUP), exist_ok=True)
    if not os.path.exists(BACKUP) and os.path.exists(ORIG):
        shutil.copy2(ORIG, BACKUP)
        print(f'[BACKUP] {BACKUP}')
    src_path = args.src or (ORIG if os.path.exists(ORIG) else BACKUP)
    print(f'[SRC] {src_path}')

    gltf, bin_data = read_glb(src_path)
    nodes = gltf.get('nodes', [])
    meshes = gltf.get('meshes', [])
    orig_roots = gltf.get('scenes', [{}])[gltf.get('scene', 0)].get('nodes', list(range(len(nodes))))

    port_roots, port_lod1_roots = [], []
    veg_roots, veg_lod1_roots = [], []
    skipped_int = 0
    skipped_water = 0

    for ni in orig_roots:
        n = nodes[ni]
        m = meshes[n['mesh']] if 'mesh' in n else {}
        nm = (n.get('name') or m.get('name') or f'n{ni}').lower()
        if nm in ('water', 'lit'):
            skipped_water += 1
            continue
        if is_car_interior(nm):
            skipped_int += 1
            continue
        if any(k in nm for k in VEG_KEYWORDS):
            veg_roots.append(ni)
            if any(k in nm for k in VEG_LOD1_KEEP):
                veg_lod1_roots.append(ni)
        else:
            port_roots.append(ni)
            if nm in PORT_LOD1_KEEP:
                port_lod1_roots.append(ni)

    print(f'Split: port={len(port_roots)} (lod1={len(port_lod1_roots)}) veg={len(veg_roots)} (lod1={len(veg_lod1_roots)}) skipped_water_lit={skipped_water} skipped_car_interiors={skipped_int}')
    extract_subset_glb(gltf, bin_data, port_roots, OUT_PORT, max_img_dim=384, img_quality=74)
    extract_subset_glb(gltf, bin_data, port_lod1_roots, OUT_PORT_LOD1, max_img_dim=256, img_quality=72)
    extract_subset_glb(gltf, bin_data, veg_roots, OUT_VEG, max_img_dim=512, img_quality=76)
    extract_subset_glb(gltf, bin_data, veg_lod1_roots, OUT_VEG_LOD1, max_img_dim=256, img_quality=72)


if __name__ == '__main__':
    main()
