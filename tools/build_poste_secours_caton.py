"""Génère public/models/poste_secours_caton.glb : le poste de secours / sanitaires / boîte à livres
octogonal de la plage de Caton (Sanguinet), d'après les photos du 25/11/2026.

Conventions du projet (cf. les autres GLB de public/models) :
  - un seul mesh, couleurs par sommet (COLOR_0), pas de normales (ombrage plat côté three.js) ;
  - 1 unité = 1 m, origine au centre du bâtiment, y vers le haut, sol fini = y 0.10 ;
  - la jupe de la dalle descend à y = -0.35 pour s'enterrer dans le sable.

Repère du bâtiment : 8 faces numérotées 0..7. La face 0 regarde +Z local ; en tournant vers +X on passe
à la face 1, etc. (n_k = (sin 45k°, cos 45k°)). Disposition déduite des photos de novembre 2026 :
  0 tableau d'affichage blanc + boîtier jaune
  1 panneau « Démarche qualité eaux de baignade » + boîte à livres
  2 porte WC jaune        3 porte WC jaune        4 porte WC jaune + capot bleu-vert
  5 alcôve ouverte (cadre jaune, intérieur crème)
  6 poste de secours : fenêtre, panneau, volet blanc, porte blanche, coffrets
  7 grand volet roulant blanc (buvette), soubassement vert
Galerie à poteaux sur les faces 2 à 6 ; les faces 7, 0 et 1 n'ont que le débord de toit.
Le lac est du côté des faces 5 et 6 (angle 247,5°, photos prises depuis la plage) : lakeDecor.js oriente le modèle en conséquence.

Usage : python tools/build_poste_secours_caton.py
"""
import math
import pathlib
import sys
import numpy as np
import trimesh

OUT = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'models' / 'poste_secours_caton.glb'

# ---------------------------------------------------------------- cotes (m)
A_CORE = 3.5          # apothème du noyau fermé (murs verts)
A_POST = 4.3          # apothème des poteaux de la galerie
A_ROOF = 4.9          # apothème du bord de toit
A_SLAB = 4.5          # apothème de la dalle de galerie
FLOOR = 0.10          # dessus de dalle
WALL_TOP = 2.35       # sous-face du toit / haut des murs et poteaux
EAVE_TOP = 2.72       # haut de la planche de rive
APEX_Y = 5.0          # sommet théorique du toit
T22 = math.tan(math.radians(22.5))
C22 = math.cos(math.radians(22.5))
SIDE_CORE = 2 * A_CORE * T22

# ---------------------------------------------------------------- couleurs
sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from glb_common import Builder, CLASS_OF, make_hx  # noqa: E402

RNG = np.random.default_rng(2611)
hx = make_hx(RNG)
CLASS_OF.update({
    '#4a3426': 'woodh', '#5d4230': 'woodh', '#5c4230': 'woodh', '#6b4f3a': 'woodh', '#7a4a2c': 'woodh',
    '#9a5530': 'woodh', '#7a4326': 'woodh', '#6c3a20': 'woodh', '#86482a': 'woodh', '#6a4a32': 'woodh',
    '#8d4b36': 'roof',
    '#8a8f90': 'metal', '#9aa0a1': 'metal', '#7c8083': 'metal', '#23272b': 'metal', '#33383b': 'metal',
    '#2c2f31': 'metal', '#8a8d90': 'metal', '#9a9c9e': 'metal', '#4a4a48': 'metal', '#8f908f': 'metal',
    '#d8c799': 'floor', '#b3ada1': 'ground', '#8f897e': 'ground',
})

GREEN = ['#21705a', '#1d6650', '#267a62', '#1f6b55']
GREEN_WORN = ['#6f9d8b', '#8fae9b', '#7a6a55', '#4f8a74']
YELLOW = '#e8c21c'
BROWN = '#4a3426'
BROWN_L = '#5d4230'
CREAM = '#ece6d4'
WHITE = '#efeeea'
CONCRETE = '#b3ada1'
TILE = '#d8c799'


