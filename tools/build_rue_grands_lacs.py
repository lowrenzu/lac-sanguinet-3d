#!/usr/bin/env python3
"""Avenue des Grands Lacs (Sanguinet) — de la mairie au rond-point : bâtiments sur leurs emprises réelles
(public/data/buildings.json), façades relevées sur Street View (mars 2025), vitrines, murets et mobilier.

Repère des GLB : mètres, X vers l'est, Z vers le sud, Y vers le haut, relatif à ORIGIN ; chaque « pièce »
(bâtiment ou élément de rue) a ses propres meshes « <pièce>_<classe> » posés à Y = 0 : le module
src/rueGrandsLacs.js les pose au sol, pièce par pièce, puis les fusionne par tronçon et par classe.

Sorties : public/models/rue_grands_lacs.glb, _lod1.glb, _lod2.glb et rueGrandsLacs.data.js (table des pièces)
Usage : python3 tools/build_rue_grands_lacs.py
"""
import json
import math
import pathlib
import sys

import numpy as np
import trimesh

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
import build_mairie_sanguinet as K  # noqa: E402  boîte à outils : murs, ouvertures, tuiles, lettrage
from glb_common import Builder  # noqa: E402

ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT = ROOT / 'public' / 'models' / 'rue_grands_lacs.glb'
DATA = ROOT / 'public' / 'data'
BUILDINGS = json.loads((DATA / 'buildings.json').read_text())
BUILDINGS = BUILDINGS if isinstance(BUILDINGS, list) else BUILDINGS['buildings']
ROADS = json.loads((DATA / 'roads_cycleways.json').read_text())

ORIGIN = np.array([4800.0, -135.0])
S0 = np.array([4900.0, -245.0])                       # début de l'avenue (côté mairie)
U = np.array([4690.0, -12.0]) - S0
U /= np.linalg.norm(U)
NW = np.array([-U[1], U[0]])                          # normale vers le nord-ouest
UP = K.UP
SK = K.SK
LOD = 0

col, pick, mix, Op, wall, fbox, fquad, bar, strip, rod = (
    K.col, K.pick, K.mix, K.Op, K.wall, K.fbox, K.fquad, K.bar, K.strip, K.rod)

# axe de la chaussée : écart latéral relevé dans roads_cycleways.json
_RC_S = [-10, 3, 14, 44, 65, 117, 139, 166, 205, 250, 274, 293, 320]
_RC_O = [0.0, -0.2, 3.1, 2.0, 1.3, 0.2, -0.5, -1.5, -3.1, -3.8, -4.4, -3.3, 2.0]


def road_off(s):
    return float(np.interp(s, _RC_S, _RC_O))


def world(s, o):
    return S0 + U * s + NW * o


def s_of(x, z):
    return float((np.array([x, z]) - S0) @ U)


def o_of(x, z):
    return float((np.array([x, z]) - S0) @ NW)


def V(p, y=0.0):
    """point (x, z) monde -> repère du GLB."""
    return np.array([p[0] - ORIGIN[0], y, p[1] - ORIGIN[1]])


def face(p0, p1, outward):
    """plan vertical entre deux points monde, normale du côté « outward » ; u croît vers la gauche du spectateur."""
    a, b = V(p0), V(p1)
    d = b - a
    n = np.array([d[2], 0, -d[0]])
    if n[0] * outward[0] + n[2] * outward[1] < 0:
        a, b = b, a
    return K.seg_face((a[0], a[2]), (b[0], b[2]))


# ------------------------------------------------------------------ murs enduits et ombrage peint
PLASTER_GAIN = 1.26        # la texture « plaster » assombrit (moyenne linéaire 0,78) : teinte compensée
_fill, _reveal = K.fill, K.reveal


def _plaster_fill(F, ua, ub, fa, fb, base, off=0.0, cls='misc'):
    _fill(F, ua, ub, fa, fb, base, off, 'plaster')


def _shaded_reveal(F, o, c):
    c = c * 0.7                                      # embrasures dans l'ombre
    c.cls = 'plaster'
    _reveal(F, o, c)


K.fill, K.reveal = _plaster_fill, _shaded_reveal
_wash = K.wash
K.wash = lambda p, base, y_foot=-99.0: _wash(p, base, y_foot)


def _clip(poly, y, keep_below):
    """découpe un polygone (lignes [x, y, z, attributs…]) par le plan horizontal y."""
    out = []
    for i in range(len(poly)):
        a, b = poly[i], poly[(i + 1) % len(poly)]
        ia = a[1] <= y + 1e-9 if keep_below else a[1] >= y - 1e-9
        ib = b[1] <= y + 1e-9 if keep_below else b[1] >= y - 1e-9
        if ia:
            out.append(a)
        if ia != ib and abs(b[1] - a[1]) > 1e-9:
            out.append(a + (b - a) * ((y - a[1]) / (b[1] - a[1])))
    return out


def _weld(A, F):
    """fusionne les sommets identiques (position, teinte, UV) : fichiers nettement plus légers."""
    _, first, inverse = np.unique(np.round(A, 3), axis=0, return_index=True, return_inverse=True)
    A = A[first]
    return {'V': [A[:, :3]], 'F': [inverse.reshape(-1)[F]], 'C': [A[:, 3:6]], 'U': [A[:, 6:8]], 'n': len(A)}


def occlude(builder, eave=None, gable=None):
    """ombrage peint dans les sommets : pied des façades et bande sous les toits ; « gable » = normale des pignons,
    qui n'ont pas d'avant-toit à cette hauteur."""
    reclass(builder)
    foot = ([-9.0, 0.0, 0.8], [0.58, 0.62, 1.0])
    top = ([0.0, 0.65], [0.62, 1.0])                 # distance sous l'égout
    for cls, part in builder.parts.items():
        V, F = np.vstack(part['V']), np.vstack(part['F'])
        C, U = np.vstack(part['C']).astype(float), np.vstack(part['U'])
        if cls == 'plaster':
            peak = np.maximum(C.max(1), 1.0)
            C = C * np.clip(250.0 / peak, 1.0, PLASTER_GAIN)[:, None]
        if LOD == 2 or cls in ('roof', 'glass', 'metal'):
            part.update(_weld(np.hstack([V, C, U]), F))
            continue
        A = np.hstack([V, C, U])
        rows, faces = [], []
        for tri in F:
            P = A[tri]
            n = np.cross(P[1, :3] - P[0, :3], P[2, :3] - P[0, :3])
            ln = np.linalg.norm(n)
            ymin, ymax = P[:, 1].min(), P[:, 1].max()
            vertical = ln > 1e-9 and abs(n[1]) / ln < 0.3
            under = (vertical and eave is not None and ymax <= eave + 0.03 and ymax > eave - 0.65
                     and (gable is None or abs(n[0] * gable[0] + n[2] * gable[1]) / ln < 0.7))
            polys = [list(P)]
            # seuls les grands aplats sont découpés ; les petits éléments sont teintés à leurs sommets
            if vertical and cls in ('plaster', 'misc', 'brick', 'boards') and ymax - ymin > 0.5:
                planes = [y for y in foot[0][1:] if ymin < y < ymax]
                if under and ymin < eave - 0.65 < ymax:
                    planes.append(eave - 0.65)
                for y in sorted(set(planes)):
                    polys = [q for poly in polys for q in (_clip(poly, y, True), _clip(poly, y, False))
                             if len(q) >= 3]
            for poly in polys:
                Q = np.array(poly)
                if vertical:
                    k = np.interp(Q[:, 1], *foot)
                    if under:
                        k = k * np.interp(eave - Q[:, 1], *top)
                    Q[:, 3:6] *= k[:, None]
                base = len(rows)
                rows.extend(Q)
                faces.extend([base, base + i, base + i + 1] for i in range(1, len(Q) - 1))
        part.update(_weld(np.array(rows), np.array(faces, int)))
    facade_uv(builder)
    TILE_UVS.clear()


# ------------------------------------------------------------------ lettres au trait supplémentaires
K.STROKES.update({
    'O': [[(0, .26), (0, .74), (.26, 1), (.74, 1), (1, .74), (1, .26), (.74, 0), (.26, 0), (0, .26)]],
    'U': [[(0, 1), (0, .24), (.26, 0), (.74, 0), (1, .24), (1, 1)]],
    'P': [[(0, 0), (0, 1), (.75, 1), (1, .82), (1, .66), (.75, .48), (0, .48)]],
    'S': [[(1, .84), (.74, 1), (.26, 1), (0, .82), (0, .66), (.26, .52), (.74, .48), (1, .34), (1, .18),
           (.74, 0), (.26, 0), (0, .16)]],
    'C': [[(1, .82), (.74, 1), (.26, 1), (0, .74), (0, .26), (.26, 0), (.74, 0), (1, .18)]],
    'H': [[(0, 0), (0, 1)], [(1, 0), (1, 1)], [(0, .52), (1, .52)]],
    'D': [[(0, 0), (0, 1), (.65, 1), (1, .7), (1, .3), (.65, 0), (0, 0)]],
})


def text(F, word, uc, y, h, w, off, c, thick):
    """mot lisible depuis la rue, centré en uc."""
    if LOD:
        return
    K.lettering(F, word, uc + w / 2, y, h, -w, off, c, thick)


