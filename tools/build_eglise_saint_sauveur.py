"""Génère public/models/eglise_saint_sauveur.glb : l'église Saint-Sauveur de Sanguinet (néo-roman, 1853),
d'après des photos réelles (façade sud-ouest, flanc sud côté route, flanc nord, clocher, chevet) et la vue aérienne.

Ce que montrent les photos et que le modèle reprend :
  - façade à pignon en pierre de taille patinée : frise en escalier sous les rampants, rosace à remplage,
    portail à voussures, tympan sculpté, colonnettes, contreforts d'angle à ressauts ;
  - clocher carré : étage de l'horloge (une seule, sur la façade), beffroi à baies jumelées, quatre lucarnes
    à pignon sur colonnettes, flèche octogonale en pierre, croix et coq ;
  - nef et bas-côtés de 4 travées, baies en plein cintre à archivolte, contreforts, génoises, tuiles canal ;
  - transept à pignons avec rosace, niche à statue au sud ;
  - chevet à trois pans d'octogone (contreforts plats d'angle, baies hautes sur un bandeau d'appui) et deux
    chapelles en appentis ; au nord, porte basse et baie grillée ;
  - enduit blond au sud, enduit gris plus abîmé au nord.
Les cotes sont estimées sur photos (pas de relevé) ; celles du chevet sont recalées en perspective sur la vue
Street View prise de l'est (avenue de la Côte d'Argent, mars 2025). Le grand escalier et le mur de soutènement côté route
dépendent du terrain : ils ne font pas partie du modèle.

Repère (identique à la version procédurale de src/sanguinetCenter.js, pour pouvoir la remplacer) :
  - origine au centre de la nef ; y vers le haut ; sol fini = y 0 ; les fondations descendent à y = -1.2 ;
  - l'axe de l'église est X : le clocher-porche et le parvis sont à -X, le chevet à +X ; +Z = sud (route) ;
  - 1 unité = 1 m ; un mesh par classe de matériau, couleurs par sommet, ombrage plat côté three.js.

Trois niveaux de détail (src/landmarks.js les réunit dans un THREE.LOD) :
  - eglise_saint_sauveur.glb       : modèle complet, vu de près ;
  - eglise_saint_sauveur_lod1.glb  : murs pleins, baies en aplat, toits lisses (moyenne distance) ;
  - eglise_saint_sauveur_lod2.glb  : volumes, baies et contreforts seulement (vue lointaine).

Usage : python tools/build_eglise_saint_sauveur.py
"""
import math
import pathlib
import sys
import numpy as np
import trimesh

OUT = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'models' / 'eglise_saint_sauveur.glb'
SK = -1.2
RNG = np.random.default_rng(1853)
UP = np.array([0.0, 1.0, 0.0])

sys.path.insert(0, str(pathlib.Path(__file__).resolve().parent))
from glb_common import Builder, make_hx  # noqa: E402

hx = make_hx(RNG)
B = Builder('stone')
LOD = 0                              # niveau de détail en cours de construction (0, 1 ou 2)


def col(h, cls='stone', j=0.025):
    return hx(h, j, cls=cls)


def pick(pal, cls='stone', j=0.025):
    return col(pal[int(RNG.integers(len(pal)))], cls, j)


# ------------------------------------------------------------------ palette relevée sur les photos
ASHLAR = ['#d3c6a8', '#ccbfa2', '#d9ccae', '#c6ba9f', '#d2c19f', '#c2b79d', '#d6caad']
TOWER = ['#d0c5ac', '#c7bda5', '#d8cdb4', '#beb49d', '#cdbf9f']
RENDER_S = ['#e8dab8', '#e3d4b2', '#ebdebd']
RENDER_N = ['#e0dbcc', '#d9d3c3', '#e5dfce']
APSE_STONE = ['#d3cdbc', '#ccc6b5', '#d8d2c1', '#c7c1b0']
APSE_UP = ['#d6cfbc', '#d1cab8', '#dbd4c1']
APSE_GREY = ['#d6cfbc', '#d0c9b7', '#dbd4c1']
CORNICE = ['#b9aa90', '#aa9c83', '#c2b49a']
APSE_TILE = ['#a8876a', '#977a60', '#b49578']
TRIM = '#e2d6b8'
TRIM_D = '#c2b69b'
PORTAL = '#dcc094'
SPIRE = ['#bfb7a2', '#b2aa96', '#c8bfa8', '#a8a08d']
PLINTH = ['#8f8571', '#857b68', '#99907c']
GENOISE = ['#b87f5a', '#aa7451', '#c08d66']

# ------------------------------------------------------------------ cotes (m)
X_W = -16.0                       # plan de la façade
X_A = -15.2                       # façades ouest des bas-côtés
X_T0, X_T1 = -0.6, 7.2            # transept
X_C = (X_T0 + X_T1) / 2
AP_A = 3.55                       # apothème du chevet = demi-largeur du chœur
AP_W = AP_A * math.tan(math.pi / 8)   # demi-largeur d'un pan
X_AP = 12.45                      # centre de l'octogone du chevet
X_CHE = 14.05                     # mur est des chapelles
Z_N = 4.4                         # demi-largeur de la nef
Z_A = 7.0                         # demi-largeur avec bas-côtés
Z_T = 8.4                         # demi-longueur du transept
Z_CH = 7.9                        # murs extérieurs des chapelles
EAVE, RIDGE = 11.0, 13.0
F_SH, F_AP = 11.75, 14.05         # pignon de façade : épaulements et pointe
A_EAVE, A_UP = 6.4, 7.95          # bas-côtés
C_EAVE, C_RIDGE = 10.8, 12.15     # chœur et chevet
CH_EAVE, CH_UP = 5.0, 6.35        # chapelles : égout et adossement au chœur
T_APEX = 13.35
BAYS = [-15.2, -11.55, -7.9, -4.25, -0.6]
WIN_X = [(a + b) / 2 for a, b in zip(BAYS[:-1], BAYS[1:])]
TW, TCX = 2.1, -13.25             # clocher : demi-côté et centre


# ================================================================== plans verticaux
class Face:
    """plan vertical : P(u, y, off) = origine + u·du + y·UP + off·n (n = normale sortante)."""
    def __init__(self, origin, du, n):
        self.o = np.array(origin, float)
        self.du = np.array(du, float) / np.linalg.norm(du)
        self.n = np.array(n, float) / np.linalg.norm(n)

    def P(self, u, y, off=0.0):
        return self.o + self.du * u + UP * y + self.n * off


def fx(pos, sg):
    return Face((pos, 0, 0), (0, 0, 1), (sg, 0, 0))     # u = z


def fz(pos, sg):
    return Face((0, 0, pos), (1, 0, 0), (0, 0, sg))     # u = x


def fbox(F, u0, u1, y0, y1, d0, d1, c):
    """boîte posée sur un plan : de d0 à d1 en saillie."""
    B.obox(F.P((u0 + u1) / 2, (y0 + y1) / 2, (d0 + d1) / 2), F.du, UP, F.n,
           (u1 - u0) / 2, (y1 - y0) / 2, (d1 - d0) / 2, c)


def fquad(F, pts, c, off=0.0):
    B.quad(*[F.P(u, y, off) for u, y in pts], c, facing=F.n)


# ------------------------------------------------------------------ ouvertures (profil bas / haut en fonction de u)
class Op:
    def __init__(self, ua, ub, lo, hi, n=14):
        self.ua, self.ub, self.lo, self.hi, self.n = ua, ub, lo, hi, n


def op_arch(uc, y0, w, h, n=10):
    r = w / 2
    yc = y0 + h - r
    return Op(uc - r, uc + r, lambda u: y0, lambda u: yc + math.sqrt(max(0.0, r * r - (u - uc) ** 2)), n)


def op_circle(uc, yc, r, n=20):
    return Op(uc - r, uc + r, lambda u: yc - math.sqrt(max(0.0, r * r - (u - uc) ** 2)),
              lambda u: yc + math.sqrt(max(0.0, r * r - (u - uc) ** 2)), n)


def op_rect(uc, y0, w, h):
    return Op(uc - w / 2, uc + w / 2, lambda u: y0, lambda u: y0 + h, 1)


def flat_off():
    """décollement des aplats des niveaux simplifiés (évite le scintillement avec le mur à grande distance)."""
    return 0.04 if LOD == 1 else 0.14


def panel(F, uc, y0, w, h, c, off, arched=True):
    """aplat rectangulaire ou en plein cintre posé devant un mur plein (niveaux simplifiés)."""
    r = w / 2
    yc = y0 + h - r if arched else y0 + h
    fquad(F, [(uc - r, y0), (uc + r, y0), (uc + r, yc), (uc - r, yc)], c, off)
    if arched:
        n = 4 if LOD == 1 else 2
        for k in range(n):
            t0, t1 = math.pi * k / n, math.pi * (k + 1) / n
            B.tri(F.P(uc, yc, off), F.P(uc + r * math.cos(t0), yc + r * math.sin(t0), off),
                  F.P(uc + r * math.cos(t1), yc + r * math.sin(t1), off), c, facing=F.n)


# ------------------------------------------------------------------ bruit et patine
def vnoise(u, v, seed):
    def h(i, j):
        n = (i * 374761393 + j * 668265263 + seed * 1442695041) & 0xFFFFFFFF
        n = (n ^ (n >> 13)) * 1274126177 & 0xFFFFFFFF
        return (n ^ (n >> 16)) / 0xFFFFFFFF
    i, j = math.floor(u), math.floor(v)
    fu, fv = u - i, v - j
    fu, fv = fu * fu * (3 - 2 * fu), fv * fv * (3 - 2 * fv)
    return (h(i, j) * (1 - fu) + h(i + 1, j) * fu) * (1 - fv) + (h(i, j + 1) * (1 - fu) + h(i + 1, j + 1) * fu) * fv


DIRT = col('#857d6a', 'stone', 0)
MOSS = col('#75764a', 'stone', 0)


def mix(c, t, k):
    return c + (np.asarray(t) - np.asarray(c)) * max(0.0, min(1.0, k))


def weather(c, p, y_top, seed, strength=1.0):
    """salissures : taches larges, coulures sous les corniches, remontées d'humidité en pied."""
    a = p[0] + p[2] * 1.37
    y = p[1]
    b = vnoise(a * 0.42, y * 0.42, seed)
    b2 = vnoise(a * 1.3, y * 1.1, seed + 5)
    c = mix(c, DIRT, (b - 0.50) * 1.5 * strength + (b2 - 0.62) * 0.7 * strength)
    top = max(0.0, 1.0 - (y_top - y) / 1.8)
    c = mix(c, DIRT, top * max(0.0, vnoise(a * 2.4, y * 0.35, seed + 9) - 0.35) * 1.1 * strength)
    foot = max(0.0, 1.0 - y / 2.2)
    c = mix(c, DIRT, foot * (0.25 + 0.5 * vnoise(a * 0.9, y * 1.2, seed + 13)) * strength)
    return c


# ------------------------------------------------------------------ appareil de pierre calé sur la texture « stone »
def _mulberry(seed):
    st = [seed & 0xFFFFFFFF]

    def rnd():
        st[0] = (st[0] + 0x6D2B79F5) & 0xFFFFFFFF
        a = st[0]
        t = ((a ^ (a >> 15)) * (1 | a)) & 0xFFFFFFFF
        t = ((t + (((t ^ (t >> 7)) * (61 | t)) & 0xFFFFFFFF)) ^ t) & 0xFFFFFFFF
        return ((t ^ (t >> 14)) & 0xFFFFFFFF) / 4294967296
    return rnd