B = Builder('paint')
UP = np.array([0.0, 1.0, 0.0])
Z_TO_Y = trimesh.transformations.rotation_matrix(-math.pi / 2, [1, 0, 0])   # trimesh : axes de cylindre/cône = Z


def ycyl(radius, height, y_base, col, sections=8, x=0.0, z=0.0):
    m = trimesh.creation.cylinder(radius=radius, height=height, sections=sections)
    m.apply_transform(Z_TO_Y)
    m.apply_translation([x, y_base + height / 2, z])
    B.mesh(m, col)


def ycone(radius, height, y_base, col, sections=8):
    m = trimesh.creation.cone(radius=radius, height=height, sections=sections)
    m.apply_transform(Z_TO_Y)
    m.apply_translation([0, y_base, 0])
    B.mesh(m, col)

# ---------------------------------------------------------------- repère des faces
def phi(k):
    return math.radians(45 * k)

def nrm(k):
    return np.array([math.sin(phi(k)), 0.0, math.cos(phi(k))])

def tan(k):
    return np.array([math.cos(phi(k)), 0.0, -math.sin(phi(k))])

def fpt(k, a, u, y, d=0.0):
    return nrm(k) * (a + d) + tan(k) * u + UP * y

def vert(j, a, y):
    """sommet j de l'octogone d'apothème a (entre les faces j-1 et j)."""
    ang = math.radians(45 * j - 22.5)
    r = a / C22
    return np.array([r * math.sin(ang), y, r * math.cos(ang)])

def fbox(k, u, y, d, w, h, th, col, a=A_CORE, roll=0.0):
    """boîte posée sur la face k : u le long de la face, y hauteur du centre, d écart à la face (centre)."""
    t, n = tan(k), nrm(k)
    r = math.radians(roll)
    ax = math.cos(r) * t + math.sin(r) * UP
    ay = -math.sin(r) * t + math.cos(r) * UP
    B.obox(fpt(k, a, u, y, d), ax, ay, n, w / 2, h / 2, th / 2, col)

def dbox(k, u, y, d, w, h, th, col, a=A_CORE):
    """boîte dont le grand axe `th` est dans la direction de la normale (cloisons perpendiculaires à la face)."""
    t, n = tan(k), nrm(k)
    B.obox(fpt(k, a, u, y, d), t, UP, n, w / 2, h / 2, th / 2, col)

# ---------------------------------------------------------------- dalle & soubassement
def build_slab():
    top = hx(TILE)
    side = hx('#8f897e')
    # galerie : éventail du centre aux sommets v1..v7 (270°), carrelage beige
    pts = [vert(j, A_SLAB, FLOOR) for j in range(2, 8)]
    for i in range(5):
        c = hx(TILE, 0.025, RNG)
        B.tri(np.array([0, FLOOR, 0.0]), pts[i], pts[i + 1], c, facing=UP)
    for i in range(5):
        k = i + 2
        a, b = vert(k, A_SLAB, FLOOR), vert(k + 1, A_SLAB, FLOOR)
        B.quad(a, b, b - UP * (FLOOR + 0.35), a - UP * (FLOOR + 0.35), side, facing=nrm(k))
    # tranches d'extrémité (v1 et v7), dans les angles morts du noyau
    for j, f in ((2, tan(0) * -1), (7, tan(0))):
        a = vert(j, A_SLAB, FLOOR)
        B.quad(a, np.array([0, FLOOR, 0.0]), np.array([0, -0.35, 0.0]), a - UP * (FLOOR + 0.35), side)
    # soubassement béton des faces 0 et 7 (pas de galerie) : couronne 3.5 -> 3.85
    for k in (7, 0, 1):
        ai, ao = vert(k, A_CORE, FLOOR), vert(k + 1, A_CORE, FLOOR)
        bi, bo = vert(k, 3.85, FLOOR), vert(k + 1, 3.85, FLOOR)
        B.quad(ai, ao, bo, bi, hx(CONCRETE, 0.03, RNG), facing=UP)
        B.quad(bi, bo, bo - UP * (FLOOR + 0.35), bi - UP * (FLOOR + 0.35), side, facing=nrm(k))
    # plateforme sous l'alcôve et sous les portes : déjà couverte par l'éventail