# ================================================================== emprises -> cellules rectangulaires
class Footprint:
    """emprise redressée à l'équerre : grille locale (a, b) de cellules pleines ou vides."""

    def __init__(self, pts, tol=1.1, keep=None, theta=None):
        P = np.array(pts, float)
        if theta is None:
            acc = 0j
            for i in range(len(P)):
                d = P[(i + 1) % len(P)] - P[i]
                L = np.linalg.norm(d)
                acc += L ** 2 * np.exp(4j * math.atan2(d[1], d[0]))
            theta = np.angle(acc) / 4
        self.ea = np.array([math.cos(theta), math.sin(theta)])
        self.eb = np.array([-math.sin(theta), math.cos(theta)])
        Q = np.stack([P @ self.ea, P @ self.eb], 1)
        self.xs, self.ys = (self._cluster(Q[:, k], tol) for k in (0, 1))
        nx, ny = len(self.xs) - 1, len(self.ys) - 1
        self.m = np.zeros((nx, ny), bool)
        for i in range(nx):
            for j in range(ny):
                c = ((self.xs[i] + self.xs[i + 1]) / 2, (self.ys[j] + self.ys[j + 1]) / 2)
                if self._inside(c, Q) and (keep is None or keep(self.W(*c))):
                    self.m[i, j] = True

    @staticmethod
    def _cluster(v, tol):
        v = np.sort(v)
        groups = [[v[0]]]
        for x in v[1:]:
            if x - groups[-1][0] <= tol:
                groups[-1].append(x)
            else:
                groups.append([x])
        out = [float(np.mean(g)) for g in groups]
        out[0], out[-1] = float(v[0]), float(v[-1])
        return out

    @staticmethod
    def _inside(p, Q):
        x, y, inside = p[0], p[1], False
        for i in range(len(Q)):
            (x0, y0), (x1, y1) = Q[i], Q[(i + 1) % len(Q)]
            if (y0 > y) != (y1 > y) and x < x0 + (y - y0) / (y1 - y0) * (x1 - x0):
                inside = not inside
        return inside

    def W(self, a, b):
        return self.ea * a + self.eb * b

    def segments(self):
        """façades : (p0, p1, normale sortante), segments colinéaires fusionnés."""
        out = []
        m = self.m
        nx, ny = m.shape
        for axis in (0, 1):
            lines, cells = (self.xs, ny) if axis == 0 else (self.ys, nx)
            other = self.ys if axis == 0 else self.xs
            for i in range(len(lines)):
                run, side = None, 0
                for j in range(cells + 1):
                    s = 0
                    if j < cells:
                        n = nx if axis == 0 else ny
                        get = (lambda k: m[k, j]) if axis == 0 else (lambda k: m[j, k])
                        lo = get(i - 1) if i > 0 else False
                        hi = get(i) if i < n else False
                        s = 1 if lo and not hi else -1 if hi and not lo else 0
                    if s != side:
                        if side:
                            a0, a1 = other[run], other[j]
                            l = lines[i]
                            p0 = self.W(l, a0) if axis == 0 else self.W(a0, l)
                            p1 = self.W(l, a1) if axis == 0 else self.W(a1, l)
                            out.append((p0, p1, (self.ea if axis == 0 else self.eb) * side))
                        run, side = j, s
        return out

    def rects(self, min_side=2.4, min_new=7.0):
        """rectangles maximaux (a0, a1, b0, b1) couvrant l'emprise, des plus grands aux plus petits."""
        m = self.m
        nx, ny = m.shape
        S = np.zeros((nx + 1, ny + 1), int)
        S[1:, 1:] = m.cumsum(0).cumsum(1)
        full = lambda i0, i1, j0, j1: S[i1, j1] - S[i0, j1] - S[i1, j0] + S[i0, j0] == (i1 - i0) * (j1 - j0)
        cand = []
        for i0 in range(nx):
            for i1 in range(i0 + 1, nx + 1):
                for j0 in range(ny):
                    for j1 in range(j0 + 1, ny + 1):
                        if not full(i0, i1, j0, j1):
                            continue
                        grow = ((i0 > 0 and full(i0 - 1, i1, j0, j1)) or (i1 < nx and full(i0, i1 + 1, j0, j1))
                                or (j0 > 0 and full(i0, i1, j0 - 1, j1)) or (j1 < ny and full(i0, i1, j0, j1 + 1)))
                        if not grow:
                            w, h = self.xs[i1] - self.xs[i0], self.ys[j1] - self.ys[j0]
                            cand.append((w * h, i0, i1, j0, j1))
        cand.sort(reverse=True)
        area = np.outer(np.diff(self.xs), np.diff(self.ys))
        done = np.zeros_like(m)
        out = []
        for _, i0, i1, j0, j1 in cand:
            w, h = self.xs[i1] - self.xs[i0], self.ys[j1] - self.ys[j0]
            new = area[i0:i1, j0:j1][~done[i0:i1, j0:j1]].sum()
            if min(w, h) >= min_side and new >= min_new:
                out.append((self.xs[i0], self.xs[i1], self.ys[j0], self.ys[j1]))
                done[i0:i1, j0:j1] = True
        if not out and cand:
            _, i0, i1, j0, j1 = cand[0]
            out.append((self.xs[i0], self.xs[i1], self.ys[j0], self.ys[j1]))
            done[i0:i1, j0:j1] = True
        rest = [(self.xs[i], self.xs[i + 1], self.ys[j], self.ys[j + 1])
                for i in range(nx) for j in range(ny) if m[i, j] and not done[i, j]]
        return out, rest

    def corners(self):
        pts = []
        for p0, p1, _ in self.segments():
            pts += [p0, p1]
        return pts


# ================================================================== toitures
TRIMW = '#e9e4d8'


def tiles(e0, e1, r0, r1, rows=None):
    """tuiles canal, maillage allégé par rapport aux monuments (rue vue de plus loin)."""
    slope = max(np.linalg.norm(r0 - e0), np.linalg.norm(r1 - e1))
    K.tile_roof(e0, e1, r0, r1, rows=rows or max(2, int(round(slope / 2.2))), pitch=(0.62, 1.9, 0.62)[LOD])
    _tile_uv(e0, e1, r0, r1)


def _tile_uv(e0, e1, r0, r1):
    """UV du dernier pan : u = colonne de tuiles de la géométrie, v = distance dans la pente (mètres)."""
    e0, e1, r0, r1 = (np.array(p, float) for p in (e0, e1, r0, r1))
    part = K.B.parts['roof']
    count = len(part['V'][-1])
    length = np.linalg.norm(e1 - e0)
    pitch = (0.62, 1.9, 0.62)[LOD]
    nu = max(1, int(math.ceil(length / 7.0))) if LOD == 2 else max(2, int(round(length / pitch)) * 2)
    rows = count // (nu + 1) - 1
    ref = r0 if np.linalg.norm(r0 - e0) > 1e-4 else r1
    height = np.linalg.norm(np.cross(e1 - e0, ref - e0)) / max(length, 1e-6)
    per_step = 0.5 if LOD == 0 else length / nu / 0.62
    j, i = np.meshgrid(np.arange(nu + 1), np.arange(rows + 1))
    uv = np.stack([j.ravel() * per_step + 0.5, i.ravel() / max(rows, 1) * height], 1)
    part['U'][-1] = uv
    TILE_UVS.append(uv)


# ------------------------------------------------------------------ matières « photo » : brique, bardage, UV de façade
TILE_UVS = []
RECLASS = (('misc', '#a4533c', 'brick'), ('misc', '#a4573f', 'brick'), ('plaster', '#a8654c', 'brick'),
           ('plaster', '#b0834f', 'boards'), ('woodh', '#6e3f2a', 'boards'))


def reclass(builder):
    """déplace les triangles de brique et de bardage vers leur classe de matériau."""
    tile_ids = {id(u) for u in TILE_UVS}
    for U in builder.parts.get('roof', {}).get('U', []):       # faîtages, génoises : zone unie de la texture
        if id(U) not in tile_ids:
            U[:] = U * 0.05 + np.array([0.5, 0.18])
    moved = {}
    for src, hexa, dst in RECLASS:
        part = builder.parts.get(src)
        if not part:
            continue
        T = np.array(col(hexa, 'misc', 0.0), float)
        for k in range(len(part['V'])):
            C = np.asarray(part['C'][k], float)
            s = C @ T / (T @ T)
            hit = (np.linalg.norm(C - s[:, None] * T, axis=1) < 0.09 * np.maximum(s, 1e-6) * np.linalg.norm(T)) \
                & (s > 0.4) & (s < 1.35)
            F = np.asarray(part['F'][k])
            base = F.min() if len(F) else 0
            local = F - base
            if not len(F) or not hit[local].all(1).any():
                continue
            mask = hit[local].all(1)
            used, inv = np.unique(local[mask], return_inverse=True)
            colours = C[used]
            if dst == 'brick':                                 # la texture porte la couleur : on ne garde que l'ombre
                colours = np.repeat((235.0 * np.clip(s[used], 0.5, 1.08))[:, None], 3, 1)
            elif src == 'plaster':
                colours = colours * np.clip(250.0 / np.maximum(colours.max(1), 1.0), 1.0, PLASTER_GAIN)[:, None]
            moved.setdefault(dst, []).append((np.asarray(part['V'][k])[used], inv.reshape(-1, 3), colours,
                                              np.asarray(part['U'][k])[used]))
            part['F'][k] = F[~mask]
    for dst, chunks in moved.items():
        part = builder.parts.setdefault(dst, {'V': [], 'F': [], 'C': [], 'U': [], 'n': 0})
        for V, F, C, U in chunks:
            part['V'].append(V)
            part['F'].append(F + part['n'])
            part['C'].append(C)
            part['U'].append(U)
            part['n'] += len(V)
    for cls in list(builder.parts):                            # sommets devenus inutiles
        part = builder.parts[cls]
        F = np.vstack(part['F'])
        if not len(F):
            del builder.parts[cls]
            continue
        used, inv = np.unique(F, return_inverse=True)
        V, C, U = (np.vstack(part[n])[used] for n in ('V', 'C', 'U'))
        part.update({'V': [V], 'F': [inv.reshape(-1, 3)], 'C': [C], 'U': [U], 'n': len(used)})