def _course_layout():
    """positions des joints verticaux (m, période 2 m) de chacune des 5 assises de src/landmarks.js."""
    rnd, out = _mulberry(1853), []
    for _ in range(5):
        n = 3 + (1 if rnd() < 0.5 else 0)
        w = [0.7 + rnd() * 0.6 for _ in range(n)]
        x = rnd() * 512
        edges = []
        for wi in w:
            edges.append((x % 512) / 256)
            x += wi / sum(w) * 512
            for _ in range(4):
                rnd()
        out.append(sorted(edges))
    return out


LAYOUT = _course_layout()


def wall_face(F, u0, u1, y0, top, ops=(), pal=ASHLAR, ashlar=True, seed=1, strength=1.0, patch=None):
    """pan de mur percé de ses ouvertures ; en pierre de taille (une teinte par bloc) ou enduit patiné."""
    if LOD:
        ops, patch = (), (patch if LOD == 1 else None)
    topf = top if callable(top) else (lambda u, _t=float(top): _t)
    ymax = max(topf(u0 + (u1 - u0) * k / 40) for k in range(41))
    spans = []
    for o in ops:
        us = [o.ua + (o.ub - o.ua) * (0.5 - 0.5 * math.cos(math.pi * k / o.n) if o.n > 1 else k) for k in range(o.n + 1)]
        spans.append((min(o.lo(u) for u in us), max(o.hi(u) for u in us), [u for u in us if u0 < u < u1]))
    ng = (12, 6, 2)[LOD]
    gable = [u0 + (u1 - u0) * k / ng for k in range(1, ng)] if callable(top) else []
    ymin_top = min(topf(u0), topf(u1))
    h = (0.4 if ashlar else 0.55, 1.8, 60.0)[LOD]
    cls = 'stone' if ashlar else 'plaster'
    k = math.floor(y0 / h)
    verts, faces, cols = [], [], []
    rend = col(pal[0], cls, 0)
    while k * h < ymax:
        ya, yb = max(y0, k * h), min(ymax, (k + 1) * h)
        k += 1
        if yb - ya < 1e-4:
            continue
        bps = {u0, u1}
        for lo, hi, us in spans:
            if hi >= ya - 1e-3 and lo <= yb + 1e-3:
                bps.update(us)
        if yb > ymin_top - 1e-3:
            bps.update(gable)
        edges = []
        if ashlar and not LOD:
            course = (k - 1) % 5
            # u monde du plan = coordonnée utilisée par les UV (x ou z selon l'orientation)
            axis = 0 if abs(F.du[0]) >= abs(F.du[2]) else 2
            shift = F.o[axis]
            for per in range(math.floor((u0 + shift) / 2) - 1, math.ceil((u1 + shift) / 2) + 1):
                for e in LAYOUT[course]:
                    u = per * 2 + e - shift
                    edges.append(u)
                    if u0 < u < u1:
                        bps.add(u)
            edges.sort()
        else:
            m = max(1, int(math.ceil((u1 - u0) / (0.6, 2.0, 60.0)[LOD])))
            bps.update(u0 + (u1 - u0) * i / m for i in range(m + 1))
        bps = sorted(bps)
        block_col = {}
        for a, b in zip(bps[:-1], bps[1:]):
            if b - a < 1e-4:
                continue
            mid = (a + b) / 2
            segs = [(ya, ya, min(yb, max(ya, topf(a))), min(yb, max(ya, topf(b))))]
            for o in ops:
                if not (o.ua < mid < o.ub):
                    continue
                ca, cb = min(max(a, o.ua), o.ub), max(min(b, o.ub), o.ua)
                nxt = []
                for la, lb, ha, hb in segs:
                    nxt.append((la, lb, max(la, min(ha, o.lo(ca))), max(lb, min(hb, o.lo(cb)))))
                    nxt.append((min(ha, max(la, o.hi(ca))), min(hb, max(lb, o.hi(cb))), ha, hb))
                segs = nxt
            for la, lb, ha, hb in segs:
                if ha - la < 2e-3 and hb - lb < 2e-3:
                    continue
                pts = [F.P(a, la), F.P(b, lb), F.P(b, hb), F.P(a, ha)]
                if LOD:
                    base = pick(pal, cls, 0.03) if ashlar else rend
                    if ashlar:                       # moyenne des blocs assombris du modèle complet
                        base = mix(base, DIRT, 0.066 * max(0.0, strength - 0.4))
                    cc = []
                    for p in pts:
                        q = p if LOD == 1 else np.array([p[0], y0 + (ymax - y0) * 0.55, p[2]])
                        cc.append(weather(base, q, ymax, seed, strength * (0.7 if ashlar else 1.0)))
                elif ashlar:
                    idx = int(np.searchsorted(edges, mid))
                    if idx not in block_col:
                        block_col[idx] = pick(pal, cls, 0.03)
                        if RNG.random() < 0.12 * max(0.0, strength - 0.4):
                            block_col[idx] = mix(block_col[idx], DIRT, 0.35 + 0.4 * RNG.random())
                    cc = [weather(block_col[idx], p, ymax, seed, 0.7 * strength) for p in pts]
                else:
                    cc = []
                    for p in pts:
                        c = rend * (0.95 + 0.10 * vnoise(p[0] * 0.8 + p[2], p[1] * 0.8, seed + 21))
                        c = weather(c, p, ymax, seed, strength)
                        if patch:
                            pu, py, ru, ry = patch
                            uu = float(np.dot(p - F.o, F.du))
                            d = ((uu - pu) / ru) ** 2 + ((p[1] - py) / ry) ** 2
                            c = mix(c, col('#8f8773', cls, 0), (1.25 - d) * 1.6)
                        cc.append(c)
                n0 = len(verts)
                verts += pts
                cols += cc
                f = [[n0, n0 + 1, n0 + 2], [n0, n0 + 2, n0 + 3]]
                if np.dot(np.cross(pts[1] - pts[0], pts[3] - pts[0]) + np.cross(pts[3] - pts[2], pts[1] - pts[2]), F.n) < 0:
                    f = [[x[0], x[2], x[1]] for x in f]
                faces += f
    if verts:
        B.grid(verts, faces, cols, cls)


# ------------------------------------------------------------------ modénature
def arc(F, uc, yc, r0, r1, d0, d1, base, a0=0.0, a1=math.pi, n=10, jit=0.05):
    """anneau (claveaux jointifs) : face avant à d1, intrados et extrados de d0 à d1."""
    if LOD:
        full_ = a1 - a0 > 4
        n = max((10, 6)[LOD - 1] if full_ else (4, 3)[LOD - 1], int(round(n / (2.5, 5)[LOD - 1])))
    for i in range(n):
        t0, t1 = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n
        c = col(base, 'stone', jit)
        p = lambda r, t, d: F.P(uc + r * math.cos(t), yc + r * math.sin(t), d)
        B.quad(p(r0, t0, d1), p(r1, t0, d1), p(r1, t1, d1), p(r0, t1, d1), c, facing=F.n)
        if LOD:
            continue
        tm = (t0 + t1) / 2
        radial = F.du * math.cos(tm) + UP * math.sin(tm)
        B.quad(p(r1, t0, d0), p(r1, t1, d0), p(r1, t1, d1), p(r1, t0, d1), c * 0.9, facing=radial)
        B.quad(p(r0, t0, d0), p(r0, t1, d0), p(r0, t1, d1), p(r0, t0, d1), c * 0.82, facing=-radial)


