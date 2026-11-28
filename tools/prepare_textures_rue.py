"""Textures de l'avenue des Grands Lacs (couleur, relief, brillance), générées sans aucun fichier externe.
Sortie : public/textures/rue/. Les répétitions (taille d'un carreau) sont reprises dans src/surfaces.js.
Convention : « couleur » des classes teintées (enduit, tuile, bardage) = variation neutre (moyenne linéaire 0,78),
la teinte vient des modèles ; la brique porte sa vraie couleur. Asphalte : détail où 128 = 1,0."""
from pathlib import Path

import numpy as np
from PIL import Image

OUT = Path(__file__).resolve().parents[1] / 'public' / 'textures' / 'rue'
N = 1024
MEAN = 0.7794                                      # moyenne linéaire de l'enduit des monuments : teintes inchangées


def noise(seed, beta=1.0, lo=1.0, hi=1e9, sx=1.0, sy=1.0, n=N):
    """bruit raccordable (synthèse de Fourier), moyenne 0, écart-type 1 ; fréquences en cycles par image."""
    rng = np.random.default_rng(seed)
    fy = np.fft.fftfreq(n)[:, None] * n
    fx = np.fft.rfftfreq(n)[None, :] * n
    f = np.hypot(fx * sx, fy * sy)
    amp = np.where((f >= lo) & (f <= hi), 1.0 / np.maximum(f, 1.0) ** beta, 0.0)
    spec = amp * np.exp(2j * np.pi * rng.random(amp.shape))
    a = np.fft.irfft2(spec, s=(n, n))
    return (a - a.mean()) / (a.std() + 1e-9)


def srgb(lin):
    lin = np.clip(lin, 0, 1)
    return np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)


def save(name, a, size=N, q=86):
    im = Image.fromarray(np.uint8(np.clip(a, 0, 1) * 255 + 0.5))
    if size != im.width:
        im = im.resize((size, size), Image.LANCZOS)
    im.save(OUT / name, quality=q, optimize=True)


def neutral(v, tint=None):
    """image de variation -> couleur sRGB de moyenne linéaire MEAN (teinte locale facultative)."""
    rgb = np.repeat(v[..., None], 3, 2)
    if tint is not None:
        rgb = rgb * tint
    rgb = rgb * (MEAN / rgb.mean((0, 1)))
    return srgb(rgb)


def normal_map(height_m, size_u, size_v):
    """relief en mètres -> carte de normales (X = u, Y = v vers le haut de l'image)."""
    du = size_u / height_m.shape[1]
    dv = size_v / height_m.shape[0]
    dx = (np.roll(height_m, -1, 1) - np.roll(height_m, 1, 1)) / (2 * du)
    dr = (np.roll(height_m, -1, 0) - np.roll(height_m, 1, 0)) / (2 * dv)     # dérivée vers le bas de l'image
    n = np.stack([-dx, dr, np.ones_like(dx)], -1)
    n /= np.linalg.norm(n, axis=-1, keepdims=True)
    return n * 0.5 + 0.5


def rough(v):
    return np.repeat(np.clip(v, 0, 1)[..., None], 3, 2)


def write(key, color, height, size_u, size_v, roughness, q=86):
    save(f'{key}_color.jpg', color, q=q)
    save(f'{key}_normal.jpg', normal_map(height, size_u, size_v), q=90)
    save(f'{key}_rough.jpg', rough(roughness), 512, 85)


def cells(cols, rows, offset=0.0):
    """grille raccordable : indices de cellule et position locale 0..1 ; décalage d'un rang sur deux."""
    y, x = np.mgrid[0:N, 0:N] / N
    r = np.floor(y * rows).astype(int)
    xs = x * cols + (r % 2) * offset
    c = np.floor(xs).astype(int) % cols
    return c, r % rows, xs - np.floor(xs), y * rows - np.floor(y * rows)


def plaster():
    """enduit taloché : grain fin, quelques nuances larges et légères coulures ; carreau de 2 m."""
    grain, fine = noise(1, 0.35, 40, 400), noise(2, 0.9, 12, 90)
    broad, streak = noise(3, 1.6, 1, 10), noise(4, 1.4, 2, 60, sx=1.0, sy=7.0)
    v = 1 + 0.028 * grain + 0.022 * fine + 0.030 * broad - 0.022 * np.maximum(streak, 0)
    h = 0.0011 * grain + 0.0016 * fine
    write('plaster', neutral(v), h, 2.0, 2.0, 0.93 + 0.03 * fine)