def facade_uv(builder):
    """sur les murs, UV en mètres le long de la façade (u) et en hauteur (v) : pas d'étirement sur les murs biais."""
    for cls in ('plaster', 'brick', 'boards'):
        part = builder.parts.get(cls)
        if not part:
            continue
        V, C, U = (np.vstack(part[n]).astype(float) for n in ('V', 'C', 'U'))
        F = np.vstack(part['F'])
        A = np.hstack([V, C, U])[F]                            # un sommet par coin
        n = np.cross(A[:, 1, :3] - A[:, 0, :3], A[:, 2, :3] - A[:, 0, :3])
        ln = np.maximum(np.linalg.norm(n, axis=1), 1e-12)
        wall_face = np.abs(n[:, 1]) / ln < 0.35
        t = np.stack([n[:, 2], np.zeros(len(n)), -n[:, 0]], 1)
        t /= np.maximum(np.linalg.norm(t, axis=1), 1e-12)[:, None]
        t = np.round(t, 3)
        flip = (t[:, 0] < 0) | ((t[:, 0] == 0) & (t[:, 2] < 0))
        t[flip] *= -1
        u = np.einsum('mkj,mj->mk', A[:, :, :3], t)
        A[wall_face, :, 6] = u[wall_face]
        A[wall_face, :, 7] = A[wall_face, :, 1]
        flat = A.reshape(-1, 8)
        part.update(_weld(flat, np.arange(len(flat)).reshape(-1, 3)))


def cap(a, b):
    if LOD:
        return
    a, b = np.array(a, float), np.array(b, float)
    L = np.linalg.norm(b - a)
    if L < 0.05:
        return
    n = max(1, int(L / 1.1))
    ay = (b - a) / L
    ax = np.cross(ay, UP)
    ax = ax / np.linalg.norm(ax) if np.linalg.norm(ax) > 1e-6 else np.array([0, 0, 1.0])
    for i in range(n):
        p0, p1 = a + (b - a) * (i / n), a + (b - a) * ((i + 1.02) / n)
        K.B.obox((p0 + p1) / 2 + UP * 0.07, ax, ay, np.cross(ax, ay), 0.13, np.linalg.norm(p1 - p0) / 2, 0.06,
                 pick(K.GENOISE, 'roof', 0.1))


def hip_roof(fp, r, eave, slope, over, soffit_col='#a98f70'):
    a0, a1, b0, b1 = r[0] - over, r[1] + over, r[2] - over, r[3] + over
    P = lambda a, b, y: V(fp.W(a, b), y)
    low = eave - over * slope * 0.55
    c00, c10, c11, c01 = P(a0, b0, low), P(a1, b0, low), P(a1, b1, low), P(a0, b1, low)
    la, lb = a1 - a0, b1 - b0
    h = min(la, lb) / 2
    top = low + h * slope
    if la >= lb:
        r0, r1 = P(a0 + h, (b0 + b1) / 2, top), P(a1 - h, (b0 + b1) / 2, top)
        faces = ((c00, c10, r0, r1), (c11, c01, r1, r0), (c01, c00, r0, r0), (c10, c11, r1, r1))
        ridges = ((c00, r0), (c01, r0), (c10, r1), (c11, r1), (r0, r1))
    else:
        r0, r1 = P((a0 + a1) / 2, b0 + h, top), P((a0 + a1) / 2, b1 - h, top)
        faces = ((c00, c01, r0, r1), (c11, c10, r1, r0), (c10, c00, r0, r0), (c01, c11, r1, r1))
        ridges = ((c00, r0), (c10, r0), (c01, r1), (c11, r1), (r0, r1))
    for f in faces:
        tiles(*f)
    for p, q in ridges:
        cap(p, q)
    if LOD == 0:
        d = UP * -0.03
        K.B.quad(c00 + d, c10 + d, c11 + d, c01 + d, col(soffit_col, 'woodh'), facing=-UP)


def gable_roof(fp, r, eave, slope, over, ridge_axis, wall_col, rake='#7d5a41'):
    """deux pans ; ridge_axis = 0 (faîte selon a) ou 1 (faîte selon b)."""
    if ridge_axis == 0:
        l0, l1, s0, s1 = r
        P = lambda l, s, y: V(fp.W(l, s), y)
    else:
        s0, s1, l0, l1 = r
        P = lambda l, s, y: V(fp.W(s, l), y)
    sm, half = (s0 + s1) / 2, (s1 - s0) / 2
    top = eave + half * slope
    low = eave - over * slope
    L0, L1 = l0 - over * 0.8, l1 + over * 0.8
    r0, r1 = P(L0, sm, top), P(L1, sm, top)
    for sg in (-1, 1):
        se = sm + sg * (half + over)
        e0, e1 = P(L0, se, low), P(L1, se, low)
        tiles(e0, e1, r0, r1)
        if LOD < 2:
            K.B.quad(e0 - UP * 0.03, e1 - UP * 0.03, r1 - UP * 0.03, r0 - UP * 0.03,
                     col('#a98f70', 'woodh'), facing=-UP)
            rod(e0, r0, 0.14, col(rake, 'woodh'))
            rod(e1, r1, 0.14, col(rake, 'woodh'))
            rod(e0, e1, 0.11, col(rake, 'woodh'))
    cap(r0, r1)
    for l, sg in ((l0, -1), (l1, 1)):
        n = P(l + sg, sm, 0) - P(l, sm, 0)
        K.B.tri(P(l, s0, eave), P(l, s1, eave), P(l, sm, top - 0.04), col(wall_col, 'plaster', 0.01), facing=n)


def curved_roof(fp, r, eave, rise, over, ridge_axis, wall_col):
    """pignon bombé des maisons arcachonnaises."""
    if ridge_axis == 0:
        l0, l1, s0, s1 = r
        P = lambda l, s, y: V(fp.W(l, s), y)
    else:
        s0, s1, l0, l1 = r
        P = lambda l, s, y: V(fp.W(s, l), y)
    sm, half = (s0 + s1) / 2, (s1 - s0) / 2
    n = (14, 8, 4)[LOD]
    prof = lambda t: eave + rise * (1 - abs(t) ** 1.8)
    L0, L1 = l0 - over, l1 + over
    for i in range(n):
        t0, t1 = -1.12 + 2.24 * i / n, -1.12 + 2.24 * (i + 1) / n
        y0, y1 = prof(t0), prof(t1)
        lo, hi = ((t0, y0), (t1, y1)) if y0 <= y1 else ((t1, y1), (t0, y0))
        tiles(P(L0, sm + lo[0] * half, lo[1] + 0.06), P(L1, sm + lo[0] * half, lo[1] + 0.06),
              P(L0, sm + hi[0] * half, hi[1] + 0.06), P(L1, sm + hi[0] * half, hi[1] + 0.06), rows=1)
        if LOD < 2:                                  # sous-face : sans elle, le soleil perçait entre les rangs
            K.B.quad(P(L0, sm + t0 * half, y0 + 0.02), P(L1, sm + t0 * half, y0 + 0.02),
                     P(L1, sm + t1 * half, y1 + 0.02), P(L0, sm + t1 * half, y1 + 0.02),
                     col('#a98f70', 'woodh'), facing=-UP)
        for l, sg in ((L0, -1), (L1, 1)):
            rod(P(l, sm + t0 * half, y0), P(l, sm + t1 * half, y1), 0.15, col('#8a4c36', 'woodh'))
    for l, sg in ((l0, -1), (l1, 1)):
        nrm = P(l + sg, sm, 0) - P(l, sm, 0)
        for i in range(n):
            t0, t1 = -1 + 2 * i / n, -1 + 2 * (i + 1) / n
            K.B.quad(P(l, sm + t0 * half, eave), P(l, sm + t1 * half, eave), P(l, sm + t1 * half, prof(t1)),
                     P(l, sm + t0 * half, prof(t0)), col(wall_col, 'plaster', 0.008), facing=nrm)


def flat_roof(fp, r, eave, c='#c9c6bd', edge='#4e565c'):
    a0, a1, b0, b1 = r
    P = lambda a, b, y: V(fp.W(a, b), y)
    K.B.quad(P(a0, b0, eave + 0.02), P(a1, b0, eave + 0.02), P(a1, b1, eave + 0.02), P(a0, b1, eave + 0.02),
             col(c, 'misc'), facing=UP)


# ================================================================== éléments de façade
def shutters(F, o, c):
    w = min(0.46, o.w * 0.45)
    cc = col(c, 'paint')
    for u0, u1 in ((o.ua - w - 0.04, o.ua - 0.04), (o.ub + 0.04, o.ub + w + 0.04)):
        if LOD == 2:
            return
        fbox(F, u0, u1, o.y0, o.y0 + o.h, 0.02, 0.065, cc)
        if not LOD:
            for k in range(1, 7):
                y = o.y0 + o.h * k / 7
                strip(F, u0 + 0.04, y, u1 - 0.04, y, 0.022, 0.068, cc * 0.7)