# ---------------------------------------------------------------- noyau : bardage vert
def build_walls():
    n_boards = 11
    pitch = (WALL_TOP - 0.2 - FLOOR) / n_boards
    alpha = math.radians(9)
    for k in range(8):
        worn = k in (4, 5, 6)
        for j in range(n_boards):
            y0 = FLOOR + j * pitch
            if worn and j < 7 and RNG.random() < 0.22:
                col = hx(GREEN_WORN[int(RNG.integers(len(GREEN_WORN)))], 0.05, RNG)
            else:
                col = hx(GREEN[int(RNG.integers(len(GREEN)))], 0.05, RNG)
            segs = [(-SIDE_CORE / 2 - 0.05, SIDE_CORE / 2 + 0.05)]
            if k == 5 and y0 < 2.22:                      # alcôve : ouverture de 1.7 m
                segs = [(-SIDE_CORE / 2 - 0.05, -0.85), (0.85, SIDE_CORE / 2 + 0.05)]
            for u0, u1 in segs:
                t, n = tan(k), nrm(k)
                ay = math.cos(alpha) * UP + math.sin(alpha) * n
                az = math.cos(alpha) * n - math.sin(alpha) * UP
                c = fpt(k, A_CORE, (u0 + u1) / 2, y0 + pitch * 0.55, 0.03 + (j % 2) * 0.008)
                B.obox(c, t, ay, az, (u1 - u0) / 2, pitch * 0.62, 0.02, col)
    # montants d'angle
    for j in range(8):
        v = vert(j, A_CORE, 0)
        B.box(v + UP * ((WALL_TOP + FLOOR) / 2) , (0.12, WALL_TOP - FLOOR, 0.12), hx('#1b4a3a', 0.04, RNG))
    # chaînage haut (poutre sablière), toutes faces
    for k in range(8):
        fbox(k, 0, WALL_TOP - 0.11, 0.07, SIDE_CORE + 0.16, 0.22, 0.12, hx(BROWN_L, 0.04, RNG))


# ---------------------------------------------------------------- galerie, poteaux, soffite
def build_gallery():
    # poteaux bruts, légèrement inclinés (photos : fûts rustiques, dévers visibles)
    for j in range(2, 8):
        v = vert(j, A_POST, FLOOR)
        lean = (RNG.random(3) - 0.5) * 0.07
        lean[1] = 0
        top = vert(j, A_POST, WALL_TOP) + lean
        mid = (v + top) / 2
        axis = top - v
        h = np.linalg.norm(axis)
        ay = axis / h
        ax = np.cross(ay, np.array([0, 0, 1.0])); ax /= np.linalg.norm(ax)
        az = np.cross(ax, ay)
        B.obox(mid, ax, ay, az, 0.11, h / 2, 0.11, hx(BROWN, 0.07, RNG))
    # linteau de galerie entre poteaux, faces 1..6
    for k in range(2, 7):
        fbox(k, 0, WALL_TOP - 0.12, 0, 2 * A_POST * T22 + 0.24, 0.24, 0.18, hx(BROWN, 0.05, RNG), a=A_POST)
    # soffite en bois sombre (couronne 3.5 -> 4.9 à y = WALL_TOP)
    for j in range(8):
        a, b = vert(j, A_CORE, WALL_TOP), vert(j + 1, A_CORE, WALL_TOP)
        c, d = vert(j + 1, A_ROOF, WALL_TOP), vert(j, A_ROOF, WALL_TOP)
        B.quad(a, b, c, d, hx('#5c4230', 0.05, RNG), facing=-UP)
    # chevrons rayonnants sous le toit
    for q in range(16):
        ang = math.radians(22.5 * q)
        on_vertex = (q % 2 == 1)
        r0 = A_CORE / C22 if on_vertex else A_CORE
        r1 = A_ROOF / C22 if on_vertex else A_ROOF
        rm, L = (r0 + r1) / 2, r1 - r0
        radial = np.array([math.sin(ang), 0, math.cos(ang)])
        side = np.array([math.cos(ang), 0, -math.sin(ang)])
        B.obox(radial * rm + UP * (WALL_TOP - 0.075), side, UP, radial, 0.055, 0.075, L / 2, hx(BROWN, 0.06, RNG))
    # planche de rive : bois sombre, couronne verticale
    for k in range(8):
        fbox(k, 0, (WALL_TOP + EAVE_TOP) / 2, 0.02, 2 * A_ROOF * T22 + 0.14, EAVE_TOP - WALL_TOP, 0.12,
             hx(BROWN, 0.05, RNG), a=A_ROOF)
        fbox(k, 0, EAVE_TOP - 0.03, 0.07, 2 * A_ROOF * T22 + 0.16, 0.06, 0.06, hx(BROWN_L, 0.05, RNG), a=A_ROOF)


