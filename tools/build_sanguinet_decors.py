"""Génère les 50 décors de Sanguinet dans public/models/sanguinet/ + manifest.json.

Usage :  python tools/build_sanguinet_decors.py            (tous)
         python tools/build_sanguinet_decors.py nasse       (ceux dont l'id contient « nasse »)

statut « attesté » : le lieu ou l'objet est cité à Sanguinet par la source indiquée.
statut « typique » : élément d'usage régional rattaché à un lieu cité, sans mention précise.
Dans les deux cas les formes sont des interprétations : ce ne sont pas des relevés des bâtiments réels,
sauf les décors marqués « releve » (forme reproduite d'après des photos, cotes estimées).
"""
import json
import math
import pathlib
import sys
import zlib
import numpy as np

HERE = pathlib.Path(__file__).resolve().parent
sys.path.append(str(HERE))
from sanguinet_kit import Kit, UP  # noqa: E402

OUT = HERE.parent / 'public' / 'models' / 'sanguinet'

MAIRIE = 'https://www.ville-sanguinet.fr/se-divertir/tourisme/sentier-de-decouverte-le-village/'
S = {
    'village': MAIRIE + 'presentation-du-sentier-de-decouverte-du-village',
    'monument': 'https://www.geneanet.org/cimetieres/view/2715328',
    'gemme': MAIRIE + 'l-espace-gemme',
    'nasse': MAIRIE + 'la-peche-a-la-nasse',
    'tonne': MAIRIE + 'la-chasse-a-la-tonne',
    'bisca': 'https://www.biscagrandslacs.com/activites/a-pied-a-velo-a-cheval/sentier-de-decouverte-le-village',
    'eglise': 'https://www.saintpierredesgrandslacs.fr/index.php/paroisse/l-eglise-saint-sauveur',
    'cons': 'https://www.cirkwi.com/fr/point-interet/2808569-conservatoire-des-landes-de-gascogne',
    'cons2': 'https://www.tourismelandes.com/?p=139594',
    'sources': 'https://explorissima.com/sanguinet/',
    'basile': 'https://ville-data.com/que-faire/visite-culturelle/Fontaine-de-Sainte-Basile/Sanguinet/40-10700-40287',
    'gourgue': 'https://www.petitfute.com/v2293-sanguinet-40460/c1173-visites-points-d-interet/'
               'c976-archeologie-artisanat-science-et-technique/152199-sentier-de-la-gourgue.html',
    'activites': 'https://www.tourismelandes.com/?p=501218',
    'gemmage': 'https://www.tourismelandes.com/?p=134442',
}
# coordonnées reprises telles quelles des sources (sinon : à placer à la main)
GEO_CONS = [44.46928, -1.06926]

ASSETS = []


def asset(aid, label, cat, src, statut='attesté', geo=None, note='', releve=False):
    def deco(fn):
        ASSETS.append(dict(id=aid, label=label, categorie=cat, statut=statut, source=S[src], geo=geo,
                           note=note, fn=fn, **({'releve': True} if releve else {})))
        return fn
    return deco


# =================================================================== éléments partagés
def steps(k, x, z, w, d, n, h=0.18, run=0.35, col='stone_g'):
    for i in range(n):
        k.box(x, i * h - (0.3 if i == 0 else 0), z, w - 2 * run * i, h + (0.3 if i == 0 else 0), d - 2 * run * i, col)
    return n * h


def cross(k, x, y, z, h, col='stone', t=0.1):
    k.box(x, y, z, t, h, t, col)
    k.box(x, y + h * 0.62, z, h * 0.55, t, t, col)


def board(k, x, z, w, h, y, post='wood_d', face='paintw', roof=False, ry_blocks=True):
    for s in (-1, 1):
        k.post(x + s * (w / 2 + 0.06), z, y + h + (0.6 if roof else 0.4), 0.07, post, y0=-0.3)
    fr = k.frame('+z', x, z)
    k.fbox(fr, 0, y + h / 2, 0.0, w, h, 0.07, post)
    k.fbox(fr, 0, y + h / 2, 0.045, w - 0.12, h - 0.12, 0.02, face)
    if roof:
        k.gable_roof(x, z, w + 0.2, 0.3, y + h + 0.3, y + h + 0.52, over=0.1, col='wood', ribs=0.2)
    return fr


