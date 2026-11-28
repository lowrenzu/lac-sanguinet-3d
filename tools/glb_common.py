"""Outils communs aux générateurs de monuments (poste de secours de Caton, église Saint-Sauveur).

Builder accumule des triangles par « classe de matériau » (pierre, toit, bois, verre…), calcule des UV en
mètres par projection selon la normale (1 unité UV = 1 m), et écrit un GLB multi-mesh : un mesh par classe,
nommé d'après la classe, avec POSITION + COLOR_0 (teinte linéaire) + TEXCOORD_0. Côté application,
src/landmarks.js associe à chaque classe une texture générée (canvas) qui se multiplie à la teinte.
"""
import json
import struct
import numpy as np


def lin(c):
    c = np.asarray(c, float) / 255.0
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


class Col(np.ndarray):
    """triplet de couleur linéaire 0..255 qui porte sa classe de matériau."""
    cls = None

    def __array_finalize__(self, obj):
        self.cls = getattr(obj, 'cls', None)


CLASS_OF = {}          # '#rrggbb' -> classe ; rempli par chaque script


def make_hx(rng):
    def hx(h, jitter=0.0, _rng=None, cls=None):
        key = h.lstrip('#').lower()
        c = np.array([int(key[i:i + 2], 16) for i in (0, 2, 4)], float)
        if jitter:
            c = np.clip(c * (1 + (rng.random() - 0.5) * 2 * jitter), 0, 255)
        out = (lin(c) * 255.0).view(Col)
        out.cls = cls or CLASS_OF.get('#' + key)
        return out
    return hx


