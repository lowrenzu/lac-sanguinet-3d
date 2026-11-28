"""Boîte à pièces des décors de Sanguinet, par-dessus tools/glb_common.py (non modifié).

Repère : 1 unité = 1 m, y vers le haut, façade principale vers +Z, origine au centre au sol
(ou à la surface de l'eau pour les objets lacustres).
"""
import math
from types import SimpleNamespace
import numpy as np
from glb_common import Builder, make_hx

UP = np.array([0.0, 1.0, 0.0])

# palette sobre : clé -> (couleur, classe de matériau reconnue par src/landmarks.js)
PAL = {
    'stone': ('#d9ccb0', 'stone'), 'stone_d': ('#b3a489', 'stone'), 'stone_g': ('#a9a69c', 'stone'),
    'alios': ('#8d6a4a', 'stone'), 'moss': ('#66734a', 'stone'), 'brick': ('#a8644a', 'stone'),
    'brick_l': ('#bd7f5f', 'stone'),
    'white': ('#eeeae0', 'plaster'), 'cream': ('#e6dcc3', 'plaster'), 'torchis': ('#d8c7a2', 'plaster'),
    'concrete': ('#bdb8ac', 'plaster'), 'concrete_d': ('#98948a', 'plaster'), 'rose': ('#d9b7a4', 'plaster'),
    'tile': ('#b4603d', 'roof'), 'tile_d': ('#93492f', 'roof'), 'tile_l': ('#c47a52', 'roof'),
    'slate': ('#59606a', 'roof'),
    'brande': ('#7d6240', 'woodh'), 'brande_d': ('#5c4830', 'woodh'), 'brande_l': ('#9a7d52', 'woodh'),
    'wood': ('#8a6a49', 'woodh'), 'wood_d': ('#5a432f', 'woodh'), 'wood_l': ('#b19169', 'woodh'),
    'wood_g': ('#8f877a', 'woodh'), 'tar': ('#2f2b28', 'woodh'), 'bark': ('#5d4334', 'woodh'),
    'bark_d': ('#42302a', 'woodh'), 'sap': ('#d9b36a', 'woodh'),
    'red': ('#8e3228', 'paint'), 'green': ('#2f5c47', 'paint'), 'blue': ('#3d607c', 'paint'),
    'bluegrey': ('#7d949e', 'paint'), 'paintw': ('#efece4', 'paint'), 'ochre': ('#c79a3f', 'paint'),
    'yellow': ('#dfb51f', 'paint'), 'orange': ('#c8682d', 'paint'), 'black': ('#262626', 'paint'),
    'olive': ('#67704a', 'paint'), 'leaf': ('#4f6a37', 'misc'), 'leaf_d': ('#374f2c', 'misc'),
    'leaf_l': ('#718446', 'misc'), 'pine': ('#33503a', 'misc'), 'reed': ('#b29a5c', 'misc'),
    'grass': ('#76844a', 'misc'), 'terracotta': ('#a9593a', 'misc'), 'cloth_r': ('#a63b32', 'misc'),
    'cloth_w': ('#e8e2d2', 'misc'), 'cloth_b': ('#365c7d', 'misc'), 'cloth_g': ('#4d7154', 'misc'),
    'tomato': ('#b23a2c', 'misc'), 'veg': ('#5e8238', 'misc'), 'bread': ('#c08a45', 'misc'),
    'duck_b': ('#6b4d36', 'misc'), 'duck_g': ('#244f3d', 'misc'), 'duck_w': ('#d8d2c4', 'misc'),
    'beak': ('#d29526', 'misc'), 'sand': ('#d3bd8e', 'misc'), 'soil': ('#82705a', 'misc'),
    'paving': ('#aaa397', 'ground'), 'court': ('#42705f', 'misc'), 'tar_g': ('#55575a', 'ground'),
    'iron': ('#33383b', 'metal'), 'steel': ('#9a9fa2', 'metal'), 'zinc': ('#b9bfc0', 'metal'),
    'copper': ('#b8693f', 'metal'), 'copper_d': ('#7f4a33', 'metal'), 'verdigris': ('#5f8d7a', 'metal'),
    'gold': ('#b9954a', 'metal'),
    'glass': ('#2c4658', 'glass'), 'water': ('#35606b', 'glass'), 'lamp': ('#e9d79b', 'misc'),
    # sans texture : coques et accastillage en résine, pierre sculptée
    'pl_white': ('#efece4', 'misc'), 'pl_yellow': ('#dfb51f', 'misc'), 'pl_blue': ('#3d607c', 'misc'),
    'pl_orange': ('#c8682d', 'misc'), 'pl_red': ('#8e3228', 'misc'), 'pl_black': ('#262626', 'misc'),
    'sculpt': ('#a9a69c', 'misc'), 'sculpt_l': ('#cfc3a8', 'misc'),
    # monument aux morts (relevé sur photos) ; classes « granite » et « text_* » gérées par sanguinetDecors.js
    'granite': ('#c2c0ba', 'granite'), 'granite_d': ('#aaa8a2', 'granite'), 'joint': ('#77746e', 'granite'),
    'bronze': ('#6a6550', 'metal'), 'bronze_d': ('#4a4636', 'metal'), 'rail': ('#5f6468', 'metal'),
    'pavers': ('#b98e78', 'ground'),
}