# ---------------------------------------------------------------- toit en tuiles canal
def vnoise(u, v, seed):
    """bruit de valeur lisse, 0..1."""
    def h(i, j):
        n = (i * 374761393 + j * 668265263 + seed * 1442695041) & 0xFFFFFFFF
        n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
        return (n ^ (n >> 16)) / 0xFFFFFFFF
    i, j = math.floor(u), math.floor(v)
    fu, fv = u - i, v - j
    fu, fv = fu * fu * (3 - 2 * fu), fv * fv * (3 - 2 * fv)
    return (h(i, j) * (1 - fu) + h(i + 1, j) * fu) * (1 - fv) + (h(i, j + 1) * (1 - fu) + h(i + 1, j + 1) * fu) * fv

A_CAP = 0.30
SLOPE = (APEX_Y - EAVE_TOP) / (A_ROOF + 0.06)
Y_CAP = APEX_Y - A_CAP * SLOPE

def build_roof():
    NU, NV = 24, 14
    a_e = A_ROOF + 0.06
    tile_crest, tile_trough = hx('#b3633f'), hx('#74402f')
    moss, needles, stain = hx('#5d6d3c'), hx('#8d5f37'), hx('#4f3226')
    for k in range(8):
        n, t = nrm(k), tan(k)
        EL, ER = fpt(k, a_e, -a_e * T22, EAVE_TOP), fpt(k, a_e, a_e * T22, EAVE_TOP)
        CL, CR = fpt(k, A_CAP, -A_CAP * T22, Y_CAP), fpt(k, A_CAP, A_CAP * T22, Y_CAP)
        up_slope = (CL + CR) / 2 - (EL + ER) / 2
        up_slope /= np.linalg.norm(up_slope)
        rn = np.cross(ER - EL, up_slope)
        rn /= np.linalg.norm(rn)
        if np.dot(rn, n + UP) < 0:
            rn = -rn
        verts, cols = [], []
        for i in range(NV + 1):
            s = i / NV
            L, R = EL + (CL - EL) * s, ER + (CR - ER) * s
            for j in range(NU + 1):
                uu = j / NU
                P = L + (R - L) * uu
                crest = (j % 2 == 0)
                P = P + rn * ((0.045 if crest else 0.0) + (0.02 if i % 2 == 1 else 0.0))
                wx, wz = P[0], P[2]
                base = tile_crest if crest else tile_trough
                c = base * (0.88 + 0.24 * vnoise(wx * 1.6, wz * 1.6, 11))
                m = vnoise(wx * 0.9, wz * 0.9, 29) * (1.0 - 0.35 * s)       # mousse surtout en bas
                if m > 0.64:
                    c = c + (moss - c) * min(0.7, (m - 0.64) * 3.0)
                p_ = vnoise(wx * 2.7 + 5, wz * 2.7, 53)                        # aiguilles de pin
                if p_ > 0.64:
                    c = c + (needles - c) * min(0.8, (p_ - 0.64) * 4.0)
                if i == 0:
                    c = c * 0.78 + stain * 0.22                                # bord d'égout noirci
                verts.append(P)
                cols.append(c)
        idx = []
        for i in range(NV):
            for j in range(NU):
                a = i * (NU + 1) + j
                b, c_, d = a + 1, a + NU + 2, a + NU + 1
                idx += [[a, b, c_], [a, c_, d]]
        B.grid(verts, idx, cols, 'roof')
    # arêtiers : tuiles faîtières au mortier
    for j in range(8):
        e = vert(j, a_e, EAVE_TOP + 0.05)
        c = vert(j, A_CAP, Y_CAP + 0.05)
        mid, d = (e + c) / 2, c - e
        L = np.linalg.norm(d)
        ay = d / L
        ax = np.cross(ay, UP); ax /= np.linalg.norm(ax)
        az = np.cross(ax, ay)
        B.obox(mid + az * 0.05, ax, ay, az, 0.1, L / 2, 0.05, hx('#8d4b36', 0.06, RNG))
    # chapeau de ventilation au sommet + mât de webcam
    ycyl(0.34, 0.10, Y_CAP, hx('#8a8f90'))
    ycone(0.46, 0.34, Y_CAP + 0.10, hx('#9aa0a1'))
    ycyl(0.035, 1.55, Y_CAP + 0.10, hx('#7c8083'))
    arm = trimesh.creation.box(extents=(0.28, 0.035, 0.035))
    arm.apply_translation([0.14, Y_CAP + 1.62, 0])
    B.mesh(arm, hx('#7c8083'))
    dome = trimesh.creation.icosphere(subdivisions=1, radius=0.11)
    dome.apply_translation([0.30, Y_CAP + 1.62, 0])
    B.mesh(dome, hx('#23272b'))