def rolling(F, o, c, frac=0.42):
    """volet roulant partiellement baissé."""
    off = (-o.depth + 0.09) if not LOD else 0.06
    if LOD == 2:
        off = 0.17
    fquad(F, [(o.ua, o.y0 + o.h * (1 - frac)), (o.ub, o.y0 + o.h * (1 - frac)), (o.ub, o.y0 + o.h),
              (o.ua, o.y0 + o.h)], col(c, 'paint'), off)


def quoins(F, ua, ub, y0, y1, outer_only=0):
    """chaînage brique et pierre alternées (école)."""
    brick, stone = '#a4533c', '#e6ddc8'
    if LOD == 2:
        return
    if LOD == 1:
        for u, sg in ((ua, -1), (ub, 1)):
            strip(F, u + sg * 0.12, y0, u + sg * 0.12, y1, 0.22, 0.05, col('#b9806a', 'misc'))
        return
    n = max(1, int((y1 - y0) / 0.22))
    h = (y1 - y0) / n
    for i in range(n):
        w = 0.34 if i % 2 else 0.2
        c = col(brick if (i // 2) % 2 == 0 else stone, 'misc', 0.05)
        for u, sg in ((ua, -1), (ub, 1)):
            if outer_only and sg != outer_only:
                continue
            fbox(F, min(u, u + sg * w), max(u, u + sg * w), y0 + i * h, y0 + (i + 1) * h - 0.015, 0.0, 0.035, c)


def balcony(F, u0, u1, y, depth, floor_c, rail_c, solid=False):
    if LOD == 2:
        fbox(F, u0, u1, y - 0.2, y + 0.55, 0.0, depth, col(floor_c, 'misc'))
        return
    fbox(F, u0, u1, y - 0.2, y + 0.02, 0.0, depth, col(floor_c, 'misc'))
    rc = col(rail_c, 'paint')
    G = F.shift(depth - 0.06)
    if solid:
        fbox(G, u0, u1, y, y + 0.95, -0.04, 0.05, col(floor_c, 'misc'))
        fbox(G, u0, u1, y + 0.95, y + 1.05, -0.05, 0.08, rc)
        return
    fbox(G, u0, u1, y + 0.96, y + 1.05, -0.03, 0.05, rc)
    if LOD == 1:
        fquad(G, [(u0, y + 0.15), (u1, y + 0.15), (u1, y + 0.75), (u0, y + 0.75)], rc * 0.9, 0.01)
        return
    n = max(2, int((u1 - u0) / 0.2))
    for i in range(n + 1):
        u = u0 + (u1 - u0) * i / n
        strip(G, u, y, u, y + 0.98, 0.045, 0.012, rc)
    for u in (u0, u1):
        rod(F.P(u, y + 1.0, 0.0), F.P(u, y + 1.0, depth - 0.04), 0.06, rc)


def half_timber(F, y0, y1, floor_h, c, step=1.7, cross=True):
    if LOD == 2:
        step *= 2.5
    cc = col(c, 'paint')
    n = max(1, int(round(F.L / step)))
    off = 0.03 if LOD < 2 else 0.16
    for i in range(n + 1):
        u = 0.07 + (F.L - 0.14) * i / n
        strip(F, u, y0, u, y1, 0.12, off, cc)
    y = y0
    while y < y1 + 0.01:
        strip(F, 0, y, F.L, y, 0.14, off + 0.004, cc)
        y += floor_h
    if cross and not LOD:
        for i in range(n):
            if i % 3:
                continue
            a, b = 0.07 + (F.L - 0.14) * i / n, 0.07 + (F.L - 0.14) * (i + 1) / n
            strip(F, a, y1 - floor_h, b, y1 - 0.05, 0.09, off + 0.008, cc)
            strip(F, a, y1 - 0.05, b, y1 - floor_h, 0.09, off + 0.01, cc)


def lean_to(F, u0, u1, y_top, proj, post=None):
    """auvent en appentis couvert de tuiles."""
    tiles(F.P(u0, y_top - 0.42, proj), F.P(u1, y_top - 0.42, proj), F.P(u0, y_top, 0.0), F.P(u1, y_top, 0.0),
          rows=1)
    if LOD < 2:
        fbox(F, u0, u1, y_top - 0.56, y_top - 0.46, proj - 0.1, proj - 0.02, col('#6d5342', 'woodh'))
        K.B.quad(F.P(u0, y_top - 0.45, proj), F.P(u1, y_top - 0.45, proj), F.P(u1, y_top - 0.03, 0.0),
                 F.P(u0, y_top - 0.03, 0.0), col('#a98f70', 'woodh'), facing=-UP)
    if post and LOD < 2:
        for u in (u0 + 0.12, u1 - 0.12):
            fbox(F, u - 0.08, u + 0.08, 0.0, y_top - 0.48, proj - 0.16, proj, col(post, 'paint'))


def shop_front(F, u0, u1, y1, frame='dark', mull=1.15, y0=0.12):
    """vitrine toute hauteur + bandeau d'enseigne ; renvoie l'ouverture."""
    w = u1 - u0
    n = max(1, int(round(w / mull)))
    mulls = tuple(-w / 2 + w * i / n for i in range(1, n))
    return Op('rect', (u0 + u1) / 2, y0, w, y1 - y0, frame, mulls, (y1 - 0.5,), depth=0.2)


def sign_band(F, u0, u1, y0, y1, bg, word=None, ink='#f4efe6', proud=0.07):
    if LOD == 2:
        fquad(F, [(u0, y0), (u1, y0), (u1, y1), (u0, y1)], col(bg, 'paint'), 0.18)
        return
    fbox(F, u0, u1, y0, y1, 0.0, proud, col(bg, 'paint'))
    if word:
        h = (y1 - y0) * 0.56
        w = min((u1 - u0) * 0.82, h * 0.74 * len(word))
        text(F, word, (u0 + u1) / 2, y0 + (y1 - y0 - h) / 2, h, w, proud, col(ink, 'paint'), h * 0.15)


# ================================================================== bâtiment générique
class Style:
    def __init__(self, wall='#e9e3d4', h=3.2, roof='hip', slope=0.40, over=0.45, floor_h=2.75,
                 win=(1.05, 1.2), bay=3.0, frame='white', shutter=None, roll=None, trim=None, plinth=None,
                 front=None, side_win=True, gable_axis=None, rects=(2.4, 7.0), tol=1.1, extra=None, rise=1.25):
        self.__dict__.update({k: v for k, v in locals().items() if k != 'self'})


def windows_row(F, st, y_sill, skip=()):
    """fenêtres régulières d'un niveau."""
    w, h = st.win
    n = int((F.L - 0.7) // st.bay) or (1 if F.L >= w + 1.1 else 0)
    ops = []
    for i in range(n):
        uc = F.L * (i + 0.5) / n
        if any(a - w / 2 - 0.15 < uc < b + w / 2 + 0.15 for a, b in skip):
            continue
        ops.append(Op('rect', uc, y_sill, w, h, st.frame, (0.0,), (), depth=0.18))
    return ops


def dress(F, st, ops, street):
    for o in ops:
        if o.h > 2.0 and st.front != 'school':
            continue
        if st.shutter and street:
            shutters(F, o, st.shutter)
        if st.roll:
            rolling(F, o, st.roll, 0.55 if (int(o.uc * 7) % 3) else 0.9)
        if st.trim and LOD < 2:
            K.surround(F, o, 0.1, 0.045, st.trim)


def facade(F, st, street, main):
    """un mur : ouvertures selon le style, puis habillage."""
    h = st.h
    floors = max(1, int((h + 0.35) // st.floor_h))
    ops, post = [], []
    if F.L < 0.15:
        return
    wide = F.L >= 2.0 and (street or st.side_win)
    kind = st.front if street else None
    if wide:
        for k in range(floors):
            y = k * (h / floors)
            if k == 0 and kind:
                continue
            sill = y + (0.95 if k else 1.0)
            wh = min(st.win[1], h - sill - 0.28)
            if wh > 0.55:
                saved = st.win
                st.win = (saved[0], wh)
                ops += windows_row(F, st, sill)
                st.win = saved
    L = F.L
    if kind == 'house' and L >= 2.2:
        door = L * (0.5 if L < 7 else 0.36)
        ops.append(Op('rect', door, 0.05, 1.0, 2.15, 'dark', (), (1.35,), depth=0.25))
        ops += windows_row(F, st, 1.0, skip=((door - 0.55, door + 0.55),))
        post.append(lambda: fbox(F, door - 0.44, door + 0.44, 0.07, 1.4, -0.2, -0.14, col(st.shutter or '#6d4a35', 'paint')))
    elif kind == 'school' and L >= 2.0:
        n = max(1, int(round((L - 0.6) / 3.1)))
        for i in range(n):
            o = Op('rect', L * (i + 0.5) / n, 1.0, 1.1, min(2.35, h - 1.45), 'dark', (0.0,), (2.35,), depth=0.2)
            ops.append(o)
            post.append(lambda o=o: quoins(F, o.ua, o.ub, o.y0 - 0.1, o.y0 + o.h + 0.12))
            post.append(lambda o=o: fbox(F, o.ua - 0.2, o.ub + 0.2, o.y0 + o.h + 0.12, o.y0 + o.h + 0.36, 0.0, 0.05,
                                         col('#a4533c', 'misc')))
            post.append(lambda o=o: fbox(F, o.ua - 0.1, o.ub + 0.1, o.y0 - 0.2, o.y0 - 0.08, 0.0, 0.09,
                                         col('#e6ddc8', 'misc')))
        if L > 3:
            post.append(lambda: quoins(F, 0.0, L, 0.0, h - 0.2, outer_only=0) if False else None)
            post.append(lambda: quoins(F, 0.36, L - 0.36, 0.0, h - 0.22))
    elif kind in ('bakery', 'bar', 'shops', 'pavilion') and L >= 2.4:
        if kind == 'shops':
            gap = 0.35
            half = (L - 3 * gap) / 2
            spans = [(gap, gap + half), (2 * gap + half, L - gap)] if L > 6 else [(0.35, L - 0.35)]
            signs = [('#2b3a44', None), ('#e8ede6', None)]
        elif kind == 'bakery':
            spans, signs = [(0.5, L - 0.5)], []
        else:
            spans, signs = [(0.4, L - 0.4)], []
        top = 2.35 if kind != 'pavilion' else min(2.7, h - 0.35)
        for i, (a, b) in enumerate(spans):
            ops.append(shop_front(F, a, b, top, 'dark'))
            if kind == 'shops':
                bg = signs[i % 2][0]
                post.append(lambda a=a, b=b, bg=bg: sign_band(F, a, b, 2.46, 2.96, bg))
                accent = '#c03a34' if bg == '#2b3a44' else '#3d8a63'
                post.append(lambda a=a, b=b, c=accent: sign_band(F, a + (b - a) * 0.3, a + (b - a) * 0.7, 2.58, 2.84, c,
                                                                 proud=0.1))
        if kind == 'bakery':
            def bakery():
                red = col('#a0402f', 'misc')
                n = 3
                for i in range(n + 1):
                    u = 0.34 + (L - 0.68) * i / n
                    fbox(F, u - 0.17, u + 0.17, 0.0, 2.5, 0.0, 0.16, red)
                fbox(F, 0.1, L - 0.1, 2.45, 2.55, 0.0, 0.34, col('#f2efe8', 'misc'))
                if L > 3.5:
                    text(F, 'BOULANGERIE', L / 2, h - 0.42, 0.25, min(L - 0.8, 3.0), 0.04, col('#7c3a2c', 'paint'), 0.035)
                    text(F, 'PATISSERIE', L / 2, h - 0.74, 0.22, min(L - 1.2, 2.5), 0.04, col('#7c3a2c', 'paint'), 0.032)
                rolling(F, ops_ref[0], '#b9bcbc', 0.3)
            ops_ref = ops[-1:]
            post.append(bakery)
        if kind == 'bar':
            post.append(lambda: sign_band(F, 0.15, L - 0.15, 2.46, min(h - 0.12, 3.12), '#a82a24',
                                          'BAR' if L > 4.5 else None))
    elif kind == 'oldshop' and L >= 3:
        ops.append(shop_front(F, L * 0.12, L * 0.82, 2.62, 'dark', mull=2.0, y0=0.5))

        def steps():
            for k in range(3):
                fbox(F, L * 0.1 - k * 0.12, L * 0.84 + k * 0.12, -0.3, 0.48 - k * 0.16, 0.0, 0.42 + k * 0.34,
                     col('#a4573f', 'misc', 0.04))
            sign_band(F, L * 0.2, L * 0.75, 2.78, 3.06, '#bdb29c', proud=0.03)
        post.append(steps)
    elif kind == 'garage' and L >= 2.6:
        def garage():
            w = min(2.6, L - 0.5)
            fbox(F, L / 2 - w / 2, L / 2 + w / 2, 0.0, 2.15, 0.0, 0.04, col('#8697a2', 'paint'))
            if not LOD:
                for i in range(1, 12):
                    u = L / 2 - w / 2 + w * i / 12
                    strip(F, u, 0.05, u, 2.1, 0.025, 0.045, col('#6c7c88', 'paint'))
        ops = [o for o in ops if o.y0 > 2.4]
        post.append(garage)
    elif kind == 'residence' and L >= 3:
        n = max(1, int(round(L / 3.6)))
        for i in range(n):
            uc = L * (i + 0.5) / n
            ops.append(Op('rect', uc, 0.1, 2.0, 2.35, 'dark', (0.0,), (), depth=0.3))
    elif kind == 'arcade' and L >= 3:
        n = max(1, int(round(L / 3.4)))
        for i in range(n):
            ops.append(Op('arch', L * (i + 0.5) / n, 0.08, 2.5, min(2.75, h - 0.4), 'dark', (0.0,), (), depth=0.7))

    wall(F, 0.0, F.L, SK, h, ops, st.wall)
    dress(F, st, [o for o in ops if o.y0 > 0.5], street)
    for fn in post:
        fn()
    if st.plinth and LOD < 2:
        a = 0.0
        for o in sorted((o for o in ops if o.y0 < 0.4), key=lambda o: o.ua):
            if o.ua > a:
                fbox(F, a, o.ua, SK, 0.42, 0.0, 0.03, col(st.plinth, 'misc'))
            a = max(a, o.ub)
        if a < F.L:
            fbox(F, a, F.L, SK, 0.42, 0.0, 0.03, col(st.plinth, 'misc'))
    if st.roof == 'flat':
        fbox(F, -0.25, F.L + 0.25, h - 0.05, h + 0.16, -0.05, 0.42, col('#55606a', 'metal'))
    elif LOD < 2:
        fbox(F, 0.0, F.L, h - 0.16, h, 0.0, 0.05, col(TRIMW, 'misc'))
    if st.extra:
        st.extra(F, st, street, main)


def building(fp, st, toward):
    segs = fp.segments()
    faces = [(face(p0, p1, n), float(n @ toward), (p0 + p1) / 2) for p0, p1, n in segs]
    fronts = [(F, mid) for F, d, mid in faces if d > 0.65 and F.L > 2.4]
    main = max(fronts, key=lambda t: float(t[1] @ toward) * 2 + t[0].L * 0.5)[0] if fronts else None
    for F, d, _ in faces:
        facade(F, st, d > 0.65, F is main)
    rects, rest = fp.rects(*st.rects)
    # axe du faîte : perpendiculaire à la rue sauf indication contraire
    perp = 0 if abs(float(fp.ea @ toward)) > abs(float(fp.eb @ toward)) else 1
    axis = perp if st.gable_axis is None else (perp if st.gable_axis == 'street' else 1 - perp)
    for k, r in enumerate(rects):
        eave = st.h - 0.02 + 0.006 * k
        if st.roof == 'flat':
            flat_roof(fp, r, eave - 0.004 * k)
        elif st.roof == 'gable' and k == 0:
            gable_roof(fp, r, eave, st.slope, st.over, axis, st.wall)
        elif st.roof == 'curve' and k == 0:
            curved_roof(fp, r, eave, st.rise, st.over, axis, st.wall)
        else:
            hip_roof(fp, r, eave, st.slope, st.over)
    for r in rest:
        flat_roof(fp, r, st.h - 0.03, '#a86b50')
    return main, rects, axis


# ------------------------------------------------------------------ habillages particuliers
def x_residence_new(F, st, street, main):
    """résidence neuve : colombage bleu-gris, bandeau saumon, loggias."""
    h, L = st.h, F.L
    fh = h / 3
    if LOD < 2:
        fbox(F, -0.02, L + 0.02, fh - 0.18, fh + 0.28, 0.0, 0.07, col('#cd8f70', 'misc'))
        fbox(F, -0.02, L + 0.02, 2 * fh + 0.02, 2 * fh + 0.2, 0.0, 0.05, col('#cd8f70', 'misc'))
    half_timber(F, fh + 0.28, h - 0.1, fh, '#5d7188', 1.55, cross=False)
    if street and L > 6:
        for y in (fh + 0.1, 2 * fh + 0.1):
            balcony(F, L * 0.36, L * 0.66, y, 1.05, '#8397ac', '#4f6580')
        if main:
            u0, u1 = L * 0.64, L * 0.64 + 3.4
            if u1 < L - 0.3:
                fquad(F, [(u0, 0.0), (u1, 0.0), (u1, fh - 0.45), (u0, fh - 0.45)], col('#2b2f33', 'misc'), 0.33)
                for u in (u0 - 0.2, u1 + 0.2):
                    fbox(F, u - 0.17, u + 0.17, SK, fh - 0.18, 0.0, 0.4, col('#cd8f70', 'misc'))
                fbox(F, u0, u1, fh - 0.45, fh - 0.18, 0.0, 0.4, col('#cd8f70', 'misc'))


def x_residence_blue(F, st, street, main):
    """résidence de la place du marché : colombage bleu et balcons."""
    h, L = st.h, F.L
    fh = h / 3
    half_timber(F, fh, h - 0.1, fh, '#4d6c8e', 1.8)
    if L > 5 and LOD < 2:
        n = max(1, int(L // 8))
        for i in range(n):
            c = (i + 0.5) * L / n
            for k in (1, 2):
                if (i + k) % 2 == 0:
                    balcony(F, c - 1.7, c + 1.7, k * fh + 0.08, 0.95, '#5d7a98', '#3f5d7e')
    elif L > 5:
        fbox(F, L * 0.2, L * 0.8, fh, fh + 0.7, 0.0, 0.8, col('#5d7a98', 'misc'))


def x_residence_pink(F, st, street, main):
    """résidence saumon du rond-point : balcons à garde-corps pleins en terre cuite."""
    h, L = st.h, F.L
    if h > 4.5 and L > 3.5:
        floors = max(2, int((h + 0.35) // st.floor_h))
        fh = h / floors
        if street or L > 9:
            balcony(F, 0.25, L - 0.25, fh + 0.12, 1.0, '#bd7048', '#8d5238', solid=True)
        if main and floors > 2:
            balcony(F, L * 0.15, L * 0.55, 2 * fh + 0.1, 0.8, '#bd7048', '#8d5238', solid=True)


def x_porch_white(F, st, street, main):
    if street and main and F.L > 4:
        for i in range(4):
            u = 0.2 + (F.L - 0.4) * i / 3
            fbox(F, u - 0.11, u + 0.11, 0.0, 2.75, 1.25, 1.47, col('#f0ede6', 'paint'))
        fbox(F, 0.0, F.L, 2.72, 2.96, 0.0, 1.55, col('#f0ede6', 'paint'))
    x_residence_pink(F, st, street, main)


def x_house_canopy(F, st, street, main):
    if main and F.L > 3.5:
        lean_to(F, 0.2, F.L - 0.2, 2.95, 1.25)


def x_wood(F, st, street, main):
    if LOD == 2:
        return
    c = col('#8a6236', 'woodh')
    step = 0.28 if not LOD else 1.1
    n = int(F.L / step)
    for i in range(1, n):
        strip(F, F.L * i / n, 0.0, F.L * i / n, st.h - 0.18, 0.045, 0.2 if LOD else 0.012, c)


def x_shop_block(F, st, street, main):
    """bâtiment à deux commerces : panneau central en bois sombre à l'étage."""
    if main and F.L > 5:
        u0, u1 = F.L * 0.34, F.L * 0.66
        off = 0.06 if LOD < 2 else 0.18
        fquad(F, [(u0, 3.1), (u1, 3.1), (u1, st.h - 0.18), (u0, st.h - 0.18)], col('#6e3f2a', 'woodh'), off)
        if not LOD:
            for i in range(1, 22):
                u = u0 + (u1 - u0) * i / 22
                strip(F, u, 3.12, u, st.h - 0.2, 0.03, off + 0.004, col('#4f2c1d', 'woodh'))


def x_timber_gable(F, st, street, main):
    if main and F.L > 3 and LOD < 2:
        c = col('#8f3a2c', 'paint')
        for i in range(5):
            u = 0.1 + F.L * 0.4 * i / 4
            strip(F, u, 2.46, u, st.h - 0.1, 0.12, 0.09, c)


# ================================================================== catalogue (indices de buildings.json)
def catalogue():
    cream_balc = dict(wall='#e6d5ab', roof='hip', floor_h=2.55, bay=3.2, roll='#d9d6cd', trim=None, rects=(3.0, 12.0), tol=1.6)
    school = dict(wall='#dcae94', roof='hip', front='school', frame='dark', slope=0.42, over=0.4, plinth='#b8ab96',
                  win=(1.0, 1.3), bay=3.4)
    pink = dict(wall='#dcab8c', roof='hip', floor_h=2.55, frame='dark', bay=3.0, slope=0.36, over=0.6, tol=1.4,
                rects=(3.0, 10.0))
    C = {
        # ---- côté nord-ouest
        '3784': Style(wall='#cbc2ac', h=5.5, front='oldshop', roof='hip', over=0.85, slope=0.34, roll='#7a5334',
                      win=(1.55, 1.15), bay=3.2, plinth=None),
        '3820': Style(wall='#f1eee6', h=3.45, front='bakery', roof='hip', over=0.4, win=(1.0, 1.0)),
        '3769': Style(wall='#a8654c', h=3.4, roof='gable', slope=0.46, over=0.55, front=None, 
                      shutter=None, gable_axis='street', win=(1.0, 1.1), rects=(3.5, 16.0), tol=2.0),
        '3767': Style(wall='#dddad2', h=2.6, front='garage', roof='gable', slope=0.34, over=0.3, tol=1.4),
        '5972': Style(wall='#e7ddc3', h=9.6, front='residence', roof='flat', floor_h=3.2, win=(1.2, 1.9), bay=3.1,
                      frame='dark', extra=x_residence_new, tol=1.6),
        '3751': Style(wall='#ece9e1', h=3.3, front='house', roof='gable', slope=0.48, shutter='#5f8c74',
                      gable_axis='street', tol=1.5),
        '3750': Style(wall='#ebe7dd', h=3.45, front='house', roof='gable', slope=0.44, shutter='#5f8c74',
                      gable_axis='street', tol=1.5),
        '3822': Style(wall='#b0834f', h=2.75, front='house', roof='hip', slope=0.46, extra=x_wood, frame='dark',
                      tol=1.4),
        '4051a': Style(h=6.0, front='shops', extra=x_shop_block, over=0.9, slope=0.30,
                       **{k: v for k, v in cream_balc.items() if k not in ('roll',)}, roll='#d9d6cd'),
        '4051b': Style(h=7.7, extra=x_residence_pink, **cream_balc),
        '3771': Style(wall='#e9dcbd', h=5.3, front='house', roof='hip', floor_h=2.55, roll='#6e3c2a',
                      extra=x_house_canopy, slope=0.34, over=0.6, tol=2.0, rects=(3.5, 18.0)),
        '3788': Style(wall='#c8a57c', h=2.9, front='house', roof='gable', slope=0.42, trim='#eee9dd'),
        '3821': Style(wall='#d9c8a6', h=2.9, front='house', roof='gable', slope=0.42, shutter='#7a4a34'),
        '6074': Style(wall='#e6dabd', h=8.0, roof='hip', floor_h=2.65, slope=0.3, extra=x_residence_pink, tol=1.5),
        # ---- côté sud-est
        '3730': Style(h=3.9, **school),
        '3731': Style(h=4.5, rects=(3.0, 12.0), tol=1.4, **school),
        '3732': Style(h=3.7, tol=1.6, **school),
        '3733': Style(h=2.9, **school),
        '3743': Style(h=4.0, tol=2.2, rects=(4.0, 25.0), **school),
        '3744': Style(h=3.2, tol=1.6, **school),
        '6407': Style(h=3.9, tol=1.4, **school),
        '5897': Style(wall='#ebe7dc', h=9.6, front='arcade', roof='hip', floor_h=3.2, win=(1.15, 1.5), bay=3.4,
                      frame='dark', slope=0.34, over=0.7, extra=x_residence_blue, rects=(6.0, 45.0), tol=2.4),
        '3903': Style(wall='#ebe6da', h=3.35, front='bar', roof='hip', slope=0.36, extra=x_timber_gable, tol=1.4),
        '3905': Style(wall='#e9e6de', h=5.4, roof='hip', shutter='#8a3d2e'),
        '3904': Style(wall='#e9e6de', h=4.8, roof='hip', tol=1.4),
        '3906': Style(wall='#e9e6de', h=5.4, roof='hip', shutter='#8a3d2e'),
        '3770': Style(wall='#edeae2', h=3.2, front='house', roof='hip', shutter='#8a3d2e', tol=1.5),
        '3761': Style(wall='#f0ede5', h=3.25, front=None, roof='curve', rise=1.35, over=0.5, side_win=True,
                      plinth='#cfc8b8'),
        'nb1': Style(wall='#f2f0ea', h=2.9, front='house', roof='hip', slope=0.42, shutter='#1d4f9c', bay=2.7,
                     win=(0.75, 1.25)),
        '3805': Style(wall='#dcc290', h=5.6, front='house', roof='hip', floor_h=2.7, roll='#e5e1d6', over=0.7,
                      slope=0.36),
        '3742': Style(wall='#e3cfa4', h=3.1, front='house', roof='gable', slope=0.42, shutter='#8f4130',
                      gable_axis='street', tol=1.4),
        '4015a': Style(h=3.15, front='pavilion', **pink),
        '4015b': Style(h=7.5, front='shops', extra=x_residence_pink, **pink),
        '4015c': Style(h=5.5, front='shops', extra=x_porch_white, **pink),
        '4016': Style(h=8.2, **pink),
        '4014': Style(h=7.9, **pink),
        '6089': Style(h=7.3, extra=x_residence_pink, **dict(pink, rects=(5.0, 35.0), tol=2.4)),
    }
    return C


SPLITS = {'4051a': ('4051', lambda p: o_of(*p) < 24.0), '4051b': ('4051', lambda p: o_of(*p) >= 24.0),
          '4015a': ('4015', lambda p: s_of(*p) < 271.5), '4015b': ('4015', lambda p: 271.5 <= s_of(*p) < 284.0),
          '4015c': ('4015', lambda p: s_of(*p) >= 284.0)}
# maison aux volets bleus absente des données : emprise relevée sur la vue aérienne (s, écart)
EXTRA_FP = {'nb1': [(203.0, -16.5), (215.5, -16.5), (215.5, -24.0), (203.0, -24.0)]}


def footprint(key, st):
    if key in EXTRA_FP:
        return Footprint([world(s, o) for s, o in EXTRA_FP[key]], st.tol), None
    idx, keep = SPLITS.get(key, (key, None))
    b = BUILDINGS[int(idx)]
    c = np.array(b[:2], float) / 10
    pts = c + np.array(b[3], float).reshape(-1, 2) / 10
    return Footprint(pts, st.tol, keep), (b[0], b[1])


def brick_house(front, st):
    """maison de brique : soubassement blanc et porche en tuiles sur poteaux."""
    F = front
    if LOD < 2:
        fbox(F, 0.0, F.L, SK, 2.35, 0.0, 0.025, col('#ebe7de', 'plaster'))
    for uc, y0, w, h in ((F.L * 0.28, 0.9, 1.1, 1.15), (F.L * 0.72, 0.05, 1.0, 2.05)):
        fbox(F, uc - w / 2, uc + w / 2, y0, y0 + h, 0.02, 0.05 if LOD < 2 else 0.2, col('#40525c', 'glass'))
    lean_to(F, 0.1, F.L - 0.1, 2.95, 1.5, post='#ece9e2')


def building_extras(key, fp, main, st, toward):
    """volumes propres à un bâtiment."""
    if key == '3769':
        cand = [(float((p0 + p1) / 2 @ toward), face(p0, p1, n)) for p0, p1, n in fp.segments() if n @ toward > 0.65]
        cand = [c for c in cand if c[1].L > 3.0]
        if cand:
            brick_house(max(cand, key=lambda c: c[0])[1], st)
    if key == '3805' and main:
        balcony(main, 0.15, main.L - 0.15, 2.85, 1.05, '#d8d3c6', '#eceae4')
    if key == '3761' and main:
        L = main.L
        for u in (L * 0.24, L * 0.76):
            o = Op('arch', u, 0.85, min(1.45, L * 0.2), 1.75, 'white', (0.0,), (), depth=0.18)
            K.disc(main, u, o.y0 + o.h - o.w / 2, o.w / 2 + 0.02, col('#8c4630', 'paint'), 0.07 if LOD < 2 else 0.18)
            fbox(main, o.ua, o.ub, o.y0, o.y0 + o.h - o.w / 2, 0.03, 0.08 if LOD < 2 else 0.18, col('#8c4630', 'paint'))
            K.surround(main, o, 0.13, 0.11, TRIMW)
            if not LOD:
                strip(main, u, o.y0, u, o.y0 + o.h - 0.05, 0.05, 0.095, col('#f0ede5', 'paint'))
                for k in range(1, 8):
                    y = o.y0 + (o.h - o.w / 2) * k / 7
                    strip(main, o.ua + 0.07, y, o.ub - 0.07, y, 0.025, 0.093, col('#5f2c1c', 'paint'))
        fbox(main, L / 2 - 0.5, L / 2 + 0.5, 0.05, 2.3, 0.02, 0.07, col('#e9e6df', 'paint'))
        fbox(main, L / 2 - 0.85, L / 2 + 0.85, 2.45, 2.58, 0.0, 0.35, col(TRIMW, 'misc'))


# ================================================================== éléments de rue
def seg_world(s0, rel0, s1, rel1):
    """deux points monde repérés par rapport à l'axe de la chaussée (rel > 0 : nord-ouest)."""
    return world(s0, road_off(s0) + rel0), world(s1, road_off(s1) + rel1)


def prism(p0, p1, y0, y1, t, c):
    a, b = V(p0), V(p1)
    d = b - a
    L = np.linalg.norm(d)
    ax = d / L
    K.B.obox((a + b) / 2 + UP * ((y0 + y1) / 2), ax, UP, np.cross(ax, UP), L / 2, (y1 - y0) / 2, t / 2, c)


def post_box(p, w, y0, y1, c, ax=(1, 0, 0)):
    ax = np.array(ax, float)
    K.B.obox(V(p, (y0 + y1) / 2), ax, UP, np.cross(ax, UP), w / 2, (y1 - y0) / 2, w / 2, c)


def garden_wall(p0, p1, h, c='#ebe8e0', cap='#d2ccbd', rail=None, t=0.24):
    prism(p0, p1, -0.4, h, t, col(c, 'plaster', 0.02))
    if LOD == 2:
        return
    prism(p0, p1, h, h + 0.07, t + 0.08, col(cap, 'misc'))
    L = np.linalg.norm(p1 - p0)
    n = max(1, int(round(L / 3.0)))
    for i in range(n + 1):
        q = p0 + (p1 - p0) * i / n
        post_box(q, t + 0.14, -0.4, h + (0.62 if rail else 0.2), col(c, 'misc'))
    if rail:
        rc = col(rail, 'paint')
        prism(p0, p1, h + 0.5, h + 0.56, 0.05, rc)
        if not LOD:
            m = max(2, int(L / 0.17))
            for i in range(m + 1):
                q = p0 + (p1 - p0) * i / m
                rod(V(q, h + 0.05), V(q, h + 0.53), 0.028, rc)


def gate(p0, p1, h, c='#eeece6', arch=0.25):
    cc = col(c, 'paint')
    L = np.linalg.norm(p1 - p0)
    n = max(4, int(L / (0.14 if not LOD else 0.6)))
    if LOD == 2:
        prism(p0, p1, 0.1, h, 0.06, cc)
        return
    top = lambda t: h + arch * math.sin(math.pi * ((t * 2) % 1.0))
    prism(p0, p1, 0.1, 0.68, 0.06, cc)
    for i in range(n + 1):
        q = p0 + (p1 - p0) * i / n
        rod(V(q, 0.68), V(q, top(i / n)), 0.05, cc)
    for i in range(8):
        a, b = p0 + (p1 - p0) * i / 8, p0 + (p1 - p0) * (i + 1) / 8
        rod(V(a, top(i / 8 + 1e-3)), V(b, top((i + 1) / 8 - 1e-3)), 0.07, cc)
    for q in (p0, p1):
        post_box(q, 0.42, -0.4, h + 0.2, col('#9a9890', 'stone'))


def barrier(p0, p1):
    """barrière à croisillon noire des trottoirs."""
    c = col('#24272a', 'metal', 0)
    if LOD == 2:
        return
    for q in (p0, p1):
        rod(V(q, -0.1), V(q, 1.03), 0.075, c)
    rod(V(p0, 1.0), V(p1, 1.0), 0.065, c)
    rod(V(p0, 0.22), V(p1, 0.22), 0.05, c)
    rod(V(p0, 0.22), V(p1, 0.98), 0.035, c)
    rod(V(p0, 0.98), V(p1, 0.22), 0.035, c)


def bush(p, r, h, c, seed, far=False):
    """massif léger : cœur bosselé et feuillage clairsemé."""
    if LOD == 2 and not far:
        return
    p = np.array(p, float)
    m = trimesh.creation.icosphere(subdivisions=1 if LOD < 2 else 0, radius=0.82 if not LOD else 1.0)
    v = np.array(m.vertices)
    k = np.array([1.0 + (K.vnoise(q[0] * 2.6 + seed, q[2] * 2.6 + q[1] * 1.9, seed) - 0.5) * 0.36 for q in v])
    pts = v * k[:, None] * np.array([r, h, r]) + p
    base = col(c, 'misc', 0)
    K.B.grid(pts, np.array(m.faces), [base * (0.55 + 0.25 * (q[1] + 1) / 2 + 0.2 * K.RNG.random()) for q in v], 'misc')
    if LOD:
        return
    for _ in range(110):
        d = K.RNG.normal(size=3)
        d /= np.linalg.norm(d)
        q = p + d * np.array([r, h, r]) * (0.82 + 0.28 * K.RNG.random())
        if q[1] < 0.02:
            continue
        e = K.RNG.normal(size=(3, 3))
        e = e / np.linalg.norm(e, axis=1)[:, None] * 0.11
        K.B.tri(q + e[0], q + e[1], q + e[2], base * (0.7 + 0.35 * (d[1] + 1) / 2 + 0.25 * K.RNG.random()))


def street_items():
    """(identifiant, s moyen, [points d'ancrage], fonction de construction)"""
    items = []

    def add(name, s, pts, fn):
        items.append((name, s, pts, fn))

    def line(name, s0, s1, rel, fn, step=6.0):
        n = max(1, int(math.ceil((s1 - s0) / step)))
        for i in range(n):
            a, b = s0 + (s1 - s0) * i / n, s0 + (s1 - s0) * (i + 1) / n
            p0, p1 = seg_world(a, rel, b, rel)
            add(f'{name}{i}', (a + b) / 2, [p0, p1], lambda p0=p0, p1=p1: fn(p0, p1))

    # barrières devant l'école et aux passages piétons
    for k, (s, rel) in enumerate([(16, -5.4), (20.5, -5.4), (27, -5.4), (34, -5.4), (46, -5.4), (52, -5.4), (58, -5.4),
                                  (56, 5.4), (59, 5.4), (70.5, 5.4), (73, 5.4), (112, -5.4), (124, -5.4),
                                  (159, -5.4), (172, 5.4), (210, 5.4)]):
        p0, p1 = seg_world(s, rel, s + 1.6, rel)
        add(f'br{k}', s, [p0, p1], lambda p0=p0, p1=p1: barrier(p0, p1))
    # massifs au pied de l'école
    for k, s in enumerate(np.arange(16.0, 56.0, 1.7)):
        p = world(s, road_off(s) - 7.1)
        add(f'sh{k}', s, [p], lambda p=p, k=k: bush(V(p, 0.28), 0.5, 0.36, ('#5c7a3c', '#6e8247', '#4f6b38')[k % 3], 40 + k))
    # jardin boisé : muret blanc ouvert et sanitaires
    line('wa', 76.0, 84.0, 7.8, lambda a, b: garden_wall(a, b, 1.55))
    line('wb', 86.5, 100.0, 7.8, lambda a, b: garden_wall(a, b, 1.55))

    def toilets(p0, p1):
        F = face(p0, p1, -NW)
        fbox(F, 0.0, F.L, -0.4, 2.55, -2.1, 0.0, col('#eeede9', 'paint'))
        fbox(F, -0.08, F.L + 0.08, 2.55, 2.68, -2.18, 0.08, col('#b9bcbd', 'metal'))
        for u in (F.L * 0.26, F.L * 0.74):
            fbox(F, u - 0.48, u + 0.48, 0.0, 2.1, 0.0, 0.03, col('#cfd3d4', 'paint'))
            fbox(F, u - 0.14, u + 0.14, 1.45, 1.73, 0.03, 0.045, col('#2a5f9e', 'paint'))
    p0, p1 = seg_world(66.0, 7.4, 69.4, 7.4)
    add('wc', 67.7, [p0, p1], lambda p0=p0, p1=p1: toilets(p0, p1))
    # clôture et portail de la maison de brique
    line('wd', 106.0, 118.0, 6.4, lambda a, b: garden_wall(a, b, 1.5, '#e2ded3'))
    p0, p1 = seg_world(118.2, 6.4, 123.0, 6.4)
    add('ga1', 120.6, [p0, p1], lambda p0=p0, p1=p1: gate(p0, p1, 1.55, '#93a2ab', 0.0))
    line('we', 123.2, 127.0, 6.4, lambda a, b: garden_wall(a, b, 1.5, '#e2ded3'))
    # jardin à grillage sur muret
    line('wf', 188.0, 207.0, 6.2, lambda a, b: garden_wall(a, b, 0.62, '#e7e5de', rail='#8d9296'))
    # maisons blanches côté sud-est
    line('wg', 188.0, 199.0, -7.2, lambda a, b: garden_wall(a, b, 0.75, rail='#4a4e52'))
    line('wh', 202.0, 214.0, -7.2, lambda a, b: garden_wall(a, b, 0.9, '#f0eee8'))
    # palissade en bois
    def palisade(a, b):
        prism(a, b, -0.3, 1.35, 0.09, col('#b58b58', 'woodh', 0.05))
        if not LOD:
            m = int(np.linalg.norm(b - a) / 0.18)
            F = face(a, b, NW)
            for i in range(1, m):
                strip(F, F.L * i / m, 0.0, F.L * i / m, 1.33, 0.022, 0.05, col('#7e5c37', 'woodh'))
    line('pa', 216.5, 231.0, -7.0, palisade)

    # haie taillée
    def hedge(a, b):
        n = max(1, int(np.linalg.norm(b - a) / 0.75))
        for i in range(n):
            q = a + (b - a) * (i + 0.5) / n
            bush(V(q, 0.52), 0.52, 0.58, '#45662f', 90 + i, far=True)
    line('hg', 237.0, 249.0, -7.0, hedge)
    # muret gris et grand portail blanc
    line('wi', 247.0, 254.0, 5.9, lambda a, b: garden_wall(a, b, 0.95, '#a7a59d', '#8f8d85', rail='#e9e7e1'))
    p0, p1 = seg_world(254.3, 5.9, 258.6, 5.9)
    add('ga2', 256.4, [p0, p1], lambda p0=p0, p1=p1: gate(p0, p1, 1.45))
    line('wj', 258.9, 268.0, 5.9, lambda a, b: garden_wall(a, b, 0.95, '#a7a59d', '#8f8d85', rail='#e9e7e1'))
    # terrasse du bar
    p0, p1 = seg_world(150.5, -7.1, 158.5, -7.1)

    def terrace(p0=p0, p1=p1):
        prism(p0, p1, -0.2, 1.0, 0.12, col('#5d4533', 'woodh', 0.05))
        if LOD < 2:
            prism(p0, p1, 1.0, 1.08, 0.18, col('#3f2e22', 'woodh'))
    add('tb', 154.5, [p0, p1], terrace)

    # totem « Place du Marché »
    p0, p1 = seg_world(88.0, -6.6, 89.5, -6.6)

    def totem(p0=p0, p1=p1):
        F = face(p0, p1, NW)
        fbox(F, 0.0, F.L, 0.35, 3.45, -0.07, 0.07, col('#e9e8e3', 'paint'))
        fbox(F, 0.04, F.L - 0.04, 2.75, 3.4, 0.07, 0.085, col('#8e2233', 'paint'))
        text(F, 'MARCHE', F.L / 2, 2.95, 0.24, F.L * 0.82, 0.087, col('#f4efe8', 'paint'), 0.034)
        if not LOD:
            for k in range(11):
                strip(F, 0.14, 2.5 - k * 0.18, F.L - 0.14 - (k % 3) * 0.2, 2.5 - k * 0.18, 0.045, 0.073,
                      col('#7a7d80', 'paint'))
        for u in (0.15, F.L - 0.15):
            fbox(F, u - 0.05, u + 0.05, -0.2, 0.35, -0.05, 0.05, col('#6d7276', 'metal'))
    add('tm', 88.7, [p0, p1], totem)
    return items


# ================================================================== assemblage
REAR = {'5897', '3743', '3744', '6089', '6074', '6407', '3905', '3904', '3906', '3733'}   # second plan


class Detail:
    def __init__(self, level):
        self.level = level

    def __enter__(self):
        global LOD
        self.saved = LOD
        LOD = K.LOD = self.level

    def __exit__(self, *exc):
        global LOD
        LOD = K.LOD = self.saved


CHUNK_EDGES = (105.0, 210.0)


def chunk_of(s):
    return 0 if s < CHUNK_EDGES[0] else 1 if s < CHUNK_EDGES[1] else 2


def build_all():
    pieces = {}

    def start(pid, s, pts):
        K.B = Builder('misc')
        pieces[pid] = {'b': K.B, 'chunk': chunk_of(s), 'pts': [[round(float(p[0]), 2), round(float(p[1]), 2)] for p in pts]}

    keys = []
    for key, st in catalogue().items():
        fp, bkey = footprint(key, st)
        if not fp.m.any():
            print('  emprise vide :', key)
            continue
        if bkey and list(bkey) not in keys:
            keys.append(list(bkey))
        corners = fp.corners()
        centre = np.mean(corners, 0)
        s, o = s_of(*centre), o_of(*centre)
        toward = -NW if o > road_off(s) else NW
        pid = 'b' + key
        start(pid, s, corners)
        with Detail(max(LOD, 1) if key in REAR else LOD):
            main, rects, axis = building(fp, st, toward)
            building_extras(key, fp, main, st, toward)
            gable = (fp.ea if axis == 0 else fp.eb) if st.roof in ('gable', 'curve') else None
            occlude(K.B, st.h, gable)
    for name, s, pts, fn in street_items():
        start('m' + name, s, pts)
        fn()
        occlude(K.B)
    return pieces, keys


def write_data(meta):
    """table des pièces lue par rueGrandsLacs.js : dans src/ une fois le module intégré, sinon à côté de la consigne."""
    folder = ROOT / 'src'
    if not (folder / 'rueGrandsLacs.js').exists():
        folder = ROOT / 'Claude outputs' / 'antigravity_rue'
    folder.mkdir(parents=True, exist_ok=True)
    (folder / 'rueGrandsLacs.data.js').write_text(
        '// Généré par tools/build_rue_grands_lacs.py — ne pas modifier à la main.\n'
        'export const RUE_META = ' + json.dumps(meta, separators=(',', ':')) + ';\n')


def main():
    global LOD
    OUT.parent.mkdir(parents=True, exist_ok=True)
    for LOD in (0, 1, 2):
        K.LOD = LOD
        K.RNG.bit_generator.state = np.random.default_rng(652).bit_generator.state
        pieces, keys = build_all()
        out = Builder('misc')
        for pid, p in pieces.items():
            for cls, part in p['b'].parts.items():
                out.parts[f'{pid}_{cls}'] = part
        path = OUT if LOD == 0 else OUT.with_name(f'{OUT.stem}_lod{LOD}.glb')
        stats, (vmin, vmax) = out.export(path, 'rue_grands_lacs')
        per = {}
        for k, (v, t) in stats.items():
            per[k.split('_')[1]] = per.get(k.split('_')[1], 0) + t
        print(f'{path.name} : {sum(per.values())} triangles, {path.stat().st_size / 1024:.0f} Ko', per)
        if LOD == 0:
            print('boîte', np.round(vmin, 2), np.round(vmax, 2), '| pièces', len(pieces), '| bâtiments remplacés', len(keys))
            meta = {'origin': ORIGIN.tolist(), 'keys': keys,
                    'pieces': {pid: {'c': p['chunk'], 'a': p['pts']} for pid, p in pieces.items()},
                    'chunks': []}
            for c in range(3):
                pts = np.array([q for p in pieces.values() if p['chunk'] == c for q in p['pts']])
                meta['chunks'].append([round(float(v), 1) for v in (pts.min(0) + pts.max(0)) / 2])
            write_data(meta)


if __name__ == '__main__':
    main()