def roof():
    """tuiles canal : 4 colonnes × 4 rangs ; u = colonne de la géométrie, v = 0,36 m par rang."""
    c, r, fu, fv = cells(4, 4)
    rng = np.random.default_rng(11)
    shade = rng.uniform(0.90, 1.08, (4, 4))[r, c]
    warm = rng.uniform(-0.7, 0.7, (4, 4))[r, c]
    grain, patch = noise(5, 0.7, 20, 300), noise(6, 1.5, 3, 40)
    lip = np.clip((fv - 0.86) / 0.14, 0, 1)                      # nez de la tuile (bas de l'image = égout)
    shadow = np.clip((0.12 - fv) / 0.12, 0, 1)                   # ombre portée par le rang du dessus
    v = shade * (1 + 0.06 * grain + 0.085 * patch) * (1 - 0.30 * shadow) * (1 + 0.14 * lip)
    lichen = np.clip(noise(7, 1.1, 8, 120) - 1.6, 0, 1)
    tint = np.stack([1 + 0.05 * warm, np.ones_like(warm), 1 - 0.06 * warm], -1)
    tint = tint * (1 - lichen[..., None]) + lichen[..., None] * np.array([1.14, 1.22, 0.98])
    h = 0.022 * fv + 0.0012 * grain + 0.002 * patch            # chaque rang recouvre le suivant
    write('roof', neutral(v, tint), h, 4 * 0.62, 4 * 0.36, 0.80 + 0.07 * patch)


def brick():
    """brique pleine de 22 × 6,5 cm, joints clairs ; carreau de 1,38 × 1,20 m (6 briques × 16 rangs)."""
    c, r, fu, fv = cells(6, 16, 0.5)
    rng = np.random.default_rng(21)
    pal = np.array([[182, 100, 76], [198, 117, 86], [166, 90, 72], [208, 134, 98], [156, 102, 90]]) / 255
    base = pal[rng.integers(len(pal), size=(16, 6))][r, c] * rng.uniform(0.92, 1.08, (16, 6))[r, c][..., None]
    grain, patch = noise(8, 0.5, 30, 350), noise(9, 1.3, 6, 60)
    jag = 0.0022 * noise(10, 1.0, 20, 120)
    edge_u = np.minimum(fu, 1 - fu) * (1.38 / 6) + jag * 0.4      # distance au bord, en mètres
    edge_v = np.minimum(fv, 1 - fv) * (1.20 / 16) + jag * 0.4
    inside = np.clip((np.minimum(edge_u, edge_v) - 0.0050) / 0.0025, 0, 1)[..., None]
    mortar = np.array([212, 204, 190]) / 255 * (1 + 0.05 * grain + 0.04 * patch)[..., None]
    face = base * (1 + 0.075 * grain + 0.06 * patch)[..., None]
    color = mortar * (1 - inside) + face * inside
    h = 0.006 * inside[..., 0] + 0.0009 * grain + 0.0008 * patch
    write('brick', color, h, 1.38, 1.20, 0.86 + 0.05 * grain, q=88)


def boards():
    """bardage vertical : 8 planches de 14 cm ; carreau de 1,12 × 1,12 m."""
    y, x = np.mgrid[0:N, 0:N] / N
    i = np.floor(x * 8).astype(int)
    fu = x * 8 - i
    rng = np.random.default_rng(31)
    shade = rng.uniform(0.84, 1.14, 8)[i]
    grain = noise(12, 0.9, 4, 300, sx=1.0, sy=14.0)             # fil du bois, vertical
    knots = np.clip(noise(13, 1.2, 6, 50, sx=1.0, sy=2.2) - 1.7, 0, 1)
    gap = np.clip((0.035 - np.minimum(fu, 1 - fu)) / 0.025, 0, 1)
    v = shade * (1 + 0.11 * grain) * (1 - 0.30 * knots) * (1 - 0.62 * gap)
    h = -0.006 * gap + 0.0010 * grain - 0.0015 * knots
    write('boards', neutral(v), h, 1.12, 1.12, 0.78 + 0.08 * grain)


def asphalt():
    """enrobé : granulats de 4 à 15 mm ; carreau de 3 m, détail multiplicatif (128 = 1,0)."""
    stones, fine = noise(14, 0.15, 150, 480), noise(15, 0.5, 60, 260)
    broad, patch = noise(16, 1.7, 1, 12), noise(17, 1.3, 6, 40)
    light = np.clip(stones - 1.35, 0, 2.0)
    v = 1 + 0.10 * stones + 0.06 * fine + 0.045 * broad + 0.03 * patch + 0.22 * light
    v /= v.mean()
    save('asphalt_detail.jpg', rough(v * 0.5), q=88)
    h = 0.0022 * stones + 0.0010 * fine
    save('asphalt_normal.jpg', normal_map(h, 3.0, 3.0), q=90)
    save('asphalt_rough.jpg', rough(0.86 - 0.10 * light + 0.04 * patch), 512, 85)


if __name__ == '__main__':
    OUT.mkdir(parents=True, exist_ok=True)
    for fn in (plaster, roof, brick, boards, asphalt):
        fn()
    files = sorted(OUT.glob('*.jpg'))
    print(len(files), 'images,', round(sum(f.stat().st_size for f in files) / 1024), 'Ko')