# ---------------------------------------------------------------- détails de faces
def letters_wc(k, u, y, d, col):
    s = 0.24
    w_cx = u - 0.11
    # W : 4 traits
    for du, roll in ((-0.075, 14), (-0.025, -14), (0.025, 14), (0.075, -14)):
        fbox(k, w_cx + du, y, d, 0.035, s, 0.012, col, roll=roll)
    c_cx = u + 0.12
    fbox(k, c_cx - 0.045, y, d, 0.035, s, 0.012, col)
    fbox(k, c_cx, y + s / 2 - 0.0175, d, 0.12, 0.035, 0.012, col)
    fbox(k, c_cx, y - s / 2 + 0.0175, d, 0.12, 0.035, 0.012, col)


def wc_door(k, u=0.0):
    w, h = 0.92, 2.04
    y0 = FLOOR + 0.02
    # huisserie brune
    fbox(k, u - w / 2 - 0.04, y0 + h / 2, 0.06, 0.08, h + 0.06, 0.08, hx(BROWN, 0.05, RNG))
    fbox(k, u + w / 2 + 0.04, y0 + h / 2, 0.06, 0.08, h + 0.06, 0.08, hx(BROWN, 0.05, RNG))
    fbox(k, u, y0 + h + 0.03, 0.06, w + 0.16, 0.08, 0.08, hx(BROWN, 0.05, RNG))
    # lames verticales jaunes
    n = 5
    for i in range(n):
        fbox(k, u - w / 2 + (i + 0.5) * w / n, y0 + h / 2, 0.075, w / n - 0.006, h, 0.03, hx(YELLOW, 0.05, RNG))
    letters_wc(k, u, y0 + 1.62, 0.1, hx('#efe6cc'))
    fbox(k, u + w / 2 - 0.1, y0 + 1.02, 0.11, 0.05, 0.12, 0.03, hx('#8a8d90'))     # poignée


