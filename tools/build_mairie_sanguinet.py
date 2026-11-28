#!/usr/bin/env python3
"""Mairie de Sanguinet (Hôtel de Ville) — modèle réaliste relevé sur Street View (mars 2025) et vue aérienne.

Repère du modèle : celui de l'emprise de public/data/buildings.json (bâtiment [49054, -3282]) — X vers l'est,
Z vers le sud, Y vers le haut, 1 unité = 1 m, origine au point d'ancrage, Y = 0 au sol. Pose dans la carte :
x = 4905.4, z = -328.2, yaw = 0.

Le bâtiment est orthogonal selon deux axes : « a » vers le sud-ouest (entrée « MAIRIE ») et « b » vers le sud-est
(porche côté Café du Lac).

Sorties : public/models/mairie_sanguinet.glb, _lod1.glb, _lod2.glb
Usage : python3 tools/build_mairie_sanguinet.py
"""
import math
import pathlib
import sys

import numpy as np
import trimesh

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from glb_common import Builder, make_hx  # noqa: E402

OUT = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'models' / 'mairie_sanguinet.glb'
SK = -1.2
UP = np.array([0.0, 1.0, 0.0])
AX = np.array([-0.655, 0.0, 0.7556])        # axe a (sud-ouest)
BX = np.array([0.7556, 0.0, 0.655])         # axe b (sud-est)

RNG = np.random.default_rng(1983)
hx = make_hx(RNG)
B = Builder('misc')
LOD = 0

# emprise réelle (décimètres, relative au point d'ancrage) — buildings.json
_FP = [118, -118, 124, -115, 128, -111, 132, -106, 135, -100, 136, -94, 137, -88, 136, -83, 135, -78, 132, -73,
       130, -69, 125, -63, 121, -61, 118, -59, 114, -58, 109, -57, 104, -56, 101, -57, 97, -58, 94, -59, 90, -60,
       88, -62, 85, -64, -44, 88, 53, 171, -1, 235, -31, 207, -55, 235, -50, 279, -162, 289, -167, 237, -273, 145,
       -327, 150, -337, 38, -288, 33, -267, 6, -298, -21, -246, -83, -184, -30, -13, -226]
FP = [(_FP[i] / 10, _FP[i + 1] / 10) for i in range(0, len(_FP), 2)]

# ------------------------------------------------------------------ palette relevée sur les photos
RENDER = '#eadab4'
RENDER_UP = '#e5d4ad'
TRIM = '#ecddb8'
STONE_D = '#b7a584'
GLASS = ['#33424f', '#3b4b58', '#2e3a45', '#43545f', '#384653']
F_BLUE = '#819db8'          # menuiseries des verrières
F_DOOR = '#8aacd8'          # portes d'entrée
F_WHITE = '#dcdcd5'
ZINC = '#767b7e'
TILE_CREST, TILE_TROUGH = '#a36a50', '#6d4535'
GENOISE = ['#b4805c', '#a57252', '#be8d68']


def col(h, cls='misc', j=0.02):
    return hx(h, j, cls=cls)


def pick(pal, cls='misc', j=0.03):
    return col(pal[int(RNG.integers(len(pal)))], cls, j)


def vnoise(u, v, seed):
    def h(i, j):
        n = (i * 374761393 + j * 668265263 + seed * 1442695041) & 0xFFFFFFFF
        n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
        return (n ^ (n >> 16)) / 0xFFFFFFFF
    i, j = math.floor(u), math.floor(v)
    fu, fv = u - i, v - j
    fu, fv = fu * fu * (3 - 2 * fu), fv * fv * (3 - 2 * fv)
    return (h(i, j) * (1 - fu) + h(i + 1, j) * fu) * (1 - fv) + (h(i, j + 1) * (1 - fu) + h(i + 1, j + 1) * fu) * fv


def mix(c, t, k):
    return c + (np.asarray(t) - np.asarray(c)) * max(0.0, min(1.0, k))


def P(a, b, y):
    return AX * a + BX * b + UP * y


# ================================================================== plans verticaux
class Face:
    """plan vertical : P(u, y, off) = origine + u·du + y·UP + off·n (n = normale sortante)."""
    def __init__(self, origin, du, n, L=0.0):
        self.o = np.array(origin, float)
        self.du = np.array(du, float) / np.linalg.norm(du)
        self.n = np.array(n, float) / np.linalg.norm(n)
        self.L = L

    def P(self, u, y, off=0.0):
        return self.o + self.du * u + UP * y + self.n * off

    def shift(self, off):
        return Face(self.o + self.n * off, self.du, self.n, self.L)


def seg_face(p0, p1):
    """plan allant de p0 à p1 (x, z) ; normale sortante (dz, -dx)."""
    dx, dz = p1[0] - p0[0], p1[1] - p0[1]
    L = math.hypot(dx, dz)
    return Face((p0[0], 0, p0[1]), (dx / L, 0, dz / L), (dz / L, 0, -dx / L), L)


def edge(i):
    return seg_face(FP[i], FP[(i + 1) % len(FP)])


def ab_face(a0, b0, a1, b1):
    p, q = P(a0, b0, 0), P(a1, b1, 0)
    return seg_face((p[0], p[2]), (q[0], q[2]))


def fbox(F, u0, u1, y0, y1, d0, d1, c):
    B.obox(F.P((u0 + u1) / 2, (y0 + y1) / 2, (d0 + d1) / 2), F.du, UP, F.n,
           (u1 - u0) / 2, (y1 - y0) / 2, (d1 - d0) / 2, c)


def fquad(F, pts, c, off=0.0, facing=None):
    B.quad(*[F.P(u, y, off) for u, y in pts], c, facing=F.n if facing is None else facing)


def bar(F, ua, ya, ub, yb, w, d0, d1, c):
    """barre inclinée dans le plan, de (ua, ya) à (ub, yb)."""
    a, b = F.P(ua, ya, (d0 + d1) / 2), F.P(ub, yb, (d0 + d1) / 2)
    d = b - a
    L = np.linalg.norm(d)
    if L < 1e-4:
        return
    ax = d / L
    B.obox((a + b) / 2, ax, np.cross(F.n, ax), F.n, L / 2, w / 2, (d1 - d0) / 2, c)


def strip(F, ua, ya, ub, yb, w, d, c):
    """trait plat (une face) dans le plan."""
    a, b = F.P(ua, ya, d), F.P(ub, yb, d)
    L = np.linalg.norm(b - a)
    if L < 1e-4:
        return
    s = np.cross(F.n, (b - a) / L) * (w / 2)
    B.quad(a - s, b - s, b + s, a + s, c, facing=F.n)


def rod(a, b, w, c):
    """barre carrée libre entre deux points."""
    a, b = np.array(a, float), np.array(b, float)
    d = b - a
    L = np.linalg.norm(d)
    if L < 1e-4:
        return
    ax = d / L
    s = np.cross(ax, UP)
    if np.linalg.norm(s) < 1e-4:
        s = np.array([1.0, 0, 0])
    s /= np.linalg.norm(s)
    B.obox((a + b) / 2, ax, np.cross(s, ax), s, L / 2, w / 2, w / 2, c)


def cyl(p, r0, y0, y1, c, seg=8, r1=None, cap=True):
    if LOD:
        seg = min(seg, (5, 4)[LOD - 1])
    r1 = r0 if r1 is None else r1
    x, z = p[0], p[2]
    for i in range(seg):
        t0, t1 = 2 * math.pi * i / seg, 2 * math.pi * (i + 1) / seg
        a = (x + r0 * math.cos(t0), y0, z + r0 * math.sin(t0))
        b = (x + r0 * math.cos(t1), y0, z + r0 * math.sin(t1))
        cc = (x + r1 * math.cos(t1), y1, z + r1 * math.sin(t1))
        d = (x + r1 * math.cos(t0), y1, z + r1 * math.sin(t0))
        tm = (t0 + t1) / 2
        B.quad(a, b, cc, d, c, facing=np.array([math.cos(tm), 0.1, math.sin(tm)]))
        if cap and not LOD:
            B.tri((x, y1, z), d, cc, c, facing=UP)


# ================================================================== ouvertures et murs
class Op:
    def __init__(self, kind, uc, y0, w, h, style='white', mull=(), trans=(), depth=0.22, grid=None):
        self.kind, self.uc, self.y0, self.w, self.h = kind, uc, y0, w, h
        self.style, self.mull, self.trans, self.depth, self.grid = style, mull, trans, depth, grid
        self.ua, self.ub = uc - w / 2, uc + w / 2

    def lo(self, u):
        if self.kind == 'circle':
            r = self.w / 2
            return self.y0 + r - math.sqrt(max(0.0, r * r - (u - self.uc) ** 2))
        return self.y0

    def hi(self, u):
        r = self.w / 2
        if self.kind == 'circle':
            return self.y0 + r + math.sqrt(max(0.0, r * r - (u - self.uc) ** 2))
        if self.kind == 'arch':
            return self.y0 + self.h - r + math.sqrt(max(0.0, r * r - (u - self.uc) ** 2))
        return self.y0 + self.h

    def cuts(self):
        if self.kind == 'rect':
            return [self.ua, self.ub]
        n = 14 if self.w > 1.8 else 10
        return [self.ua + self.w * (0.5 - 0.5 * math.cos(math.pi * k / n)) for k in range(n + 1)]