def landes_house(k, w, d, yf, yr, walls='torchis', timber='wood_d', porch=True, shutters='red', infill=False):
    """maison landaise : volume bas, toit dissymétrique, auvent (estandad) en façade, colombage."""
    yb = yf - 0.9
    rz = d * 0.14
    k.house_body(0, 0, w, d, yf, yr, yb, rz, walls)
    k.gable_roof(0, 0, w, d, yf, yr, yb, rz, over=0.5)
    pd = 2.2 if porch else 0
    front = k.frame('+z', 0, d / 2)
    if porch:
        # auvent : le mur du fond de l'estandad est en retrait visuel, plancher et poteaux devant
        for i in range(int(w // 2.4) + 1):
            x = -w / 2 + 0.15 + (w - 0.3) * i / int(w // 2.4)
            k.box(x, -0.2, d / 2 + pd, 0.18, yf - 0.35, 0.18, timber)
            k.beam((x, yf - 1.0, d / 2 + pd), (x + 0.45, yf - 0.62, d / 2 + pd), 0.09, 0.09, timber)
        k.beam((-w / 2, yf - 0.55, d / 2 + pd), (w / 2, yf - 0.55, d / 2 + pd), 0.18, 0.2, timber)
        k.slope((-w / 2 - 0.3, yf - 0.62, d / 2 + pd + 0.35), (w / 2 + 0.3, yf - 0.62, d / 2 + pd + 0.35),
                (w / 2 + 0.3, yf - 0.05, d / 2 + 0.1), (-w / 2 - 0.3, yf - 0.05, d / 2 + 0.1), 'tile')
        k.box(0, -0.3, d / 2 + pd / 2, w, 0.36, pd + 0.3, 'brick')
    if infill:
        k.fbox(front, 0, yf / 2, 0.012, w - 0.1, yf - 0.2, 0.02, 'brick_l')
    for face, wx, wz, wd, top in (('+z', 0, d / 2, w, yf - 0.1), ('-z', 0, -d / 2, w, yb),
                                  ('+x', w / 2, 0, d, yb), ('-x', -w / 2, 0, d, yb)):
        k.timber(k.frame(face, wx, wz), wd, 0.05, top, timber, step=1.35)
    k.door(front, 0, 0.05, 1.3, 2.0, shutters, timber)
    for u in (-w * 0.32, -w * 0.17, w * 0.17, w * 0.32):
        k.window(front, u, 0.85, 0.7, 0.9, shutter=shutters, sill=False)
    for face, s in (('+x', 1), ('-x', -1)):
        side = k.frame(face, s * w / 2, 0)
        k.timber(side, d * 0.55, yb, yb + (yr - yb) * 0.55, timber, step=1.0, braces=False)
        k.window(side, 0, 1.0, 0.7, 0.9, shutter=shutters, sill=False)
    k.chimney(-w * 0.28, -d * 0.05, yr - 1.1, 1.7, walls)


def basque_house(k, w, d, wall_h, ridge, rz, trim, mirror=False):
    """maison basco-landaise : enduit blanc, large toit dissymétrique, faux colombage peint."""
    yb = wall_h - 1.5 if not mirror else wall_h
    yf = wall_h if not mirror else wall_h - 1.5
    k.house_body(0, 0, w, d, yf, ridge, yb, rz, 'white')
    k.gable_roof(0, 0, w, d, yf, ridge, yb, rz, over=0.65, gover=0.55)
    for z, face in ((d / 2, '+z'), (-d / 2, '-z')):
        fr = k.frame(face, 0, z)
        top = (yf if face == '+z' else yb)
        k.fbox(fr, 0, top - 0.12, 0.05, w, 0.2, 0.08, trim)
        us = (-w * 0.3, 0.0, w * 0.3)
        for u in us:
            if face == '+z' and u == 0.0:
                k.door(fr, u, 0.05, 1.2, 2.2, trim, arched=True)
            else:
                k.window(fr, u, 0.9, 1.0, 1.15, shutter=trim)
            if top > 4.4:
                k.window(fr, u, 3.2, 0.9, 1.05, shutter=trim)
    for face, s in (('+x', 1), ('-x', -1)):
        fr = k.frame(face, s * w / 2, 0)
        for u in np.linspace(-d * 0.32, d * 0.32, 5):
            h = min(yf, yb) - 2.9
            if h > 0.4:
                k.fbox(fr, u, 2.9 + h / 2, 0.03, 0.14, h, 0.05, trim)
        k.fbox(fr, 0, 2.85, 0.04, d - 0.2, 0.16, 0.06, trim)
        k.window(fr, -d * 0.2, 0.9, 0.9, 1.1, shutter=trim)
        k.window(fr, d * 0.2, 3.15, 0.75, 0.85, shutter=trim)
    k.chimney(w * 0.25, -d * 0.1, ridge - 0.9, 1.5)
    k.box(0, -0.3, d / 2 + 0.75, w + 0.4, 0.38, 1.5, 'paving')


# =================================================================== 1. Bourg
@asset('monument_aux_morts', 'Monument aux morts (îlot de la mairie)', 'bourg', 'monument',
       geo=[44.4842, -1.0742], releve=True,
       note='Reproduit d\'après les photos Geneanet (déposant dc86300). Cotes estimées sur photo ; '
            'position des listes de noms sur les faces supposée.')
def a(k):
    # sol pavé, dalle, marche, socle mouluré, dé à inscriptions, fût en deux blocs
    k.box(0, -0.2, 0, 4.6, 0.22, 4.6, 'pavers')
    k.box(0, 0.02, 0, 3.0, 0.25, 3.0, 'granite')
    k.box(0, 0.27, 0, 1.6, 0.2, 1.6, 'granite_d')
    k.box(0, 0.47, 0, 1.04, 0.40, 1.04, 'granite')
    k.frustum(0.87, 0.97, 1.04, 0.86, 'granite_d')
    k.box(0, 0.97, 0, 0.82, 1.0, 0.82, 'granite', j=0.01)
    k.frustum(1.97, 2.09, 0.82, 0.64, 'granite_d')
    half = lambda y: 0.32 - (y - 2.09) / 2.35 * 0.12          # demi-largeur du fût
    k.frustum(2.09, 3.13, 0.64, half(3.13) * 2, 'granite')
    k.frustum(3.13, 3.142, half(3.13) * 2 - 0.006, half(3.142) * 2 - 0.006, 'joint')
    k.frustum(3.142, 4.44, half(3.142) * 2, 0.40, 'granite')
    k.frustum(4.44, 4.50, 0.40, 0.26, 'granite_d')

    # inscriptions dorées (textes dans src/sanguinetInscriptions.js)
    for cls, face in (('text_dedicace', '+z'), ('text_noms_g', '-x'), ('text_noms_d', '+x'), ('text_1939', '-z')):
        k.text_panel(cls, face, 0.413, 1.0, 1.94, 0.78)

    # croix de guerre
    cy, z = 4.02, half(4.02)
    for dx, dy in ((0, 1), (1, 0), (0, -1), (-1, 0)):
        px, py = -dy, dx
        k.plate([(dx * 0.025 + px * 0.018, cy + dy * 0.025 + py * 0.018),
                 (dx * 0.025 - px * 0.018, cy + dy * 0.025 - py * 0.018),
                 (dx * 0.135 - px * 0.06, cy + dy * 0.135 - py * 0.06),
                 (dx * 0.135 + px * 0.06, cy + dy * 0.135 + py * 0.06)], z - 0.02, z + 0.028, 'bronze')
    for s in (-1, 1):
        k.beam((-0.105, cy - s * 0.105, z + 0.025), (0.105, cy + s * 0.105, z + 0.025), 0.016, 0.016, 'bronze_d')
    k.plate([(math.cos(t) * 0.042, cy + math.sin(t) * 0.042) for t in np.linspace(0, 2 * math.pi, 14)[:-1]],
            z - 0.02, z + 0.042, 'bronze_d')

    # grande palme
    my = 2.72
    stem = lambda t: (0.028 * math.sin(t * 2.4) - 0.012, my + 0.12 + t * 0.66)
    for i in range(9):
        p, q = stem(i / 9), stem((i + 1) / 9)
        k.beam((p[0], p[1], half(p[1]) + 0.02), (q[0], q[1], half(q[1]) + 0.02), 0.014 - i * 0.001, 0.02, 'bronze')
    for i in range(17):
        t = i / 17
        p = stem(t)
        ln = 0.23 * (1 - 0.55 * t) + 0.04
        for s in (-1, 1):
            ang = math.radians(90 - s * (38 - 14 * t))
            tip = (p[0] + math.cos(ang) * ln, p[1] + math.sin(ang) * ln)
            zf = half(p[1]) + 0.012 + (i % 2) * 0.004
            k.leaf(p, tip, 0.032, half(tip[1]) - 0.012, zf)
    k.leaf(stem(0.97), (stem(1)[0] + 0.015, my + 0.86), 0.03, half(my + 0.8) - 0.012, half(my + 0.8) + 0.014)

    # médaillon : couronne de feuilles, anneau, tête de poilu casqué de profil
    z = half(my)
    ring = lambda r, n=28: [(math.cos(t) * r, my + math.sin(t) * r) for t in np.linspace(0, 2 * math.pi, n + 1)[:-1]]
    for i in range(46):                                         # laurier serré, ouvert sous la palme
        t = math.radians(112 + i * 316 / 45)
        r = 0.183 + (i % 2) * 0.022
        p = (math.cos(t) * r, my + math.sin(t) * r)
        d = t + math.radians(90 if i < 23 else -90) + math.radians(22 if i % 2 else -4) * (1 if i < 23 else -1)
        k.leaf(p, (p[0] + math.cos(d) * 0.078, p[1] + math.sin(d) * 0.078), 0.03, z - 0.015,
               z + 0.018 + (i % 3) * 0.005, 'bronze' if i % 3 else 'bronze_d')
    k.plate(ring(0.18), z - 0.015, z + 0.03, 'bronze')
    k.plate(ring(0.145), z - 0.015, z + 0.033, 'bronze_d')
    for a_, b_ in zip(ring(0.162), ring(0.162)[1:] + ring(0.162)[:1]):
        k.beam((*a_, z + 0.036), (*b_, z + 0.036), 0.016, 0.014, 'bronze')
    # profil en relief, tourné à gauche (coordonnées relatives au centre, en mètres)
    def relief(pts, depth, col='bronze'):
        k.plate([(px, my + py) for px, py in pts], z + 0.03, z + 0.034 + depth, col)
    relief([(-0.040, 0.030), (0.040, 0.030), (0.046, -0.012), (0.030, -0.050), (-0.030, -0.050)], 0.016)   # tête
    relief([(-0.040, 0.030), (-0.050, 0.004), (-0.036, 0.000)], 0.016)                                    # front
    relief([(-0.040, 0.012), (-0.068, -0.020), (-0.038, -0.024)], 0.022)                                  # nez
    relief([(-0.055, -0.027), (-0.020, -0.027), (-0.012, -0.040), (-0.046, -0.040)], 0.026, 'bronze_d')   # moustache
    relief([(-0.040, -0.040), (-0.010, -0.044), (-0.022, -0.072), (-0.044, -0.064)], 0.015)               # menton
    relief([(-0.020, -0.045), (0.030, -0.045), (0.038, -0.082), (-0.004, -0.082)], 0.012)                 # cou
    relief([(-0.004, -0.075), (0.040, -0.075), (0.088, -0.112), (-0.070, -0.112)], 0.012, 'bronze')       # col
    dome = [(0.062 * math.cos(t), 0.028 + 0.062 * math.sin(t)) for t in np.linspace(0, math.pi, 12)]
    relief(dome, 0.026)                                                                                   # bombe
    relief([(-0.096, 0.016), (-0.060, 0.040), (0.070, 0.040), (0.088, 0.020), (0.060, 0.022), (-0.055, 0.022)],
           0.034, 'bronze')                                                                               # visière
    crest = [(0.050 * math.cos(t), 0.056 + 0.050 * math.sin(t)) for t in np.linspace(0.35, math.pi - 0.35, 8)]
    for a_, b_ in zip(crest, crest[1:]):                                                                  # cimier
        k.beam((a_[0], my + a_[1], z + 0.066), (b_[0], my + b_[1], z + 0.066), 0.012, 0.012, 'bronze_d')
    relief([(-0.040, 0.018), (-0.018, 0.018), (-0.022, 0.008), (-0.038, 0.008)], 0.022, 'bronze_d')       # œil

    # coq au sommet (tête vers la gauche)
    k.frustum(4.50, 4.54, 0.18, 0.12, 'bronze_d')
    k.blob((0, 4.585, 0), 0.075, 0.06, 0.075, 'bronze_d', 10, 6)
    for s in (-1, 1):
        k.cyl((0.01, 4.62, s * 0.035), (-0.005, 4.73, s * 0.04), 0.014, 'bronze')
        k.blob((0.025, 4.755, s * 0.045), 0.055, 0.05, 0.03, 'bronze', 8, 5)           # cuisses
        k.blob((0.035, 4.81, s * 0.058), 0.105, 0.05, 0.02, 'bronze_d', 10, 5)         # ailes
    k.blob((0.0, 4.80, 0), 0.13, 0.085, 0.065, 'bronze', 12, 8)                        # corps
    k.cyl((-0.07, 4.81, 0), (-0.13, 4.93, 0), 0.062, 'bronze', r1=0.033, seg=9)
    k.blob((-0.14, 4.945, 0), 0.045, 0.04, 0.034, 'bronze', 9, 6)
    k.cyl((-0.17, 4.945, 0), (-0.225, 4.955, 0), 0.016, 'bronze_d', r1=0.002, seg=6)
    for i, (dx, h) in enumerate(((-0.035, 0.035), (-0.008, 0.045), (0.02, 0.032))):   # crête
        k.leaf((-0.14 + dx, 4.97), (-0.14 + dx + 0.01, 4.975 + h), 0.034, -0.008, 0.008, 'bronze_d')
    k.leaf((-0.165, 4.925), (-0.15, 4.865), 0.03, -0.012, 0.012, 'bronze_d')           # barbillon
    for i, (top, end, w) in enumerate((((0.17, 5.02), (0.30, 4.93), 0.055), ((0.21, 4.98), (0.32, 4.84), 0.06),
                                       ((0.23, 4.92), (0.31, 4.74), 0.055), ((0.14, 5.01), (0.22, 5.0), 0.045),
                                       ((0.22, 4.86), (0.25, 4.70), 0.045))):          # faucilles de la queue
        zo = (i % 3 - 1) * 0.018
        k.leaf((0.08, 4.81), top, w, zo - 0.008, zo + 0.008, 'bronze' if i % 2 else 'bronze_d')
        k.leaf((top[0] - 0.03, top[1] - 0.012), end, w * 0.75, zo - 0.007, zo + 0.007, 'bronze')

    # rameau de chêne sur la moulure du socle
    for s in (-1, 1):
        k.beam((0, 0.66, 0.535), (s * 0.42, 0.72, 0.535), 0.018, 0.018, 'bronze_d')
        for i in range(11):
            t = (i + 0.5) / 11
            p = (s * 0.42 * t, 0.66 + 0.06 * t)
            for v in (-1, 1):
                ang = math.radians((20 if s > 0 else 160) + v * s * (48 + (i % 3) * 10))
                ln = 0.13 * (1 - 0.35 * t)
                k.leaf(p, (p[0] + math.cos(ang) * ln, p[1] + math.sin(ang) * ln), 0.055, 0.518,
                       0.54 + (i % 2) * 0.012 + (v > 0) * 0.004, 'bronze' if (i + (v > 0)) % 2 else 'bronze_d')
    k.blob((0, 0.665, 0.54), 0.045, 0.04, 0.025, 'bronze_d', 8, 5)

    # quatre bornes d'angle et leurs barres
    for sx in (-1, 1):
        for sz in (-1, 1):
            x, z_ = sx * 1.34, sz * 1.34
            k.box(x, 0.27, z_, 0.26, 0.54, 0.26, 'granite')
            k.box(x, 0.81, z_, 0.22, 0.025, 0.22, 'joint')
            k.box(x, 0.835, z_, 0.29, 0.15, 0.29, 'granite')
            k.frustum(0.985, 1.04, 0.29, 0.17, 'granite_d', x, z_)
    for s in (-1, 1):
        k.cyl((-1.23, 0.89, s * 1.34), (1.23, 0.89, s * 1.34), 0.026, 'rail', seg=10)
        k.cyl((s * 1.34, 0.89, -1.23), (s * 1.34, 0.89, 1.23), 0.026, 'rail', seg=10)


@asset('gisant_poilu_eglise', 'Monument 1914-1918 au gisant (église Saint-Sauveur)', 'bourg', 'eglise',
       note="La source décrit un poilu grandeur nature couché sur un massif en forme d'autel.")
def a(k):
    k.box(0, -0.1, 0, 2.8, 0.25, 1.3, 'stone_d')
    k.box(0, 0.15, 0, 2.5, 0.75, 1.0, 'stone')
    for u in (-0.8, 0, 0.8):
        fr = k.frame('+z', 0, 0.5)
        k.fbox(fr, u, 0.5, 0.015, 0.6, 0.5, 0.02, 'stone_d')
        cross(k, u, 0.3, 0.53, 0.4, 'gold', 0.035)
    k.box(0, 0.9, 0, 2.7, 0.14, 1.15, 'stone_d')
    k.box(-0.95, 1.04, 0, 0.35, 0.14, 0.5, 'sculpt_l')                      # coussin
    k.blob((-0.9, 1.31, 0), 0.13, 0.13, 0.12, 'sculpt_l', 9, 6)             # tête
    k.blob((-0.95, 1.36, 0), 0.16, 0.1, 0.16, 'sculpt', 10, 5)           # casque Adrian
    k.beam((-1.04, 1.44, 0), (-0.86, 1.46, 0), 0.03, 0.05, 'sculpt')
    k.beam((-0.75, 1.2, 0), (0.15, 1.17, 0), 0.46, 0.26, 'sculpt')      # capote
    for s in (-1, 1):
        k.cyl((-0.62, 1.22, s * 0.27), (-0.15, 1.2, s * 0.24), 0.075, 'sculpt', r1=0.055)
        k.cyl((-0.15, 1.2, s * 0.24), (-0.22, 1.33, s * 0.03), 0.055, 'sculpt', r1=0.04)
        k.cyl((0.15, 1.16, s * 0.12), (0.95, 1.13, s * 0.11), 0.11, 'sculpt', r1=0.07)
        k.box(1.05, 1.04, s * 0.11, 0.2, 0.24, 0.13, 'sculpt')
    k.blob((-0.22, 1.35, 0), 0.07, 0.05, 0.08, 'sculpt_l', 6, 4)
    k.beam((-0.15, 1.36, 0), (0.8, 1.33, 0), 0.03, 0.05, 'sculpt')


@asset('borne_sentier_decouverte', 'Borne du sentier de découverte (QR codes)', 'bourg', 'village')
def a(k):
    k.box(0, -0.3, 0, 0.16, 1.55, 0.16, 'wood')
    k.box(0, 1.25, 0.02, 0.46, 0.5, 0.07, 'wood_d', j=0.02)
    fr = k.frame('+z', 0, 0.02)
    k.fbox(fr, 0, 1.5, 0.045, 0.4, 0.44, 0.012, 'paintw')
    k.fbox(fr, 0, 1.665, 0.057, 0.34, 0.06, 0.006, 'cloth_g')
    for i in range(11):
        for j in range(11):
            finder = (i < 3 and j < 3) or (i < 3 and j > 7) or (i > 7 and j < 3)
            if (finder and not (i in (1, 9) and j in (1, 9))) or (not finder and k.r() < 0.45):
                k.fbox(fr, -0.11 + i * 0.022, 1.36 + j * 0.022, 0.056, 0.022, 0.022, 0.004, 'black')


def market_stall(k, awning, night=False):
    for sx in (-1.35, 1.35):
        for sz, h in ((0.85, 2.15), (-0.85, 2.45)):
            k.post(sx, sz, h, 0.035, 'steel', y0=-0.05)
    for i in range(10):
        x0, x1 = -1.5 + i * 0.3, -1.2 + i * 0.3
        col = awning if i % 2 == 0 else 'cloth_w'
        k.B.quad((x0, 2.12, 1.1), (x1, 2.12, 1.1), (x1, 2.52, -0.95), (x0, 2.52, -0.95), k.c(col, 0.02))
        k.B.tri((x0, 2.12, 1.1), (x1, 2.12, 1.1), ((x0 + x1) / 2, 1.9, 1.11), k.c(col, 0.02))
    k.box(0, 0.82, 0.45, 2.8, 0.07, 0.95, 'wood_l')
    k.box(0, 0.12, 0.9, 2.8, 0.7, 0.03, awning)
    for sx in (-1.3, 1.3):
        for sz in (0.05, 0.85):
            k.box(sx, 0, sz, 0.07, 0.82, 0.07, 'wood_d')
    if night:
        k.beam((-1.35, 2.02, 0.95), (1.35, 2.02, 0.95), 0.012, 0.012, 'black')
        for i in range(9):
            k.blob((-1.2 + i * 0.3, 1.94 - 0.04 * math.sin(i), 0.95), 0.045, 0.06, 0.045, 'lamp', 6, 4)
        for i in range(14):                                    # poteries et bijoux d'artisans
            x, z = -1.2 + (i % 7) * 0.4, 0.2 + (i // 7) * 0.45
            h = k.r(0.12, 0.34)
            k.cyl((x, 0.89, z), (x, 0.89 + h, z), k.r(0.06, 0.11), ('terracotta', 'cloth_b', 'cloth_g')[i % 3],
                  r1=0.04)
    else:
        for i, col in enumerate(('tomato', 'veg', 'bread', 'veg', 'tomato', 'bread')):
            x, z = -1.1 + (i % 3) * 1.1, 0.22 + (i // 3) * 0.46
            k.box(x, 0.89, z, 0.8, 0.04, 0.38, 'wood')
            for s, (w_, d_) in zip((0, 1, 2, 3), ((0.8, 0.03), (0.8, 0.03), (0.03, 0.38), (0.03, 0.38))):
                ox, oz = ((0, 0.18), (0, -0.18), (0.39, 0), (-0.39, 0))[s]
                k.box(x + ox, 0.9, z + oz, w_, 0.13, d_, 'wood')
            for n in range(18):
                k.blob((x - 0.3 + (n % 6) * 0.12 + k.r(-0.02, 0.02), 1.02 + k.r(0, 0.04), z - 0.1 + (n // 6) * 0.1),
                       0.062, 0.055, 0.062, col, 5, 3)


@asset('etal_marche_producteur', 'Étal du marché (place du marché, samedi)', 'bourg', 'village')
def a(k):
    market_stall(k, 'cloth_g')


@asset('etal_marche_nocturne', 'Étal du marché nocturne artisanal', 'bourg', 'village')
def a(k):
    market_stall(k, 'cloth_b', night=True)


@asset('cabane_brande_giratoire', 'Cabane en brande et mini plan d\'eau (giratoire)', 'bourg', 'village')
def a(k):
    k.disc(0, 0.04, 0, 5.2, 'soil', rz=4.4, jit=0.08, seg=32)
    k.disc(0.6, 0.07, 0.7, 3.8, 'water', rz=2.9, jit=0.1, seg=32)
    cx, cz, w, d = -1.7, -2.0, 2.6, 1.8
    k.box(cx, 0, cz, w - 0.2, 1.2, d - 0.2, 'brande_d')
    for p0, p1 in (((-1, 1), (1, 1)), ((1, 1), (1, -1)), ((1, -1), (-1, -1)), ((-1, -1), (-1, 1))):
        k.sticks((cx + p0[0] * w / 2, 0, cz + p0[1] * d / 2), (cx + p1[0] * w / 2, 0, cz + p1[1] * d / 2),
                 1.3, 46)
    k.fbox(k.frame('+z', cx, cz + d / 2), 0, 0.95, 0.06, 1.2, 0.14, 0.04, 'black')
    k.gable_roof(cx, cz, w, d, 1.35, 1.95, over=0.25, col='brande', ribs=0.12, ribcol='brande_d')
    for i in range(14):
        a_ = k.r(0, 6.28)
        k.tuft(0.6 + math.cos(a_) * 4.1, 0.7 + math.sin(a_) * 3.2, k.r(0.5, 1.2), 12)
    for x, z, r_, m in ((1.2, 1.2, 40, True), (2.0, 0.4, 70, False), (-0.2, 1.9, -50, True)):
        k.duck(x, 0.05, z, r_, m)


@asset('chateau_eau', "Château d'eau (rue du château d'eau)", 'bourg', 'village', 'typique',
       note='La source cite la rue, pas l\'ouvrage : forme et hauteur supposées.')
def a(k):
    k.cyl((0, -0.4, 0), (0, 0.5, 0), 4.2, 'concrete_d', seg=24)
    k.cyl((0, 0.5, 0), (0, 21, 0), 2.6, 'concrete', r1=2.25, seg=24, j=0.01)
    for a_ in np.linspace(0, 6.283, 8, endpoint=False):
        k.beam((math.cos(a_) * 2.62, 0.5, math.sin(a_) * 2.62), (math.cos(a_) * 2.28, 21, math.sin(a_) * 2.28),
               0.28, 0.18, 'concrete_d', j=0.01)
    k.cyl((0, 20.6, 0), (0, 24.2, 0), 2.4, 'concrete', r1=5.6, seg=24, j=0.01)
    k.cyl((0, 24.2, 0), (0, 28.4, 0), 5.6, 'white', seg=24, j=0.01)
    for y in (24.2, 28.4):
        k.cyl((0, y - 0.12, 0), (0, y + 0.2, 0), 5.85, 'concrete_d', seg=24, j=0.01)
    k.cyl((0, 28.6, 0), (0, 30.2, 0), 5.6, 'concrete', r1=0.5, seg=24, j=0.01)
    k.cyl((0, 30.2, 0), (0, 31.4, 0), 0.5, 'concrete_d', seg=10)
    k.post(0.2, 0, 3.0, 0.03, 'steel', y0=31.4)
    k.door(k.frame('+z', 0, 2.58), 0, 0.5, 1.0, 2.1, 'iron', 'concrete_d')
    for y in (7, 12, 17):
        k.fbox(k.frame('+z', 0, 2.62 - y * 0.017), 0, y, 0.02, 0.35, 0.8, 0.06, 'glass')


@asset('portail_cimetiere', 'Portail et mur du cimetière', 'bourg', 'village',
       note='Le cimetière est cité sur le sentier ; portail et mur sont supposés.')
def a(k):
    for s in (-1, 1):
        k.box(s * 1.75, -0.3, 0, 0.55, 2.8, 0.55, 'stone')
        k.box(s * 1.75, 2.5, 0, 0.75, 0.16, 0.75, 'stone_d')
        k.blob((s * 1.75, 2.9, 0), 0.22, 0.24, 0.22, 'stone', 8, 5)
        k.box(s * 4.5, -0.3, 0, 5.0, 1.75, 0.32, 'cream')
        k.box(s * 4.5, 1.45, 0, 5.1, 0.14, 0.42, 'brick')
        for i in range(12):
            x = s * (0.08 + i * 0.12)
            h = 2.0 + 0.3 * math.sin(math.pi * (1 - i / 11) / 2)
            k.cyl((x, 0.08, 0), (x, h, 0), 0.016, 'iron', seg=5)
            k.cyl((x, h, 0), (x, h + 0.12, 0), 0.035, 'iron', r1=0.0, seg=4)
        for y in (0.2, 1.7):
            k.beam((s * 0.05, y, 0), (s * 1.45, y, 0), 0.05, 0.05, 'iron')
    cross(k, 0, 2.4, 0, 0.55, 'iron', 0.05)


@asset('poste_ancienne_mairie', 'La Poste (ancienne mairie, école et télégraphe)', 'bourg', 'village')
def a(k):
    w, d = 11.0, 8.0
    k.house_body(0, 0, w, d, 6.2, 6.2, col='cream')
    k.hip_roof(0, 0, w, d, 6.2, 8.7)
    for face, z in (('+z', d / 2), ('-z', -d / 2)):
        fr = k.frame(face, 0, z)
        k.fbox(fr, 0, 3.15, 0.05, w, 0.18, 0.08, 'stone')
        k.fbox(fr, 0, 5.95, 0.07, w, 0.24, 0.12, 'stone')
        for i, u in enumerate((-4.0, -2.0, 0.0, 2.0, 4.0)):
            if i == 2 and face == '+z':
                k.door(fr, u, 0.05, 1.4, 2.35, 'bluegrey', arched=True)
            else:
                k.window(fr, u, 0.9, 1.05, 1.55, shutter='bluegrey', lintel='brick')
            k.window(fr, u, 3.9, 1.0, 1.45, shutter='bluegrey', lintel='brick')
    for face, x in (('+x', w / 2), ('-x', -w / 2)):
        fr = k.frame(face, x, 0)
        for u in (-2, 2):
            for y in (0.9, 3.9):
                k.window(fr, u, y, 1.0, 1.45, shutter='bluegrey', lintel='brick')
    for s in (-1, 1):
        for i in range(12):
            k.box(s * (w / 2 - 0.12 - (i % 2) * 0.08), i * 0.5, d / 2 + 0.03, 0.34 + (i % 2) * 0.18, 0.46, 0.08, 'stone')
    fr = k.frame('+z', 0, d / 2)
    k.fbox(fr, 0, 3.45, 0.1, 2.0, 0.45, 0.06, 'yellow')
    for i in range(7):
        k.fbox(fr, -0.55 + i * 0.185, 3.45, 0.14, 0.1, 0.22, 0.02, 'blue')
    k.box(4.7, 0, d / 2 + 0.7, 0.55, 1.2, 0.4, 'yellow')
    k.box(4.7, 0.95, d / 2 + 0.92, 0.34, 0.05, 0.02, 'black')
    for s in (-1, 1):
        k.chimney(s * 3.2, 0, 7.4, 1.8, 'brick')
    k.box(0, -0.3, d / 2 + 0.9, w + 0.6, 0.36, 1.8, 'paving')


@asset('city_stade', 'City-stade', 'bourg', 'village')
def a(k):
    L, W = 24.0, 13.0
    k.box(0, -0.2, 0, L, 0.24, W, 'court')

    def line(x0, z0, x1, z1):
        k.beam((x0, 0.048, z0), (x1, 0.048, z1), 0.01, 0.08, 'paintw', j=0)
    hx_, hz = L / 2 - 1, W / 2 - 0.8
    for z in (-hz, hz):
        line(-hx_, z, hx_, z)
    for x in (-hx_, 0, hx_):
        line(x, -hz, x, hz)
    for cx, a0, a1 in ((0, 0, 360), (-hx_, -90, 90), (hx_, 90, 270)):
        r_ = 2.0 if cx == 0 else 3.6
        pts = [(cx + r_ * math.cos(math.radians(t)), r_ * math.sin(math.radians(t)))
               for t in np.linspace(a0, a1, 25)]
        for p, q in zip(pts, pts[1:]):
            line(p[0], p[1], q[0], q[1])
    for s in (-1, 1):
        x = s * L / 2
        for z in np.linspace(-W / 2, W / 2, 8):
            if abs(z) > 1.9:
                k.post(x, z, 3.0, 0.045, 'iron')
        for y in np.arange(0.15, 1.2, 0.14):
            for z0, z1 in ((-W / 2, -1.9), (1.9, W / 2)):
                k.beam((x, y, z0), (x, y, z1), 0.07, 0.05, 'wood_l')
        # but intégré + panier
        for z in (-1.6, 1.6):
            k.post(x, z, 2.1, 0.06, 'paintw')
            k.beam((x, 2.1, z), (x + s * 1.0, 1.8, z), 0.05, 0.05, 'paintw')
        k.beam((x, 2.1, -1.6), (x, 2.1, 1.6), 0.1, 0.1, 'paintw')
        for z in np.linspace(-1.5, 1.5, 11):
            k.beam((x + s * 1.0, 1.8, z), (x + s * 1.0, 0, z), 0.012, 0.012, 'black')
        k.post(x + s * 0.2, 0, 3.5, 0.09, 'iron')
        k.box(x - s * 0.05, 3.05, 0, 0.07, 1.0, 1.6, 'paintw')
        pts = [(x - s * (0.4 + 0.23 * math.cos(t)), 3.15, 0.23 * math.sin(t)) for t in np.linspace(0, 6.283, 13)]
        for p, q in zip(pts, pts[1:]):
            k.beam(p, q, 0.025, 0.025, 'orange')
    for s in (-1, 1):
        z = s * W / 2
        for x in np.linspace(-L / 2, L / 2, 13):
            k.post(x, z, 1.15, 0.04, 'iron')
        for y in np.arange(0.15, 1.2, 0.14):
            gaps = ((-L / 2, -1.0), (1.0, L / 2)) if s > 0 else ((-L / 2, L / 2),)
            for x0, x1 in gaps:
                k.beam((x0, y, z), (x1, y, z), 0.05, 0.07, 'wood_l')


def ramp_profile(k, x0, x1, z_foot, z_top, height, col='concrete'):
    """quart de courbe de skate : monte de z_foot (au sol) à z_top."""
    n = 12
    pts = []
    for i in range(n + 1):
        t = i / n * math.pi / 2
        pts.append((z_foot + (z_top - z_foot) * math.sin(t), height * (1 - math.cos(t))))
    for (za, ya), (zb, yb) in zip(pts, pts[1:]):
        k.B.quad((x0, ya + 0.02, za), (x1, ya + 0.02, za), (x1, yb + 0.02, zb), (x0, yb + 0.02, zb), k.c(col, 0.015))
        for x, s in ((x0, -1), (x1, 1)):
            k.B.quad((x, -0.1, za), (x, -0.1, zb), (x, yb + 0.02, zb), (x, ya + 0.02, za), k.c('wood', 0.02),
                     facing=np.array([s, 0, 0]))


@asset('skatepark_quarter', 'Skate-park : quarter avec plateforme', 'bourg', 'village')
def a(k):
    k.box(0, -0.15, 0.2, 6.6, 0.17, 5.4, 'concrete_d')
    ramp_profile(k, -3, 3, 1.9, -0.6, 1.8)
    k.box(0, 0, -1.35, 6.0, 1.8, 1.5, 'wood')
    k.cyl((-3, 1.84, -0.6), (3, 1.84, -0.6), 0.06, 'steel', seg=8)
    k.rail((-3, 1.8, -2.05), (3, 1.8, -2.05), 1.0, 'iron', 1.2, 0.035)
    for s in (-1, 1):
        k.rail((s * 2.97, 1.8, -2.05), (s * 2.97, 1.8, -0.75), 1.0, 'iron', 1.0, 0.035)


@asset('skatepark_funbox', 'Skate-park : funbox et barre de slide', 'bourg', 'village')
def a(k):
    k.box(0, -0.15, 0, 4.2, 0.17, 7.6, 'concrete_d')
    k.prism([(-3.2, 0), (-1.0, 0.6), (1.0, 0.6), (3.2, 0)], -1.5, 1.5, 'concrete')
    for s in (-1, 1):
        k.cyl((s * 1.5, 0.63, -1.0), (s * 1.5, 0.63, 1.0), 0.035, 'steel')
    for p, q in (((0, 1.15, -1.0), (0, 1.15, 1.0)), ((0, 1.15, 1.0), (0, 0.55, 3.2)), ((0, 0.55, -3.2), (0, 1.15, -1.0))):
        k.cyl(p, q, 0.04, 'red')
    for z, y in ((-3.2, 0), (-1.0, 0.6), (1.0, 0.6), (3.2, 0)):
        k.cyl((0, y, z), (0, y + 0.55, z), 0.035, 'iron')


# =================================================================== 2. Maisons remarquables
@asset('maison_basco_landaise_lillot_a', 'Maison basco-landaise, entrée du chemin de Lillot (A)', 'maisons',
       'village')
def a(k):
    basque_house(k, 10.5, 8.5, 5.3, 7.9, 1.2, 'red')


@asset('maison_basco_landaise_lillot_b', 'Maison basco-landaise, entrée du chemin de Lillot (B)', 'maisons',
       'village')
def a(k):
    basque_house(k, 9.5, 8.0, 5.4, 7.8, -1.1, 'green', mirror=True)


@asset('maison_maitre_1770', 'Grande maison de maître de 1770', 'maisons', 'village',
       note='Chevrons apparents, consoles rouge basque et douze ouvertures en façade, d\'après la source.')
def a(k):
    w, d = 14.0, 9.0
    k.house_body(0, 0, w, d, 6.0, 6.0, col='white')
    k.hip_roof(0, 0, w, d, 6.05, 8.9, over=0.8)
    fr = k.frame('+z', 0, d / 2)
    for i, u in enumerate((-5.6, -3.4, -1.15, 1.15, 3.4, 5.6)):      # 6 + 6 = 12 ouvertures
        if i == 2:
            k.door(fr, u, 0.05, 1.3, 2.5, 'red', arched=True)
        else:
            k.window(fr, u, 0.85, 1.0, 1.6, shutter='red', lintel='stone')
        k.window(fr, u, 3.65, 0.95, 1.5, shutter='red', lintel='stone')
    for x in np.arange(-w / 2 + 0.2, w / 2, 0.55):
        k.beam((x, 6.02, d / 2 - 0.1), (x, 5.62, d / 2 + 0.78), 0.1, 0.14, 'wood_d')
        k.beam((x, 6.02, -d / 2 + 0.1), (x, 5.62, -d / 2 - 0.78), 0.1, 0.14, 'wood_d')
    for u in np.linspace(-w / 2 + 0.25, w / 2 - 0.25, 7):
        k.fbox(fr, u, 5.5, 0.14, 0.16, 0.55, 0.24, 'red')
        k.beam((u, 5.28, d / 2 + 0.08), (u, 5.74, d / 2 + 0.58), 0.12, 0.12, 'red')
    for face, z, x in (('-z', -d / 2, 0), ('+x', 0, w / 2), ('-x', 0, -w / 2)):
        f2 = k.frame(face, x, z)
        for u in ((-4, 0, 4) if face == '-z' else (-2.2, 2.2)):
            for y in (0.9, 3.65):
                k.window(f2, u, y, 0.9, 1.4, shutter='red')
    for s in (-1, 1):
        k.chimney(s * 4.4, 0, 7.4, 2.1, 'brick')
    steps(k, 0 - 1.15, d / 2 + 0.3, 2.6, 1.4, 1)


@asset('villa_ville_du_lac', '« La Ville du Lac » (demeure de style arcachonnais)', 'maisons', 'village')
def a(k):
    w, d = 11.0, 8.0
    k.house_body(0, 0, w, d, 5.8, 8.6, col='cream')
    k.gable_roof(0, 0, w, d, 5.8, 8.6, over=0.7, gover=0.6, col='tile_d')
    # avant-corps à pignon
    k.prism([(d / 2 - 0.2, -0.3), (d / 2 + 1.8, -0.3), (d / 2 + 1.8, 5.8), (d / 2 - 0.2, 5.8)], -4.6, -0.6, 'cream')
    gx, zf = -2.6, d / 2 + 1.8
    k.B.tri((-4.6, 5.8, zf), (-0.6, 5.8, zf), (gx, 8.1, zf), k.c('cream'), facing=np.array([0, 0, 1]))
    for s in (-1, 1):
        e = gx + s * 2.65
        quad = [(e, 5.45, zf + 0.55), (e, 5.45, 1.0), (gx, 8.35, 1.0), (gx, 8.35, zf + 0.55)]
        if s < 0:
            quad = [quad[1], quad[0], quad[3], quad[2]]
        k.slope(*quad, col='tile_d')
        k.beam((e, 5.38, zf + 0.6), (gx, 8.32, zf + 0.6), 0.1, 0.22, 'paintw')
        for i in range(11):
            t = (i + 0.5) / 11
            px, py = e + (gx - e) * t, 5.28 + 2.94 * t
            k.cyl((px, py, zf + 0.6), (px, py - 0.24, zf + 0.6), 0.07, 'paintw', r1=0.0, seg=4)
    k.cyl((gx, 8.4, zf + 0.5), (gx, 9.4, zf + 0.5), 0.07, 'paintw', r1=0.0)
    f1 = k.frame('+z', gx, zf)
    for y in (0.9, 3.4):
        for u in (-0.85, 0.85):
            k.window(f1, u, y, 0.9, 1.5, shutter='green', lintel='brick', arched=False)
    k.window(f1, 0, 6.15, 0.7, 0.7, arched=True, sill=False, lintel='brick')
    k.timber(f1, 3.9, 5.05, 5.75, 'brick', step=0.8, braces=False, t=0.1)
    fr = k.frame('+z', 0, d / 2)
    k.door(fr, 0.7, 0.05, 1.2, 2.4, 'green', 'brick', arched=True)
    k.window(fr, 3.7, 0.9, 1.1, 1.5, shutter='green', lintel='brick')
    for u in (1.2, 3.9):
        k.window(fr, u, 3.55, 0.95, 1.9 - 0.4, shutter='green', lintel='brick')
    # véranda et balcon de bois découpé
    for x in (-0.4, 1.9, 3.7, 5.4):
        k.post(x, d / 2 + 1.6, 3.15, 0.07, 'paintw', y0=0)
    k.box(2.5, 3.1, d / 2 + 0.85, 6.1, 0.16, 1.8, 'paintw')
    k.rail((-0.4, 3.26, d / 2 + 1.68), (5.45, 3.26, d / 2 + 1.68), 0.95, 'paintw', 0.3, 0.025, mid=False)
    for x in np.arange(-0.4, 5.5, 0.26):
        k.cyl((x, 3.1, d / 2 + 1.76), (x, 2.86, d / 2 + 1.76), 0.08, 'paintw', r1=0.0, seg=4)
    for face, x in (('+x', w / 2), ('-x', -w / 2)):
        f2 = k.frame(face, x, 0)
        for u in (-2, 2):
            for y in (0.9, 3.5):
                k.window(f2, u, y, 0.95, 1.45, shutter='green', lintel='brick')
        k.fbox(f2, 0, 3.0, 0.05, d, 0.22, 0.08, 'brick')
    k.chimney(3.2, -1.0, 7.4, 2.1, 'brick')
    k.box(0, -0.3, d / 2 + 1.2, w + 0.6, 0.34, 2.6, 'paving')


@asset('ecuries_ville_du_lac', 'Écuries de « La Ville du Lac »', 'maisons', 'village')
def a(k):
    w, d = 12.0, 5.0
    k.house_body(0, 0, w, d, 2.9, 4.9, col='cream')
    k.gable_roof(0, 0, w, d, 2.9, 4.9, over=0.5, col='tile_d')
    fr = k.frame('+z', 0, d / 2)
    for u in (-4.2, -1.4, 1.4, 4.2):
        k.fbox(fr, u, 1.2, 0.04, 1.7, 2.4, 0.06, 'brick')
        k.fbox(fr, u, 0.62, 0.09, 1.35, 1.2, 0.06, 'green')
        k.fbox(fr, u, 1.74, 0.08, 1.35, 0.98, 0.04, 'black')
        for s in (-1, 1):
            k.fbox(fr, u, 0.62, 0.135, 1.65, 0.08, 0.02, 'paintw', roll=s * 40)
        k.arch(fr, u, 2.3, 0.08, 0.8, 0.1, 'brick')
    k.fbox(fr, 0, 3.0, 0.06, w, 0.14, 0.08, 'brick')
    k.box(0, 3.05, d / 2 - 0.05, 1.5, 1.35, 0.5, 'cream')
    k.gable_roof(0, d / 2 - 0.05, 1.5, 0.5, 4.4, 4.95, over=0.25, col='tile_d')
    k.door(k.frame('+z', 0, d / 2 + 0.2), 0, 3.15, 0.85, 1.05, 'wood', 'brick')
    k.box(0, -0.3, d / 2 + 1.0, w, 0.34, 2.0, 'paving')


@asset('villa_la_renardiere', '« La Renardière » (grande maison blanche art-déco basque, années 1940)', 'maisons',
       'village', note='Attribuée par la source à l\'architecte bordelais Duphil.')
def a(k):
    w, d = 13.0, 9.0
    k.house_body(0, 0, w, d, 5.9, 8.9, 4.3, 1.1, 'white')
    k.gable_roof(0, 0, w, d, 5.9, 8.9, 4.3, 1.1, over=0.7, gover=0.6)
    fr = k.frame('+z', 0, d / 2)
    for u in (-1.4, 1.4, 4.2):
        k.fbox(fr, u, 0.2, 0.04, 2.0, 0.4, 0.06, 'stone_d')
    for u in (-4.6, -2.0, 0.6):                                       # porche à trois arcades
        k.fbox(fr, u, 1.15, 0.03, 1.9, 2.3, 0.02, 'black')
        k.arch(fr, u, 2.3, 0.12, 1.05, 0.2, 'white', 14, 0.24)
        o, uu, n = fr
        c = o + uu * u + UP * 2.3 + n * 0.045
        pts = [c + uu * math.cos(t) * 0.95 + UP * math.sin(t) * 0.95 for t in np.linspace(0, math.pi, 12)]
        for p, q in zip(pts, pts[1:]):
            k.B.tri(c, p, q, k.c('black'), facing=n)
        for s in (-1, 1):
            k.fbox(fr, u + s * 1.12, 1.15, 0.12, 0.28, 2.3, 0.22, 'white')
    k.door(fr, -2.0, 0.05, 1.1, 2.2, 'red', 'red')
    k.window(fr, 4.0, 0.9, 1.9, 1.5, shutter=None, frame='red', lintel='red')
    for u in (-4.4, -1.5, 1.4, 4.3):
        k.window(fr, u, 4.0, 1.05, 1.3, shutter='red', frame='paintw')
    k.box(-0.5, 3.7, d / 2 + 0.35, 4.6, 0.14, 0.75, 'red')
    k.rail((-2.75, 3.84, d / 2 + 0.68), (1.75, 3.84, d / 2 + 0.68), 0.9, 'red', 0.35, 0.025, mid=False)
    for face, x in (('+x', w / 2), ('-x', -w / 2)):
        f2 = k.frame(face, x, 0)
        for u in (-3.0, -1.5, 0.0, 1.5, 3.0):
            k.fbox(f2, u, 5.25, 0.03, 0.16, 1.5 - abs(u) * 0.3, 0.05, 'red')
        k.fbox(f2, 0, 4.4, 0.05, 7.4, 0.18, 0.08, 'red')
        for u in (-2.2, 2.2):
            k.window(f2, u, 0.9, 1.0, 1.3, shutter='red')
            k.window(f2, u, 2.8 if u < 0 else 2.9, 0.8, 1.0, shutter='red')
    back = k.frame('-z', 0, -d / 2)
    for u in (-4, 0, 4):
        k.window(back, u, 0.9, 1.0, 1.3, shutter='red')
    k.chimney(-4.2, -0.6, 7.2, 2.4)
    k.box(0, -0.3, d / 2 + 1.1, w + 0.6, 0.36, 2.2, 'paving')


@asset('poulailler_ancien', 'Poulailler ancien (derrière la haie)', 'maisons', 'village',
       note='Représenté en poulailler perché landais ; la source ne précise pas sa forme.')
def a(k):
    for sx in (-0.75, 0.75):
        for sz in (-0.6, 0.6):
            k.box(sx, -0.3, sz, 0.16, 1.85, 0.16, 'wood_d')
            k.cyl((sx, 1.32, sz), (sx, 1.42, sz), 0.2, 'zinc', r1=0.12)
    k.box(0, 1.52, 0, 1.85, 0.12, 1.55, 'wood_d')
    k.house_body(0, 0, 1.7, 1.4, 2.65, 3.25, col='wood', skirt=-1.62)
    for face, x, z, w_ in (('+z', 0, 0.7, 1.7), ('-z', 0, -0.7, 1.7), ('+x', 0.85, 0, 1.4), ('-x', -0.85, 0, 1.4)):
        k.planks_wall(k.frame(face, x, z), w_, 1.62, 2.65, 'wood_g')
    k.gable_roof(0, 0, 1.7, 1.4, 2.68, 3.3, over=0.3, gover=0.25, col='tile', ribs=0.2)
    fr = k.frame('+z', 0, 0.7)
    k.fbox(fr, 0.2, 1.95, 0.06, 0.42, 0.55, 0.03, 'black')
    k.beam((0.2, 1.62, 0.85), (0.2, 0.05, 1.75), 0.32, 0.05, 'wood_l')
    for i in range(8):
        t = (i + 0.5) / 8
        k.box(0.2, 1.64 - 1.57 * t, 0.85 + 0.9 * t, 0.34, 0.04, 0.05, 'wood_d')
    for x, z in ((-1.4, 1.2), (1.5, 0.6)):
        k.blob((x, 0.28, z), 0.2, 0.17, 0.26, 'cloth_w' if x < 0 else 'duck_b', 8, 5)
        k.blob((x, 0.5, z + 0.2), 0.09, 0.1, 0.09, 'cloth_w' if x < 0 else 'duck_b', 6, 4)
        k.blob((x, 0.61, z + 0.2), 0.03, 0.04, 0.07, 'tomato', 5, 3)
        k.cyl((x, 0.5, z + 0.28), (x, 0.47, z + 0.38), 0.025, 'beak', r1=0.0, seg=4)
        for s in (-0.07, 0.07):
            k.cyl((x + s, 0, z), (x + s, 0.14, z), 0.012, 'beak', seg=4)


# =================================================================== 3. Espace Gemme
@asset('bergerie_espace_gemme', 'Bergerie de l\'Espace Gemme', 'espace_gemme', 'village')
def a(k):
    w, d = 14.0, 8.0
    k.box(0, -0.35, 0, w + 0.15, 0.75, d + 0.15, 'alios')
    k.house_body(0, 0, w, d, 2.3, 5.8, col='wood_d', skirt=-0.4)
    for face, x, z, wd in (('+z', 0, d / 2, w), ('-z', 0, -d / 2, w), ('+x', w / 2, 0, d), ('-x', -w / 2, 0, d)):
        fr = k.frame(face, x, z)
        k.planks_wall(fr, wd, 0.4, 2.3, 'wood_g', 0.24)
        k.timber(fr, wd, 0.4, 2.3, 'wood_d', step=2.2, braces=False, t=0.18)
    for face, x in (('+x', w / 2), ('-x', -w / 2)):
        fr = k.frame(face, x, 0)
        for u in np.arange(-3.2, 3.3, 0.26):
            h = 3.4 * (1 - abs(u) / 4.0)
            k.fbox(fr, u, 2.3 + h / 2, 0.035, 0.22, h, 0.03, 'wood_g')
    k.gable_roof(0, 0, w, d, 2.35, 5.85, over=1.1, gover=0.6)
    fr = k.frame('+z', 0, d / 2)
    k.fbox(fr, 0, 1.07, 0.07, 2.7, 2.15, 0.05, 'black')
    for s in (-1, 1):
        k.fbox(fr, s * 0.66, 1.07, 0.11, 1.26, 2.1, 0.06, 'wood')
        for roll in (-52, 52):
            k.fbox(fr, s * 0.66, 1.07, 0.155, 2.2, 0.11, 0.03, 'wood_d', roll=roll)
    for u in (-4.8, 4.8):
        k.window(fr, u, 1.0, 0.65, 0.6, frame='wood_d', sill=False)


@asset('maison_landaise_espace_gemme', 'Maison landaise au bord du plan d\'eau (Espace Gemme)', 'espace_gemme',
       'village')
def a(k):
    landes_house(k, 13.0, 8.0, 3.4, 6.0, 'torchis', 'wood_d', porch=True, shutters='red')


def still(k, onion):
    k.box(0, -0.3, 0, 1.9, 1.2, 1.9, 'brick')
    k.box(0, 0.9, 0, 2.05, 0.12, 2.05, 'stone_d')
    fr = k.frame('+z', 0, 0.95)
    k.fbox(fr, 0, 0.35, 0.02, 0.55, 0.45, 0.04, 'iron')
    k.fbox(fr, 0, 0.3, 0.05, 0.3, 0.12, 0.02, 'black')
    if onion:      # chaudière de cuivre à col de cygne + serpentin
        k.cyl((0, 1.0, 0), (0, 1.55, 0), 0.72, 'copper', r1=0.82, seg=16)
        k.blob((0, 1.55, 0), 0.82, 0.55, 0.82, 'copper', 16, 8)
        k.cyl((0, 2.0, 0), (0, 2.45, 0), 0.3, 'copper_d', r1=0.2, seg=12)
        k.blob((0, 2.55, 0), 0.27, 0.2, 0.27, 'copper', 12, 6)
        path = [(0, 2.62, 0), (0.45, 2.85, 0), (1.0, 2.75, 0), (1.55, 2.35, 0), (1.9, 1.8, 0)]
        for i, (p, q) in enumerate(zip(path, path[1:])):
            k.cyl(p, q, 0.13 - i * 0.018, 'copper', r1=0.115 - i * 0.018, seg=10)
        k.cyl((1.9, -0.1, 0), (1.9, 1.85, 0), 0.55, 'wood', seg=14)
        for y in (0.15, 0.9, 1.7):
            k.cyl((1.9, y, 0), (1.9, y + 0.07, 0), 0.575, 'iron', seg=14)
        k.disc(1.9, 1.86, 0, 0.5, 'water')
        k.cyl((2.4, 0.5, 0), (2.8, 0.4, 0), 0.04, 'copper_d')
        k.cyl((2.8, -0.05, 0), (2.8, 0.35, 0), 0.2, 'zinc', r1=0.25)
    else:          # colonne de distillation de l'essence de térébenthine
        k.cyl((0, 1.0, 0), (0, 2.2, 0), 0.65, 'copper', seg=16)
        for y in (1.05, 1.6, 2.15):
            k.cyl((0, y, 0), (0, y + 0.08, 0), 0.69, 'verdigris', seg=16)
        k.cyl((0, 2.2, 0), (0, 2.75, 0), 0.65, 'copper', r1=0.18, seg=16)
        k.cyl((0, 2.75, 0), (0, 3.5, 0), 0.16, 'copper_d', seg=10)
        k.blob((0, 3.55, 0), 0.24, 0.2, 0.24, 'copper', 12, 6)
        k.cyl((0, 3.55, 0), (-1.5, 3.0, 0), 0.08, 'copper', seg=8)
        k.box(-1.55, -0.2, 0, 0.9, 1.0, 0.9, 'brick')
        n = 90
        coil = [(-1.55 + 0.34 * math.cos(i * 0.62), 3.0 - i * 0.022, 0.34 * math.sin(i * 0.62)) for i in range(n)]
        for p, q in zip(coil, coil[1:]):
            k.cyl(p, q, 0.04, 'copper', seg=5, caps=False)
        k.cyl((-1.55, 0.8, 0), (-1.55, 1.05, 0), 0.22, 'copper_d', seg=10)


@asset('chaudiere_cuivre_distillation', 'Chaudière de cuivre à résine (distillation)', 'espace_gemme', 'gemme')
def a(k):
    still(k, True)


@asset('alambic_terebenthine', 'Alambic à essence de térébenthine', 'espace_gemme', 'gemme')
def a(k):
    still(k, False)


# =================================================================== 4. Conservatoire & gemmage
@asset('maison_conservatoire_lesgor', 'Maison landaise du Conservatoire des Landes de Gascogne', 'conservatoire',
       'cons', geo=GEO_CONS, note='La source illustre ce lieu par les « Maisons Lesgor ».')
def a(k):
    landes_house(k, 10.5, 7.0, 3.2, 5.5, 'cream', 'wood', porch=False, shutters='bluegrey', infill=True)


@asset('grange_conservatoire', 'Grange du quartier landais (Conservatoire)', 'conservatoire', 'cons2',
       geo=GEO_CONS)
def a(k):
    w, d = 9.0, 7.0
    k.house_body(0, 0, w, d, 3.1, 5.4, col='wood_d')
    for face, x, z, wd in (('+z', 0, d / 2, w), ('-z', 0, -d / 2, w), ('+x', w / 2, 0, d), ('-x', -w / 2, 0, d)):
        fr = k.frame(face, x, z)
        k.planks_wall(fr, wd, 0.0, 3.1, 'wood', 0.2)
        k.timber(fr, wd, 0.05, 3.1, 'wood_d', step=2.2, t=0.17)
    for face, x in (('+x', w / 2), ('-x', -w / 2)):
        fr = k.frame(face, x, 0)
        for u in np.arange(-3.0, 3.05, 0.22):
            h = 2.25 * (1 - abs(u) / 3.5)
            k.fbox(fr, u, 3.1 + h / 2, 0.035, 0.19, h, 0.03, 'wood')
    k.gable_roof(0, 0, w, d, 3.15, 5.45, over=0.7)
    fr = k.frame('+z', 0, d / 2)
    k.fbox(fr, 0.9, 1.35, 0.07, 3.0, 2.7, 0.04, 'black')
    k.fbox(fr, -1.35, 1.35, 0.14, 1.55, 2.7, 0.07, 'wood_l')
    for roll in (-60, 60):
        k.fbox(fr, -1.35, 1.35, 0.19, 2.9, 0.12, 0.03, 'wood_d', roll=roll)
    k.fbox(fr, 0.4, 2.82, 0.14, 5.2, 0.1, 0.08, 'iron')
    for i in range(3):
        k.blob((0.4 + i * 0.7, 0.35, d / 2 - 0.1), 0.42, 0.34, 0.42, 'reed', 8, 5, jit=0.15)


@asset('four_a_pain_conservatoire', 'Four à pain', 'conservatoire', 'cons', geo=GEO_CONS)
def a(k):
    k.box(0, -0.35, 0, 3.0, 1.2, 3.2, 'alios')
    k.box(0, 0.85, 1.45, 2.6, 0.12, 0.5, 'stone_d')
    k.blob((0, 0.9, -0.35), 1.25, 1.15, 1.3, 'brick_l', 18, 10, jit=0.02)
    k.box(0, 0.85, 0.95, 1.7, 1.35, 0.4, 'brick')
    fr = k.frame('+z', 0, 1.15)
    k.fbox(fr, 0, 1.2, 0.02, 0.62, 0.45, 0.03, 'black')
    k.arch(fr, 0, 1.42, 0.05, 0.38, 0.12, 'brick_l', 10, 0.13)
    k.chimney(0.55, 0.9, 2.15, 1.35, 'brick', 0.4)
    for sx in (-1.75, 1.75):
        for sz in (-1.75, 1.95):
            k.box(sx, -0.3, sz, 0.18, 2.85, 0.18, 'wood_d')
    for sz in (-1.75, 1.95):
        k.beam((-1.9, 2.5, sz), (1.9, 2.5, sz), 0.16, 0.18, 'wood_d')
    k.gable_roof(0, 0.1, 3.8, 3.9, 2.55, 3.8, over=0.45)
    k.beam((1.0, 0.05, 2.3), (1.35, 2.0, 1.5), 0.04, 0.04, 'wood_l')
    k.box(0.98, 0.0, 2.35, 0.34, 0.04, 0.42, 'wood_l')
    for i in range(9):
        k.cyl((-1.5, 0.14 + (i // 3) * 0.17, 1.8 + (i % 3) * 0.19 - 0.1),
              (-0.7, 0.14 + (i // 3) * 0.17, 1.8 + (i % 3) * 0.19 - 0.1), 0.085, 'bark', seg=7)


@asset('cabane_ostreicole_conservatoire', 'Cabane ostréicole', 'conservatoire', 'cons', geo=GEO_CONS)
def a(k):
    w, d = 4.6, 3.4
    k.house_body(0, 0, w, d, 2.35, 3.35, col='tar')
    for face, x, z, wd in (('+z', 0, d / 2, w), ('-z', 0, -d / 2, w), ('+x', w / 2, 0, d), ('-x', -w / 2, 0, d)):
        k.planks_wall(k.frame(face, x, z), wd, 0.0, 2.35, 'tar', 0.2)
    k.gable_roof(0, 0, w, d, 2.38, 3.4, over=0.4)
    fr = k.frame('+z', 0, d / 2)
    k.door(fr, -0.9, 0.05, 1.0, 2.05, 'cloth_g', 'paintw')
    k.window(fr, 1.0, 1.0, 0.85, 0.8, shutter='cloth_g', sill=False)
    for i in range(4):
        y = 0.12 + i * 0.16
        k.box(1.45 + (i % 2) * 0.05, y - 0.1, d / 2 + 0.75, 0.9, 0.13, 0.55, 'wood_g', ry=k.r(-8, 8))
    k.rail((-2.3, 0, d / 2 + 1.5), (-1.7, 0, d / 2 + 1.5), 0.7, 'wood_g', 0.6)
    for i in range(30):
        k.blob((-1.4 + k.r(-0.35, 0.35), 0.06 + k.r(0, 0.14), d / 2 + 0.7 + k.r(-0.3, 0.3)), 0.1, 0.04, 0.07,
               'stone_g', 5, 3, jit=0.2)


def pine_trunk(k, h):
    pts = [(0, -0.2, 0), (0.05, h * 0.3, 0), (-0.03, h * 0.62, 0.05), (0.04, h, 0)]
    rad = [0.36, 0.3, 0.25, 0.15]
    for i in range(3):
        k.cyl(pts[i], pts[i + 1], rad[i], 'bark', r1=rad[i + 1], seg=12)
    for _ in range(110):
        a_, y = k.r(0, 6.283), k.r(0.1, h * 0.7)
        if abs(math.atan2(math.cos(a_), math.sin(a_))) < 0.5 and y < 2.9:
            continue
        r_ = np.interp(y, [0, h * 0.3, h * 0.62, h], rad)
        x, z = math.sin(a_) * r_, math.cos(a_) * r_
        k.beam((x, y, z), (x, y + k.r(0.2, 0.5), z), k.r(0.05, 0.12), 0.05, 'bark_d', j=0.18)


def resin_pot(k, x, y, z, s=1.0):
    k.cyl((x, y, z), (x, y + 0.17 * s, z), 0.065 * s, 'terracotta', r1=0.095 * s, seg=12, caps=False)
    k.disc(x, y + 0.005, z, 0.065 * s, 'terracotta', seg=12)
    k.cyl((x, y + 0.16 * s, z), (x, y + 0.18 * s, z), 0.102 * s, 'terracotta', seg=12, caps=False)
    k.disc(x, y + 0.14 * s, z, 0.085 * s, 'sap', seg=12)


@asset('pin_gemme', 'Pin maritime gemmé (care et pot)', 'conservatoire', 'gemmage', geo=GEO_CONS)
def a(k):
    pine_trunk(k, 11.0)
    for i in range(16):                                           # care : bois mis à nu, en chevrons
        y = 0.75 + i * 0.125
        z = float(np.interp(y, [0, 3.3], [0.372, 0.328]))
        k.box(0.012 + 0.003 * i, y, z, 0.2, 0.125, 0.05, 'sap' if i % 2 else 'wood_l', j=0.08)
        for s in (-1, 1):
            k.beam((0.012, y + 0.02, z + 0.035), (0.012 + s * 0.09, y + 0.09, z + 0.025), 0.012, 0.008, 'wood', j=0.05)
    k.beam((-0.13, 0.76, 0.385), (0.0, 0.7, 0.43), 0.012, 0.07, 'zinc')
    k.beam((0.0, 0.7, 0.43), (0.14, 0.76, 0.385), 0.012, 0.07, 'zinc')
    resin_pot(k, 0.01, 0.48, 0.45)
    k.cyl((0.01, 0.43, 0.46), (0.01, 0.48, 0.37), 0.012, 'iron', seg=5)
    for bx, by, bz in ((1.4, 9.2, 0.4), (-1.5, 9.9, -0.3), (0.3, 10.6, -1.3), (-0.2, 10.1, 1.4)):
        k.cyl((0, by - 1.3, 0), (bx, by, bz), 0.09, 'bark_d', r1=0.04)
        k.foliage(bx, by + 0.2, bz, 1.35, 6, ('pine', 'leaf_d'), 0.45)
    k.foliage(0, 11.3, 0, 1.6, 7, ('pine', 'leaf_d'), 0.5)


@asset('pot_resine_palette', 'Pots à résine en terre cuite', 'conservatoire', 'cons2', 'typique')
def a(k):
    k.box(0, 0, 0, 1.2, 0.05, 0.8, 'wood_l')
    for x in (-0.5, 0, 0.5):
        k.box(x, -0.02, 0, 0.1, 0.03, 0.8, 'wood_d')
    for i in range(5):
        for j in range(3):
            resin_pot(k, -0.45 + i * 0.225, 0.05, -0.22 + j * 0.22)
    for i in range(3):
        resin_pot(k, -0.34 + i * 0.34, 0.24, -0.1, 1.05)
    k.beam((0.7, 0.04, 0.35), (1.0, 0.04, -0.2), 0.06, 0.012, 'zinc')


@asset('ratelier_outils_gemmeur', 'Râtelier d\'outils de gemmeur', 'conservatoire', 'gemme', 'typique',
       note="La source cite des outils de gemmeur sans les décrire.")
def a(k):
    for x in (-1.05, 1.05):
        k.box(x, -0.2, 0, 0.12, 1.75, 0.12, 'wood_d')
        k.beam((x, 0.05, -0.4), (x, 0.05, 0.4), 0.1, 0.08, 'wood_d')
    for y in (0.55, 1.45):
        k.beam((-1.15, y, 0), (1.15, y, 0), 0.1, 0.1, 'wood')
    for i, x in enumerate((-0.82, -0.42, 0.0, 0.42, 0.82)):
        top = (x, 1.75, 0.1)
        k.cyl((x + k.r(-0.05, 0.05), 0.03, 0.34), top, 0.024, 'wood_l', seg=7)
        if i in (0, 3):                                   # hapchot : fer courbe
            k.beam(top, (x + 0.16, 1.79, 0.1), 0.09, 0.035, 'iron')
            k.beam((x + 0.16, 1.79, 0.1), (x + 0.24, 1.66, 0.12), 0.07, 0.02, 'steel')
        elif i == 1:                                      # pelle à résine
            k.box(x, 1.72, 0.1, 0.18, 0.26, 0.025, 'steel')
        elif i == 2:                                      # rasclet
            k.beam((x - 0.13, 1.77, 0.1), (x + 0.13, 1.77, 0.1), 0.05, 0.03, 'iron')
            k.beam((x + 0.13, 1.77, 0.1), (x + 0.15, 1.65, 0.12), 0.035, 0.015, 'steel')
        else:                                             # pousse
            k.box(x, 1.72, 0.1, 0.07, 0.18, 0.04, 'iron')
    k.cyl((1.45, -0.02, 0.25), (1.45, 0.45, 0.25), 0.17, 'zinc', r1=0.23, seg=12, caps=False)
    k.disc(1.45, 0.38, 0.25, 0.21, 'sap')


@asset('barriques_resine', 'Barriques de résine', 'conservatoire', 'gemme', 'typique')
def a(k):
    def barrel(x, z, y=0.0, lying=False):
        prof = [(0, 0.29), (0.2, 0.35), (0.45, 0.38), (0.7, 0.35), (0.9, 0.29)]
        for (u0, r0), (u1, r1) in zip(prof, prof[1:]):
            if lying:
                k.cyl((x - 0.45 + u0, y + 0.38, z), (x - 0.45 + u1, y + 0.38, z), r0, 'wood', r1=r1, seg=14,
                      caps=u0 == 0 or u1 == 0.9)
            else:
                k.cyl((x, y + u0, z), (x, y + u1, z), r0, 'wood', r1=r1, seg=14, caps=u0 == 0 or u1 == 0.9)
        for u, r_ in ((0.05, 0.31), (0.22, 0.36), (0.68, 0.36), (0.85, 0.31)):
            if lying:
                k.cyl((x - 0.45 + u, y + 0.38, z), (x - 0.4 + u, y + 0.38, z), r_ + 0.008, 'iron', seg=14, caps=False)
            else:
                k.cyl((x, y + u, z), (x, y + u + 0.045, z), r_ + 0.008, 'iron', seg=14, caps=False)
    barrel(-0.8, 0)
    barrel(0.0, -0.15)
    barrel(-0.4, 0.62)
    barrel(1.15, 0.2, 0.04, True)
    for x in (0.85, 1.45):
        k.box(x, -0.02, 0.2, 0.1, 0.1, 0.75, 'wood_d')
    k.disc(-0.8, 0.905, 0, 0.24, 'sap')


# =================================================================== 5. Chasse et pêche au lac
def tonne(k, camo):
    """y = 0 au niveau de l'eau ; cabane flottante basse (< 20 m²) avec guichets de tir."""
    w, d = 5.2, 3.2
    k.box(0, -0.35, 0, w + 0.5, 0.55, d + 0.5, 'tar')
    k.house_body(0, 0, w, d, 1.45, 1.9, col='wood_d', skirt=-0.15)
    for face, x, z, wd in (('+z', 0, d / 2, w), ('-z', 0, -d / 2, w), ('+x', w / 2, 0, d), ('-x', -w / 2, 0, d)):
        k.planks_wall(k.frame(face, x, z), wd, 0.2, 1.45, 'wood_g' if not camo else 'brande_d', 0.2)
    k.gable_roof(0, 0, w, d, 1.48, 1.95, over=0.2, gover=0.2, col='wood_d' if not camo else 'brande_d',
                 ribs=0.28, ribcol='olive' if camo else 'wood')
    front = k.frame('+z', 0, d / 2)
    for u in (-1.7, -0.55, 0.6, 1.75):
        k.fbox(front, u, 1.05, 0.06, 0.62, 0.18, 0.03, 'black')
        k.fbox(front, u, 1.21, 0.11, 0.74, 0.07, 0.14, 'wood')
    back = k.frame('-z', 0, -d / 2)
    k.door(back, 1.3, 0.2, 0.75, 1.1, 'wood', 'wood_d')
    k.cyl((-1.6, 1.8, -0.5), (-1.6, 2.4, -0.5), 0.07, 'iron')
    if camo:
        for p0, p1 in (((-2.85, 1.85), (-2.85, -1.85)), ((2.85, -1.85), (2.85, 1.85)),
                       ((-2.85, 1.85), (-2.2, 1.85)), ((2.2, 1.85), (2.85, 1.85))):
            k.sticks((p0[0], 0.0, p0[1]), (p1[0], 0.0, p1[1]), 1.35, 44, lean=0.2, y_var=0.35)
        k.sticks((-2.8, 0.05, 1.8), (2.8, 0.05, 1.8), 0.5, 80, lean=0.2, y_var=0.5)
        for _ in range(24):
            k.foliage(k.r(-2.5, 2.5), 1.95 + k.r(-0.1, 0.1), k.r(-1.5, 1.5), 0.4, 2,
                      ('olive', 'reed', 'brande'), 0.3)
        for _ in range(16):
            a_ = k.r(0, 6.283)
            k.tuft(math.cos(a_) * 3.3, math.sin(a_) * 2.4, k.r(0.8, 1.7), 10, y0=-0.2)
    else:
        k.deck(0.2, 2.3, -3.0, -1.85, 0.24)
        for x in (0.3, 2.2):
            k.post(x, -2.95, 1.0, 0.06, 'wood_d', y0=-0.5)


@asset('tonne_chasse_bois', 'Tonne de chasse en bois', 'lac_chasse_peche', 'tonne')
def a(k):
    tonne(k, False)


@asset('tonne_chasse_camouflee', 'Tonne de chasse camouflée', 'lac_chasse_peche', 'tonne')
def a(k):
    tonne(k, True)


@asset('tonneau_affut_ancien', 'Ancien tonneau d\'affût', 'lac_chasse_peche', 'bisca')
def a(k):
    prof = [(-0.3, 0.68), (0.2, 0.82), (0.65, 0.84), (1.15, 0.72)]
    for (y0, r0), (y1, r1) in zip(prof, prof[1:]):
        k.cyl((0, y0, 0), (0, y1, 0), r0, 'wood_d', r1=r1, seg=20, caps=False)
        for i in range(20):
            a_ = i / 20 * 6.283
            k.beam((math.cos(a_) * (r0 + .008), y0, math.sin(a_) * (r0 + .008)),
                   (math.cos(a_) * (r1 + .008), y1, math.sin(a_) * (r1 + .008)), 0.018, 0.012, 'tar')
    for y, r_ in ((0.08, 0.8), (0.5, 0.855), (1.05, 0.755)):
        k.cyl((0, y, 0), (0, y + 0.08, 0), r_, 'iron', seg=20, caps=False)
    k.disc(0, 0.35, 0, 0.75, 'wood')
    k.sticks((-0.75, 1.0, 0.45), (0.75, 1.0, 0.45), 0.55, 30, lean=0.25, y_var=0.4)
    for _ in range(18):
        a_ = k.r(0, 6.283)
        k.tuft(math.cos(a_) * 1.15, math.sin(a_) * 1.15, k.r(0.7, 1.5), 9, y0=-0.2)


@asset('appelants_canards', 'Appelants sur le plan d\'eau', 'lac_chasse_peche', 'tonne')
def a(k):
    spots = [(-2.4, 0.3, 80), (-1.3, -0.5, 100), (-0.2, 0.4, 60), (0.9, -0.3, 120), (2.0, 0.5, 85),
             (0.3, 1.5, -40), (-1.8, 1.3, 20)]
    for i, (x, z, ry) in enumerate(spots):
        k.duck(x, -0.02, z, ry, i % 2 == 0)
        k.cyl((x, 0.04, z), (x + 0.1, -0.5, z - 0.1), 0.006, 'black', seg=4)
    k.beam((-2.4, -0.03, -0.1), (2.0, -0.03, 0.1), 0.01, 0.01, 'black')
    for x in (-2.8, 2.5):
        k.post(x, 0, 0.9, 0.04, 'wood_d', y0=-0.5)


@asset('nasse_anguilles_piquets', 'Nasse à anguilles : piquets et fagots de brande (50 m)', 'lac_chasse_peche',
       'nasse', note='Longueur de 50 m (deux filets) et construction décrites par la source.')
def a(k):
    L = 50.0
    n = 62
    for s in (-1, 1):
        for i in range(n):
            x = -L / 2 + L * i / (n - 1)
            k.post(x + k.r(-0.08, 0.08), s * 0.34 + k.r(-0.05, 0.05), k.r(0.9, 1.45), 0.055, 'wood_g', y0=-0.7,
                   lean=0.1)
    for i in range(0, n - 1, 3):
        x = -L / 2 + L * i / (n - 1)
        k.beam((x, 0.42 + k.r(-0.1, 0.1), -0.4), (x, 0.42 + k.r(-0.1, 0.1), 0.4), 0.05, 0.05, 'wood_d')
    for i in range(125):
        x = -L / 2 + L * (i + 0.5) / 125
        for _ in range(3):
            y, z = k.r(-0.35, 0.12), k.r(-0.24, 0.24)
            k.cyl((x - 0.35, y, z), (x + 0.35, y + k.r(-0.12, 0.12), z + k.r(-0.15, 0.15)), 0.035, 'brande_d',
                  r1=0.012, seg=4, caps=False, j=0.2)


@asset('filet_nasse_anguilles', 'Filets de nasse (cylindres de 3 m) sur chevalets', 'lac_chasse_peche', 'nasse',
       note='Cylindres de 25 à 30 cm de diamètre sur 3 m, d\'après la source.')
def a(k):
    def net(y, z):
        r_ = 0.14
        n = 13
        for i in range(n):
            x = -1.5 + 3 * i / (n - 1)
            pts = [(x, y + r_ * math.sin(t), z + r_ * math.cos(t)) for t in np.linspace(0, 6.283, 13)]
            thick = 0.022 if i % 3 == 0 else 0.007
            for p, q in zip(pts, pts[1:]):
                k.beam(p, q, thick, thick, 'wood' if i % 3 == 0 else 'brande_d')
        for t in np.linspace(0, 6.283, 14)[:-1]:
            k.beam((-1.5, y + r_ * math.sin(t), z + r_ * math.cos(t)),
                   (1.5, y + r_ * math.sin(t), z + r_ * math.cos(t)), 0.006, 0.006, 'brande_d')
            k.beam((-1.5, y + r_ * math.sin(t), z + r_ * math.cos(t)), (-1.9, y, z), 0.006, 0.006, 'brande_d')
            k.beam((1.5, y + r_ * math.sin(t), z + r_ * math.cos(t)), (1.05, y, z), 0.006, 0.006, 'brande_d')
    for x in (-1.15, 1.15):
        for z in (-0.55, 0.55):
            k.box(x, -0.2, z, 0.09, 1.15, 0.09, 'wood_d')
        k.beam((x, 0.82, -0.65), (x, 0.82, 0.65), 0.09, 0.09, 'wood')
    for z in (-0.38, 0.0, 0.38):
        net(1.0, z)


@asset('ponton_roseliere', 'Petit ponton en bois en lisière de roselière', 'lac_chasse_peche', 'village')
def a(k):
    k.deck(-0.7, 0.7, -3.5, 3.0, 0.45)
    k.deck(-1.2, 1.2, 3.0, 4.4, 0.45)
    for z in (-3.4, -1.4, 0.6, 2.9, 4.3):
        w = 1.15 if z > 2.9 else 0.68
        for x in (-w, w):
            k.cyl((x, -1.2, z), (x, 0.43 if z < 4 else 0.85, z), 0.09, 'wood_d', seg=8)
        k.beam((-w, 0.33, z), (w, 0.33, z), 0.1, 0.14, 'wood_d')
    for _ in range(90):
        s = 1 if k.r() < 0.5 else -1
        k.tuft(s * k.r(1.35, 3.0), k.r(-3.8, 2.6), k.r(0.9, 2.0), 7, y0=-0.2, rad=0.25)


@asset('poste_peche_handipeche', 'Poste de pêche aménagé « Handipêche »', 'lac_chasse_peche', 'village',
       note='La source nomme ces postes sans les décrire.')
def a(k):
    k.deck(-2.5, 2.5, 0.0, 3.6, 0.5)
    k.deck(-0.85, 0.85, -3.2, 0.0, 0.5)
    k.prism([(-5.2, 0.0), (-3.2, 0.45), (-3.2, -0.1), (-5.2, -0.1)], -0.85, 0.85, 'wood_g')
    for x in (-2.35, 0, 2.35):
        for z in (0.15, 1.8, 3.45):
            k.cyl((x, -1.2, z), (x, 0.46, z), 0.1, 'wood_d', seg=8)
    for x in (-0.75, 0.75):
        for z in (-3.1, -1.6):
            k.cyl((x, -1.2, z), (x, 0.46, z), 0.09, 'wood_d', seg=8)
    # garde-corps bas côté pêche (canne par-dessus), chasse-roue sur tout le pourtour
    k.rail((-2.45, 0.5, 3.55), (2.45, 0.5, 3.55), 0.7, 'wood', 1.2, 0.05, mid=False)
    for s in (-1, 1):
        k.rail((s * 2.45, 0.5, 0.05), (s * 2.45, 0.5, 3.55), 1.0, 'wood', 1.2, 0.05)
        k.rail((s * 0.83, 0.5, -3.2), (s * 0.83, 0.5, -0.05), 0.95, 'wood', 1.05, 0.045)
        k.beam((s * 2.35, 0.56, 0.1), (s * 2.35, 0.56, 3.45), 0.1, 0.1, 'wood_d')
    k.beam((-2.35, 0.56, 3.45), (2.35, 0.56, 3.45), 0.1, 0.1, 'wood_d')
    for x in (-1.3, 1.3):
        k.cyl((x, 1.15, 3.55), (x, 1.35, 3.55), 0.03, 'iron')
        k.cyl((x, 1.0, 3.2), (x, 2.0, 5.4), 0.014, 'black', r1=0.004, seg=5)
    k.post(2.8, -0.2, 1.7, 0.05, 'wood_d', y0=-0.5)
    fr = k.frame('-z', 2.8, -0.2)
    k.fbox(fr, 0, 1.55, 0.07, 0.6, 0.6, 0.04, 'blue')
    k.fbox(fr, 0.02, 1.68, 0.1, 0.09, 0.09, 0.02, 'paintw')
    for u, y, w_, roll in ((0.0, 1.53, 0.22, 95), (0.08, 1.44, 0.18, 0), (0.17, 1.37, 0.17, 115)):
        k.fbox(fr, u, y, 0.1, w_, 0.05, 0.02, 'paintw', roll=roll)


# =================================================================== 6. La Gourgue
@asset('passerelle_gourgue', 'Passerelle en bois sur la Gourgue', 'gourgue', 'village')
def a(k):
    n = 44
    L = 12.0

    def ay(z):
        return 0.35 + 0.65 * (1 - (2 * z / L) ** 2)
    for i in range(n):
        z = -L / 2 + L * (i + 0.5) / n
        dz = L / n
        k.beam((0, ay(z - dz / 2), z - dz / 2), (0, ay(z + dz / 2), z + dz / 2 - 0.025), 1.9, 0.06, 'wood_g', j=0.1)
    zs = np.linspace(-L / 2, L / 2, 9)
    for x in (-0.9, 0.9):
        for a_, b in zip(zs, zs[1:]):
            k.beam((x, ay(a_) - 0.15, a_), (x, ay(b) - 0.15, b), 0.16, 0.24, 'wood_d')
            k.beam((x * 1.08, ay(a_) + 1.05, a_), (x * 1.08, ay(b) + 1.05, b), 0.12, 0.09, 'wood')
            k.beam((x * 1.08, ay(a_) + 0.12, a_), (x * 1.08, ay(b) + 0.95, b), 0.07, 0.07, 'wood')
        for z in zs:
            k.box(x * 1.08, ay(z) - 0.25, z, 0.11, 1.34, 0.11, 'wood')
        for z in (-5.7, -2.2, 2.2, 5.7):
            k.cyl((x, -1.2, z), (x, ay(z) - 0.2, z), 0.12, 'wood_d')


def spring(k, kind):
    """hount sant : bassin de pierre alimenté par la source, petit édicule."""
    k.disc(0, 0.02, 0.3, 2.3, 'soil', rz=2.0, jit=0.12, seg=22)
    if kind == 'rose':                       # oratoire à niche et toiture
        k.box(0, -0.3, -0.7, 1.3, 1.9, 0.7, 'alios')
        k.gable_roof(0, -0.7, 1.3, 0.7, 1.62, 2.15, over=0.2, col='tile_d', ribs=0.22)
        fr = k.frame('+z', 0, -0.35)
        k.fbox(fr, 0, 1.0, 0.02, 0.5, 0.65, 0.03, 'black')
        k.arch(fr, 0, 1.32, 0.05, 0.3, 0.1, 'stone')
        k.cyl((0, 0.72, -0.28), (0, 1.15, -0.28), 0.12, 'rose', r1=0.07)
        k.blob((0, 1.25, -0.28), 0.075, 0.085, 0.075, 'white')
        cross(k, 0, 2.2, -0.7, 0.45, 'stone', 0.07)
        for i in range(12):
            a_ = math.radians(30 * i)
            k.box(math.cos(a_) * 0.62, -0.25, 0.5 + math.sin(a_) * 0.62, 0.34, 0.55 + k.r(-0.03, 0.03), 0.22,
                  'stone_d', ry=-30 * i + 90)
        k.disc(0, 0.2, 0.5, 0.55, 'water')
        flowers = ('rose', 'cloth_w', 'tomato')
        for i in range(14):
            k.blob((k.r(-0.5, 0.5), 0.12, k.r(-0.25, -0.05)), 0.06, 0.07, 0.06, flowers[i % 3], 5, 3)
    elif kind == 'basile':                   # bassin rectangulaire en pierre des Landes + croix
        for x, z, w_, d_ in ((0, -0.15, 1.7, 0.28), (0, 1.25, 1.7, 0.28), (-0.72, 0.55, 0.28, 1.15),
                             (0.72, 0.55, 0.28, 1.15)):
            k.box(x, -0.3, z, w_, 0.78, d_, 'alios')
            k.box(x, 0.48, z, w_ + 0.06, 0.08, d_ + 0.06, 'stone_d')
        k.disc(0, 0.3, 0.55, 0.75, 'water', rz=0.68, seg=4)
        k.box(0, -0.3, -0.55, 0.55, 1.35, 0.4, 'alios')
        k.box(0, 1.05, -0.55, 0.66, 0.12, 0.5, 'stone_d')
        cross(k, 0, 1.15, -0.55, 0.9, 'wood_d', 0.09)
        k.beam((0, 0.7, -0.36), (0, 0.55, 0.0), 0.08, 0.05, 'stone_g')
    else:                                    # source anonyme : margelle ronde moussue
        for i in range(16):
            a_ = math.radians(22.5 * i)
            k.blob((math.cos(a_) * 0.75, 0.16, 0.3 + math.sin(a_) * 0.75), 0.22, 0.24 + k.r(-0.05, 0.06), 0.2,
                   'moss' if i % 3 == 0 else 'alios', 7, 4, jit=0.2)
        k.disc(0, 0.17, 0.3, 0.7, 'water')
        k.post(0.15, -0.85, 1.35, 0.07, 'wood_d', y0=-0.3)
        cross(k, 0.15, 0.95, -0.85, 0.6, 'wood', 0.07)
        k.beam((0.55, 0.06, 0.8), (1.9, 0.03, 1.5), 0.3, 0.03, 'water')
    for _ in range(26):
        a_ = k.r(2.3, 7.2)
        x, z = math.cos(a_) * k.r(1.4, 2.1), 0.3 + math.sin(a_) * k.r(1.2, 1.8)
        k.tuft(x, z, k.r(0.3, 0.75), 9, 'veg' if k.r() < 0.6 else 'leaf_d', rad=0.2)


@asset('fontaine_sainte_rose', 'Source sainte (hount sant) Sainte-Rose', 'gourgue', 'sources')
def a(k):
    spring(k, 'rose')


@asset('fontaine_saint_basile', 'Source sainte (hount sant) Saint-Basile, chemin de la Mole', 'gourgue', 'basile')
def a(k):
    spring(k, 'basile')


@asset('fontaine_troisieme_source', 'Troisième source sainte (anonyme)', 'gourgue', 'sources')
def a(k):
    spring(k, 'anonyme')


@asset('panneau_sentier_gourgue', 'Panneau du sentier de la Gourgue', 'gourgue', 'gourgue', 'typique')
def a(k):
    fr = board(k, 0, 0, 1.5, 0.95, 0.85, roof=True)
    k.fbox(fr, 0, 1.68, 0.062, 1.3, 0.15, 0.008, 'cloth_g')
    path = [(-0.6, 0.95), (-0.35, 1.2), (-0.1, 1.08), (0.12, 1.42), (0.38, 1.3), (0.6, 1.5)]
    for (u0, y0), (u1, y1) in zip(path, path[1:]):
        ang = math.degrees(math.atan2(y1 - y0, u1 - u0))
        k.fbox(fr, (u0 + u1) / 2, (y0 + y1) / 2, 0.064, math.hypot(u1 - u0, y1 - y0), 0.045, 0.008, 'blue', roll=ang)
        k.fbox(fr, u1, y1 - 0.09, 0.066, 0.05, 0.05, 0.008, 'tomato')
    for _ in range(26):
        k.fbox(fr, k.r(-0.62, 0.62), k.r(0.93, 1.55), 0.058, 0.07, 0.05, 0.004, 'leaf_l')


# =================================================================== 7. Plages et loisirs
@asset('aire_jeux_toboggan', 'Aire de jeux : tour et toboggan', 'plages_loisirs', 'village')
def a(k):
    k.disc(0, 0.03, 0.6, 3.6, 'sand', seg=30, jit=0.05)
    for x in (-0.75, 0.75):
        for z in (-0.75, 0.75):
            k.box(x, -0.2, z, 0.14, 3.1, 0.14, 'wood')
    k.deck(-0.82, 0.82, -0.82, 0.82, 1.45, 'wood_l')
    k.gable_roof(0, 0, 1.5, 1.5, 2.85, 3.5, over=0.2, col='red', ribs=0.25)
    for p0, p1 in (((-0.75, -0.75), (0.75, -0.75)), ((-0.75, -0.75), (-0.75, 0.75))):
        k.rail((p0[0], 1.45, p0[1]), (p1[0], 1.45, p1[1]), 0.75, 'yellow', 0.25, 0.025, mid=False)
    path = [(0.8, 1.45), (1.2, 1.38), (2.4, 0.6), (3.0, 0.3), (3.5, 0.28)]
    for (z0, y0), (z1, y1) in zip(path, path[1:]):
        k.beam((0, y0, z0), (0, y1, z1), 0.62, 0.05, 'steel', j=0.02)
        for x in (-0.34, 0.34):
            k.beam((x, y0 + 0.13, z0), (x, y1 + 0.13, z1), 0.06, 0.24, 'blue')
    for x in (-0.3, 0.3):
        k.cyl((x, -0.1, 3.3), (x, 0.28, 3.3), 0.04, 'iron')
        k.beam((0.75 + 0.9, 0.0, x * 1.4), (0.78, 1.5, x * 1.4), 0.07, 0.1, 'wood_d')
    for i in range(6):
        t = (i + 0.5) / 6
        k.cyl((1.65 - 0.87 * t, 1.5 * t, -0.42), (1.65 - 0.87 * t, 1.5 * t, 0.42), 0.035, 'yellow')


@asset('aire_jeux_balancoire', 'Aire de jeux : balançoires', 'plages_loisirs', 'village', 'typique')
def a(k):
    k.disc(0, 0.03, 0, 2.9, 'sand', seg=26, jit=0.05)
    for x in (-1.9, 1.9):
        for z in (-0.95, 0.95):
            k.cyl((x * 1.08, -0.1, z), (x, 2.45, 0), 0.075, 'wood', seg=9)
    k.cyl((-2.1, 2.45, 0), (2.1, 2.45, 0), 0.09, 'wood_d', seg=10)
    for x, sw, col in ((-0.85, 0.12, 'red'), (0.85, -0.3, 'blue')):
        for dx in (-0.22, 0.22):
            k.cyl((x + dx, 2.4, 0), (x + dx, 0.55, sw), 0.012, 'iron', seg=5)
        k.box(x, 0.5, sw, 0.52, 0.06, 0.22, col)


@asset('agres_parcours_sante', 'Agrès du parcours de santé (avenue du stade)', 'plages_loisirs', 'village')
def a(k):
    k.box(0, -0.15, 0, 7.4, 0.17, 3.0, 'soil')
    for x, h in ((-3.2, 2.4), (-2.0, 2.4), (-0.8, 2.0)):
        k.post(x, 0, h + 0.1, 0.09, 'wood', y0=-0.2, seg=10)
    k.cyl((-3.2, 2.35, 0), (-2.0, 2.35, 0), 0.025, 'steel')
    k.cyl((-2.0, 1.95, 0), (-0.8, 1.95, 0), 0.025, 'steel')
    for z in (-0.28, 0.28):
        k.cyl((0.2, 1.1, z), (1.8, 1.1, z), 0.065, 'wood', seg=9)
        for x in (0.3, 1.7):
            k.post(x, z, 1.15, 0.075, 'wood_d', y0=-0.2, seg=9)
    for i, h in enumerate((0.35, 0.55, 0.75)):
        x = 2.4 + i * 0.55
        for z in (-0.6, 0.6):
            k.post(x, z, h + 0.1, 0.07, 'wood_d', y0=-0.2)
        k.cyl((x, h, -0.75), (x, h, 0.75), 0.09, 'wood', seg=10)
    board(k, -1.4, -1.25, 0.7, 0.5, 0.7)


@asset('pedalo', 'Pédalo (loisirs sur le lac)', 'plages_loisirs', 'activites')
def a(k):
    for x in (-0.62, 0.62):
        k.hull(2.9, 0.5, 0.42, -0.14, 'pl_white', x=x, sharp=0.6)
    k.box(0, 0.24, -0.15, 1.5, 0.08, 1.6, 'pl_white')
    for x in (-0.42, 0.42):
        k.box(x, 0.32, -0.55, 0.46, 0.08, 0.46, 'pl_yellow')
        k.beam((x, 0.38, -0.76), (x, 0.9, -0.95), 0.46, 0.07, 'pl_yellow')
        for z, y in ((0.28, 0.42), (0.46, 0.34)):
            k.beam((x - 0.14, y, z), (x + 0.14, y, z), 0.09, 0.05, 'pl_black')
    k.blob((0, 0.38, 0.55), 0.28, 0.2, 0.34, 'pl_blue', 10, 6)
    k.cyl((0, 0.32, -0.15), (0, 0.7, 0.02), 0.025, 'iron')
    k.blob((0, 0.72, 0.03), 0.05, 0.05, 0.05, 'pl_black')
    k.prism([(0.7, 0.28), (1.25, 0.28), (1.25, 0.31), (0.7, 0.44)], -0.62, 0.62, 'pl_blue')


@asset('pirogue_hawaienne', 'Pirogue hawaïenne à balancier (va\'a)', 'plages_loisirs', 'activites')
def a(k):
    k.hull(9.0, 0.55, 0.45, -0.15, 'pl_red', 'pl_white', n=18)
    k.hull(5.4, 0.22, 0.24, -0.08, 'pl_white', x=-1.55, z=-0.2, n=14)
    for z in (-1.7, 1.2):
        pts = [(0.25, 0.32, z), (-0.5, 0.5, z), (-1.1, 0.45, z), (-1.55, 0.17, z)]
        for p, q in zip(pts, pts[1:]):
            k.beam(p, q, 0.09, 0.06, 'wood')
    for z in (-2.5, -1.2, 0.1, 1.4, 2.7):
        k.box(0, 0.24, z, 0.44, 0.05, 0.24, 'pl_black')
    for i, z in enumerate((-2.2, 0.4, 2.3)):
        k.cyl((-0.1, 0.35, z - 0.5), (0.18, 0.36, z + 0.6), 0.018, 'wood_l')
        k.beam((0.18, 0.36, z + 0.6), (0.26, 0.36, z + 0.98), 0.2, 0.025, 'wood_l')


@asset('rack_paddles_kayaks', 'Râtelier de paddles et canoës-kayaks', 'plages_loisirs', 'activites')
def a(k):
    for x in (-1.2, 1.2):
        k.box(x, -0.2, -0.45, 0.12, 2.2, 0.12, 'wood_d')
        k.beam((x, 0.06, -0.6), (x, 0.06, 0.65), 0.12, 0.1, 'wood_d')
        for y in (0.4, 1.05, 1.7):
            k.beam((x, y, -0.45), (x, y, 0.5), 0.09, 0.09, 'wood')
    k.beam((-1.2, 1.9, -0.45), (1.2, 1.9, -0.45), 0.09, 0.1, 'wood')

    def kayak(y, z, col):
        n = 16
        for i in range(n):
            x0, x1 = -1.6 + 3.2 * i / n, -1.6 + 3.2 * (i + 1) / n
            r0, r1 = (max(0.015, 0.28 * (1 - abs(x / 1.6) ** 2.2)) for x in (x0, x1))
            k.cyl((x0, y, z), (x1, y, z), r0, col, r1=r1, seg=10, caps=False, j=0.02)
        k.blob((-0.1, y + 0.24, z), 0.36, 0.07, 0.16, 'pl_black', 10, 4)
    kayak(0.72, 0.1, 'pl_orange')
    kayak(1.37, 0.1, 'pl_yellow')
    for i, col in enumerate(('cloth_b', 'pl_white', 'cloth_g')):
        x = 1.85 + i * 0.24
        prof = [(0.02, 0.1), (0.3, 0.3), (1.2, 0.4), (2.3, 0.32), (2.75, 0.05)]
        for (y0, w0), (y1, w1) in zip(prof, prof[1:]):
            c = k.c(col, 0.02)
            za, zb = 0.35 - y0 * 0.22, 0.35 - y1 * 0.22
            for dx, face in ((0, -1), (0.09, 1)):
                k.B.quad((x + dx, y0, za - w0), (x + dx, y0, za + w0), (x + dx, y1, zb + w1), (x + dx, y1, zb - w1), c,
                         facing=np.array([face, 0, 0]))
            for s in (-1, 1):
                k.B.quad((x, y0, za + s * w0), (x + 0.09, y0, za + s * w0), (x + 0.09, y1, zb + s * w1),
                         (x, y1, zb + s * w1), c, facing=np.array([0, 0, s]))
    k.beam((1.7, 1.3, -0.35), (2.7, 1.3, -0.35), 0.08, 0.08, 'wood')
    for x in (1.72, 2.68):
        k.box(x, -0.2, -0.38, 0.09, 1.55, 0.09, 'wood_d')


# =================================================================== génération
def main():
    assert len(ASSETS) == 50, f'{len(ASSETS)} décors déclarés'
    assert len({a_['id'] for a_ in ASSETS}) == 50
    want = sys.argv[1] if len(sys.argv) > 1 else None
    OUT.mkdir(parents=True, exist_ok=True)
    manifest = []
    for item in ASSETS:
        fn = item.pop('fn')
        if want and want not in item['id']:
            continue
        k = Kit(zlib.crc32(item['id'].encode()))
        fn(k)
        path = OUT / f"{item['id']}.glb"
        stats, (lo, hi) = k.B.export(str(path), item['id'])
        item.update(
            fichier=f"models/sanguinet/{item['id']}.glb",
            dimensions_m=[round(float(v), 2) for v in (hi - lo)],
            y_min=round(float(lo[1]), 2),
            triangles=int(sum(s[1] for s in stats.values())),
            materiaux=sorted(stats),
            octets=path.stat().st_size,
        )
        manifest.append(item)
        print(f"{len(manifest):2d} {item['id']:36s} {item['triangles']:6d} tri  {item['octets'] / 1024:7.1f} Ko  "
              f"{item['dimensions_m']}")
    if not want:
        (OUT / 'manifest.json').write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding='utf-8')
    print(f'{len(manifest)} décors, {sum(m["triangles"] for m in manifest)} triangles, '
          f'{sum(m["octets"] for m in manifest) / 1048576:.2f} Mo')


if __name__ == '__main__':
    main()