class Kit:
    def __init__(self, seed):
        self.rng = np.random.default_rng(seed)
        self.hx = make_hx(self.rng)
        self.B = Builder('misc')

    def c(self, key, j=0.04):
        h, cls = PAL[key]
        return self.hx(h, j, cls=cls)

    def r(self, a=0.0, b=1.0):
        return a + (b - a) * self.rng.random()

    # ---------------------------------------------------------- volumes
    def box(self, x, y0, z, w, h, d, col, ry=0.0, j=0.04):
        """boîte posée : centre (x,z), base y0 ; ry en degrés."""
        a = math.radians(ry)
        ax = (math.cos(a), 0, -math.sin(a))
        az = (math.sin(a), 0, math.cos(a))
        self.B.obox((x, y0 + h / 2, z), ax, UP, az, w / 2, h / 2, d / 2, self.c(col, j))

    def beam(self, p0, p1, w, h, col, j=0.05):
        """poutre de section w×h tendue entre deux points."""
        p0, p1 = np.array(p0, float), np.array(p1, float)
        v = p1 - p0
        ln = np.linalg.norm(v)
        if ln < 1e-6:
            return
        v /= ln
        ref = UP if abs(v[1]) < 0.95 else np.array([1.0, 0, 0])
        s = np.cross(ref, v)
        s /= np.linalg.norm(s)
        t = np.cross(v, s)
        self.B.obox((p0 + p1) / 2, v, s, t, ln / 2, w / 2, h / 2, self.c(col, j))

    def cyl(self, p0, p1, r0, col, r1=None, seg=8, caps=True, j=0.05):
        p0, p1 = np.array(p0, float), np.array(p1, float)
        r1 = r0 if r1 is None else r1
        v = p1 - p0
        v /= np.linalg.norm(v)
        ref = UP if abs(v[1]) < 0.95 else np.array([1.0, 0, 0])
        s = np.cross(ref, v)
        s /= np.linalg.norm(s)
        t = np.cross(v, s)
        cc = self.c(col, j)
        ring = [(math.cos(a) * s + math.sin(a) * t) for a in np.linspace(0, 2 * math.pi, seg + 1)]
        for i in range(seg):
            a, b = ring[i], ring[i + 1]
            q = [p0 + a * r0, p0 + b * r0, p1 + b * r1, p1 + a * r1]
            if r1 < 1e-4:
                self.B.tri(q[0], q[1], p1, cc, facing=a + b)
            else:
                self.B.quad(*q, cc, facing=a + b)
            if caps:
                if r0 > 1e-4:
                    self.B.tri(p0, p0 + b * r0, p0 + a * r0, cc, facing=-v)
                if r1 > 1e-4:
                    self.B.tri(p1, p1 + a * r1, p1 + b * r1, cc, facing=v)

    def post(self, x, z, h, r, col, y0=0.0, seg=6, lean=0.0):
        dx, dz = self.r(-lean, lean), self.r(-lean, lean)
        self.cyl((x, y0, z), (x + dx, y0 + h, z + dz), r, col, seg=seg)

    def blob(self, c, rx, ry, rz, col, seg=7, rings=4, jit=0.0, j=0.08):
        c = np.array(c, float)
        P = []
        for i in range(rings + 1):
            th = math.pi * i / rings
            row = []
            for k in range(seg):
                ph = 2 * math.pi * k / seg + (i % 2) * math.pi / seg
                f = 1 + (self.r(-jit, jit) if 0 < i < rings else 0)
                row.append(c + np.array([rx * math.sin(th) * math.cos(ph), ry * math.cos(th),
                                         rz * math.sin(th) * math.sin(ph)]) * f)
            P.append(row)
        cc = self.c(col, j)
        for i in range(rings):
            for k in range(seg):
                a, b = P[i][k], P[i][(k + 1) % seg]
                d, e = P[i + 1][k], P[i + 1][(k + 1) % seg]
                out = (a + b + d + e) / 4 - c
                if i > 0:
                    self.B.tri(a, b, e, cc, facing=out)
                if i < rings - 1:
                    self.B.tri(a, e, d, cc, facing=out)

    def disc(self, x, y, z, rx, col, rz=None, seg=24, jit=0.0):
        rz = rx if rz is None else rz
        cc = self.c(col, 0.02)
        pts = []
        for k in range(seg):
            a = 2 * math.pi * k / seg
            f = 1 + self.r(-jit, jit)
            pts.append((x + math.cos(a) * rx * f, y, z + math.sin(a) * rz * f))
        for k in range(seg):
            self.B.tri((x, y, z), pts[k], pts[(k + 1) % seg], cc, facing=UP)
        return pts

    def prism(self, profile, x0, x1, col):
        """profil convexe [(z,y)...] extrudé le long de x."""
        cc = self.c(col, 0.02)
        n = len(profile)
        cz = sum(p[0] for p in profile) / n
        cy = sum(p[1] for p in profile) / n
        for i in range(n):
            (z0, y0), (z1, y1) = profile[i], profile[(i + 1) % n]
            self.B.quad((x0, y0, z0), (x1, y0, z0), (x1, y1, z1), (x0, y1, z1), cc,
                        facing=np.array([0, (y0 + y1) / 2 - cy, (z0 + z1) / 2 - cz]))
        for x, s in ((x0, -1), (x1, 1)):
            for i in range(1, n - 1):
                tri = [(x, profile[k][1], profile[k][0]) for k in (0, i, i + 1)]
                self.B.tri(*tri, cc, facing=np.array([s, 0, 0]))

    # ---------------------------------------------------------- toitures
    def slope(self, e0, e1, r1, r0, col='tile', th=0.12, ribs=0.42, ribcol=None):
        """pan de toit : égout e0->e1, faîtage r0->r1 ; côtes de tuiles dans le sens de la pente."""
        e0, e1, r1, r0 = (np.array(p, float) for p in (e0, e1, r1, r0))
        n = np.cross(e1 - e0, r0 - e0)
        n /= np.linalg.norm(n)
        if n[1] < 0:
            n = -n
        top = [p + n * th for p in (e0, e1, r1, r0)]
        cc = self.c(col, 0.04)
        self.B.quad(*top, cc, facing=n)
        under = self.c('wood_d', 0.03)
        self.B.quad(e0, e1, r1, r0, under, facing=-n)
        mid = (e0 + e1 + r0 + r1) / 4
        edges = [(0, 1), (1, 2), (2, 3), (3, 0)]
        base = [e0, e1, r1, r0]
        for a, b in edges:
            out = (base[a] + base[b]) / 2 - mid
            self.B.quad(base[a], base[b], top[b], top[a], under, facing=out)
        if ribs:
            ln = max(np.linalg.norm(e1 - e0), np.linalg.norm(r1 - r0))
            k = max(2, int(ln / ribs))
            for i in range(k):
                t = (i + 0.5) / k
                a = e0 + (e1 - e0) * t + n * (th + 0.015)
                b = r0 + (r1 - r0) * t + n * (th + 0.015)
                self.beam(a, b, ribs * 0.42, 0.05, ribcol or col, j=0.12)

    def gable_roof(self, x, z, w, d, yf, yr, yb=None, rz=0.0, over=0.45, col='tile', gover=0.3, ridge=True,
                   ribs=0.42, ribcol=None):
        """toit à deux pans, faîtage selon x ; yf/yb hauteur des égouts avant/arrière au nu du mur,
        rz décalage du faîtage (toit landais dissymétrique)."""
        yb = yf if yb is None else yb
        zr = z + rz
        sf = (yr - yf) / max(0.01, z + d / 2 - zr)
        sb = (yr - yb) / max(0.01, zr - (z - d / 2))
        x0, x1 = x - w / 2 - gover, x + w / 2 + gover
        zf, zb = z + d / 2 + over, z - d / 2 - over
        ef, eb = yf - sf * over, yb - sb * over
        self.slope((x0, ef, zf), (x1, ef, zf), (x1, yr, zr), (x0, yr, zr), col, ribs=ribs, ribcol=ribcol)
        self.slope((x1, eb, zb), (x0, eb, zb), (x0, yr, zr), (x1, yr, zr), col, ribs=ribs, ribcol=ribcol)
        if ridge:
            self.cyl((x0, yr + 0.14, zr), (x1, yr + 0.14, zr), 0.13, ribcol or col, seg=6)

    def hip_roof(self, x, z, w, d, ye, yr, over=0.45, col='tile'):
        x0, x1, z0, z1 = x - w / 2 - over, x + w / 2 + over, z - d / 2 - over, z + d / 2 + over
        hl = max(0.15, (w - d) / 2)
        a, b = (x - hl, yr, z), (x + hl, yr, z)
        self.slope((x0, ye, z1), (x1, ye, z1), b, a, col)
        self.slope((x1, ye, z0), (x0, ye, z0), a, b, col)
        self.slope((x1, ye, z1), (x1, ye, z0), b, (b[0] + 0.01, yr, z), col)
        self.slope((x0, ye, z0), (x0, ye, z1), a, (a[0] - 0.01, yr, z), col)
        self.cyl((a[0], yr + 0.14, z), (b[0], yr + 0.14, z), 0.13, col, seg=6)

    def house_body(self, x, z, w, d, yf, yr, yb=None, rz=0.0, col='white', skirt=0.35):
        yb = yf if yb is None else yb
        prof = [(z - d / 2, -skirt), (z + d / 2, -skirt), (z + d / 2, yf), (z + rz, yr - 0.02), (z - d / 2, yb)]
        self.prism(prof, x - w / 2, x + w / 2, col)

    def chimney(self, x, z, y0, h, col='white', w=0.55):
        self.box(x, y0, z, w, h, w, col)
        self.box(x, y0 + h, z, w + 0.18, 0.1, w + 0.18, 'stone_d')
        self.box(x, y0 + h + 0.1, z, w * 0.6, 0.22, w * 0.6, 'tile_d')

    # ---------------------------------------------------------- éléments de façade
    @staticmethod
    def frame(face, wx, wz):
        """repère d'une façade : origine au nu du mur, u horizontal, n normale sortante."""
        n = {'+z': (0, 0, 1), '-z': (0, 0, -1), '+x': (1, 0, 0), '-x': (-1, 0, 0)}[face]
        n = np.array(n, float)
        u = np.cross(UP, n)
        return np.array([wx, 0.0, wz]), u, n

    def fbox(self, fr, u, y, d, w, h, t, col, roll=0.0):
        o, uu, n = fr
        a = math.radians(roll)
        ax = uu * math.cos(a) + UP * math.sin(a)
        ay = -uu * math.sin(a) + UP * math.cos(a)
        self.B.obox(o + uu * u + UP * y + n * d, ax, ay, n, w / 2, h / 2, t / 2, self.c(col, 0.03))

    def arch(self, fr, u, y, d, radius, t, col, seg=10, thick=0.14):
        o, uu, n = fr
        pts = [o + uu * (u + math.cos(a) * radius) + UP * (y + math.sin(a) * radius) + n * d
               for a in np.linspace(0, math.pi, seg + 1)]
        for a, b in zip(pts, pts[1:]):
            self.beam(a, b, thick, t, col)

    def window(self, fr, u, y, w=1.0, h=1.25, frame='paintw', shutter=None, sill=True, arched=False,
               lintel=None):
        self.fbox(fr, u, y + h / 2, 0.03, w + 0.14, h + 0.14, 0.06, frame)
        self.fbox(fr, u, y + h / 2, 0.065, w - 0.06, h - 0.06, 0.03, 'glass')
        self.fbox(fr, u, y + h / 2, 0.09, 0.05, h - 0.04, 0.03, frame)
        self.fbox(fr, u, y + h * 0.62, 0.09, w - 0.04, 0.045, 0.03, frame)
        if sill:
            self.fbox(fr, u, y - 0.12, 0.09, w + 0.3, 0.1, 0.2, 'stone')
        if lintel:
            self.fbox(fr, u, y + h + 0.16, 0.05, w + 0.34, 0.18, 0.1, lintel)
        if arched:
            self.arch(fr, u, y + h + 0.05, 0.08, w / 2, 0.1, lintel or 'stone')
            o, uu, n = fr
            c = o + uu * u + UP * (y + h + 0.05) + n * 0.07
            pts = [c + uu * math.cos(a) * w / 2 + UP * math.sin(a) * w / 2 for a in np.linspace(0, math.pi, 9)]
            for a, b in zip(pts, pts[1:]):
                self.B.tri(c, a, b, self.c('glass'), facing=n)
        if shutter:
            sw = w / 2 + 0.02
            for s in (-1, 1):
                cu = u + s * (w / 2 + sw / 2 + 0.1)
                self.fbox(fr, cu, y + h / 2, 0.05, sw, h + 0.06, 0.06, shutter)
                for yy in (0.18, 0.82):
                    self.fbox(fr, cu, y + h * yy, 0.095, sw - 0.06, 0.08, 0.03, shutter)

    def door(self, fr, u, y=0.0, w=1.1, h=2.2, col='wood_d', frame='stone', arched=False):
        self.fbox(fr, u, y + h / 2, 0.03, w + 0.24, h + 0.12, 0.06, frame)
        self.fbox(fr, u, y + h / 2, 0.07, w, h, 0.04, col)
        k = max(2, int(w / 0.28))
        for i in range(1, k):
            self.fbox(fr, u - w / 2 + w * i / k, y + h / 2, 0.095, 0.025, h - 0.08, 0.015, 'wood_d')
        self.fbox(fr, u + w * 0.3, y + h * 0.47, 0.12, 0.07, 0.07, 0.05, 'iron')
        self.fbox(fr, u, y + 0.05, 0.2, w + 0.4, 0.1, 0.36, 'stone_d')
        if arched:
            self.arch(fr, u, y + h, 0.08, w / 2 + 0.08, 0.14, frame)
            o, uu, n = fr
            c = o + uu * u + UP * (y + h) + n * 0.07
            pts = [c + uu * math.cos(a) * w / 2 + UP * math.sin(a) * w / 2 for a in np.linspace(0, math.pi, 9)]
            for a, b in zip(pts, pts[1:]):
                self.B.tri(c, a, b, self.c(col), facing=n)

    def timber(self, fr, width, y0, y1, col='wood_d', step=1.2, braces=True, t=0.14):
        """pans de bois (colombage) sur une façade."""
        h = y1 - y0
        for y in (y0 + t / 2, y0 + h * 0.55, y1 - t / 2):
            self.fbox(fr, 0, y, 0.025, width, t, 0.05, col)
        k = max(1, int(round(width / step)))
        for i in range(k + 1):
            u = -width / 2 + width * i / k
            u = max(-width / 2 + t / 2, min(width / 2 - t / 2, u))
            self.fbox(fr, u, y0 + h / 2, 0.03, t, h, 0.05, col)
        if braces:
            cell = width / k
            for i, s in ((0, 1), (k - 1, -1)):
                u = -width / 2 + cell * (i + 0.5)
                ang = math.degrees(math.atan2(h * 0.55, cell)) * s
                self.fbox(fr, u, y0 + h * 0.275, 0.022, math.hypot(cell, h * 0.55) * 0.95, t * 0.8, 0.04, col,
                          roll=ang)

    # ---------------------------------------------------------- bois, brande, végétation
    def planks_wall(self, fr, width, y0, y1, col='wood', pw=0.18, d=0.02):
        k = max(1, int(width / pw))
        for i in range(k):
            u = -width / 2 + width * (i + 0.5) / k
            self.fbox(fr, u, (y0 + y1) / 2, d + self.r(0, 0.012), width / k * 0.92, (y1 - y0), 0.03, col)

    def deck(self, x0, x1, z0, z1, y, col='wood_g', pw=0.16, th=0.05):
        """lames posées en travers du sens de marche (marche selon z)."""
        k = max(1, int((z1 - z0) / pw))
        for i in range(k):
            z = z0 + (z1 - z0) * (i + 0.5) / k
            self.box((x0 + x1) / 2 + self.r(-0.015, 0.015), y - th, z, x1 - x0, th, (z1 - z0) / k * 0.9, col, j=0.1)

    def rail(self, p0, p1, h=1.0, col='wood', step=1.4, r=0.05, mid=True):
        p0, p1 = np.array(p0, float), np.array(p1, float)
        k = max(1, int(round(np.linalg.norm(p1 - p0) / step)))
        for i in range(k + 1):
            p = p0 + (p1 - p0) * i / k
            self.cyl(p, p + UP * h, r, col, seg=6)
        self.beam(p0 + UP * h, p1 + UP * h, r * 2.2, r * 1.6, col)
        if mid:
            self.beam(p0 + UP * h * 0.55, p1 + UP * h * 0.55, r * 1.4, r * 1.2, col)

    def sticks(self, p0, p1, h, n, col=('brande', 'brande_d', 'brande_l'), spread=0.05, r=0.022, y_var=0.2,
               lean=0.05):
        """rideau de brande : fines tiges verticales serrées entre p0 et p1."""
        p0, p1 = np.array(p0, float), np.array(p1, float)
        for i in range(n):
            t = (i + self.r()) / n
            p = p0 + (p1 - p0) * t + np.array([self.r(-spread, spread), 0, self.r(-spread, spread)])
            q = p + np.array([self.r(-lean, lean), h * (1 + self.r(-y_var, y_var)), self.r(-lean, lean)])
            self.cyl(p, q, r, col[int(self.r(0, len(col) - 0.01))], r1=r * 0.35, seg=3, caps=False, j=0.14)

    def foliage(self, x, y, z, rad, n=5, cols=('leaf', 'leaf_d', 'leaf_l'), flat=0.75):
        for i in range(n):
            a = self.r(0, 6.283)
            d = self.r(0, rad * 0.7) if i else 0
            s = rad * self.r(0.45, 0.75)
            self.blob((x + math.cos(a) * d, y + self.r(-0.25, 0.3) * rad, z + math.sin(a) * d),
                      s, s * flat, s, cols[i % len(cols)], seg=7, rings=4, jit=0.18)

    def tuft(self, x, z, h, n=14, col='reed', y0=0.0, rad=0.3):
        for _ in range(n):
            px, pz = x + self.r(-rad, rad), z + self.r(-rad, rad)
            self.cyl((px, y0, pz), (px + self.r(-0.15, 0.15), y0 + h * self.r(0.6, 1.1), pz + self.r(-0.15, 0.15)),
                     0.016, col, r1=0.002, seg=3, caps=False, j=0.16)

    def duck(self, x, y, z, ry=0.0, male=True):
        a = math.radians(ry)
        f = np.array([math.sin(a), 0, math.cos(a)])
        c = np.array([x, y, z])
        body = 'duck_b' if not male else 'duck_w'
        self.blob(c + UP * 0.08, 0.15, 0.12, 0.2, body, seg=8, rings=5)
        self.blob(c + f * -0.17 + UP * 0.12, 0.07, 0.05, 0.1, 'duck_b', seg=6, rings=4)
        head = c + f * 0.17 + UP * 0.28
        self.cyl(c + f * 0.12 + UP * 0.12, head, 0.045, 'duck_g' if male else 'duck_b', seg=6)
        self.blob(head, 0.075, 0.07, 0.08, 'duck_g' if male else 'duck_b', seg=7, rings=4)
        self.cyl(head + f * 0.05, head + f * 0.17 + UP * -0.02, 0.032, 'beak', r1=0.012, seg=5)

    def hull(self, length, beam, depth, y_keel, col, deck_col=None, x=0.0, z=0.0, n=10, sharp=1.0):
        """coque allongée selon z, extrémités effilées."""
        sec = []
        for i in range(n + 1):
            t = i / n * 2 - 1
            k = max(0.04, (1 - abs(t) ** 2.4) ** sharp)
            zz = z + t * length / 2
            rise = depth * 0.35 * abs(t) ** 3
            sec.append([(x - beam / 2 * k, y_keel + depth, zz), (x - beam / 2 * k * 0.8, y_keel + depth * 0.3 + rise, zz),
                        (x, y_keel + rise, zz), (x + beam / 2 * k * 0.8, y_keel + depth * 0.3 + rise, zz),
                        (x + beam / 2 * k, y_keel + depth, zz)])
        cc = self.c(col, 0.02)
        for a, b in zip(sec, sec[1:]):
            for j in range(4):
                mid = (np.array(a[j]) + np.array(b[j + 1])) / 2
                self.B.quad(a[j], a[j + 1], b[j + 1], b[j], cc, facing=mid - np.array([x, y_keel + depth, mid[2]]))
            self.B.quad(a[0], a[4], b[4], b[0], self.c(deck_col or col, 0.02), facing=UP)
        for s in (sec[0], sec[-1]):
            for j in range(1, 4):
                self.B.tri(s[0], s[j], s[j + 1], cc)
        for a, b in zip(sec, sec[1:]):
            for j in (0, 4):
                self.beam(a[j], b[j], 0.05, 0.05, deck_col or col)

    # ---------------------------------------------------------- pierre taillée, reliefs, inscriptions
    def frustum(self, y0, y1, w0, w1, col, x=0.0, z=0.0):
        """tronc de pyramide à base carrée, faces alignées sur les axes."""
        cc = self.c(col, 0.015)
        a = [np.array((x + sx * w0 / 2, y0, z + sz * w0 / 2)) for sx, sz in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
        b = [np.array((x + sx * w1 / 2, y1, z + sz * w1 / 2)) for sx, sz in ((-1, 1), (1, 1), (1, -1), (-1, -1))]
        for i in range(4):
            j = (i + 1) % 4
            mid = (a[i] + a[j]) / 2 - np.array((x, y0, z))
            self.B.quad(a[i], a[j], b[j], b[i], cc, facing=np.array((mid[0], 0, mid[2])))
        self.B.quad(*a, cc, facing=-UP)
        self.B.quad(*b, cc, facing=UP)

    def plate(self, pts, z0, z1, col):
        """polygone convexe [(x,y)...] en relief : face avant en z1, flancs jusqu'à z0 (face +Z)."""
        cc = self.c(col, 0.08)
        n = len(pts)
        cx, cy = sum(p[0] for p in pts) / n, sum(p[1] for p in pts) / n
        for i in range(n):
            (ax, ay), (bx, by) = pts[i], pts[(i + 1) % n]
            self.B.tri((cx, cy, z1 + 0.004), (ax, ay, z1), (bx, by, z1), cc, facing=np.array((0, 0, 1.0)))
            self.B.quad((ax, ay, z0), (bx, by, z0), (bx, by, z1), (ax, ay, z1), cc,
                        facing=np.array(((ax + bx) / 2 - cx, (ay + by) / 2 - cy, 0.0)))

    def leaf(self, base, tip, width, z0, z1, col='bronze'):
        """feuille en losange allongé entre deux points (x,y)."""
        b, t = np.array(base, float), np.array(tip, float)
        v = t - b
        s = np.array((-v[1], v[0])) / max(1e-6, np.linalg.norm(v)) * width / 2
        m = b + v * 0.42
        self.plate([tuple(b), tuple(m - s), tuple(t), tuple(m + s)], z0, z1, col)

    def text_panel(self, cls, face, dist, y0, y1, w):
        """panneau d'inscription : UV 0..1 (v = 0 en haut), posé à `dist` de l'axe sur la face donnée."""
        o, u, n = self.frame(face, 0, 0)
        o = n * dist
        q = [o - u * w / 2 + UP * y0, o + u * w / 2 + UP * y0, o + u * w / 2 + UP * y1, o - u * w / 2 + UP * y1]
        white = self.hx('#ffffff', 0.0, cls=cls)
        self.B.quad(*q, white, facing=n)
        part = self.B.parts[cls]
        uv = {0: (0, 1), 1: (1, 1), 2: (1, 0), 3: (0, 0)}
        part['U'][-1] = np.array([uv[i] for i in range(4)], float)

    def mesh_obj(self, v, f, col):
        self.B.mesh(SimpleNamespace(vertices=np.array(v, float), faces=np.array(f, int)), self.c(col))