def wash(p, base, y_foot=0.9):
    c = base * (0.978 + 0.044 * vnoise((p[0] + p[2] * 1.37) * 0.35, p[1] * 0.45, 11))
    if p[1] < y_foot:
        c = mix(c, DIRT, (y_foot - max(p[1], 0.0)) * 0.42)
    return c


DIRT = col('#968669', 'misc', 0)


def fill(F, ua, ub, fa, fb, base, off=0.0, cls='misc'):
    """quadrilatère de mur entre les profils bas fa(u) et haut fb(u), teinte lissée par sommet."""
    lo0, lo1, hi0, hi1 = fa(ua), fa(ub), fb(ua), fb(ub)
    if hi0 - lo0 < 1e-3 and hi1 - lo1 < 1e-3:
        return
    bands = [(lo0, lo1, hi0, hi1)]
    if min(lo0, lo1) < 0.9 < min(hi0, hi1) and max(lo0, lo1) < 0.9:
        bands = [(lo0, lo1, 0.9, 0.9), (0.9, 0.9, hi0, hi1)]
    for a0, a1, b0, b1 in bands:
        pts = [F.P(ua, a0, off), F.P(ub, a1, off), F.P(ub, b1, off), F.P(ua, b0, off)]
        cols = [wash(p, base) for p in pts]
        f = [[0, 1, 2], [0, 2, 3]]
        if np.dot(np.cross(F.du, UP), F.n) < 0:
            f = [[0, 2, 1], [0, 3, 2]]
        B.grid(pts, f, cols, cls)


def frame_col(style):
    return {'white': col(F_WHITE, 'paint'), 'blue': col(F_BLUE, 'misc'), 'door': col(F_DOOR, 'misc'),
            'dark': col('#4a4f52', 'metal')}[style]