def fan(F, uc, yc, r, c, off, a0=0.0, a1=math.pi, n=14):
    if LOD:
        n = max((8, 6)[LOD - 1] if a1 - a0 > 4 else (4, 3)[LOD - 1], n // 3)
    for i in range(n):
        t0, t1 = a0 + (a1 - a0) * i / n, a0 + (a1 - a0) * (i + 1) / n
        B.tri(F.P(uc, yc, off), F.P(uc + r * math.cos(t0), yc + r * math.sin(t0), off),
              F.P(uc + r * math.cos(t1), yc + r * math.sin(t1), off), c, facing=F.n)


def strip(F, ua, ya, ub, yb, w, d, c):
    """trait plat (une face) dans le plan."""
    a, b = F.P(ua, ya, d), F.P(ub, yb, d)
    L = np.linalg.norm(b - a)
    if L < 1e-5:
        return
    s = np.cross(F.n, (b - a) / L) * (w / 2)
    B.quad(a - s, b - s, b + s, a + s, c, facing=F.n)


def bar(F, ua, ya, ub, yb, w, d0, d1, c):
    """barre inclinée dans le plan, de (ua, ya) à (ub, yb)."""
    a, b = F.P(ua, ya, (d0 + d1) / 2), F.P(ub, yb, (d0 + d1) / 2)
    d = b - a
    L = np.linalg.norm(d)
    if L < 1e-5:
        return
    ax = d / L
    B.obox((a + b) / 2, ax, np.cross(F.n, ax), F.n, L / 2, w / 2, (d1 - d0) / 2, c)


def cyl(p, r0, y0, y1, c, seg=8, r1=None, rot=0.0):
    """fût (éventuellement tronconique) vertical de y0 à y1."""
    if LOD:
        seg = min(seg, (5, 4)[LOD - 1])
    r1 = r0 if r1 is None else r1
    x, z = p[0], p[2]
    for i in range(seg):
        t0, t1 = rot + 2 * math.pi * i / seg, rot + 2 * math.pi * (i + 1) / seg
        a = (x + r0 * math.cos(t0), y0, z + r0 * math.sin(t0))
        b = (x + r0 * math.cos(t1), y0, z + r0 * math.sin(t1))
        cc = (x + r1 * math.cos(t1), y1, z + r1 * math.sin(t1))
        d = (x + r1 * math.cos(t0), y1, z + r1 * math.sin(t0))
        tm = (t0 + t1) / 2
        B.quad(a, b, cc, d, c, facing=np.array([math.cos(tm), 0.2, math.sin(tm)]))
    for i in range(0 if LOD else seg):
        t0, t1 = rot + 2 * math.pi * i / seg, rot + 2 * math.pi * (i + 1) / seg
        B.tri((x, y1, z), (x + r1 * math.cos(t0), y1, z + r1 * math.sin(t0)),
              (x + r1 * math.cos(t1), y1, z + r1 * math.sin(t1)), c, facing=UP)


def colonnette(F, u, off, y0, y1, r, base=PORTAL):
    if LOD:
        if LOD == 1:
            cyl(F.P(u, 0, off), r * 1.15, y0, y1, col(base, j=0.06), seg=4)
        return
    p = F.P(u, 0, off)
    fbox(F, u - r * 1.6, u + r * 1.6, y0, y0 + r * 1.8, off - r * 1.6, off + r * 1.6, col(base))
    cyl(p, r, y0 + r * 1.8, y1 - r * 3.4, col(base, j=0.06), seg=8)
    cyl(p, r, y1 - r * 3.4, y1 - r * 1.2, col(base, j=0.06), seg=8, r1=r * 1.75)
    fbox(F, u - r * 2.0, u + r * 2.0, y1 - r * 1.2, y1, off - r * 2.0, off + r * 2.0, col(base))


def reveal(F, o, depth, c, n=12):
    """ébrasement d'une ouverture (tableaux, intrados, appui) du nu du mur jusqu'à -depth."""
    if LOD:
        return
    us = [o.ua + (o.ub - o.ua) * (0.5 - 0.5 * math.cos(math.pi * k / n)) for k in range(n + 1)]
    mid = (o.ua + o.ub) / 2
    for a, b in zip(us[:-1], us[1:]):
        for fn, sg in ((o.hi, -1), (o.lo, 1)):
            B.quad(F.P(a, fn(a), 0), F.P(b, fn(b), 0), F.P(b, fn(b), -depth), F.P(a, fn(a), -depth), c * 0.86,
                   facing=UP * sg + F.du * (0.5 if (a + b) / 2 < mid else -0.5) * (1 if sg < 0 else 0))
    for u, sg in ((o.ua, 1), (o.ub, -1)):
        lo, hi = o.lo(u), o.hi(u)
        if hi - lo > 0.02:
            B.quad(F.P(u, lo, 0), F.P(u, hi, 0), F.P(u, hi, -depth), F.P(u, lo, -depth), c * 0.9, facing=F.du * sg)


def glazing(F, o, depth, lattice=0.42):
    """vitrail sombre au fond de l'ébrasement, résille de plomb en losanges."""
    n = 12
    us = [o.ua + (o.ub - o.ua) * (0.5 - 0.5 * math.cos(math.pi * k / n)) for k in range(n + 1)]
    for a, b in zip(us[:-1], us[1:]):
        c = pick(['#4b5053', '#43484c', '#55585a', '#474a52', '#524e4e'], 'misc', 0.06)
        fquad(F, [(a, o.lo(a)), (b, o.lo(b)), (b, o.hi(b)), (a, o.hi(a))], c, -depth)
    lead = col('#83857f', 'metal', 0)
    w = o.ub - o.ua
    top = max(o.hi(u) for u in us)
    bot = min(o.lo(u) for u in us)
    for sg in (1, -1):
        k = bot - w
        while k < top + w:
            pts = []
            for i in range(41):
                u = o.ua + w * i / 40
                y = k + sg * (u - (o.ua + o.ub) / 2) * 1.35
                if o.lo(u) + 0.02 < y < o.hi(u) - 0.02:
                    pts.append((u, y))
            if len(pts) > 1:
                strip(F, *pts[0], *pts[-1], 0.018, -depth + 0.012, lead)
            k += lattice
    y = bot + 0.55
    while y < top - w / 2:
        strip(F, o.ua, y, o.ub, y, 0.035, -depth + 0.018, lead)
        y += 0.7


def window(F, uc, y0, w, h, depth=0.28, hood=True, lattice=0.42):
    """baie en plein cintre : ébrasement, vitrail, arc mouluré, archivolte saillante, appui."""
    if LOD:
        off, r = flat_off(), w / 2
        panel(F, uc, y0, w, h, col('#45494c', 'misc'), off)
        if LOD == 1:
            arc(F, uc, y0 + h - r, r, r + 0.22, 0.0, off + 0.012, TRIM)
            fbox(F, uc - r - 0.22, uc + r + 0.22, y0 - 0.14, y0, 0.0, 0.14, col(TRIM))
        return None
    r = w / 2
    yc = y0 + h - r
    o = op_arch(uc, y0, w, h)
    reveal(F, o, depth, col(TRIM_D))
    glazing(F, o, depth, lattice)
    arc(F, uc, yc, r, r + 0.17, 0.0, 0.035, TRIM)
    for s in (-1, 1):
        u = uc + s * (r + 0.085)
        fbox(F, u - 0.085, u + 0.085, y0, yc, 0.0, 0.035, col(TRIM, j=0.06))
    if hood:
        arc(F, uc, yc, r + 0.30, r + 0.42, 0.0, 0.11, TRIM)
    fbox(F, uc - r - 0.22, uc + r + 0.22, y0 - 0.14, y0, 0.0, 0.14, col(TRIM))
    return o


def string_course(F, u0, u1, y, gaps=(), h=0.1, d=0.09, base=TRIM_D):
    """bandeau horizontal interrompu au droit des baies (gaps = [(ua, ub), …])."""
    if LOD == 2:
        return
    cur = u0
    for a, b in sorted(gaps) + [(u1, u1)]:
        if a - cur > 0.03:
            fbox(F, cur, a, y - h / 2, y + h / 2, 0.0, d, col(base, j=0.05))
        cur = max(cur, b)


def genoise(F, u0, u1, y, y1=None, pal=GENOISE, cls='roof'):
    """génoise : deux rangs de tuiles en encorbellement sous l'égout (ou le long d'un rampant si y1)."""
    if LOD:
        y1 = y if y1 is None else y1
        B.quad(F.P(u0, y - 0.31, 0.03), F.P(u1, y1 - 0.31, 0.03), F.P(u1, y1, 0.25), F.P(u0, y, 0.25),
               pick(pal, cls, 0.05), facing=F.n - UP * 0.5)
        return
    y1 = y if y1 is None else y1
    L = math.hypot(u1 - u0, y1 - y)
    n = max(1, int(L / 0.30))
    bar(F, u0, y - 0.31, u1, y1 - 0.31, 0.07, 0.0, 0.07, col('#c9b28e', 'plaster'))
    for i in range(n):
        t = (i + 0.5) / n
        u, yy = u0 + (u1 - u0) * t, y + (y1 - y) * t
        for dy, d, du in ((-0.22, 0.14, 0.0), (-0.07, 0.25, 0.12 / L)):
            tt = min(1.0, t + du)
            u, yy = u0 + (u1 - u0) * tt, y + (y1 - y) * tt
            c = pick(pal, cls, 0.1)
            a0, a1, b0, b1 = u - 0.105, u + 0.105, yy + dy - 0.06, yy + dy + 0.06
            fquad(F, [(a0, b0), (a1, b0), (a1, b1), (a0, b1)], c, d)
            B.quad(F.P(a0, b0, 0), F.P(a1, b0, 0), F.P(a1, b0, d), F.P(a0, b0, d), c * 0.7, facing=-UP)
            for e, sg in ((a0, -1), (a1, 1)):
                B.quad(F.P(e, b0, 0), F.P(e, b1, 0), F.P(e, b1, d), F.P(e, b0, d), c * 0.82, facing=F.du * sg)


def wedge(F, u0, u1, ya, yb, d0, d1, c):
    """glacis de pierre : de (d1, ya) à (d0, yb)."""
    a, b = F.P(u0, ya, d1), F.P(u1, ya, d1)
    cc, d = F.P(u1, yb, d0), F.P(u0, yb, d0)
    B.quad(a, b, cc, d, c, facing=F.n + UP)
    for u, sg in ((u0, -1), (u1, 1)):
        B.tri(F.P(u, ya, d1), F.P(u, yb, d0), F.P(u, ya, d0), c * 0.9, facing=F.du * sg)


def buttress(F, uc, w, stages, y0=0.0, pal=ASHLAR, back=-0.05):
    """contrefort à ressauts : stages = [(hauteur du ressaut, saillie), …] ; glacis entre deux saillies."""
    if LOD == 2:
        yt = stages[-1][0]
        fbox(F, uc - w / 2, uc + w / 2, y0, yt - 0.2, back, stages[0][1] * 0.75,
             weather(pick(pal, j=0.04), F.P(uc, yt * 0.55, stages[0][1]), yt, 31, 0.8))
        return
    if LOD == 1:
        y = y0
        for i, (yt, d) in enumerate(stages):
            nxt = stages[i + 1][1] if i + 1 < len(stages) else 0.0
            body = yt - (d - nxt) * 1.15
            fbox(F, uc - w / 2, uc + w / 2, y, body, back, d,
                 weather(pick(pal, j=0.05), F.P(uc, (y + body) / 2, d), stages[-1][0], 31, 0.8))
            wedge(F, uc - w / 2, uc + w / 2, body, yt, nxt, d, col(TRIM_D, j=0.05))
            if nxt > 0:
                fbox(F, uc - w / 2, uc + w / 2, body, yt, back, nxt, pick(pal))
            y = yt
        return
    y = y0
    for i, (yt, d) in enumerate(stages):
        nxt = stages[i + 1][1] if i + 1 < len(stages) else 0.0
        slope = (d - nxt) * 1.15
        body = yt - slope
        while y < body - 1e-3:
            ye = min(body, (math.floor(y / 0.4 + 1e-3) + 1) * 0.4)
            c = weather(pick(pal, j=0.05), F.P(uc, ye, d), stages[-1][0], 31, 0.8)
            fbox(F, uc - w / 2, uc + w / 2, y, ye, back, d, c)
            y = ye
        wedge(F, uc - w / 2, uc + w / 2, body, yt, nxt, d, col(TRIM_D, j=0.05))
        fbox(F, uc - w / 2 - 0.05, uc + w / 2 + 0.05, body - 0.09, body, back + 0.03, d + 0.06, col(TRIM_D, j=0.05))
        if nxt > 0:
            fbox(F, uc - w / 2, uc + w / 2, body, yt, back, nxt, pick(pal))
        y = yt


def plinth(F, u0, u1, h=0.55, d=0.12):
    if LOD:
        if LOD == 1:
            fbox(F, u0, u1, 0.0, h + 0.05, -0.02, d, pick(PLINTH, j=0.05))
        return
    u = u0
    while u < u1 - 1e-3:
        e = min(u1, u + 0.55 + RNG.random() * 0.5)
        for a, b in ((0.0, h * 0.5), (h * 0.5, h)):
            fbox(F, u, e, a, b, -0.02, d, pick(PLINTH, j=0.07))
        u = e
    fbox(F, u0, u1, h, h + 0.07, -0.02, d + 0.04, col(TRIM_D))


def pipe(x, z, y0, y1, r=0.065, c='#7d8184'):
    if LOD:
        if LOD == 1:
            cyl((x, 0, z), r * 1.1, y0, y1, col(c, 'metal', 0), seg=3)
        return
    cyl((x, 0, z), r, y0, y1, col(c, 'metal', 0), seg=6)
    for y in np.arange(y0 + 0.8, y1, 1.8):
        B.box((x, y, z), (0.17, 0.06, 0.17), col('#5b5f62', 'metal', 0))


# ------------------------------------------------------------------ toitures en tuiles canal
def tile_roof(E0, E1, R0, R1, pitch=0.46, rows=8, relief=0.065):
    """pan de toiture : bord d'égout E0-E1, faîte R0-R1 (R0 au-dessus de E0). Tuiles canal en relief."""
    E0, E1, R0, R1 = (np.array(p, float) for p in (E0, E1, R0, R1))
    length = np.linalg.norm(E1 - E0)
    nu = max(4, int(round(length / pitch)) * 2)
    if LOD == 1:                              # mêmes rangs de tuiles, sans découpe dans la pente
        rows = 2
    elif LOD == 2:
        nu, rows = max(1, int(math.ceil(length / 6.0))), 1
    rn = np.cross(E1 - E0, R0 - E0)
    rn /= np.linalg.norm(rn)
    if rn[1] < 0:
        rn = -rn
    crest_c, trough_c = col('#b98560', 'roof', 0), col('#80583f', 'roof', 0)
    moss, lichen = col('#77784c', 'roof', 0), col('#b9a98a', 'roof', 0)
    verts, cols = [], []
    for i in range(rows + 1):
        v = i / rows
        A = E0 + (R0 - E0) * v
        Bp = E1 + (R1 - E1) * v
        for j in range(nu + 1):
            u = j / nu
            p = A + (Bp - A) * u
            crest = (j % 2 == 0)
            if LOD == 2:                             # pan lisse à la hauteur et à la teinte moyennes
                p = p + rn * (relief * 0.7)
                c = (crest_c + trough_c) * 0.5 * (0.88 + 0.22 * vnoise(p[0] * 0.7, p[2] * 0.7, 7))
            else:
                p = p + rn * ((relief if crest else 0.0) + (0.025 if i % 2 and not LOD else 0.0))
                c = (crest_c if crest else trough_c) * (0.82 + 0.34 * vnoise(p[0] * 2.1, p[2] * 2.1, 7))
            c = mix(c, moss, (vnoise(p[0] * 0.55, p[2] * 0.55, 31) * (1.0 - 0.4 * v) - 0.55) * 2.6)
            c = mix(c, lichen, (vnoise(p[0] * 1.7 + 4, p[2] * 1.7, 57) - 0.62) * 2.4)
            if i == 0:
                c = c * 0.8
            verts.append(p)
            cols.append(c)
    idx = []
    for i in range(rows):
        for j in range(nu):
            a = i * (nu + 1) + j
            idx += [[a, a + 1, a + nu + 2], [a, a + nu + 2, a + nu + 1]]
    B.grid(verts, idx, cols, 'roof')
    # bouts de tuiles à l'égout
    ax = (E1 - E0) / length
    az = np.cross(ax, UP)
    for j in range(0, 0 if LOD else nu + 1, 2):
        p = E0 + (E1 - E0) * (j / nu) + rn * relief * 0.5
        B.obox(p, ax, UP, az, 0.09, 0.05, 0.07, pick(GENOISE, 'roof', 0.1))


def ridge_cap(a, b, w=0.34, h=0.15):
    if LOD:
        if LOD == 1:
            a, b = np.array(a, float), np.array(b, float)
            L = np.linalg.norm(b - a)
            ay = (b - a) / L
            ax = np.cross(ay, UP)
            ax = ax / np.linalg.norm(ax) if np.linalg.norm(ax) > 1e-6 else np.array([0, 0, 1.0])
            B.obox((a + b) / 2 + UP * 0.07, ax, ay, np.cross(ax, ay), w / 2, L / 2, h / 2, col(GENOISE[1], 'roof'))
        return
    a, b = np.array(a, float), np.array(b, float)
    L = np.linalg.norm(b - a)
    n = max(1, int(L / 0.45))
    for i in range(n):
        p0, p1 = a + (b - a) * (i / n), a + (b - a) * ((i + 1.04) / n)
        ay = (p1 - p0) / np.linalg.norm(p1 - p0)
        ax = np.cross(ay, UP)
        if np.linalg.norm(ax) < 1e-6:
            ax = np.array([0, 0, 1.0])
        ax /= np.linalg.norm(ax)
        B.obox((p0 + p1) / 2 + UP * (0.06 + 0.015 * (i % 2)), ax, ay, np.cross(ax, ay), w / 2,
               np.linalg.norm(p1 - p0) / 2, h / 2, pick(GENOISE, 'roof', 0.12))


# ------------------------------------------------------------------ rosaces et claveaux
def rose(F, uc, yc, R, base=TRIM):
    """rosace en retrait : ressauts moulurés puis remplage de pierre à huit lobes. R = rayon de l'ouverture."""
    if LOD:
        off = flat_off()
        fan(F, uc, yc, R * 0.8, col('#3a3a3e', 'misc'), off, 0, 2 * math.pi, 30)
        arc(F, uc, yc, R * 0.8, R + 0.18, 0.0, off + 0.012, base, a0=0, a1=2 * math.pi, n=30)
        if LOD == 1:
            for i in range(4):
                t = math.pi * i / 4
                strip(F, uc - R * 0.75 * math.cos(t), yc - R * 0.75 * math.sin(t),
                      uc + R * 0.75 * math.cos(t), yc + R * 0.75 * math.sin(t), 0.11, off + 0.02, col(base))
        return
    full = dict(a0=0.0, a1=2 * math.pi, n=24)
    arc(F, uc, yc, R, R + 0.14, 0.0, 0.16, base, **full)
    arc(F, uc, yc, R + 0.22, R + 0.29, 0.0, 0.07, TRIM_D, **full)
    arc(F, uc, yc, R * 0.86, R, -0.12, -0.04, base, **full)
    arc(F, uc, yc, R * 0.72, R * 0.86, -0.24, -0.14, TRIM_D, **full)
    g = R * 0.72
    for i in range(16):
        fan(F, uc, yc, g, pick(['#33363c', '#3a363a', '#303739', '#3d3634'], 'misc', 0.06), -0.30,
            2 * math.pi * i / 16, 2 * math.pi * (i + 1) / 16, 2)
    arc(F, uc, yc, g * 0.93, g * 1.02, -0.30, -0.19, base, **full)
    arc(F, uc, yc, g * 0.17, g * 0.30, -0.30, -0.17, base, a0=0, a1=2 * math.pi, n=16)
    for i in range(8):
        t = 2 * math.pi * (i + 0.5) / 8
        arc(F, uc + g * 0.64 * math.cos(t), yc + g * 0.64 * math.sin(t), g * 0.19, g * 0.28, -0.30, -0.18, base,
            a0=0, a1=2 * math.pi, n=12)
        bar(F, uc + g * 0.28 * math.cos(t), yc + g * 0.28 * math.sin(t),
            uc + g * 0.40 * math.cos(t), yc + g * 0.40 * math.sin(t), g * 0.10, -0.30, -0.185, col(base))
        t2 = 2 * math.pi * i / 8
        arc(F, uc + g * 0.80 * math.cos(t2), yc + g * 0.80 * math.sin(t2), g * 0.08, g * 0.15, -0.30, -0.19, base,
            a0=0, a1=2 * math.pi, n=8)
        bar(F, uc + g * 0.30 * math.cos(t2), yc + g * 0.30 * math.sin(t2),
            uc + g * 0.70 * math.cos(t2), yc + g * 0.70 * math.sin(t2), g * 0.07, -0.30, -0.19, col(base))


def louvers(F, o, depth, mullion=True):
    """baie à abat-son : fond sombre et lames de bois grisé."""
    if LOD:
        off, n = flat_off(), 4 if LOD == 1 else 2
        us = [o.ua + (o.ub - o.ua) * (0.5 - 0.5 * math.cos(math.pi * k / n)) for k in range(n + 1)]
        for a, b in zip(us[:-1], us[1:]):
            fquad(F, [(a, o.lo(a)), (b, o.lo(b)), (b, o.hi(b)), (a, o.hi(a))], col('#38332c', 'misc'), off)
        mid = (o.ua + o.ub) / 2
        if mullion and LOD == 1:
            strip(F, mid, o.lo(mid), mid, o.hi(mid), 0.08, off + 0.012, col(TRIM_D))
        return
    n = 10
    us = [o.ua + (o.ub - o.ua) * (0.5 - 0.5 * math.cos(math.pi * k / n)) for k in range(n + 1)]
    for a, b in zip(us[:-1], us[1:]):
        fquad(F, [(a, o.lo(a)), (b, o.lo(b)), (b, o.hi(b)), (a, o.hi(a))], col('#25221e', 'misc'), -depth)
    mid = (o.ua + o.ub) / 2
    y = o.lo(mid) + 0.09
    while y < o.hi(mid) - 0.07:
        inside = [u for u in (o.ua + (o.ub - o.ua) * i / 40 for i in range(41)) if o.hi(u) > y + 0.04]
        if inside:
            fbox(F, min(inside) + 0.02, max(inside) - 0.02, y - 0.032, y + 0.032, -depth, -depth + 0.09,
                 col('#746c60', 'woodh', 0.1))
        y += 0.17
    if mullion:
        fbox(F, mid - 0.035, mid + 0.035, o.lo(mid), o.hi(mid), -depth, -depth + 0.12, col(TRIM_D))


# ================================================================== CONSTRUCTION
def build_foundations():
    c = col('#8f8778')
    B.box(((X_A + X_T0) / 2, SK / 2 - 0.005, 0), (X_T0 - X_A, -SK, 2 * Z_A), c)
    B.box(((X_W + X_A) / 2, SK / 2 - 0.005, 0), (X_A - X_W, -SK, 2 * Z_N), c)
    B.box((X_C, SK / 2 - 0.006, 0), (X_T1 - X_T0, -SK, 2 * Z_T), c)
    B.box(((X_T1 + X_CHE) / 2, SK / 2 - 0.007, 0), (X_CHE - X_T1, -SK, 2 * Z_CH), c)
    pts = apse_pts()
    for a, b in zip(pts[:-1], pts[1:]):
        for y0, y1 in ((SK, -0.005),):
            B.quad((a[0], y0, a[1]), (b[0], y0, b[1]), (b[0], y1, b[1]), (a[0], y1, a[1]), c,
                   facing=np.array([(a[0] + b[0]) / 2 - X_AP, 0, (a[1] + b[1]) / 2]))
        B.tri((X_AP, -0.005, 0), (a[0], -0.005, a[1]), (b[0], -0.005, b[1]), c, facing=UP)


def build_forecourt():
    """parvis dallé, seuil, buissons bas de part et d'autre de l'allée (photos de façade)."""
    if LOD:
        B.box(((-19.4 + X_W) / 2, -0.09, 0), (X_W + 19.4, 0.22, 10.8), col('#bab3a3', 'ground'))
        if LOD == 1:
            ico = trimesh.creation.icosphere(subdivisions=0, radius=1.0)
            for cx, cz, rx, ry, rz in ((-17.3, 3.6, 1.0, 0.75, 1.1), (-18.4, 4.4, 0.8, 0.55, 0.8), (-16.9, 5.2, 0.7, 0.9, 0.8),
                                       (-17.5, -3.7, 1.1, 0.65, 1.2), (-18.6, -4.5, 0.7, 0.5, 0.7), (-16.8, -5.3, 0.7, 1.0, 0.8)):
                m = ico.copy()
                m.vertices = np.array(m.vertices) * np.array([rx, ry, rz]) * 0.8 + np.array([cx, ry * 0.4, cz])
                B.mesh(m, pick(['#4f6a44', '#5b7449', '#43603f'], 'misc', 0.08))
        return
    x = -19.4
    while x < X_W - 1e-3:
        z = -5.4
        while z < 5.4 - 1e-3:
            w = min(5.4 - z, 0.7 + RNG.random() * 0.6)
            dx = min(0.85, X_W - x)
            B.box((x + dx / 2, -0.09, z + w / 2), (dx - 0.015, 0.22, w - 0.015),
                  pick(['#bdb6a6', '#b2ab9b', '#c6bead'], 'ground', 0.05))
            z += w
        x += 0.85
    B.box(((-19.4 + X_W) / 2, -0.12, 0), (X_W + 19.4, 0.2, 10.8), col('#8b8475', 'ground'))
    for s, (w, h) in enumerate(((0.85, 0.08), (0.45, 0.14))):
        B.box((X_W - w / 2 + 0.02, h / 2 + 0.005 * s, 0), (w, h, 3.9 - s * 0.4), col(TRIM_D))
    ico = trimesh.creation.icosphere(subdivisions=1, radius=1.0)
    for cx, cz, rx, ry, rz in ((-17.3, 3.6, 1.0, 0.75, 1.1), (-18.4, 4.4, 0.8, 0.55, 0.8), (-16.9, 5.2, 0.7, 0.9, 0.8),
                               (-17.5, -3.7, 1.1, 0.65, 1.2), (-18.6, -4.5, 0.7, 0.5, 0.7), (-16.8, -5.3, 0.7, 1.0, 0.8)):
        for _ in range(7):
            m = ico.copy()
            v = np.array(m.vertices)
            v *= (1.0 + (RNG.random((len(v), 1)) - 0.5) * 0.45)
            v = v * np.array([rx, ry, rz]) * 0.62
            v += np.array([cx + (RNG.random() - 0.5) * rx, ry * 0.35, cz + (RNG.random() - 0.5) * rz])
            m.vertices = v
            B.mesh(m, pick(['#4f6a44', '#5b7449', '#43603f', '#678052'], 'misc', 0.12))


def build_facade():
    F = fx(X_W, -1)
    slope = (F_AP - F_SH) / Z_N
    top = lambda u: F_AP - abs(u) * slope
    R_ROSE, Y_ROSE = 1.28, 9.2
    R_P, Y_SP = 2.12, 3.95
    ops = [op_circle(0, Y_ROSE, R_ROSE, 18), op_arch(0, 0.0, 2 * R_P, Y_SP + R_P, 18)]
    wall_face(F, -Z_N, Z_N, 0.0, top, ops, seed=3, strength=1.3)
    back = fx(X_W + 0.6, 1)
    wall_face(back, -Z_N, Z_N, 10.8, top, seed=4)
    for s in (-1, 1):
        wall_face(fz(s * Z_N, s), X_W, X_W + 0.6, 0.0, F_SH, seed=5)
    reveal(F, ops[0], 0.30, col(TRIM_D), n=24)
    rose(F, 0, Y_ROSE, R_ROSE)
    build_portal(F, R_P, Y_SP)
    # bandeau d'imposte, interrompu par le portail
    string_course(F, -Z_N, Z_N, Y_SP + 0.02, [(-R_P - 0.02, R_P + 0.02)], h=0.18, d=0.14)
    # contreforts d'angle à ressauts
    for s in (-1, 1):
        buttress(F, s * (Z_N - 0.42), 0.84, [(4.9, 0.46), (8.8, 0.33), (F_SH - 0.05, 0.2)])
        buttress(fz(s * Z_N, s), X_W + 0.35, 0.68, [(4.9, 0.28), (8.8, 0.2), (F_SH - 0.35, 0.12)])
    # frise en escalier sous les rampants
    for s in (-1, 1):
        for k in range(8 if LOD < 2 else 0):
            u = s * (0.30 + k * 0.45)
            y = top(abs(u) + 0.16) - 0.50
            if abs(u) > Z_N - 0.75:
                continue
            fbox(F, u - 0.12, u + 0.12, y - 0.14, y + 0.07, 0.0, 0.12, col(TRIM_D, j=0.08))
            a, b = sorted((u + s * 0.12, u + s * 0.33))
            fbox(F, a, b, y - 0.01, y + 0.07, 0.0, 0.09, col(TRIM_D, j=0.08))
        # rampant mouluré et retour d'épaulement
        bar(F, s * (Z_N + 0.18), top(Z_N + 0.18) + 0.0, 0.0, F_AP, 0.20, -0.62, 0.22, col(TRIM_D))
        bar(F, s * (Z_N + 0.20), top(Z_N + 0.20) + 0.13, 0.0, F_AP + 0.14, 0.09, -0.66, 0.30, col('#8d8470'))
        a, b = sorted((s * (Z_N - 0.55), s * (Z_N + 0.28)))
        fbox(F, a, b, F_SH - 0.30, F_SH - 0.06, -0.64, 0.32, col(TRIM_D))
    plinth(F, -Z_N, -R_P - 0.05)
    plinth(F, R_P + 0.05, Z_N)


def build_portal(F, R, ys):
    """portail roman : quatre rouleaux en retrait, archivolte à dents, tympan sculpté, colonnettes."""
    if LOD:
        off = flat_off()
        for r0, r1, d, c in ((R, R + 0.34, off + 0.036, TRIM_D), (1.62, R, off + 0.024, PORTAL), (1.14, 1.62, off + 0.012, '#bda27c')):
            arc(F, 0, ys, r0, r1, 0.0, d, c, n=22)
            for sg in (-1, 1):
                a, b = sorted((sg * r0, sg * r1))
                fquad(F, [(a, 0.0), (b, 0.0), (b, ys), (a, ys)], col(c), d)
        fan(F, 0, ys, 1.15, col(PORTAL), off, n=24)
        fquad(F, [(-1.15, ys - 0.3), (1.15, ys - 0.3), (1.15, ys), (-1.15, ys)], col(PORTAL), off)
        fquad(F, [(-1.15, 0.0), (1.15, 0.0), (1.15, ys - 0.3), (-1.15, ys - 0.3)], col('#48332a', 'woodh', 0.03), off)
        return
    orders = [(R, 1.84, -0.06), (1.84, 1.58, -0.22), (1.58, 1.34, -0.38), (1.34, 1.14, -0.52)]
    prev = 0.0
    for r1, r0, d in orders:
        arc(F, 0, ys, r0, r1, d - 0.18, d, PORTAL, n=22, jit=0.07)
        rm = r0 + (r1 - r0) * 0.28
        arc(F, 0, ys, rm - 0.035, rm + 0.035, d, d + 0.07, PORTAL, n=22, jit=0.05)
        for s in (-1, 1):
            a, b = sorted((s * r0, s * r1))
            y = 0.0
            while y < ys - 1e-3:
                e = min(ys, y + 0.4)
                fbox(F, a, b, y, e, d - 0.2, d, weather(pick([PORTAL, '#bda27c', '#c4b08b'], j=0.05), F.P(s * r1, y, d), 6, 61, 0.8))
                y = e
        prev = d
    # archivolte extérieure à dents-de-scie
    arc(F, 0, ys, R, R + 0.20, -0.05, 0.13, TRIM_D, n=26)
    arc(F, 0, ys, R + 0.30, R + 0.37, -0.02, 0.09, TRIM_D, n=26)
    for i in range(30):
        t = math.pi * (i + 0.5) / 30
        rm = R + 0.10
        c = col(PORTAL, j=0.08)
        apex = F.P(rm * math.cos(t), ys + rm * math.sin(t), 0.22)
        q = [F.P((rm + dr) * math.cos(t + dt), ys + (rm + dr) * math.sin(t + dt), 0.13)
             for dr, dt in ((-0.09, 0), (0, 0.045), (0.09, 0), (0, -0.045))]
        for k in range(4):
            B.tri(q[k], q[(k + 1) % 4], apex, c * (0.8 + 0.12 * k), facing=F.n)
    # colonnettes et chapiteaux
    for s in (-1, 1):
        for u, d in ((1.84, -0.06), (1.58, -0.22), (1.34, -0.38)):
            colonnette(F, s * (u - 0.02), d + 0.10, 0.12, ys, 0.095)
        for k in range(14):                                   # feuillage sculpté des chapiteaux
            u = s * (1.2 + RNG.random() * 0.85)
            d = -0.52 + 0.16 * min(3, int((abs(u) - 1.14) / 0.24)) + 0.13
            fbox(F, u - 0.045, u + 0.045, ys - 0.30 + RNG.random() * 0.12, ys - 0.12, d - 0.05, d + 0.05, col('#b89a70', j=0.12))
        a, b = sorted((s * 1.02, s * (R + 0.05)))
        fbox(F, a, b, ys - 0.02, ys + 0.12, -0.56, 0.12, col(TRIM_D))
    # tympan, linteau, vantaux
    fan(F, 0, ys, 1.15, col(PORTAL, j=0.02), -0.60, n=24)
    for i in range(90):
        t = RNG.random() * math.pi
        r = math.sqrt(RNG.random()) * 0.98
        u, y = r * math.cos(t), ys + 0.06 + r * math.sin(t)
        a = t * 2 + RNG.random()
        bar(F, u, y, u + 0.15 * math.cos(a), y + 0.11 * math.sin(a), 0.05, -0.60, -0.56 + RNG.random() * 0.02,
            col('#d2b68c', j=0.1))
    arc(F, 0, ys, 0.30, 0.36, -0.60, -0.53, PORTAL, a0=0, a1=2 * math.pi, n=14)
    fbox(F, -1.16, 1.16, ys - 0.30, ys + 0.02, -0.66, -0.50, col(PORTAL))
    yd = ys - 0.30
    fbox(F, -1.15, 1.15, 0.0, yd, -0.86, -0.78, col('#17130f', 'misc'))
    for s in (-1, 1):
        a, b = sorted((s * 0.012, s * 0.96))
        fbox(F, a, b, 0.0, yd, -0.76, -0.68, col('#4c3526', 'woodh', 0.03))
        for y0, y1 in ((0.22, 1.18), (1.34, 2.35), (2.50, 3.42)):
            a, b = sorted((s * 0.14, s * 0.82))
            fbox(F, a, b, y0, y1, -0.68, -0.645, col('#5b4030', 'woodh', 0.05))
            fbox(F, a + 0.09, b - 0.09, y0 + 0.09, y1 - 0.09, -0.645, -0.63, col('#432e20', 'woodh', 0.05))
        fbox(F, s * 0.10 - 0.025, s * 0.10 + 0.025, 1.22, 1.30, -0.64, -0.60, col('#2a2a28', 'metal', 0))
        a, b = sorted((s * 0.96, s * 1.16))
        fbox(F, a, b, 0.0, yd, -0.80, -0.56, col(TRIM_D))


def build_tower():
    y_base, S1, S2, S3 = 10.8, 14.55, 17.95, 20.75
    faces = [Face((TCX - TW, 0, 0), (0, 0, 1), (-1, 0, 0)), Face((TCX + TW, 0, 0), (0, 0, 1), (1, 0, 0)),
             Face((TCX, 0, TW), (1, 0, 0), (0, 0, 1)), Face((TCX, 0, -TW), (1, 0, 0), (0, 0, -1))]
    for i, F in enumerate(faces):
        front = (i == 0)
        if front:
            o1 = op_rect(0, 14.74, 1.05, 1.18)
        else:
            o1 = op_arch(0, 14.82, 1.22, 2.62)
        o2 = [op_arch(s * 0.72, 18.22, 0.86, 2.02) for s in (-1, 1)]
        pal = TOWER if i != 2 else ['#c9bea4', '#bdb29a', '#d0c4a8', '#b0a58d']
        wall_face(F, -TW, TW, y_base, S3, [o1] + o2, pal=pal, seed=40 + i, strength=1.15 if front else 0.85)
        reveal(F, o1, 0.26, col(TRIM_D))
        louvers(F, o1, 0.26)
        if front:
            for s in (-1, 1):
                fbox(F, s * 0.62 - 0.09, s * 0.62 + 0.09, 14.65, 16.0, 0.0, 0.06, col(TRIM_D))
            clock(F, 0.0, 16.75, 0.60)
            arc(F, 0, 16.75, 0.82, 1.00, 0.0, 0.09, TRIM, n=18)
            arc(F, -1.4, 15.55, 0.10, 0.22, 0.0, 0.07, TRIM_D, a0=0, a1=2 * math.pi, n=12)   # médaillon
        else:
            arc(F, 0, 16.83, 0.61, 0.76, 0.0, 0.05, TRIM)
            arc(F, 0, 16.83, 0.88, 1.01, 0.0, 0.12, TRIM)
            for s in (-1, 1):
                fbox(F, s * 0.86 - 0.12, s * 0.86 + 0.12, 14.65, 16.83, 0.0, 0.07, col(TRIM, j=0.06))
            fbox(F, -0.61, 0.61, 16.45, 16.52, -0.22, -0.12, col(TRIM_D))
        for k, o in enumerate(o2):
            u = -0.72 if k == 0 else 0.72
            yc = 18.22 + 2.02 - 0.43
            reveal(F, o, 0.24, col(TRIM_D))
            louvers(F, o, 0.24)
            arc(F, u, yc, 0.43, 0.55, 0.0, 0.05, TRIM)
            arc(F, u, yc, 0.62, 0.71, 0.0, 0.11, TRIM)
        for u in (-1.32, 0.0, 1.32):
            colonnette(F, u, 0.07, 18.12, 19.83, 0.075, TRIM)
        string_course(F, -TW, TW, 19.76, [(-1.44, -0.0), (0.0, 1.44)], h=0.11, d=0.1)
        bands = ((S1, 0.20, 0.16), (S2, 0.20, 0.18), (S3 - 0.12, 0.14, 0.13), (S3 + 0.07, 0.20, 0.28))
        for y, h, d in (bands if LOD < 2 else bands[1::2]):
            fbox(F, -TW - d, TW + d, y - h / 2, y + h / 2, -0.05, d, col(TRIM_D))
        fbox(F, -TW - 0.17, TW + 0.17, S2 + 0.10, S2 + 0.15, -0.05, 0.22, col('#8a816d'))
        for s in ((-1, 1) if LOD < 2 else ()):                 # chaînes d'angle
            a, b = sorted((s * (TW - 0.34), s * (TW + 0.065)))
            for ya, yb in ((S1 + 0.1, S2 - 0.1), (S2 + 0.15, S3 - 0.19)):
                y = ya
                while y < yb - 1e-3:
                    e = yb if LOD else min(yb, (math.floor(y / 0.4 + 1e-3) + 1) * 0.4)
                    fbox(F, a, b, y, e, -0.02, 0.065, weather(pick(pal, j=0.06), F.P(a, y, 0), S3, 47, 0.7))
                    y = e
        dormer(F, S3 + 0.17)
    B.box((TCX, S3 + 0.13, 0), (2 * TW + 0.1, 0.08, 2 * TW + 0.1), col('#8d8470'))
    spire(S3 + 0.17)


def clock(F, uc, yc, r):
    if LOD:
        off = flat_off()
        fan(F, uc, yc, r, col('#f3f0e6', 'misc', 0), off + 0.02, 0, 2 * math.pi, 28)
        if LOD == 1:
            arc(F, uc, yc, r, r + 0.12, 0.0, off + 0.04, TRIM_D, a0=0, a1=2 * math.pi, n=30)
            for hour, length, w in ((10.15, 0.50, 0.07), (1.8, 0.80, 0.05)):
                t = math.pi / 2 - 2 * math.pi * hour / 12
                strip(F, uc, yc, uc + length * r * math.cos(t), yc + length * r * math.sin(t), w, off + 0.05,
                      col('#161616', 'misc', 0))
        return
    full = dict(a0=0.0, a1=2 * math.pi, n=28)
    fan(F, uc, yc, r, col('#f3f0e6', 'misc', 0), 0.11, 0, 2 * math.pi, 28)
    arc(F, uc, yc, r, r + 0.09, 0.0, 0.14, TRIM_D, **full)
    arc(F, uc, yc, r - 0.025, r, 0.10, 0.125, '#3a3a38', **full)
    ink = col('#161616', 'misc', 0)
    for h in range(12):
        t = math.pi / 2 - 2 * math.pi * h / 12
        bar(F, uc + 0.70 * r * math.cos(t), yc + 0.70 * r * math.sin(t),
            uc + 0.90 * r * math.cos(t), yc + 0.90 * r * math.sin(t), 0.045 if h % 3 else 0.065, 0.11, 0.125, ink)
    for hour, length, w, d in ((10.15, 0.50, 0.055, 0.135), (1.8, 0.80, 0.034, 0.15)):
        t = math.pi / 2 - 2 * math.pi * hour / 12
        bar(F, uc - 0.10 * r * math.cos(t), yc - 0.10 * r * math.sin(t),
            uc + length * r * math.cos(t), yc + length * r * math.sin(t), w, 0.115, d, ink)
    fan(F, uc, yc, 0.05, ink, 0.155, 0, 2 * math.pi, 10)


def dormer(F, y0):
    """lucarne de la flèche : édicule ouvert sur colonnettes, pignon aigu percé d'un trèfle, fleuron."""
    hw, ys, ya, front = 0.99, y0 + 1.60, y0 + 4.05, -0.06
    G = Face(F.o + F.n * front, F.du, F.n)
    top = lambda u: ya - abs(u) / hw * (ya - ys - 0.12)
    op = op_arch(0, y0, 1.0, 2.05)
    pal = ['#aaa18b', '#9a927e', '#b5ab94', '#8f8774']
    wall_face(G, -hw, hw, y0, top, [op], pal=pal, seed=71, strength=1.0)
    reveal(G, op, 0.55, col(TRIM_D))
    if LOD:
        panel(G, 0, y0, 1.0, 2.05, col('#2b2823', 'misc'), flat_off())
    fquad(G, [(-0.5, y0), (0.5, y0), (0.5, y0 + 2.1), (-0.5, y0 + 2.1)], col('#2b2823', 'misc'), -0.55)
    arc(G, 0, y0 + 1.55, 0.50, 0.66, 0.0, 0.09, TRIM_D, n=12)
    for du, dy in (() if LOD else ((0, 0.16), (-0.14, -0.05), (0.14, -0.05))):   # trèfle
        fan(G, du, y0 + 2.80 + dy, 0.12, col('#24211c', 'misc'), 0.012, 0, 2 * math.pi, 10)
    for u in (-0.85, -0.61, 0.61, 0.85):
        colonnette(G, u, 0.12, y0, y0 + 1.58, 0.085, '#b1a78f')
    fbox(G, -hw - 0.04, -0.5, y0 + 1.56, y0 + 1.72, -0.1, 0.24, col(TRIM_D))
    fbox(G, 0.5, hw + 0.04, y0 + 1.56, y0 + 1.72, -0.1, 0.24, col(TRIM_D))
    for s in (-1, 1):
        # joue latérale et versant remontant vers la flèche
        B.quad(G.P(s * hw, y0, 0), G.P(s * hw, ys + 0.12, 0), G.P(s * hw, ys + 0.12, -1.1), G.P(s * hw, y0, -1.1),
               pick(pal), facing=G.du * s)
        nv = 1 if LOD else 5
        for k in range(nv):
            t0, t1 = k / nv, (k + 1) / nv
            e0, e1 = G.P(s * hw * (1 - t0), top(hw * (1 - t0)), 0.0), G.P(s * hw * (1 - t1), top(hw * (1 - t1)), 0.0)
            B.quad(e0, e1, e1 - G.n * 1.5, e0 - G.n * 1.5, pick(SPIRE, j=0.07), facing=G.du * s + UP)
        bar(G, s * (hw + 0.06), ys + 0.06, 0.0, ya + 0.04, 0.12, -0.14, 0.10, col('#8d8571'))
    if LOD == 2:
        return
    p = G.P(0, 0, -0.03)
    cyl(p, 0.09, ya - 0.02, ya + 0.30, col('#766f60'), seg=6, r1=0.05)
    cyl(p, 0.05, ya + 0.24, ya + 0.38, col('#6c6557'), seg=6, r1=0.17)
    cyl(p, 0.17, ya + 0.38, ya + 0.52, col('#6c6557'), seg=6, r1=0.02)


def spire(y0):
    tip, R0 = 30.35, 1.94
    rot = math.pi / 8
    n = (22, 3, 1)[LOD]
    for k in range(n):
        ya, yb = y0 + (tip - y0) * k / n, y0 + (tip - y0) * (k + 1) / n
        ra, rb = R0 + (0.11 - R0) * k / n, R0 + (0.11 - R0) * (k + 1) / n
        for i in range(8):
            t0, t1 = rot + math.pi / 4 * i, rot + math.pi / 4 * (i + 1)
            for h0, h1 in (((0.0, 1.0),) if LOD else ((0.0, 0.5), (0.5, 1.0))):
                q = []
                for y, r, h in ((ya, ra, h0), (ya, ra, h1), (yb, rb, h1), (yb, rb, h0)):
                    a = np.array([TCX + r * math.cos(t0), y, r * math.sin(t0)])
                    b = np.array([TCX + r * math.cos(t1), y, r * math.sin(t1)])
                    q.append(a + (b - a) * h)
                tm = (t0 + t1) / 2
                c = weather(pick(SPIRE, j=0.08), q[0], 60, 83, 0.9)
                B.quad(*q, c, facing=np.array([math.cos(tm), 0.25, math.sin(tm)]))
        for i in range(8 if LOD < 2 else 0):                  # arêtes
            t = rot + math.pi / 4 * i
            a = np.array([TCX + ra * math.cos(t), ya, ra * math.sin(t)])
            b = np.array([TCX + rb * math.cos(t), yb, rb * math.sin(t)])
            ay = (b - a) / np.linalg.norm(b - a)
            ax = np.cross(ay, [math.cos(t), 0, math.sin(t)])
            ax /= np.linalg.norm(ax)
            B.obox((a + b) / 2, ax, ay, np.cross(ax, ay), 0.045, np.linalg.norm(b - a) / 2, 0.045, pick(SPIRE, j=0.05))
    p = (TCX, 0, 0)
    cyl(p, 0.12, tip - 0.05, tip + 0.22, col('#7a7363'), r1=0.2)
    cyl(p, 0.2, tip + 0.22, tip + 0.36, col('#7a7363'), r1=0.07)
    iron = col('#2c2e30', 'metal', 0)
    cyl(p, 0.035, tip + 0.3, tip + 2.15, iron, seg=6, r1=0.022)
    F = fx(TCX, -1)
    bar(F, -0.38, tip + 1.30, 0.38, tip + 1.30, 0.05, -0.02, 0.02, iron)
    for s in (() if LOD else (-1, 1)):                         # volutes
        for r, y in ((0.26, tip + 0.72), (0.17, tip + 1.02)):
            arc(F, s * r, y, r - 0.018, r + 0.018, -0.012, 0.012, '#2c2e30', a0=math.pi * 0.15, a1=math.pi * 0.95 if s > 0 else math.pi * 0.85, n=8)
    if LOD == 2:
        return
    gilt = col('#8a7b4a', 'metal', 0)                          # coq
    yc = tip + 2.2
    for (a, ya_), (b, yb_), w in (((-0.14, 0.0), (0.14, 0.02), 0.13), ((0.10, 0.04), (0.20, 0.18), 0.07),
                                  ((-0.12, 0.02), (-0.30, 0.17), 0.06), ((-0.11, 0.0), (-0.31, 0.07), 0.05),
                                  ((0.19, 0.17), (0.27, 0.15), 0.035)):
        bar(F, a, yc + ya_, b, yc + yb_, w, -0.02, 0.02, gilt)


def build_side(s):
    """un côté (s = +1 : sud, côté route ; s = -1 : nord) : nef haute, bas-côté, transept, chapelle, toits."""
    south = s > 0
    pal = RENDER_S if south else RENDER_N
    st = 0.65 if south else 0.95
    seed = 100 if south else 200

    # ---- nef haute (claire-voie)
    F = fz(s * Z_N, s)
    ops = [op_arch(x, 8.45, 0.92, 1.85) for x in WIN_X]
    wall_face(F, X_W + 0.6, X_T0, 7.6, EAVE, ops, pal=pal, ashlar=False, seed=seed + 1, strength=st)
    for x in WIN_X:
        window(F, x, 8.45, 0.92, 1.85, depth=0.26, lattice=0.34)
    yc = 8.45 + 1.85 - 0.46
    string_course(F, X_W + 0.6, X_T0, yc - 0.02, [(x - 0.87, x + 0.87) for x in WIN_X], h=0.09, d=0.085)
    string_course(F, X_W + 0.6, X_T0, 8.24, h=0.13, d=0.13)
    for x in BAYS[1:-1]:                                       # lésènes entre travées
        u = x
        y = 8.3
        while y < EAVE - 0.36:
            e = EAVE - 0.36 if LOD else min(EAVE - 0.36, y + 0.4)
            fbox(F, u - 0.19, u + 0.19, y, e, 0.0, 0.065, weather(pick(pal if south else ASHLAR, 'stone', 0.05), F.P(u, y, 0), EAVE, seed + 2, st))
            y = e
    genoise(F, X_W + 0.6, X_T0, EAVE + 0.02)

    # ---- bas-côté : flanc
    A = fz(s * Z_A, s)
    ops = [op_arch(x, 2.95, 1.08, 2.4) for x in WIN_X]
    patch = None if south else (WIN_X[-1] + 0.9, 2.9, 1.15, 1.5)
    wall_face(A, X_A, X_T0, 0.0, A_EAVE, ops, pal=pal, ashlar=False, seed=seed + 3, strength=st, patch=patch)
    for x in WIN_X:
        window(A, x, 2.95, 1.08, 2.4, depth=0.30)
    string_course(A, X_A, X_T0, 2.95 + 2.4 - 0.54 - 0.02, [(x - 0.95, x + 0.95) for x in WIN_X], h=0.1, d=0.09)
    plinth(A, X_A, X_T0)
    for x in BAYS[1:-1]:
        buttress(A, x, 0.66, [(5.55, 0.62)])
    buttress(A, X_A + 0.33, 0.66, [(5.55, 0.55)])
    genoise(A, X_A, X_T0, A_EAVE + 0.02)

    # ---- bas-côté : façade ouest en demi-pignon
    W = fx(X_A, -1)
    ua, ub = sorted((s * Z_N, s * Z_A))
    htop = lambda u: A_UP + 0.05 - (abs(u) - Z_N) / (Z_A - Z_N) * (A_UP - A_EAVE)
    uc = s * 5.72
    wall_face(W, ua, ub, 0.0, htop, [op_arch(uc, 2.95, 0.98, 2.25)], seed=seed + 4, strength=1.1,
              pal=ASHLAR if not south else ['#b0a38a', '#a2967e', '#bdae92', '#978c74'])
    window(W, uc, 2.95, 0.98, 2.25, depth=0.30)
    string_course(W, ua, ub, 2.95 + 2.25 - 0.49 - 0.02, [(uc - 0.9, uc + 0.9)], h=0.1, d=0.09)
    plinth(W, ua, ub)
    buttress(W, s * (Z_A - 0.35), 0.7, [(5.55, 0.5)])
    bar(W, s * Z_N, A_UP + 0.06, s * (Z_A + 0.25), htop(s * (Z_A + 0.25)) + 0.01, 0.14, -0.2, 0.16, col(TRIM_D))
    genoise(W, s * Z_N, s * Z_A, A_UP + 0.02, A_EAVE + 0.02)

    # ---- toits
    xa, xb = X_A - 0.14, X_T0 + 0.05
    tile_roof((xa, A_EAVE + 0.03, s * (Z_A + 0.34)), (xb, A_EAVE + 0.03, s * (Z_A + 0.34)),
              (xa, A_UP + 0.14, s * (Z_N + 0.0)), (xb, A_UP + 0.14, s * (Z_N + 0.0)), rows=6)
    ridge_cap((xa, A_UP + 0.12, s * (Z_N + 0.05)), (xb, A_UP + 0.12, s * (Z_N + 0.05)), w=0.2, h=0.1)
    bar(fx(xa, -1), s * Z_N, A_UP + 0.2, s * (Z_A + 0.36), A_EAVE + 0.09, 0.09, -0.16, 0.02, col(GENOISE[1], 'roof'))
    tile_roof((X_W + 0.6, EAVE + 0.03, s * (Z_N + 0.36)), (X_C + 0.2, EAVE + 0.03, s * (Z_N + 0.36)),
              (X_W + 0.6, RIDGE, 0), (X_C + 0.2, RIDGE, 0), rows=9)

    # ---- transept : pignon d'extrémité
    G = fz(s * Z_T, s)
    top = lambda u: T_APEX - abs(u - X_C) / ((X_T1 - X_T0) / 2) * (T_APEX - EAVE)
    R, YR = 1.45, 8.15
    ops = [op_circle(X_C, YR, R, 18)]
    wall_face(G, X_T0, X_T1, 0.0, top, ops, pal=pal, ashlar=False, seed=seed + 5, strength=st * 1.05)
    reveal(G, ops[0], 0.30, col(TRIM_D), n=24)
    rose(G, X_C, YR, R)
    plinth(G, X_T0, X_T1)
    for u in (X_T0 + 0.47, X_T1 - 0.47):
        buttress(G, u, 0.94, [(4.7, 0.72), (8.6, 0.52), (10.75, 0.32)])
    for sg, u1 in ((-1, X_T0 - 0.2), (1, X_T1 + 0.2)):
        genoise(G, u1, X_C, top(u1) + 0.02, T_APEX + 0.02)
        bar(G, u1, top(u1) + 0.10, X_C, T_APEX + 0.10, 0.13, -0.35, 0.30, col(GENOISE[1], 'roof'))
    if south:
        niche(G, X_C, 1.55)

    # ---- transept : retours est et ouest
    for sx, x in ((-1, X_T0), (1, X_T1)):
        R_ = fx(x, sx)
        east = sx > 0                       # à l'est la baie est basse (au-dessus de la chapelle)
        zin = AP_A if east else Z_N
        ua, ub = sorted((s * zin, s * Z_T))
        uc, y0, w, h = (s * 5.87, 7.4, 0.85, 1.75) if east else (s * 6.05, 8.35, 1.0, 1.95)
        wall_face(R_, ua, ub, 0.0, EAVE, [op_arch(uc, y0, w, h)], pal=pal, ashlar=False, seed=seed + 6 + sx, strength=st * 1.15)
        window(R_, uc, y0, w, h, depth=0.28, lattice=0.34)
        string_course(R_, ua, ub, y0 + h - w / 2 - 0.02, [(uc - w / 2 - 0.42, uc + w / 2 + 0.42)], h=0.09, d=0.085)
        string_course(R_, ua, ub, y0 - 0.2, h=0.13, d=0.12)
        if east:
            string_course(R_, ua, ub, 10.16, h=0.08, d=0.06)
        buttress(R_, s * (Z_T - 0.36), 0.72, [(4.7, 0.42), (8.6, 0.28), (10.6, 0.16)])
        genoise(R_, ua, ub, EAVE + 0.02)
        ex = x + sx * 0.36
        tile_roof((ex, EAVE + 0.04, 0), (ex, EAVE + 0.04, s * (Z_T + 0.22)),
                  (X_C, RIDGE + 0.04, 0), (X_C, RIDGE + 0.04, s * (Z_T + 0.22)), rows=8)
    ridge_cap((X_C, RIDGE + 0.04, 0), (X_C, RIDGE + 0.04, s * (Z_T + 0.22)))

    # ---- chœur et chapelle en appentis
    vx = X_AP + AP_W                         # départ du premier pan coupé
    Q = fz(s * AP_A, s)
    wall_face(Q, X_T1, vx, 6.0, C_EAVE, pal=pal, ashlar=False, seed=seed + 9, strength=st)
    genoise(Q, X_T1, vx, C_EAVE + 0.02, pal=APSE_TILE)
    H = fz(s * Z_CH, s)
    uw = 10.6
    wall_face(H, X_T1, X_CHE, 0.0, CH_EAVE, [op_arch(uw, 2.62, 0.76, 1.53)], pal=pal, ashlar=False, seed=seed + 10,
              strength=st * 1.1)
    window(H, uw, 2.62, 0.76, 1.53, depth=0.28)
    string_course(H, X_T1, X_CHE, 3.77, [(uw - 0.82, uw + 0.82)], h=0.09, d=0.085)
    plinth(H, X_T1, X_CHE, h=0.45)
    buttress(H, X_CHE - 0.3, 0.6, [(4.35, 0.34)])
    genoise(H, X_T1, X_CHE, CH_EAVE + 0.02, pal=CORNICE, cls='stone')

    E = fx(X_CHE, 1)
    zi = AP_A - 0.2
    ua, ub = sorted((s * zi, s * Z_CH))
    rake = lambda u: CH_UP - (abs(u) - AP_A) / (Z_CH - AP_A) * (CH_UP - CH_EAVE)
    uc = s * 5.55
    ops = [op_arch(uc, 2.62, 0.76, 1.53)]
    if not south:
        ops.append(op_rect(uc, 0.7, 0.52, 1.56))
    wall_face(E, ua, ub, 0.0, rake, ops, pal=pal if south else APSE_GREY, ashlar=False, seed=seed + 11,
              strength=st * 1.2)
    window(E, uc, 2.62, 0.76, 1.53, depth=0.26)
    string_course(E, ua, ub, 3.77, [(uc - 0.82, uc + 0.82)], h=0.09, d=0.085)
    plinth(E, ua, ub, h=0.45)
    buttress(E, s * (Z_CH - 0.28), 0.54, [(4.35, 0.16)])
    genoise(E, s * AP_A, s * Z_CH, CH_UP + 0.03, CH_EAVE + 0.03, pal=CORNICE, cls='stone')
    bar(E, s * AP_A, CH_UP + 0.1, s * (Z_CH + 0.28), rake(s * (Z_CH + 0.28)) + 0.1, 0.1, -0.2, 0.2, col(TRIM_D))
    if not south:                            # baie grillée, porte basse et marche
        reveal(E, ops[1], 0.22, col(TRIM_D), n=4)
        fquad(E, [(uc - 0.26, 0.7), (uc + 0.26, 0.7), (uc + 0.26, 2.26), (uc - 0.26, 2.26)], col('#57544b', 'misc'),
              flat_off() if LOD else -0.22)
        for k in (() if LOD else (-1, 1)):
            fbox(E, uc + k * 0.33 - 0.07, uc + k * 0.33 + 0.07, 0.62, 2.28, 0.0, 0.04, col(TRIM, j=0.06))
        fbox(E, uc - 0.42, uc + 0.42, 2.26, 2.44, 0.0, 0.05, col(TRIM))
        for k, (w, d) in enumerate(((0.55, 0.42), (0.42, 0.24))):
            fbox(E, uc - w, uc + w, 0.23 * k, 0.23 * k + 0.24, 0.0, d, col(TRIM_D, j=0.06))
        grid = col('#c7c4ba', 'metal', 0)
        for k in range(0 if LOD else 5):
            u = uc - 0.34 + 0.17 * k
            fbox(E, u - 0.016, u + 0.016, 2.63, 3.34, -0.07, -0.04, grid)
        for k in range(0 if LOD else 5):
            y = 2.64 + 0.172 * k
            fbox(E, uc - 0.37, uc + 0.37, y - 0.016, y + 0.016, -0.075, -0.045, grid)
    tile_roof((X_T1, CH_EAVE + 0.04, s * (Z_CH + 0.32)), (X_CHE + 0.22, CH_EAVE + 0.04, s * (Z_CH + 0.32)),
              (X_T1, CH_UP + 0.14, s * AP_A), (X_CHE + 0.22, CH_UP + 0.14, s * AP_A), rows=6)
    e = AP_A + 0.34
    tile_roof((X_C, C_EAVE + 0.02, s * e), (X_AP + e * math.tan(math.pi / 8), C_EAVE + 0.02, s * e),
              (X_C, C_RIDGE, 0), (X_AP, C_RIDGE, 0), rows=8)

    # ---- descentes et gouttières
    zinc = col('#7d8184', 'metal', 0)
    pipe(X_A - 0.02, s * (Z_N + 0.16), A_UP + 0.1, EAVE - 0.15)
    pipe(X_W + 0.9, s * (Z_N + 0.12), A_UP, EAVE - 0.2)
    pipe(X_A + 0.85, s * (Z_A + 0.14), 0.1, A_EAVE - 0.3)
    pipe(X_T0 - 0.16, s * (Z_A + 0.16), 0.1, A_EAVE - 0.3)
    pipe(X_T0 + 1.08, s * (Z_T + 0.1), 0.1, EAVE - 0.4)
    for x0, x1, y, z in ((X_A - 0.14, X_T0, A_EAVE - 0.03, Z_A + 0.4), (X_W + 0.6, X_T0 - 0.35, EAVE - 0.03, Z_N + 0.42),
                         (X_T1, X_CHE + 0.22, CH_EAVE - 0.03, Z_CH + 0.38))[:0 if LOD == 2 else 3]:
        B.box(((x0 + x1) / 2, y, s * z), (x1 - x0, 0.09, 0.12), zinc)


def niche(F, uc, y0):
    """niche à statue du pignon sud : cul-de-lampe, colonnettes, gâble, Vierge en pierre claire."""
    if LOD:
        off = flat_off()
        panel(F, uc, y0 + 0.56, 0.9, 2.0, col('#6f6656'), off)
        cyl(F.P(uc, 0, off + 0.16), 0.24, y0 + 0.56, y0 + 1.95, col('#d9d4c6', 'misc', 0.02), seg=5, r1=0.09)
        if LOD == 1:
            for sg in (-1, 1):
                bar(F, uc + sg * 0.72, y0 + 2.18, uc, y0 + 3.11, 0.12, 0.0, 0.30, col(TRIM_D))
        return
    for k, (w, h) in enumerate(((0.18, 0.16), (0.32, 0.14), (0.50, 0.14), (0.66, 0.12))):
        y = y0 + sum(a for _, a in ((0.18, 0.16), (0.32, 0.14), (0.50, 0.14), (0.66, 0.12))[:k])
        fbox(F, uc - w, uc + w, y, y + h, 0.0, 0.10 + w * 0.45, col(TRIM))
    yb = y0 + 0.56
    fbox(F, uc - 0.42, uc + 0.42, yb, yb + 1.55, 0.012, 0.03, col('#6f6656'))
    fan(F, uc, yb + 1.55, 0.42, col('#6f6656'), 0.03, n=12)
    arc(F, uc, yb + 1.55, 0.42, 0.56, 0.0, 0.32, TRIM, n=12)
    for s in (-1, 1):
        colonnette(F, uc + s * 0.52, 0.22, yb, yb + 1.57, 0.07, TRIM)
        bar(F, uc + s * 0.72, yb + 1.62, uc, yb + 2.55, 0.12, 0.0, 0.30, col(TRIM))
    c = col('#d9d4c6', 'misc', 0.02)
    p = F.P(uc, 0, 0.22)
    cyl(p, 0.27, yb, yb + 0.62, c, seg=10, r1=0.17)                       # robe
    cyl(p, 0.17, yb + 0.62, yb + 0.88, c * 0.95, seg=10, r1=0.14)         # taille
    cyl(p, 0.14, yb + 0.88, yb + 1.14, c, seg=10, r1=0.21)                # buste
    cyl(p, 0.21, yb + 1.14, yb + 1.24, c * 0.97, seg=10, r1=0.08)         # épaules
    for s_ in (-1, 1):                                                     # bras ramenés vers les mains jointes
        bar(F, uc + s_ * 0.19, yb + 1.13, uc + s_ * 0.03, yb + 0.90, 0.09, 0.24, 0.37, c * 0.9)
    fbox(F, uc - 0.045, uc + 0.045, yb + 0.88, yb + 1.04, 0.34, 0.42, c * 1.05)
    cyl(p, 0.07, yb + 1.24, yb + 1.30, c * 0.9, seg=8)
    head = trimesh.creation.icosphere(subdivisions=1, radius=0.12)
    head.apply_translation(F.P(uc, yb + 1.40, 0.23))
    B.mesh(head, c)
    cyl(F.P(uc, 0, 0.17), 0.19, yb + 1.12, yb + 1.50, c * 0.82, seg=10, r1=0.10)   # voile


def apse_pts(a=AP_A):
    """sommets du chevet (du nord au sud) : départ, deux angles du pan central, départ."""
    w = a * math.tan(math.pi / 8)
    return [(X_AP + w, -a), (X_AP + a, -w), (X_AP + a, w), (X_AP + w, a)]


def flakes(F):
    """enduit tombé sur le pan central : éclats clairs de contour irrégulier, moellons apparents."""
    if LOD:
        return
    for uc, yc, ru, ry in ((-0.25, 3.05, 0.62, 0.30), (0.30, 2.80, 0.30, 0.17), (0.62, 5.15, 0.20, 0.26),
                           (-0.85, 1.35, 0.24, 0.15), (0.75, 1.0, 0.16, 0.12)):
        n = 13
        pts = [(uc + ru * math.cos(2 * math.pi * k / n) * (0.55 + 0.6 * RNG.random()),
                yc + ry * math.sin(2 * math.pi * k / n) * (0.55 + 0.6 * RNG.random())) for k in range(n)]
        for k in range(n):
            B.tri(*[F.P(u, y, 0.006) for u, y in ((uc, yc), pts[k], pts[(k + 1) % n])],
                  pick(['#ded7c4', '#d6cdb8', '#e2dccb'], 'plaster', 0.08), facing=F.n)


def build_apse():
    """trois pans d'octogone : bas enduit, bandeau d'appui, étage des baies, corniche et toit à pans."""
    pts, eaves = apse_pts(), apse_pts(AP_A + 0.36)
    ctr = np.array([X_AP, 0.0, 0.0])
    sill, y_w, h_w, w_w = 7.28, 7.38, 1.85, 0.78
    spring = y_w + h_w - w_w / 2
    for i, (a, b) in enumerate(zip(pts[:-1], pts[1:])):          # 0 = nord, 1 = centre, 2 = sud
        a3, b3 = np.array([a[0], 0, a[1]]), np.array([b[0], 0, b[1]])
        mid = (a3 + b3) / 2
        du = b3 - a3
        L = np.linalg.norm(du)
        n = np.array([du[2], 0, -du[0]])
        if np.dot(n, mid - ctr) < 0:
            n = -n
        F = Face(mid, du, n)
        low = (APSE_GREY, APSE_GREY, RENDER_S)[i]
        up = (APSE_GREY, APSE_UP, RENDER_S)[i]
        wall_face(F, -L / 2, L / 2, 0.0, sill, pal=low, ashlar=False, seed=300 + i, strength=(1.0, 1.35, 0.45)[i])
        if i == 1:
            flakes(F)
        wall_face(F, -L / 2, L / 2, sill, C_EAVE, [op_arch(0, y_w, w_w, h_w)], pal=up, ashlar=i == 1, seed=310 + i,
                  strength=(0.9, 0.5, 0.45)[i])
        window(F, 0, y_w, w_w, h_w, depth=0.28)
        string_course(F, -L / 2, L / 2, sill, h=0.14, d=0.12)
        string_course(F, -L / 2, L / 2, spring, [(-w_w / 2 - 0.43, w_w / 2 + 0.43)], h=0.07, d=0.05)
        string_course(F, -L / 2, L / 2, 10.27, h=0.09, d=0.07)
        plinth(F, -L / 2, L / 2, h=0.4)
        genoise(F, -L / 2, L / 2, C_EAVE + 0.02, pal=APSE_TILE)
    # contreforts plats à cheval sur les quatre angles
    normals = [(0.0, -1.0)] + [(math.cos(t), math.sin(t)) for t in (-math.pi / 4, 0.0, math.pi / 4)] + [(0.0, 1.0)]
    for i, (px, pz) in enumerate(pts):
        n = np.array([normals[i][0] + normals[i + 1][0], 0.0, normals[i][1] + normals[i + 1][1]])
        n /= np.linalg.norm(n)
        F = Face((px, 0, pz), (-n[2], 0, n[0]), n)
        buttress(F, 0.0, 0.64, [(3.9, 0.36), (7.38, 0.28), (8.9, 0.2), (10.5, 0.08)], pal=APSE_STONE, back=-0.16)
        fbox(F, -0.38, 0.38, 0.0, 0.45, -0.18, 0.44, pick(PLINTH))
    # descentes d'eaux pluviales
    for i, t in ((2, 0.68), (0, 0.3)):
        a, b = np.array(pts[i]), np.array(pts[i + 1])
        p = a + (b - a) * t
        d = (a + b) / 2 - np.array([X_AP, 0.0])
        p = p + d / np.linalg.norm(d) * 0.17
        pipe(p[0], p[1], 0.1, C_EAVE - 0.3, r=0.045, c='#9a9890')
    apex = (X_AP, C_RIDGE, 0)
    for e0, e1 in zip(eaves[:-1], eaves[1:]):
        tile_roof((e0[0], C_EAVE + 0.02, e0[1]), (e1[0], C_EAVE + 0.02, e1[1]), apex, apex, rows=7)
    for ex, ez in eaves:
        ridge_cap((ex, C_EAVE + 0.02, ez), apex, w=0.24, h=0.1)


def build_ridges():
    ridge_cap((X_W + 0.6, RIDGE, 0), (X_C, RIDGE, 0))
    ridge_cap((X_C, C_RIDGE, 0), (X_AP, C_RIDGE, 0))


for LOD in (0, 1, 2):                  # le niveau 0 d'abord : sa suite de tirages reste inchangée
    B = Builder('stone')
    build_foundations()
    build_forecourt()
    build_facade()
    build_tower()
    for side in (1, -1):
        build_side(side)
    build_apse()
    build_ridges()

    path = OUT if LOD == 0 else OUT.with_name(f'{OUT.stem}_lod{LOD}.glb')
    stats, (vmin, vmax) = B.export(path, 'eglise_saint_sauveur')
    tot = sum(t for _, t in stats.values())
    for k, (v, t) in stats.items():
        print(f'  {k:8s} {v:7d} sommets  {t:7d} triangles')
    print(f'{path.name} : {tot} triangles, {path.stat().st_size / 1024:.0f} Ko')
    print('boîte', np.round(vmin, 2), np.round(vmax, 2))