class Builder:
    def __init__(self, default_cls='misc'):
        self.default = default_cls
        self.cls = None                       # forçage explicite (prioritaire sur la couleur)
        self.parts = {}                       # classe -> {'V':[], 'F':[], 'C':[], 'n':0}

    def _cls(self, col):
        return self.cls or getattr(col, 'cls', None) or self.default

    def _add(self, pts, faces, cols, cls):
        pts = np.asarray(pts, float)
        faces = np.asarray(faces, int)
        cols = np.asarray(cols, float)
        # normales de sommet -> projection UV dominante
        fn = np.cross(pts[faces[:, 1]] - pts[faces[:, 0]], pts[faces[:, 2]] - pts[faces[:, 0]])
        vn = np.zeros_like(pts)
        for k in range(3):
            np.add.at(vn, faces[:, k], fn)
        a = np.abs(vn)
        uv = np.empty((len(pts), 2))
        top = (a[:, 1] >= a[:, 0]) & (a[:, 1] >= a[:, 2])
        xdom = (~top) & (a[:, 0] >= a[:, 2])
        uv[top] = pts[top][:, [0, 2]]
        uv[xdom] = pts[xdom][:, [2, 1]]
        zdom = ~(top | xdom)
        uv[zdom] = pts[zdom][:, [0, 1]]
        p = self.parts.setdefault(cls, {'V': [], 'F': [], 'C': [], 'U': [], 'n': 0})
        p['V'].append(pts)
        p['F'].append(faces + p['n'])
        p['C'].append(cols)
        p['U'].append(uv)
        p['n'] += len(pts)

    def quad(self, a, b, c, d, col, facing=None):
        p = np.array([a, b, c, d], float)
        f = [[0, 1, 2], [0, 2, 3]]
        if facing is not None and np.dot(np.cross(p[1] - p[0], p[3] - p[0]), facing) < 0:
            f = [[0, 2, 1], [0, 3, 2]]
        self._add(p, f, np.tile(np.asarray(col), (4, 1)), self._cls(col))

    def tri(self, a, b, c, col, facing=None):
        p = np.array([a, b, c], float)
        f = [[0, 1, 2]]
        if facing is not None and np.dot(np.cross(p[1] - p[0], p[2] - p[0]), facing) < 0:
            f = [[0, 2, 1]]
        self._add(p, f, np.tile(np.asarray(col), (3, 1)), self._cls(col))

    def obox(self, c, ax, ay, az, hx_, hy, hz, col):
        c = np.array(c, float)
        axes = [(np.array(ax, float), hx_), (np.array(ay, float), hy), (np.array(az, float), hz)]
        for i in range(3):
            v, h = axes[i]
            o1, h1 = axes[(i + 1) % 3]
            o2, h2 = axes[(i + 2) % 3]
            for s in (-1, 1):
                cf = c + s * h * v
                self.quad(cf - h1 * o1 - h2 * o2, cf + h1 * o1 - h2 * o2,
                          cf + h1 * o1 + h2 * o2, cf - h1 * o1 + h2 * o2, col, facing=s * v)

    def box(self, c, size, col):
        self.obox(c, (1, 0, 0), (0, 1, 0), (0, 0, 1), size[0] / 2, size[1] / 2, size[2] / 2, col)

    def mesh(self, m, col):
        self._add(m.vertices, m.faces, np.tile(np.asarray(col), (len(m.vertices), 1)), self._cls(col))

    def grid(self, verts, faces, cols, cls):
        self._add(verts, faces, cols, cls)

    # ------------------------------------------------------------------ export GLB multi-mesh
    def export(self, path, scene_name):
        chunks, views, accs, meshes, nodes = [], [], [], [], []
        offset = 0

        def push(arr, target):
            nonlocal offset
            raw = arr.tobytes()
            pad = (-len(raw)) % 4
            views.append({'buffer': 0, 'byteOffset': offset, 'byteLength': len(raw), 'target': target})
            chunks.append(raw + b'\0' * pad)
            offset += len(raw) + pad
            return len(views) - 1

        stats = {}
        for cls, p in sorted(self.parts.items()):
            V = np.vstack(p['V']).astype(np.float32)
            F = np.vstack(p['F']).astype(np.uint32)
            C = np.clip(np.vstack(p['C']), 0, 255).astype(np.uint8)
            C = np.hstack([C, np.full((len(C), 1), 255, np.uint8)])
            U = np.vstack(p['U']).astype(np.float32)
            iv = push(F.reshape(-1), 34963)
            pv = push(V, 34962)
            cv = push(C, 34962)
            uv = push(U, 34962)
            base = len(accs)
            accs.append({'bufferView': iv, 'componentType': 5125, 'count': int(F.size), 'type': 'SCALAR'})
            accs.append({'bufferView': pv, 'componentType': 5126, 'count': len(V), 'type': 'VEC3',
                         'min': V.min(0).tolist(), 'max': V.max(0).tolist()})
            accs.append({'bufferView': cv, 'componentType': 5121, 'normalized': True, 'count': len(C), 'type': 'VEC4'})
            accs.append({'bufferView': uv, 'componentType': 5126, 'count': len(U), 'type': 'VEC2'})
            meshes.append({'name': cls, 'primitives': [{'attributes': {'POSITION': base + 1, 'COLOR_0': base + 2,
                                                                       'TEXCOORD_0': base + 3},
                                                       'indices': base, 'mode': 4, 'material': 0}]})
            nodes.append({'name': cls, 'mesh': len(meshes) - 1})
            stats[cls] = (len(V), len(F))
        binary = b''.join(chunks)
        gltf = {
            'asset': {'version': '2.0', 'generator': 'tools/glb_common.py'},
            'scene': 0,
            'scenes': [{'name': scene_name, 'nodes': list(range(len(nodes)))}],
            'nodes': nodes, 'meshes': meshes, 'accessors': accs, 'bufferViews': views,
            'buffers': [{'byteLength': len(binary)}],
            'materials': [{'name': 'landmark', 'pbrMetallicRoughness': {'baseColorFactor': [1, 1, 1, 1],
                                                                        'metallicFactor': 0, 'roughnessFactor': 0.9},
                           'doubleSided': True}],
        }
        js = json.dumps(gltf, separators=(',', ':')).encode()
        js += b' ' * ((-len(js)) % 4)
        total = 12 + 8 + len(js) + 8 + len(binary)
        with open(path, 'wb') as f:
            f.write(struct.pack('<4sII', b'glTF', 2, total))
            f.write(struct.pack('<I4s', len(js), b'JSON') + js)
            f.write(struct.pack('<I4s', len(binary), b'BIN\0') + binary)
        return stats, V_bounds(self)


def V_bounds(b):
    allv = np.vstack([v for p in b.parts.values() for v in p['V']])
    return allv.min(0), allv.max(0)