def build_faces():
    # ---- face 1 : panneau qualité des eaux de baignade, flyer, boîte à livres
    k = 1
    fbox(k, -0.78, 1.78, 0.06, 1.0, 0.54, 0.04, hx('#f2f2f0'))
    fbox(k, -0.78, 1.78, 0.085, 0.94, 0.48, 0.02, hx('#1f63a8'))
    for i, dy in enumerate((0.09, 0.0, -0.09)):
        fbox(k, -0.70, 1.78 + dy, 0.10, 0.62, 0.035, 0.012, hx('#9fd0e8' if i != 1 else '#d8eef7'), roll=2)
    ring = trimesh.creation.cylinder(radius=0.095, height=0.012, sections=10)
    ring.apply_translation(fpt(k, A_CORE, -1.05, 1.80, 0.105))
    B.mesh(ring, hx('#f2f2f0'))
    fbox(k, -0.78, 1.56, 0.10, 0.82, 0.045, 0.012, hx('#f2f2f0'))
    fbox(k, -0.45, 1.20, 0.05, 0.36, 0.48, 0.012, hx('#e4eee8'))                   # flyer « places libres »
    fbox(k, -0.45, 1.33, 0.06, 0.30, 0.20, 0.012, hx('#3f7fb5'))
    fbox(k, -0.45, 1.08, 0.06, 0.30, 0.12, 0.012, hx('#e3b34a'))
    build_book_cabinet(1, 0.58)

    # ---- faces 2, 3, 4 : portes WC jaunes (la 4 porte aussi le capot bleu-vert et son tuyau)
    wc_door(2, 0.0)
    wc_door(3, 0.10)
    wc_door(4, -0.45)
    fbox(4, 0.82, 0.78, 0.045, 0.74, 1.36, 0.05, hx('#7fb5a8'))
    fbox(4, 0.82, 0.78, 0.075, 0.66, 1.28, 0.02, hx('#8cc2b4'))
    fbox(4, 0.82, 1.58, 0.04, 0.07, 0.30, 0.06, hx('#33383b'))
    # ---- annexe en bois brun à lames verticales, accolée à gauche de la porte WC de la face 2 (placement estimé)
    for i in range(5):
        fbox(2, -1.10 + (i - 2) * 0.14, FLOOR + 0.95, 0.42, 0.135, 1.9, 0.5, hx('#7a4a2c', 0.06, RNG))
    B.obox(fpt(2, A_CORE, -1.10, FLOOR + 1.98, 0.42), tan(2), UP, nrm(2), 0.42, 0.03, 0.32, hx('#4a4a48'))
    # ---- face 5 : alcôve ouverte, 1.7 m x 2.12 m, profondeur 1.15 m
    depth = 1.15
    for sgn in (-1, 1):
        dbox(5, sgn * 0.85, FLOOR + 1.05, -depth / 2, 0.04, 2.1, depth, hx(CREAM, 0.02, RNG))
    fbox(5, 0, FLOOR + 1.05, -depth, 1.74, 2.1, 0.04, hx(CREAM, 0.02, RNG))
    B.obox(fpt(5, A_CORE, 0, FLOOR + 2.12, -depth / 2), tan(5), UP, nrm(5), 0.87, 0.02, depth / 2, hx('#e4ddc8'))
    for sgn in (-1, 1):
        fbox(5, sgn * 0.89, FLOOR + 1.07, 0.04, 0.09, 2.2, 0.07, hx(YELLOW, 0.04, RNG))
    fbox(5, 0, FLOOR + 2.17, 0.04, 1.88, 0.09, 0.07, hx(YELLOW, 0.04, RNG))
    # ---- face 6 : poste de secours
    k = 6
    fbox(k, -0.72, 1.62, 0.075, 1.34, 1.18, 0.05, hx(YELLOW, 0.03, RNG))              # cadre jaune
    fbox(k, -0.92, 1.62, 0.105, 0.80, 1.06, 0.03, hx('#6b4f3a', 0.05, RNG))           # panneau bois
    fbox(k, -0.38, 1.62, 0.105, 0.40, 1.06, 0.03, hx('#ebe9e2'))                      # volet blanc
    fbox(k, -0.38, 1.28, 0.130, 0.05, 0.12, 0.02, hx('#9a9c9e'))
    fbox(k, -0.92, 1.88, 0.130, 0.74, 0.42, 0.015, hx('#f4f4f2'))                    # panneau POSTE DE SECOURS
    fbox(k, -1.14, 1.88, 0.145, 0.24, 0.24, 0.012, hx('#f4f4f2'))
    fbox(k, -1.14, 1.88, 0.155, 0.22, 0.06, 0.012, hx('#d6232c'))                     # croix rouge
    fbox(k, -1.14, 1.88, 0.155, 0.06, 0.22, 0.012, hx('#d6232c'))
    fbox(k, -0.78, 1.95, 0.145, 0.44, 0.07, 0.012, hx('#1d3f8c'))                     # « POSTE »
    fbox(k, -0.78, 1.82, 0.145, 0.44, 0.07, 0.012, hx('#1d3f8c'))                     # « DE SECOURS »
    # porte blanche
    fbox(k, 0.78, FLOOR + 1.04, 0.05, 0.95, 2.1, 0.05, hx(BROWN, 0.04, RNG))
    fbox(k, 0.78, FLOOR + 1.02, 0.085, 0.84, 2.02, 0.03, hx('#e9e6dc'))
    fbox(k, 0.52, FLOOR + 1.0, 0.115, 0.05, 0.12, 0.03, hx('#8a8d90'))
    # coffrets blancs empilés au pied du panneau
    fbox(k, -1.02, FLOOR + 0.35, 0.28, 0.55, 0.70, 0.36, hx('#dedbd2'))
    fbox(k, -1.02, FLOOR + 1.05, 0.28, 0.55, 0.70, 0.36, hx('#e6e3da'))
    fbox(k, -1.02, FLOOR + 0.70, 0.465, 0.50, 0.015, 0.01, hx('#8f908f'))
    # ---- face 0 : tableau d'affichage + boîtier jaune
    fbox(0, -0.45, 1.66, 0.05, 1.12, 1.0, 0.04, hx(BROWN_L))
    fbox(0, -0.45, 1.66, 0.075, 1.0, 0.88, 0.02, hx('#eeeeea'))
    fbox(0, 0.62, 1.16, 0.08, 0.22, 0.66, 0.12, hx('#e6c01e'))
    fbox(0, 0.62, 1.05, 0.145, 0.14, 0.18, 0.02, hx('#2c2f31'))
    # ---- face 7 : grand volet roulant blanc (deux battants), liseré jaune, soubassement vert
    fbox(7, 0, 1.58, 0.05, 2.62, 1.40, 0.05, hx(YELLOW, 0.03, RNG))
    for sg in (-1, 1):
        fbox(7, sg * 0.64, 1.58, 0.085, 1.22, 1.32, 0.03, hx('#ece9df'))
        for i in range(8):
            fbox(7, sg * 0.64, 0.98 + i * 0.16, 0.103, 1.2, 0.012, 0.008, hx('#cfccc0'))


