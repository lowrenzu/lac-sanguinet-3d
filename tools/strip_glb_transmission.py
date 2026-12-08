"""Strip KHR_materials_transmission from active GLB models in public_v2/models/ (prevents 2x opaque full-scene render pass in Three.js).
Backs up each original untouched to nerf_eglise/backup_quartiers_avant/ before updating.
"""
import json
import os
import shutil
import struct
import sys

BACKUP_DIR = 'nerf_eglise/backup_quartiers_avant'


def strip_transmission(path):
    with open(path, 'rb') as f:
        magic, version, _ = struct.unpack('<III', f.read(12))
        assert magic == 0x46546C67 and version == 2
        jlen, jtype = struct.unpack('<II', f.read(8))
        assert jtype == 0x4E4F534A
        gltf = json.loads(f.read(jlen).decode('utf-8'))
        rest = f.read()

    changed = False
    for m in gltf.get('materials', []):
        ext = m.get('extensions')
        if isinstance(ext, dict) and 'KHR_materials_transmission' in ext:
            ext.pop('KHR_materials_transmission', None)
            if not ext:
                m.pop('extensions', None)
            pbr = m.setdefault('pbrMetallicRoughness', {})
            bc = list(pbr.get('baseColorFactor', [0.12, 0.20, 0.28, 0.45]))
            bc[3] = min(bc[3], 0.48)
            pbr['baseColorFactor'] = bc
            pbr['roughnessFactor'] = min(pbr.get('roughnessFactor', 0.12), 0.12)
            pbr['metallicFactor'] = max(pbr.get('metallicFactor', 0.25), 0.25)
            m['alphaMode'] = 'BLEND'
            if m.get('doubleSided'):
                m['doubleSided'] = False
            changed = True

    for key in ('extensionsUsed', 'extensionsRequired'):
        if key in gltf and 'KHR_materials_transmission' in gltf[key]:
            gltf[key] = [e for e in gltf[key] if e != 'KHR_materials_transmission']
            if not gltf[key]:
                gltf.pop(key, None)
            changed = True

    if not changed:
        print(f'[SKIP] {path}')
        return

    os.makedirs(BACKUP_DIR, exist_ok=True)
    bk = os.path.join(BACKUP_DIR, os.path.basename(path))
    if not os.path.exists(bk):
        shutil.copy2(path, bk)

    jbytes = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    while len(jbytes) % 4 != 0:
        jbytes += b' '
    total = 12 + 8 + len(jbytes) + len(rest)
    with open(path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total))
        f.write(struct.pack('<II', len(jbytes), 0x4E4F534A))
        f.write(jbytes)
        f.write(rest)
    print(f'[OK] stripped KHR_materials_transmission -> {path}')


if __name__ == '__main__':
    targets = sys.argv[1:] or [
        'public_v2/models/explorer_car.glb',
        'public_v2/models/car_ferrari_testarossa.glb',
        'public_v2/models/explorer_roadster.glb',
        'public_v2/models/car_mercedes_w202.glb',
        'public_v2/models/car_sanguinet_cabrio.glb',
    ]
    for t in targets:
        if os.path.exists(t):
            strip_transmission(t)