def arc(F, uc, yc, r0, r1, d0, d1, c, a0=0.0, a1=math.pi, n=12):
    if LOD:
        n = max(8 if a1 - a0 > 4 else 4, n // 3)
    for i in range(n):
        t0, t1 = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n
        p = lambda r, t, d: F.P(uc + r * math.cos(t), yc + r * math.sin(t), d)
        B.quad(p(r0, t0, d1), p(r1, t0, d1), p(r1, t1, d1), p(r0, t1, d1), c, facing=F.n)
        if LOD:
            continue
        tm = (t0 + t1) / 2
        radial = F.du * math.cos(tm) + UP * math.sin(tm)
        B.quad(p(r1, t0, d0), p(r1, t1, d0), p(r1, t1, d1), p(r1, t0, d1), c * 0.9, facing=radial)
        B.quad(p(r0, t0, d0), p(r0, t1, d0), p(r0, t1, d1), p(r0, t0, d1), c * 0.82, facing=-radial)


def disc(F, uc, yc, r, c, off, n=16):
    if LOD:
        n = (8, 6)[LOD - 1]
    for i in range(n):
        t0, t1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        B.tri(F.P(uc, yc, off), F.P(uc + r * math.cos(t0), yc + r * math.sin(t0), off),
              F.P(uc + r * math.cos(t1), yc + r * math.sin(t1), off), c, facing=F.n)


def reveal(F, o, c):
    us = o.cuts()
    d = o.depth
    mid = o.uc
    for a, b in zip(us[:-1], us[1:]):
        for fn, sg in ((o.hi, -1), (o.lo, 1)):
            side = F.du * (0.5 if (a + b) / 2 < mid else -0.5) * (1 if sg < 0 else -1)
            B.quad(F.P(a, fn(a), 0), F.P(b, fn(b), 0), F.P(b, fn(b), -d), F.P(a, fn(a), -d), c * 0.84,
                   facing=UP * sg + side)
    for u, sg in ((o.ua, 1), (o.ub, -1)):
        lo, hi = o.lo(u), o.hi(u)
        if hi - lo > 0.02:
            B.quad(F.P(u, lo, 0), F.P(u, hi, 0), F.P(u, hi, -d), F.P(u, lo, -d), c * 0.9, facing=F.du * sg)


def glaze(F, o):
    """vitrage au fond de l'ébrasement, avec ses menuiseries."""
    d = o.depth
    us = o.cuts()
    if o.grid:                                  # verrière : un carreau = une teinte (reflets variés)
        nx, ny = o.grid
        for i in range(nx):
            for j in range(ny):
                u0, u1 = o.ua + o.w * i / nx, o.ua + o.w * (i + 1) / nx
                y0, y1 = o.y0 + o.h * j / ny, o.y0 + o.h * (j + 1) / ny
                c = mix(pick(GLASS, 'glass', 0.12), col('#93a7b6', 'glass', 0), (j / max(ny - 1, 1)) ** 1.5 * 0.55 + RNG.random() * 0.12)
                fquad(F, [(u0, y0), (u1, y0), (u1, y1), (u0, y1)], c, -d)
    else:
        base = pick(GLASS, 'glass', 0.04)
        for a, b in zip(us[:-1], us[1:]):
            fquad(F, [(a, o.lo(a)), (b, o.lo(b)), (b, o.hi(b)), (a, o.hi(a))], base, -d)
    fc = frame_col(o.style)
    d0, d1 = -d, -d + 0.07
    if o.grid:
        nx, ny = o.grid
        for i in range(nx + 1):
            u = o.ua + o.w * i / nx
            u = min(max(u, o.ua + 0.035), o.ub - 0.035)
            fbox(F, u - 0.035, u + 0.035, o.y0, o.y0 + o.h, d0, d1 + 0.03, fc)
        for j in range(ny + 1):
            y = min(max(o.y0 + o.h * j / ny, o.y0 + 0.035), o.y0 + o.h - 0.035)
            fbox(F, o.ua, o.ub, y - 0.035, y + 0.035, d0, d1, fc)
        for i, j in ((0, 1), (nx - 1, 1), (nx - 1, 0)):       # ouvrants, cadre plus clair
            u0, u1 = o.ua + o.w * i / nx + 0.08, o.ua + o.w * (i + 1) / nx - 0.08
            y0, y1 = o.y0 + o.h * j / ny + 0.08, o.y0 + o.h * (j + 1) / ny - 0.08
            c = col('#7391ad', 'metal')
            for q in ((u0, y0, u1, y0), (u1, y0, u1, y1), (u1, y1, u0, y1), (u0, y1, u0, y0)):
                bar(F, *q, 0.07, d0, d1 + 0.02, c)
        return
    w = 0.09
    if o.kind == 'circle':
        r = o.w / 2
        arc(F, o.uc, o.y0 + r, r - w, r, d0, d1, fc, 0, 2 * math.pi, 18)
        bar(F, o.uc - r, o.y0 + r, o.uc + r, o.y0 + r, 0.045, d0, d1, fc)
        bar(F, o.uc, o.y0, o.uc, o.y0 + 2 * r, 0.045, d0, d1, fc)
        return
    top_s = o.hi(o.ua)
    for u in (o.ua + w / 2, o.ub - w / 2):
        fbox(F, u - w / 2, u + w / 2, o.y0, top_s, d0, d1, fc)
    fbox(F, o.ua, o.ub, o.y0, o.y0 + w, d0, d1, fc)
    if o.kind == 'arch':
        arc(F, o.uc, top_s, o.w / 2 - w, o.w / 2, d0, d1, fc, n=14)
    else:
        fbox(F, o.ua, o.ub, top_s - w, top_s, d0, d1, fc)
    for m in o.mull:
        u = o.uc + m
        fbox(F, u - 0.035, u + 0.035, o.y0, o.hi(u) - 0.04, d0, d1, fc)
    for y in o.trans:
        half = o.w / 2
        if o.kind == 'arch' and y > top_s:
            half = math.sqrt(max(0.0, (o.w / 2) ** 2 - (y - top_s) ** 2))
        fbox(F, o.uc - half, o.uc + half, y - 0.035, y + 0.035, d0, d1, fc)
    if o.style == 'door':                       # deux vantaux centraux, montants et traverses
        top = o.y0 + 2.25
        for u in (o.uc - 0.78, o.uc - 0.06, o.uc + 0.06, o.uc + 0.78):
            fbox(F, u - 0.06, u + 0.06, o.y0, top, d0, d1 + 0.02, fc)
        for y0_, y1_ in ((o.y0, o.y0 + 0.24), (o.y0 + 1.0, o.y0 + 1.09), (top - 0.07, top + 0.07)):
            fbox(F, o.uc - 0.78, o.uc + 0.78, y0_, y1_, d0, d1 + 0.02, fc)


def flat(F, o):
    """aplat devant un mur plein (niveaux simplifiés)."""
    off = 0.04 if LOD == 1 else 0.14
    c = col(GLASS[1], 'glass', 0.03)
    if o.kind == 'circle':
        disc(F, o.uc, o.y0 + o.w / 2, o.w / 2, c, off)
    elif o.kind == 'arch':
        r = o.w / 2
        yc = o.y0 + o.h - r
        fquad(F, [(o.ua, o.y0), (o.ub, o.y0), (o.ub, yc), (o.ua, yc)], c, off)
        n = 5 if LOD == 1 else 3
        for k in range(n):
            t0, t1 = math.pi * k / n, math.pi * (k + 1) / n
            B.tri(F.P(o.uc, yc, off), F.P(o.uc + r * math.cos(t0), yc + r * math.sin(t0), off),
                  F.P(o.uc + r * math.cos(t1), yc + r * math.sin(t1), off), c, facing=F.n)
    else:
        fquad(F, [(o.ua, o.y0), (o.ub, o.y0), (o.ub, o.y0 + o.h), (o.ua, o.y0 + o.h)], c, off)
    if LOD != 1:
        return
    fc = frame_col(o.style)
    if o.grid:
        nx, ny = o.grid
        for i in range(nx + 1):
            u = o.ua + o.w * i / nx
            strip(F, u, o.y0, u, o.y0 + o.h, 0.08, off + 0.02, fc)
        for j in range(ny + 1):
            y = o.y0 + o.h * j / ny
            strip(F, o.ua, y, o.ub, y, 0.08, off + 0.02, fc)
        return
    if o.kind != 'circle':
        for m in o.mull or ((0.0,) if o.w > 0.8 else ()):
            strip(F, o.uc + m, o.y0, o.uc + m, o.hi(o.uc + m), 0.08, off + 0.02, fc)
        for y in o.trans:
            strip(F, o.ua, y, o.ub, y, 0.08, off + 0.02, fc)


def wall(F, u0, u1, y0, y1, ops=(), base=RENDER):
    c = col(base, 'misc', 0.012)
    if LOD:
        step = 6.0 if LOD == 1 else 40.0
        n = max(1, int(math.ceil((u1 - u0) / step)))
        for i in range(n):
            a, b = u0 + (u1 - u0) * i / n, u0 + (u1 - u0) * (i + 1) / n
            fill(F, a, b, lambda u: y0, lambda u: y1, c)
        for o in ops:
            flat(F, o)
        return
    cuts = {u0, u1}
    n = max(1, int(math.ceil((u1 - u0) / 1.3)))
    cuts.update(u0 + (u1 - u0) * i / n for i in range(n + 1))
    for o in ops:
        cuts.update(u for u in o.cuts() if u0 < u < u1)
    cuts = sorted(cuts)
    for a, b in zip(cuts[:-1], cuts[1:]):
        if b - a < 1e-4:
            continue
        m = (a + b) / 2
        inside = sorted((o for o in ops if o.ua - 1e-6 <= m <= o.ub + 1e-6), key=lambda o: o.lo(m))
        bottom = (lambda u, v=y0: v)
        for o in inside:
            fill(F, a, b, bottom, o.lo, c)
            bottom = o.hi
        fill(F, a, b, bottom, lambda u: y1, c)
    for o in ops:
        reveal(F, o, c)
        glaze(F, o)


def surround(F, o, w=0.12, d=0.05, c=TRIM):
    """encadrement clair en léger relief."""
    if LOD == 2:
        return
    cc = col(c)
    if o.kind == 'circle':
        r = o.w / 2
        arc(F, o.uc, o.y0 + r, r, r + w, 0.0, d, cc, 0, 2 * math.pi, 20)
        return
    top = o.hi(o.ua)
    if o.kind == 'arch':
        arc(F, o.uc, top, o.w / 2, o.w / 2 + w, 0.0 if not LOD else 0.03, d, cc, n=14)
    if not LOD:
        fbox(F, o.ua - w, o.ub + w, o.y0 - 0.09, o.y0, 0.0, d + 0.04, cc)


def claustra(F, uc, yc, r=0.55):
    """oculus ajouré (claustra) du mur est."""
    if LOD == 2:
        disc(F, uc, yc, r, col('#a89a7c'), 0.1)
        return
    disc(F, uc, yc, r, col('#6d6453'), 0.02)
    arc(F, uc, yc, r - 0.02, r + 0.11, 0.0, 0.08, col(TRIM), 0, 2 * math.pi, 20)
    c = col(TRIM)
    n = 3 if LOD else 5
    for i in range(n):
        t = -r + 2 * r * (i + 0.5) / n
        h = math.sqrt(max(0.0, r * r - t * t))
        if LOD:
            strip(F, uc + t, yc - h, uc + t, yc + h, 0.07, 0.05, c)
            strip(F, uc - h, yc + t, uc + h, yc + t, 0.07, 0.05, c)
        else:
            bar(F, uc + t, yc - h, uc + t, yc + h, 0.065, 0.02, 0.07, c)
            bar(F, uc - h, yc + t, uc + h, yc + t, 0.065, 0.02, 0.06, c)


# ================================================================== toitures
def genoise(F, u0, u1, y):
    """corniche + rang de tuiles sous l'égout (volumes hauts)."""
    if LOD == 2:
        return
    if LOD == 1:
        fquad(F, [(u0, y - 0.34), (u1, y - 0.34), (u1, y - 0.06), (u0, y - 0.06)], col(GENOISE[0], 'roof'), 0.05)
        return
    fbox(F, u0, u1, y - 0.42, y - 0.34, 0.0, 0.07, col(TRIM))
    n = max(1, int((u1 - u0) / 0.34))
    for i in range(n):
        u = u0 + (u1 - u0) * (i + 0.5) / n
        fbox(F, u - 0.11, u + 0.11, y - 0.30, y - 0.18, 0.0, 0.14, pick(GENOISE, 'roof', 0.1))
    fbox(F, u0, u1, y - 0.16, y - 0.02, 0.0, 0.2, col(STONE_D))


def tile_roof(E0, E1, R0, R1, rows=None, pitch=0.42, relief=0.06):
    """pan de toiture : bord d'égout E0-E1, faîte R0-R1 (R0 au-dessus de E0). Tuiles canal en relief."""
    E0, E1, R0, R1 = (np.array(p, float) for p in (E0, E1, R0, R1))
    ref = R0 if np.linalg.norm(R0 - E0) > 1e-4 else R1
    rn = np.cross(E1 - E0, ref - E0)
    if rn[1] < 0:
        E0, E1, R0, R1 = E1, E0, R1, R0
        rn = -rn
    rn /= np.linalg.norm(rn)
    length = np.linalg.norm(E1 - E0)
    slope = max(np.linalg.norm(R0 - E0), np.linalg.norm(R1 - E1))
    nu = max(2, int(round(length / pitch)) * 2)
    rows = rows or max(3, int(round(slope / 1.15)))
    if LOD == 1:
        rows = 2
    elif LOD == 2:
        nu, rows = max(1, int(math.ceil(length / 7.0))), 1
    crest_c, trough_c = col(TILE_CREST, 'roof', 0), col(TILE_TROUGH, 'roof', 0)
    moss, lichen = col('#6c6a4c', 'roof', 0), col('#a99a82', 'roof', 0)
    verts, cols = [], []
    for i in range(rows + 1):
        v = i / rows
        A = E0 + (R0 - E0) * v
        Bp = E1 + (R1 - E1) * v
        for j in range(nu + 1):
            u = j / nu
            p = A + (Bp - A) * u
            crest = (j % 2 == 0)
            if LOD == 2:
                p = p + rn * (relief * 0.7)
                c = (crest_c + trough_c) * 0.5 * (0.88 + 0.22 * vnoise(p[0] * 0.7, p[2] * 0.7, 7))
            else:
                p = p + rn * ((relief if crest else 0.0) + (0.02 if i % 2 and not LOD else 0.0))
                c = (crest_c if crest else trough_c) * (0.80 + 0.38 * vnoise(p[0] * 2.1, p[2] * 2.1, 7))
            c = mix(c, moss, (vnoise(p[0] * 0.5, p[2] * 0.5, 31) - 0.62) * 1.2)
            c = mix(c, lichen, (vnoise(p[0] * 1.6 + 4, p[2] * 1.6, 57) - 0.68) * 1.1)
            if i == 0:
                c = c * 0.82
            verts.append(p)
            cols.append(c)
    idx = []
    for i in range(rows):
        for j in range(nu):
            a = i * (nu + 1) + j
            idx += [[a, a + 1, a + nu + 2], [a, a + nu + 2, a + nu + 1]]
    B.grid(verts, idx, cols, 'roof')


def ridge_cap(a, b, w=0.26, h=0.12):
    if LOD == 2:
        return
    a, b = np.array(a, float), np.array(b, float)
    L = np.linalg.norm(b - a)
    if L < 0.05:
        return
    n = 1 if LOD else max(1, int(L / 0.45))
    ay = (b - a) / L
    ax = np.cross(ay, UP)
    ax = ax / np.linalg.norm(ax) if np.linalg.norm(ax) > 1e-6 else np.array([0, 0, 1.0])
    for i in range(n):
        p0, p1 = a + (b - a) * (i / n), a + (b - a) * ((i + 1.03) / n)
        B.obox((p0 + p1) / 2 + UP * 0.07, ax, ay, np.cross(ax, ay), w / 2, np.linalg.norm(p1 - p0) / 2, h / 2,
               pick(GENOISE, 'roof', 0.1))


def hip(a0, a1, b0, b1, eave, ridge, over=0.55, soffit=True):
    """toit à quatre pans sur le rectangle [a0,a1] x [b0,b1]."""
    a0, a1, b0, b1 = a0 - over, a1 + over, b0 - over, b1 + over
    la, lb = a1 - a0, b1 - b0
    c00, c10 = P(a0, b0, eave), P(a1, b0, eave)
    c11, c01 = P(a1, b1, eave), P(a0, b1, eave)
    if la >= lb:
        h = lb / 2
        r0, r1 = P(a0 + h, (b0 + b1) / 2, ridge), P(a1 - h, (b0 + b1) / 2, ridge)
        tile_roof(c00, c10, r0, r1)
        tile_roof(c11, c01, r1, r0)
        tile_roof(c01, c00, r0, r0)
        tile_roof(c10, c11, r1, r1)
        for p, q in ((c00, r0), (c01, r0), (c10, r1), (c11, r1), (r0, r1)):
            ridge_cap(p, q)
    else:
        h = la / 2
        r0, r1 = P((a0 + a1) / 2, b0 + h, ridge), P((a0 + a1) / 2, b1 - h, ridge)
        tile_roof(c00, c01, r0, r1)
        tile_roof(c11, c10, r1, r0)
        tile_roof(c10, c00, r0, r0)
        tile_roof(c01, c11, r1, r1)
        for p, q in ((c00, r0), (c10, r0), (c01, r1), (c11, r1), (r0, r1)):
            ridge_cap(p, q)
    if soffit:
        d = UP * -0.03
        B.quad(c00 + d, c10 + d, c11 + d, c01 + d, col('#a98f70', 'woodh'), facing=-UP)


# ================================================================== volumes
def upper(F, u0, u1, y0, y1, ops=(), base=RENDER_UP, cornice=True):
    wall(F, u0, u1, y0, y1, ops, base)
    if cornice:
        genoise(F, u0, u1, y1)


def arched_up(uc, y0=4.35, w=1.05, h=1.5):
    return Op('arch', uc, y0, w, h, 'white', mull=(0.0,), trans=(y0 + 0.75,), depth=0.18)


def with_surround(F, u0, u1, y0, y1, ops, base=RENDER, cornice=False):
    wall(F, u0, u1, y0, y1, ops, base)
    for o in ops:
        if o.kind != 'rect' and not o.grid:
            surround(F, o)
    if cornice:
        genoise(F, u0, u1, y1)


def build_entrance():
    """façade d'entrée sud-ouest : trois arches, deux verrières, retours."""
    F = edge(30)
    arches = [
        Op('arch', 3.75, 0.25, 3.0, 3.0, 'white', mull=(-0.55, 0.45), trans=(2.4,), depth=0.38),
        Op('arch', 7.6, 0.25, 3.0, 3.0, 'door', mull=(-0.78, 0.0, 0.78), trans=(2.38,), depth=0.38),
        Op('arch', 11.45, 0.25, 3.0, 3.0, 'white', mull=(-0.5, 0.55), trans=(2.4,), depth=0.38),
    ]
    curtain_r = Op('rect', 1.12, 0.55, 2.1, 3.33, 'blue', depth=0.1, grid=(2, 4))
    wall(F, 0.0, F.L, SK, 4.0, [curtain_r] + arches)
    for o in arches:
        surround(F, o, 0.1, 0.035)
    if not LOD:
        for u in (5.67, 9.52):                       # plaques
            fbox(F, u - 0.27, u + 0.27, 1.95, 2.38, 0.0, 0.035, col('#c9c8c0', 'metal'))
        for u, y, w, h in ((6.38, 1.15, 0.3, 0.42), (6.74, 1.2, 0.26, 0.36), (6.42, 1.68, 0.24, 0.3),
                           (6.75, 0.72, 0.28, 0.34)):  # affichage derrière la vitre
            fquad(F, [(u - w / 2, y), (u + w / 2, y), (u + w / 2, y + h), (u - w / 2, y + h)],
                  col('#e8e8e2', 'paint'), -0.34)
        for u in (7.42, 7.78):                       # poignées
            fbox(F, u - 0.025, u + 0.025, 1.05, 1.55, -0.31, -0.27, col('#c7ccd0', 'metal'))
    # auvent à fronton et devise
    G = canopy(F, 7.6, 2.2, 4.62, 5.5, 0.78, 1.15, 3.55)
    sign(G, 7.6, 3.74, 3.35, 0.5)

    # retour droit : pilastre + verrière
    F29 = edge(29)
    wall(F29, 0.0, F29.L, SK, 4.0, [Op('rect', 2.95, 0.65, 4.4, 3.22, 'blue', depth=0.1, grid=(5, 4))])
    fbox(F29, 0.0, 0.68, 0.0, 3.95, 0.0, 0.16, col(TRIM))
    # retour gauche : grande verrière
    F31 = edge(31)
    wall(F31, 0.0, F31.L, SK, 4.0, [Op('rect', F31.L / 2, 0.55, F31.L - 0.22, 3.33, 'blue', depth=0.1, grid=(5, 4))])
    # aile gauche : œil-de-bœuf + grande porte-fenêtre cintrée
    F32 = edge(32)
    ops = [Op('circle', 3.0, 1.65, 1.2, 1.2, 'white', depth=0.2),
           Op('arch', 6.7, 0.25, 2.4, 3.05, 'white', mull=(-0.4, 0.4), trans=(1.25, 2.3), depth=0.3)]
    with_surround(F32, 0.0, F32.L, SK, 4.0, ops)
    if LOD < 2:
        pipe(F32.P(0.16, 0, 0.1), 0.1, 3.95)
        pipe(F32.P(9.35, 0, 0.1), 0.1, 3.95)
    cyl(F32.P(F32.L - 0.1, 0, 0.48), 0.15, 0.0, 3.98, col(RENDER, 'misc'), seg=10)
    # façade sud (pan coupé) : baie cintrée entre deux oculi
    F28 = edge(28)
    m = F28.L / 2
    ops = [Op('arch', m, 0.25, 2.7, 3.0, 'white', mull=(-0.45, 0.45), trans=(2.3,), depth=0.3),
           Op('circle', m - 3.3, 1.65, 1.1, 1.1, 'white', depth=0.2),
           Op('circle', m + 3.3, 1.65, 1.1, 1.1, 'white', depth=0.2)]
    with_surround(F28, 0.0, F28.L, SK, 4.0, ops)
    cyl(F28.P(F28.L - 0.35, 0, 0.5), 0.15, 0.0, 3.98, col(RENDER, 'misc'), seg=10)
    F27 = edge(27)
    with_surround(F27, 0.0, F27.L, SK, 4.0, [Op('circle', F27.L / 2, 1.65, 1.0, 1.0, 'white', depth=0.2)])
    F26 = edge(26)
    wall(F26, 0.0, F26.L, SK, 4.0, [Op('rect', F26.L / 2, 0.9, 1.5, 1.6, 'white', mull=(0.0,))])
    for i in (33, 34):
        F = edge(i)
        wall(F, 0.0, F.L, SK, 4.0, [Op('rect', F.L / 2, 1.0, 1.2, 1.45, 'white', mull=(0.0,))])


def lean_to_sw():
    """grand toit en appentis de l'aile d'entrée, qui suit les pans coupés."""
    ids = list(range(26, 36))
    outer = {}
    for k, i in enumerate(ids):
        n1 = edge(i - 1).n if k > 0 else edge(i).n
        n2 = edge(i).n if k < len(ids) - 1 else edge(i - 1).n
        m = (n1 + n2) / (1.0 + float(np.dot(n1, n2)))
        outer[i] = np.array([FP[i][0], 0, FP[i][1]]) + m * 0.68 + UP * 4.0
    inner_ab = {26: (17.7, 7.6), 27: (21.4, 7.6), 28: (23.2, 8.0), 29: (23.2, 5.6), 30: (23.2, 2.9),
                31: (23.2, -10.9), 32: (23.2, -13.9), 33: (22.6, -18.9), 34: (20.8, -19.0), 35: (17.9, -19.0)}
    inner = {i: P(a, b, 5.65) for i, (a, b) in inner_ab.items()}
    for i in ids[:-1]:
        tile_roof(outer[i], outer[i + 1], inner[i], inner[i + 1])
        F = edge(i)
        w0, w1 = F.P(0, 3.97), F.P(F.L, 3.97)
        soff = col('#c9b590', 'woodh')
        B.quad(w0, w1, outer[i + 1] - UP * 0.03, outer[i] - UP * 0.03, soff, facing=-UP)
        if LOD < 2:
            rod(outer[i] - UP * 0.07, outer[i + 1] - UP * 0.07, 0.13, col(ZINC, 'metal'))
    for i in (27, 28, 29, 31, 32, 33, 34):
        ridge_cap(outer[i], inner[i])


def canopy(F, uc, hw, y_e, y_a, off, proj, y_bot, glass=True):
    """auvent à deux pans (vitrage bleuté, ossature métal) devant un fronton enduit."""
    G = F.shift(off)
    c = col(RENDER, 'misc')
    B.quad(G.P(uc - hw, y_bot), G.P(uc + hw, y_bot), G.P(uc + hw, y_e - 0.06), G.P(uc - hw, y_e - 0.06), c, facing=G.n)
    B.tri(G.P(uc - hw, y_e - 0.06), G.P(uc + hw, y_e - 0.06), G.P(uc, y_a - 0.1), c, facing=G.n)
    B.quad(G.P(uc - hw, y_bot), G.P(uc + hw, y_bot), F.P(uc + hw, y_bot), F.P(uc - hw, y_bot), c * 0.78, facing=-UP)
    for u, sg in ((uc - hw, -1), (uc + hw, 1)):
        B.quad(G.P(u, y_bot), G.P(u, y_e - 0.06), F.P(u, y_e - 0.06), F.P(u, y_bot), c * 0.9, facing=F.du * sg)
    metal = col('#7d95aa', 'metal')
    back, front = off - 0.45, off + proj
    for sg in (-1, 1):
        ue = uc + sg * (hw + 0.3)
        q = [F.P(ue, y_e, back), F.P(ue, y_e, front), F.P(uc, y_a, front), F.P(uc, y_a, back)]
        if glass:
            B.quad(*q, col('#9db3c1', 'glass', 0.05), facing=UP)
            B.quad(*[p - UP * 0.015 for p in q], col('#a9bbc7', 'misc', 0.03), facing=-UP)
        for d in (back, front):
            rod(F.P(ue, y_e - 0.03, d), F.P(uc, y_a - 0.03, d), 0.14 if d == front else 0.09, metal)
        if LOD < 2:
            rod(F.P(ue, y_e - 0.02, back), F.P(ue, y_e - 0.02, front), 0.13, metal)
        if not LOD:
            for t in (0.33, 0.66):
                u, y = ue + (uc - ue) * t, y_e + (y_a - y_e) * t + 0.025
                rod(F.P(u, y, back), F.P(u, y, front), 0.045, metal)
        # corbeaux enduits qui portent l'auvent
        fbox(F, uc + sg * (hw + 0.06) - 0.2, uc + sg * (hw + 0.06) + 0.2, y_e - 0.95, y_e - 0.09,
             0.0, off + proj * 0.62, col(TRIM))
    if LOD < 2:
        rod(F.P(uc, y_a - 0.02, back), F.P(uc, y_a - 0.02, front), 0.1, metal)
    return G


# ------------------------------------------------------------------ lettrage au trait
STROKES = {
    'M': [[(0, 0), (0, 1), (.5, .38), (1, 1), (1, 0)]],
    'A': [[(0, 0), (.5, 1), (1, 0)], [(.2, .38), (.8, .38)]],
    'I': [[(.5, 0), (.5, 1)]],
    'R': [[(0, 0), (0, 1), (.75, 1), (1, .82), (1, .68), (.75, .5), (0, .5)], [(.5, .5), (1, 0)]],
    'E': [[(1, 1), (0, 1), (0, 0), (1, 0)], [(0, .52), (.8, .52)]],
    'É': [[(1, 1), (0, 1), (0, 0), (1, 0)], [(0, .52), (.8, .52)], [(.38, 1.14), (.72, 1.32)]],
    'L': [[(0, 1), (0, 0), (.9, 0)]],
    'B': [[(0, 0), (0, 1), (.72, 1), (.92, .85), (.92, .66), (.72, .52), (0, .52)],
          [(.72, .52), (1, .37), (1, .15), (.75, 0), (0, 0)]],
    'T': [[(0, 1), (1, 1)], [(.5, 1), (.5, 0)]],
    'G': [[(1, .82), (.74, 1), (.26, 1), (0, .74), (0, .26), (.26, 0), (.74, 0), (1, .22), (1, .46), (.55, .46)]],
    'F': [[(0, 0), (0, 1), (1, 1)], [(0, .52), (.8, .52)]],
    'N': [[(0, 0), (0, 1), (1, 0), (1, 1)]],
}


def lettering(F, text, u_left, y, height, width, off, c, thick):
    """texte écrit vers les u décroissants si width < 0 (plan vu « à l'envers »)."""
    adv = {ch: (0.34 if ch == 'I' else 0.45 if ch == ' ' else 1.0) for ch in text}
    total = sum(adv[ch] for ch in text) + 0.34 * (len(text) - 1)
    k = width / total
    x = 0.0
    for ch in text:
        for line in STROKES.get(ch, []):
            for (xa, ya), (xb, yb) in zip(line[:-1], line[1:]):
                bar(F, u_left + k * (x + xa * adv[ch]), y + ya * height, u_left + k * (x + xb * adv[ch]),
                    y + yb * height, thick, off, off + 0.025, c)
        x += adv[ch] + 0.34


def sign(G, uc, y, w, h):
    blue = col('#2c5a9e', 'paint', 0)
    if LOD == 2:
        fquad(G, [(uc - w / 2, y), (uc + w / 2, y), (uc + w / 2, y + h), (uc - w / 2, y + h)], blue, 0.12)
        return
    fbox(G, uc - w / 2, uc + w / 2, y, y + h, 0.0, 0.05, blue)
    white = col('#eef0f0', 'paint', 0)
    # sur cette façade, la droite du spectateur correspond aux u décroissants
    if LOD == 1:
        for a, b in ((0.06, 0.34), (0.40, 0.62), (0.68, 0.94)):
            ua, ub = uc + w / 2 - w * b, uc + w / 2 - w * a
            fquad(G, [(ua, y + 0.19), (ub, y + 0.19), (ub, y + 0.31), (ua, y + 0.31)], white * 0.8, 0.07)
        return
    lettering(G, 'LIBERTÉ ÉGALITÉ FRATERNITÉ', uc + w / 2 - 0.12, y + 0.14, 0.2, -(w - 0.24), 0.05, white, 0.026)


# ------------------------------------------------------------------ façade est (porche) et rotonde
def build_east():
    F = edge(22)
    ocu = (2.85, 6.5, 10.5, 14.2, 17.9)
    wall(F, 0.0, F.L, SK, 7.4, [])
    for u in ocu:
        claustra(F, u, 5.4)
    genoise(F, 0.0, F.L, 7.4)
    G = F.shift(3.2)
    u0, u1, top = 0.55, 13.9, 4.2
    door = Op('arch', 7.1, 0.12, 3.2, 3.15, 'door', mull=(-0.8, 0.0, 0.8), trans=(2.35,), depth=0.34)
    wall(G, u0, u1, SK, top, [door])
    surround(G, door, 0.1, 0.035)
    for uc in (2.95, 11.3):                              # arcs aveugles
        o = Op('arch', uc, 0.12, 3.1, 3.0, 'white')
        if LOD < 2:
            yc = o.hi(o.ua)
            mold = col('#cdbb94')
            arc(G, uc, yc, 1.55, 1.65, 0.0, 0.04, mold, n=14)
            for u in (o.ua - 0.05, o.ub + 0.05):
                fbox(G, u - 0.05, u + 0.05, 0.1, yc, 0.0, 0.035, mold)
    for u, sg in ((u0, -1), (u1, 1)):
        S = Face(F.P(u, 0, 0), F.n, F.du * sg, 3.2)
        wall(S, 0.0, 3.2, SK, top, [])
    B.quad(F.P(u0, top, 0), F.P(u1, top, 0), G.P(u1, top), G.P(u0, top), col('#a8937a', 'roof'), facing=UP)
    fbox(G, u0 - 0.08, u1 + 0.08, top, top + 0.12, -0.22, 0.08, col(TRIM))
    canopy(F, 7.1, 2.15, 4.6, 5.65, 3.35, 0.95, 3.75)
    if LOD < 2:                                          # panneau d'affichage et appliques
        fbox(G, 1.75, 2.75, 1.4, 2.65, 0.0, 0.07, col(F_WHITE, 'paint'))
        fquad(G, [(1.83, 1.48), (2.67, 1.48), (2.67, 2.57), (1.83, 2.57)], col('#667078', 'glass'), 0.08)
        if not LOD:
            for u, y, c in ((2.05, 1.62, '#e9e6da'), (2.42, 2.05, '#d9b04c'), (2.1, 2.1, '#e9e6da')):
                fquad(G, [(u - 0.14, y), (u + 0.14, y), (u + 0.14, y + 0.34), (u - 0.14, y + 0.34)],
                      col(c, 'paint'), 0.09)
            for u in (0.95, 4.95, 9.25, 13.4):
                fbox(G, u - 0.09, u + 0.09, 2.85, 3.12, 0.0, 0.13, col('#33383c', 'metal'))
        pipe(F.P(18.9, 0, 0.1), 4.3, 7.35)


def rotunda():
    c = P(-13.4, 1.7, 0)
    n = (36, 18, 10)[LOD]
    r = 3.6
    pts = [(c[0] + r * math.cos(2 * math.pi * i / n), c[2] + r * math.sin(2 * math.pi * i / n)) for i in range(n)]
    for i in range(n):
        F = seg_face(pts[(i + 1) % n], pts[i])
        mid = F.P(F.L / 2, 0) - c
        if np.dot(mid, F.n) < 0:
            F = seg_face(pts[i], pts[(i + 1) % n])
        fill(F, 0.0, F.L, lambda u: SK, lambda u: 6.2, col(RENDER, 'misc', 0.01))
        glass_off = (0.025, 0.04, 0.12)[LOD]
        fquad(F, [(0.0, 4.45), (F.L, 4.45), (F.L, 5.55), (0.0, 5.55)], pick(GLASS, 'glass', 0.08), glass_off)
        if LOD == 2:
            continue
        if i % (2 if LOD == 0 else 1) == 0:
            bar(F, 0.0, 4.45, 0.0, 5.55, 0.13, 0.0, 0.08, col(RENDER, 'misc'))
        if not LOD:
            fbox(F, 0.0, F.L + 0.02, 4.34, 4.45, 0.0, 0.1, col(TRIM))
            fbox(F, 0.0, F.L + 0.02, 5.55, 5.68, 0.0, 0.08, col(TRIM))
            bar(F, 0.0, 5.0, F.L, 5.0, 0.05, 0.02, 0.05, col(F_WHITE, 'paint'))
        genoise(F, 0.0, F.L, 6.2)
    apex = c + UP * 7.45
    m = (18, 9, 6)[LOD]
    R = 4.15
    ring = [c + UP * 6.18 + np.array([R * math.cos(2 * math.pi * i / m), 0, R * math.sin(2 * math.pi * i / m)])
            for i in range(m)]
    for i in range(m):
        tile_roof(ring[i], ring[(i + 1) % m], apex, apex, pitch=0.36)
        ridge_cap(ring[i], apex, w=0.18, h=0.08)
        B.tri(c + UP * 6.15, ring[i] - UP * 0.03, ring[(i + 1) % m] - UP * 0.03, col('#a98f70', 'woodh'), facing=-UP)


# ------------------------------------------------------------------ volumes hauts, ailes
def build_hall():
    # clerestory visible au-dessus de l'aile d'entrée (trois ressauts)
    L_ = ab_face(23.3, -10.6, 23.3, -19.0)
    upper(L_, 0, L_.L, 3.8, 6.4)
    S = ab_face(23.3, -19.0, 17.9, -19.0)
    upper(S, 0, S.L, 3.8, 6.4)
    S = ab_face(17.9, -10.6, 23.3, -10.6)
    upper(S, 0, S.L, 5.5, 6.4, cornice=False)
    M = ab_face(23.12, -1.1, 23.12, -10.6)
    upper(M, 0, M.L, 3.8, 6.4)
    R = ab_face(23.3, 8.0, 23.3, -1.1)
    upper(R, 0, R.L, 3.8, 6.4)
    S = ab_face(17.75, 8.0, 23.3, 8.0)
    upper(S, 0, S.L, 3.8, 6.4)
    S = ab_face(23.3, -1.1, 17.75, -1.1)
    upper(S, 0, S.L, 5.5, 6.4, cornice=False)
    S = ab_face(17.75, 11.3, 17.75, 8.0)
    upper(S, 0, S.L, 3.8, 6.6, cornice=False)
    hip(15.0, 23.3, -19.0, 8.0, 6.4, 7.4, 0.45)
    # grand corps central
    S = ab_face(15.0, 2.2, 15.0, -11.0)
    upper(S, 0, S.L, 5.6, 7.4)
    hip(-14.4, 15.0, -11.0, 2.35, 7.4, 9.7, 0.55)
    # extrémité nord-est : retrait au-dessus du bas-côté
    S = ab_face(-14.4, -15.85, -14.4, -11.0)
    upper(S, 0, S.L, 3.2, 6.7, [Op('rect', 3.9, 5.05, 0.95, 0.75, 'white', mull=(0.0,))])
    S = ab_face(-14.4, -11.0, -14.4, 1.5)
    upper(S, 0, S.L, 3.2, 7.4, [arched_up(5.8, 4.35, 0.95, 1.3), arched_up(8.5, 4.35, 0.95, 1.3)])
    hip(-14.4, -5.0, -15.85, -9.0, 6.72, 8.75, 0.55)
    hip(-14.4, 9.8, -15.85, -10.4, 6.6, 8.2, 0.5)


def build_north():
    F = edge(39)                                    # pignon nord-est : bas-côté sous appentis
    doors = [Op('rect', u, 0.05, 1.15, 2.35, 'white', mull=(0.0,), depth=0.14) for u in (6.0, 10.45, 12.2)]
    wall(F, 0.0, F.L - 2.0, SK, 3.35, doors)
    if LOD < 2:
        for o in doors:
            fbox(F, o.ua + 0.09, o.ub - 0.09, 0.12, 2.28, -0.13, -0.09, col(F_WHITE, 'paint'))
    e0, e1 = P(-16.95, -16.4, 3.3), P(-16.95, -1.5, 3.3)
    r0, r1 = P(-14.4, -15.4, 4.35), P(-14.4, -1.5, 4.35)
    tile_roof(e0, e1, r0, r1)
    ridge_cap(e0, r0)
    if not LOD:
        B.quad(P(-16.95, -16.4, 3.27), P(-16.95, -1.5, 3.27), P(-16.35, -1.5, 3.3), P(-16.35, -15.8, 3.3),
               col('#c9b590', 'woodh'), facing=-UP)
        genoise(F, 0.0, F.L - 2.4, 3.36)
        p = P(-15.4, -6.8, 0)
        B.box((p[0], 4.15, p[2]), (0.5, 0.7, 0.5), col('#a4553d', 'stone'))
        B.box((p[0], 4.55, p[2]), (0.68, 0.1, 0.68), col('#6d4535', 'roof'))
    # longue façade nord-ouest
    F = edge(38)                                     # u = 0 côté aile ouest, u = L côté nord-est
    split = F.L - 2.0
    ops = [arched_up(u) for u in (3.0, 7.2, 11.4, 15.6, 19.8)]
    ops += [Op('rect', u, 0.95, 1.4, 1.45, 'white', mull=(0.0,)) for u in (3.0, 7.2, 11.4, 15.6)]
    upper(F, 0.0, split, SK, 6.6, ops)
    wall(F, split, F.L, SK, 3.35, [])
    # galerie à volets blancs sous appentis
    g0, g1 = 18.0, F.L - 0.2
    e0, e1 = F.P(g0, 3.0, 1.95), F.P(g1, 3.0, 1.95)
    r0, r1 = F.P(g0, 3.8, 0.0), F.P(g1, 3.8, 0.0)
    tile_roof(e0, e1, r0, r1)
    B.quad(e0 - UP * 0.04, e1 - UP * 0.04, F.P(g1, 2.98, 0.0), F.P(g0, 2.98, 0.0), col('#c9b590', 'woodh'),
           facing=-UP)
    if LOD < 2:
        for u in (g0 + 0.15, g0 + 2.65, g0 + 5.15, g1 - 0.1):
            fbox(F, u - 0.07, u + 0.07, 0.0, 2.98, 1.68, 1.82, col(F_WHITE, 'paint'))
    for u in (g0 + 1.4, g0 + 3.9, g0 + 6.4):
        if u + 1.05 > F.L:
            continue
        off = 0.05 if LOD < 2 else 0.14
        fquad(F, [(u - 1.05, 0.95), (u + 1.05, 0.95), (u + 1.05, 2.6), (u - 1.05, 2.6)], col('#e4e3dc', 'paint'), off)
        if not LOD:
            for y in np.arange(1.05, 2.55, 0.12):
                strip(F, u - 1.0, y, u + 1.0, y, 0.025, off + 0.006, col('#bcbbb3', 'paint'))
            fbox(F, u - 1.15, u + 1.15, 0.82, 0.95, 0.0, 0.16, col('#9a5b45', 'woodh'))


def build_west():
    """aile ouest à étage (deux fenêtres cintrées, entrée sous auvent)."""
    F = edge(36)
    ups = [arched_up(2.1, 4.5), arched_up(6.1, 4.5)]
    upper(F, 0.0, F.L, SK, 7.0, ups)
    for o in ups:
        surround(F, o)
    G = F.shift(1.4)
    door = Op('arch', 4.1, 0.1, 2.5, 2.95, 'door', mull=(-0.62, 0.0, 0.62), trans=(2.3,), depth=0.34)
    wall(G, 0.3, F.L - 0.3, SK, 3.35, [door])
    surround(G, door, 0.1, 0.035)
    for u, sg in ((0.3, -1), (F.L - 0.3, 1)):
        S = Face(F.P(u, 0, 0), F.n, F.du * sg, 1.4)
        wall(S, 0.0, 1.4, SK, 3.35, [])
        B.tri(S.P(0, 3.35), S.P(1.4, 3.35), S.P(0, 4.1), col(RENDER), facing=S.n)
    e0, e1 = F.P(-0.05, 3.35, 1.85), F.P(F.L + 0.05, 3.35, 1.85)
    r0, r1 = F.P(-0.05, 4.2, 0.0), F.P(F.L + 0.05, 4.2, 0.0)
    tile_roof(e0, e1, r0, r1)
    B.quad(e0 - UP * 0.04, e1 - UP * 0.04, G.P(F.L + 0.05, 3.32), G.P(-0.05, 3.32), col('#c9b590', 'woodh'), facing=-UP)
    canopy(F, 4.1, 1.65, 3.75, 4.65, 1.92, 0.5, 3.15)
    F = edge(35)
    upper(F, 0.0, F.L, SK, 7.0, [arched_up(F.L / 2, 4.5, 0.95, 1.35)])
    F = edge(37)
    upper(F, 0.0, F.L, SK, 7.0, [arched_up(2.3), arched_up(5.9),
                                 Op('rect', 3.0, 0.95, 1.3, 1.4, 'white', mull=(0.0,))])
    S = ab_face(17.9, -11.0, 17.9, -19.8)
    upper(S, 0, S.L, 6.2, 7.0)
    S = ab_face(9.8, -11.0, 17.9, -11.0)
    upper(S, 0, S.L, 5.8, 7.0, cornice=False)
    hip(9.8, 17.9, -23.9, -11.0, 7.0, 8.8, 0.55)


def build_southeast():
    """aile sud-est à étage et son petit appentis."""
    F = edge(23)
    ops = [arched_up(10.8, 4.2, 1.15, 1.55),
           Op('rect', 5.3, 0.55, 0.55, 1.9, 'white'), Op('rect', 6.55, 0.55, 0.55, 1.9, 'white')]
    upper(F, 0.0, F.L, SK, 6.6, ops, RENDER)
    surround(F, ops[0])
    S0, S1 = 9.0, F.L
    G = F.shift(1.7)
    wall(G, S0, S1 + 1.7, SK, 3.0, [Op('rect', 11.0, 0.85, 1.2, 1.35, 'white', mull=(0.0,))])
    K = Face(F.P(S0, 0, 0), F.n, -F.du, 1.7)
    wall(K, 0.0, 1.7, SK, 3.0, [])
    B.tri(K.P(0, 3.0), K.P(1.7, 3.0), K.P(0, 3.95), col(RENDER), facing=K.n)
    e0, e1 = F.P(S0 - 0.3, 2.98, 2.15), F.P(S1 + 2.15, 2.98, 2.15)
    r0, r1 = F.P(S0 - 0.3, 4.0, 0.0), F.P(S1, 4.0, 0.0)
    tile_roof(e0, e1, r0, r1)
    B.quad(e0 - UP * 0.04, e1 - UP * 0.04, G.P(S1 + 2.15, 2.95), G.P(S0 - 0.3, 2.95), col('#c9b590', 'woodh'), facing=-UP)
    F = edge(24)
    ops = [arched_up(2.4, 4.2, 1.15, 1.55), arched_up(5.9, 4.2, 1.15, 1.55)]
    upper(F, 0.0, F.L, SK, 6.6, ops, RENDER)
    for o in ops:
        surround(F, o)
    G = F.shift(1.8)
    wall(G, 0.6, F.L - 0.1, SK, 3.0, [Op('rect', 2.4, 0.85, 1.2, 1.35, 'white', mull=(0.0,)),
                                      Op('rect', 5.8, 0.05, 1.1, 2.25, 'white', depth=0.14)])
    for u, sg in ((0.6, -1), (F.L - 0.1, 1)):
        S = Face(F.P(u, 0, 0), F.n, F.du * sg, 1.8)
        wall(S, 0.0, 1.8, SK, 3.0, [])
        B.tri(S.P(0, 3.0), S.P(1.8, 3.0), S.P(0, 4.0), col(RENDER), facing=S.n)
    e0, e1 = F.P(0.15, 2.98, 2.25), F.P(F.L + 0.35, 2.98, 2.25)
    r0, r1 = F.P(0.15, 4.05, 0.0), F.P(F.L + 0.35, 4.05, 0.0)
    tile_roof(e0, e1, r0, r1)
    B.quad(e0 - UP * 0.04, e1 - UP * 0.04, G.P(F.L + 0.35, 2.95), G.P(0.15, 2.95), col('#c9b590', 'woodh'),
           facing=-UP)
    F = edge(25)
    upper(F, 0.0, F.L, SK, 6.6, [arched_up(F.L / 2, 4.3, 1.0, 1.4)], RENDER)
    S = ab_face(9.45, 15.25, 9.45, 2.0)
    hip(9.45, 17.75, 2.0, 15.25, 6.6, 8.35, 0.55)


# ------------------------------------------------------------------ détails de toiture et descentes
def pipe(p, y0, y1, r=0.06):
    if LOD == 2:
        return
    cyl((p[0], 0, p[2]), r, y0, y1, col('#8b8f90', 'metal', 0), seg=6, cap=False)


def roof_details():
    if LOD == 2:
        return
    for a, b in ((-1.8, -9.6), (4.4, -8.5)):                       # souches de cheminée
        p = P(a, b, 0)
        B.box((p[0], 8.45, p[2]), (0.75, 1.3, 0.75), col('#a4553d', 'stone'))
        B.box((p[0], 9.16, p[2]), (0.95, 0.12, 0.95), col('#6d4535', 'roof'))
    for a, b, y in ((13.0, -5.8, 8.55), (-5.5, -1.2, 9.05)):        # lanterneaux
        p = P(a, b, 0)
        B.obox((p[0], y, p[2]), AX, UP, BX, 0.55, 0.16, 0.5, col('#d8d8d0', 'paint'))
    metal = col('#9aa0a3', 'metal')
    p = P(-12.4, -12.6, 0)                                          # conduit inox + parabole
    cyl((p[0], 0, p[2]), 0.3, 7.6, 9.9, metal, seg=10)
    cyl((p[0], 0, p[2]), 0.44, 9.9, 10.12, metal, seg=10)
    q = P(-13.2, -11.6, 0)
    rod((q[0], 7.7, q[2]), (q[0], 9.0, q[2]), 0.06, metal)
    D = Face((q[0], 0, q[2]), BX, -AX)
    disc(D, 0.0, 9.0, 0.42, col('#bcc0c2', 'metal'), 0.05)
    if LOD:
        return
    p = P(20.4, -16.8, 0)                                           # antenne
    rod((p[0], 7.0, p[2]), (p[0], 9.9, p[2]), 0.05, metal)
    for y, w in ((9.85, 0.75), (9.55, 0.55), (9.25, 0.42)):
        rod(np.array([p[0], y, p[2]]) - AX * w, np.array([p[0], y, p[2]]) + AX * w, 0.03, metal)


# ------------------------------------------------------------------ parvis, plantations, mâts
def slab(F, pts, y, c, cls_skirt=True):
    """dalle polygonale convexe en coordonnées (u, off) du plan F."""
    top = [F.P(u, y, o) for u, o in pts]
    for i in range(1, len(top) - 1):
        B.tri(top[0], top[i], top[i + 1], c, facing=UP)
    cen = sum(top) / len(top)
    for i in range(len(top)):
        a, b = top[i], top[(i + 1) % len(top)]
        side = (a + b) / 2 - cen
        B.quad(a, b, b - UP * (y + 0.45), a - UP * (y + 0.45), c * 0.82, facing=side)


def shrub(p, rx, ry, color, seed, lumps=0.16, far=False):
    """massif : cœur bosselé + semis de petites feuilles (niveau 0)."""
    if LOD == 2 and not far:
        return
    p = np.array(p, float)
    sub = (2, 1, 0)[LOD]
    m = trimesh.creation.icosphere(subdivisions=sub, radius=0.74 if not LOD else 1.0)
    v = np.array(m.vertices)
    k = np.array([1.0 + (vnoise(q[0] * 2.6 + seed, q[2] * 2.6 + q[1] * 1.9, seed) - 0.5) * 2 * lumps
                  + (RNG.random() - 0.5) * lumps * 0.8 for q in v])
    pts = v * k[:, None] * np.array([rx, ry, rx]) + p
    base = col(color, 'misc', 0)
    cols = [base * ((0.45 if not LOD else 0.62) + 0.30 * (q[1] + 1) / 2 + 0.2 * RNG.random()) for q in v]
    B.grid(pts, np.array(m.faces), cols, 'misc')
    if LOD:
        return
    n = int(180 + 520 * rx * ry)
    size = 0.075 + 0.035 * min(rx, 1.2)
    for _ in range(n):
        d = RNG.normal(size=3)
        d /= np.linalg.norm(d)
        bump = 1.0 + (vnoise(d[0] * 2.2 + seed, d[2] * 2.2 + d[1] * 1.7, seed + 3) - 0.5) * 2.2 * lumps
        q = p + d * np.array([rx, ry, rx]) * bump * (0.78 + 0.3 * RNG.random())
        if q[1] < 0.02:
            continue
        e = RNG.normal(size=(3, 3))
        e = e / np.linalg.norm(e, axis=1)[:, None] * size
        c = base * (0.68 + 0.34 * (d[1] + 1) / 2 + 0.3 * RNG.random())
        B.tri(q + e[0], q + e[1], q + e[2], c)


def cordyline(p, h, seed, heads=1):
    p = np.array(p, float)
    for k in range(heads):
        q = p + np.array([0.55 * k, 0, 0.25 * k])
        hh = h * (1.0 - 0.28 * k)
        cyl((q[0], 0, q[2]), 0.15, 0.0, hh, col('#7d6a52', 'woodh'), seg=6, r1=0.11, cap=False)
        top = q + UP * hh
        if LOD == 2:
            shrub(top, 0.65, 0.6, '#5f7048', seed, far=True)
            continue
        n = 150 if LOD == 0 else 22
        for i in range(n):
            t = i * 2.39996 + seed
            el = -0.7 + 2.15 * ((i * 0.618) % 1.0)
            d = np.array([math.cos(t) * math.cos(el), math.sin(el), math.sin(t) * math.cos(el)])
            L = 0.85 + 0.45 * RNG.random()
            s = np.cross(d, UP)
            s = s / max(np.linalg.norm(s), 1e-4) * (0.05 if LOD == 0 else 0.13)
            tip = top + d * L - UP * 0.3 * max(0.0, 1 - el)
            mid = top + d * (L * 0.45)
            c = pick(['#6d8450', '#7f9460', '#5e7442', '#96a072'], 'misc', 0.08)
            B.tri(top, mid - s, tip, c, facing=UP + d * 0.2)
            B.tri(top, tip, mid + s, c * 0.82, facing=UP + d * 0.2)


def flag(F, u, off, kind):
    base = F.P(u, 0, off)
    cyl((base[0], 0, base[2]), 0.055, 0.0, 7.6, col('#c9ced1', 'metal'), seg=6, r1=0.035)
    if not LOD:
        cyl((base[0], 0, base[2]), 0.075, 7.6, 7.72, col('#d9b45a', 'metal'), seg=6)
    S = Face((base[0], 0, base[2]), -F.du, F.n)            # le drapeau pend vers la droite du spectateur
    w, y1, h = 0.5, 7.45, 1.55

    def panel_(u0, u1, ya, yb, c, dz):
        pts = [S.P(u0, y1 - h * 0.2 * u0 / w - (1 - yb) * h, dz), S.P(u1, y1 - h * 0.2 * u1 / w - (1 - yb) * h, dz)]
        low = [S.P(u1, y1 - h * 0.2 * u1 / w - (1 - ya) * h, dz), S.P(u0, y1 - h * 0.2 * u0 / w - (1 - ya) * h, dz)]
        for sg in (1, -1):
            B.quad(*(pts + low), c, facing=S.n * sg)

    if kind == 'eu':
        panel_(0.03, w, 0.0, 1.0, col('#21409a', 'paint'), 0.0)
        if not LOD:
            for i in range(10):
                t = 2 * math.pi * i / 10
                uu, yy = 0.27 + 0.13 * math.cos(t), 6.55 + 0.2 * math.sin(t)
                S2 = S.shift(0.012)
                fquad(S2, [(uu - .022, yy), (uu, yy - .03), (uu + .022, yy), (uu, yy + .03)], col('#f2cc30', 'paint'))
    elif kind == 'ua':
        panel_(0.03, w * 0.52, 0.0, 1.0, col('#2b6fc4', 'paint'), 0.0)
        panel_(w * 0.52, w, 0.0, 1.0, col('#f0c92f', 'paint'), 0.0)
    else:
        for i, h_ in enumerate(('#24408e', '#eeeeea', '#cc2b33')):
            panel_(0.03 + i * (w - 0.03) / 3, 0.03 + (i + 1) * (w - 0.03) / 3, 0.0, 1.0, col(h_, 'paint'), 0.0)


def low_wall(F, a, b, h, t=0.34):
    """muret enduit entre deux points (u, off) ; renvoie son plan côté rue."""
    pa, pb = F.P(a[0], 0, a[1]), F.P(b[0], 0, b[1])
    d = pb - pa
    L = np.linalg.norm(d)
    ax = d / L
    n = np.cross(ax, UP)
    if np.dot(n, F.n) < 0:
        n = -n
    mid = (pa + pb) / 2
    B.obox(mid + UP * (h / 2 - 0.15), ax, UP, n, L / 2, h / 2 + 0.15, t / 2, col(RENDER, 'misc'))
    if LOD < 2:
        B.obox(mid + UP * (h + 0.03), ax, UP, n, L / 2 + 0.03, 0.04, t / 2 + 0.04, col(TRIM, 'misc'))
    return pa, pb, ax, n, L, t


def forecourt():
    F = edge(30)
    slab(F, [(2.2, 0.0), (13.4, 0.0), (13.9, 8.0), (12.0, 10.2), (3.2, 10.2), (1.4, 8.0)], 0.05,
         col('#aa9c8b', 'floor'))
    if LOD < 2:
        brick = col('#a97862', 'floor')
        for u in (4.1, 7.6, 11.1):
            slab(F, [(u - 0.09, 5.45), (u + 0.09, 5.45), (u + 0.09, 10.1), (u - 0.09, 10.1)], 0.062, brick)
        slab(F, [(2.2, 7.5), (13.4, 7.5), (13.4, 7.68), (2.2, 7.68)], 0.064, brick)
    slab(F, [(5.0, 0.0), (10.6, 0.0), (10.6, 5.0), (5.0, 5.0)], 0.25, col('#bcae9a', 'floor'))
    slab(F, [(4.9, 5.0), (10.7, 5.0), (10.55, 5.38), (5.05, 5.38)], 0.13, col('#b3a591', 'floor'))
    # murets évasés, « MAIRIE » à droite
    for side in (-1, 1):
        s = lambda u: 7.65 + side * (u - 7.65)
        high = low_wall(F, (s(5.15), 4.9), (s(3.35), 5.75), 0.82)
        low_wall(F, (s(3.35), 5.75), (s(2.2), 7.6), 0.48)
        if side == 1:
            pa, pb, ax, n, L, t = high
            right = np.cross(-n, UP)
            start = pa if np.dot(pb - pa, right) > 0 else pb
            T = Face(start + n * (t / 2), right, n)
            if LOD < 2:
                lettering(T, 'MAIRIE', 0.14, 0.2, 0.46, L - 0.28, 0.0, col('#34332f', 'metal', 0),
                          0.07 if not LOD else 0.09)
    flag(F, 10.2, 2.1, 'eu')
    flag(F, 3.45, 2.1, 'ua')
    flag(F, 2.2, 2.35, 'fr')
    # jardinières au pied des verrières
    soil = col('#6a5a46', 'ground')
    F31, F29, F32 = edge(31), edge(29), edge(32)
    slab(F31, [(0.1, 0.0), (5.3, 0.0), (5.9, 2.3), (-0.2, 2.3)], 0.2, soil)
    slab(F29, [(0.3, 0.0), (5.1, 0.0), (5.4, 2.3), (-0.6, 2.3)], 0.2, soil)
    if LOD < 2:
        low_wall(F31, (-0.2, 2.35), (5.9, 2.35), 0.3, 0.16)
        low_wall(F29, (-0.6, 2.35), (5.4, 2.35), 0.3, 0.16)
    shrub(F31.P(2.5, 1.35, 1.5), 1.25, 1.05, '#8b3d49', 3, 0.28, far=True)
    for u, off, r, c in ((0.7, 1.7, 0.5, '#4d6636'), (3.9, 1.8, 0.45, '#57703a'), (4.8, 1.6, 0.4, '#8a9a52')):
        shrub(F31.P(u, r * 0.75, off), r, r * 0.8, c, int(u * 7))
    for u, off, r, c in ((0.8, 1.5, 0.75, '#6f8142'), (2.2, 1.9, 0.45, '#4d6636'), (3.4, 1.6, 0.5, '#86913f'),
                         (4.6, 1.8, 0.4, '#56703c')):
        shrub(F29.P(u, r * 0.8, off), r, r * 0.85, c, int(u * 11))
    shrub(F29.P(-0.4, 1.15, 3.0), 1.35, 1.2, '#7a4a40', 17, 0.24, far=True)
    cordyline(F.P(12.7, 0, 2.0), 2.6, 1, heads=2)
    cordyline(F.P(1.35, 0, 1.9), 2.5, 4, heads=2)
    cordyline(F32.P(9.6, 0, 1.5), 1.9, 9)
    for u, off, r in ((1.2, 1.3, 0.55), (3.0, 1.4, 0.45), (8.4, 1.5, 0.6), (10.2, 1.9, 0.8)):
        shrub(F32.P(u, r * 0.7, off), r, r * 0.8, '#4f6638', int(u * 5))
    if not LOD:
        p = F31.P(1.4, 0, 4.0)                                         # corbeille
        cyl((p[0], 0, p[2]), 0.3, 0.0, 0.95, col('#8d7c5c', 'metal'), seg=10)
        cyl((p[0], 0, p[2]), 0.34, 0.95, 1.05, col('#4c4a44', 'metal'), seg=10)
        white = col('#e6e6e0', 'paint')                                # barrière blanche
        a, b = F.P(12.7, 0, 12.1), F.P(11.2, 0, 14.4)
        for y in (0.28, 0.46):
            rod(a + UP * y, b + UP * y, 0.05, white)
        for t in np.linspace(0, 1, 7):
            q = a + (b - a) * t
            end = t in (0.0, 1.0)
            rod(q, q + UP * (0.6 if end else 0.46), 0.065 if end else 0.03, white)
    # côté est : arbuste doré, massif contre la rotonde, cyprès au nord
    p = P(8.2, 3.7, 0)
    cyl((p[0], 0, p[2]), 0.14, 0.0, 1.5, col('#6f5c45', 'woodh'), seg=6, cap=False)
    shrub(p + UP * 2.45, 1.45, 1.3, '#a99b35', 23, 0.3, far=True)
    shrub(P(-10.6, 5.7, 1.0), 0.95, 1.25, '#5c4f39', 29, 0.25, far=True)
    p = P(-17.9, -1.4, 0)
    shrub(p + UP * 2.3, 0.62, 2.35, '#2f4430', 31, 0.14, far=True)


def build_all():
    build_entrance()
    lean_to_sw()
    build_east()
    rotunda()
    build_hall()
    build_north()
    build_west()
    build_southeast()
    roof_details()
    forecourt()


if __name__ == '__main__':
    OUT.parent.mkdir(parents=True, exist_ok=True)
    for LOD in (0, 1, 2):
        B = Builder('misc')
        build_all()
        path = OUT if LOD == 0 else OUT.with_name(f'{OUT.stem}_lod{LOD}.glb')
        stats, (vmin, vmax) = B.export(path, 'mairie_sanguinet')
        tot = sum(t for _, t in stats.values())
        if LOD == 0:
            for k, (v, t) in stats.items():
                print(f'  {k:8s} {v:7d} sommets  {t:7d} triangles')
        print(f'{path.name} : {tot} triangles, {path.stat().st_size / 1024:.0f} Ko')
        print('boîte', np.round(vmin, 2), np.round(vmax, 2))