def build_book_cabinet(k, u):
    """boîte à livres en bois verni, portes vitrées, toit à deux pans, sur dalle de pierre (hauteur totale 2.32 m)."""
    d0 = 0.50
    wood, wood_d = hx('#9a5530', 0.03, RNG), hx('#7a4326', 0.03, RNG)
    y_b, y_t = 0.50, 1.88                                                               # corps : 1.38 m
    h_b, y_m = y_t - y_b, (y_t + y_b) / 2
    fbox(k, u, 0.06, d0 + 0.05, 1.28, 0.12, 0.90, hx('#8c877c', 0.03, RNG))            # dalle de pierre
    fbox(k, u, 0.12 + 0.19, d0, 0.90, 0.38, 0.38, wood_d)                              # soubassement
    fbox(k, u, y_m, d0 - 0.19, 0.92, h_b, 0.02, hx('#6a4a32'))                         # fond
    for sgn in (-1, 1):
        fbox(k, u + sgn * 0.47, y_m, d0, 0.06, h_b, 0.42, wood)
    fbox(k, u, y_b + 0.015, d0, 0.98, 0.04, 0.42, wood)
    fbox(k, u, y_t - 0.015, d0, 0.98, 0.04, 0.42, wood)
    # étagères et livres
    palette = ['#b23a34', '#3a6ea3', '#e0bd62', '#efe8d6', '#4d8a62', '#8d5a9e', '#d9742e', '#6a6a6a']
    for s_ in range(4):
        sy = y_b + 0.04 + s_ * 0.33
        fbox(k, u, sy, d0, 0.88, 0.025, 0.40, wood)
        x = -0.42
        while x < 0.36:
            bw = 0.035 + RNG.random() * 0.03
            bh = 0.17 + RNG.random() * 0.10
            if RNG.random() < 0.12:
                x += 0.07
                continue
            fbox(k, u + x + bw / 2, sy + 0.0125 + bh / 2, d0 + 0.07, bw, bh, 0.20,
                 hx(palette[int(RNG.integers(len(palette)))], 0.08, RNG))
            x += bw + 0.004
    # portes vitrées : montants et traverses seulement (le verre laisse voir les livres)
    for sgn in (-1, 1):
        fbox(k, u + sgn * 0.235, y_m, d0 + 0.20, 0.03, h_b - 0.06, 0.03, wood)
    fbox(k, u, y_m, d0 + 0.21, 0.05, h_b - 0.06, 0.04, wood)
    for sy in (y_b + 0.04, y_t - 0.04):
        fbox(k, u, sy, d0 + 0.21, 0.94, 0.05, 0.04, wood)
    for sgn in (-1, 1):
        fbox(k, u + sgn * 0.04, y_m, d0 + 0.235, 0.03, 0.14, 0.02, hx('#c9b27a'))      # poignées
    # toit à deux pans
    t, n = tan(k), nrm(k)
    half, rise, ov = 0.58, 0.40, 0.10
    for sgn in (-1, 1):
        ridge = fpt(k, A_CORE, u, y_t + rise + 0.02, d0)
        eave = fpt(k, A_CORE, u + sgn * (half + ov), y_t - 0.04, d0)
        d = eave - ridge
        L = np.linalg.norm(d)
        d = d / L
        th = np.cross(n, d)
        if th[1] < 0:
            th = -th
        B.obox((ridge + eave) / 2, n, d, th, 0.28, L / 2, 0.02, hx('#6c3a20', 0.04, RNG))
    # pignons triangulaires
    for dn in (-0.20, 0.20):
        a = fpt(k, A_CORE, u - half + 0.03, y_t, d0 + dn)
        b = fpt(k, A_CORE, u + half - 0.03, y_t, d0 + dn)
        c = fpt(k, A_CORE, u, y_t + rise - 0.03, d0 + dn)
        B.tri(a, b, c, hx('#86482a'), facing=n * np.sign(dn))
    ball = trimesh.creation.icosphere(subdivisions=1, radius=0.04)
    ball.apply_translation(fpt(k, A_CORE, u, y_t + rise + 0.04, d0))
    B.mesh(ball, hx('#6c3a20'))


build_slab()
build_walls()
build_gallery()
build_roof()
build_faces()

stats, (lo, hi) = B.export(OUT, 'poste_secours_caton')
tri = sum(t for _, t in stats.values())
print(f'{OUT.name}: {tri} triangles, {OUT.stat().st_size / 1024:.0f} Ko, bornes {lo.round(2)} -> {hi.round(2)}')
for k, (v, t) in stats.items():
    print(f'  {k:7s} {v:6d} sommets {t:6d} triangles')
