"""Générateur reproductible de Ground Tiles PBR 512x512 sans couture (V2).

Produit 7 ensembles PBR dans public/textures_v2/ground_tiles/ :
  - lawn_meadow, pine_humus, beach_sand, gravel_verge (avec *_nrh.webp RGBA height-blended)
  - limestone_pavers, plaza_cobble, weathered_tarmac

Usage :
  python tools/build_ground_tiles_v2.py
"""
from __future__ import annotations

import pathlib
import sys
import numpy as np
from PIL import Image
from scipy.ndimage import gaussian_filter

N = 512
ROOT = pathlib.Path(__file__).resolve().parent.parent
OUT_DIR = ROOT / 'public_v2' / 'textures_v2' / 'ground_tiles'
OUT_DIR.mkdir(parents=True, exist_ok=True)


def _quintic(t: np.ndarray) -> np.ndarray:
    return t * t * t * (t * (t * 6.0 - 15.0) + 10.0)


def periodic_value_noise(size: int, freq: int, rng: np.random.Generator) -> np.ndarray:
    """Bruit de valeur 2D strictement périodique sur [0, 1]."""
    grid = rng.random((freq, freq), dtype=np.float32)
    coords = np.linspace(0.0, float(freq), size, endpoint=False, dtype=np.float32)
    ix0 = np.floor(coords).astype(np.int32) % freq
    ix1 = (ix0 + 1) % freq
    fx = _quintic(coords - np.floor(coords))
    g00 = grid[ix0[:, None], ix0[None, :]]
    g10 = grid[ix0[:, None], ix1[None, :]]
    g01 = grid[ix1[:, None], ix0[None, :]]
    g11 = grid[ix1[:, None], ix1[None, :]]
    top = g00 * (1.0 - fx[None, :]) + g10 * fx[None, :]
    bot = g01 * (1.0 - fx[None, :]) + g11 * fx[None, :]
    return top * (1.0 - fx[:, None]) + bot * fx[:, None]


def periodic_fbm(
    size: int,
    base_freq: int = 4,
    octaves: int = 5,
    persistence: float = 0.52,
    seed: int = 1,
) -> np.ndarray:
    rng = np.random.default_rng(seed)
    acc = np.zeros((size, size), dtype=np.float32)
    amp = 1.0
    norm = 0.0
    for k in range(octaves):
        freq = min(size // 2, base_freq * (2 ** k))
        acc += amp * periodic_value_noise(size, freq, rng)
        norm += amp
        amp *= persistence
    out = acc / max(norm, 1e-6)
    return np.clip(out, 0.0, 1.0)


def periodic_voronoi(
    size: int,
    cells_x: int,
    cells_y: int,
    jitter: float = 0.78,
    seed: int = 10,
    warp_u: np.ndarray | None = None,
    warp_v: np.ndarray | None = None,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Voronoï toroïdal exact sur [0, 1]^2 -> (f1, f2_minus_f1, cell_hash)."""
    rng = np.random.default_rng(seed)
    n_cells = cells_x * cells_y
    pts_x = np.empty(n_cells, dtype=np.float32)
    pts_y = np.empty(n_cells, dtype=np.float32)
    hashes = rng.random(n_cells, dtype=np.float32)
    idx = 0
    for j in range(cells_y):
        for i in range(cells_x):
            ox = (i + 0.5 + (rng.random() - 0.5) * jitter) / cells_x
            oy = (j + 0.5 + (rng.random() - 0.5) * jitter) / cells_y
            pts_x[idx] = ox % 1.0
            pts_y[idx] = oy % 1.0
            idx += 1

    lin = np.linspace(0.0, 1.0, size, endpoint=False, dtype=np.float32)
    u = np.broadcast_to(lin[None, :], (size, size)).copy()
    v = np.broadcast_to(lin[:, None], (size, size)).copy()
    if warp_u is not None:
        u = (u + warp_u) % 1.0
    if warp_v is not None:
        v = (v + warp_v) % 1.0

    # Évaluation rapide via voisinage 3x3 des cellules sur grille stratifiée
    cell_u = (np.floor(u * cells_x).astype(np.int32)) % cells_x
    cell_v = (np.floor(v * cells_y).astype(np.int32)) % cells_y
    d1 = np.full((size, size), 1e6, dtype=np.float32)
    d2 = np.full((size, size), 1e6, dtype=np.float32)
    cid = np.zeros((size, size), dtype=np.float32)

    pts_xg = pts_x.reshape(cells_y, cells_x)
    pts_yg = pts_y.reshape(cells_y, cells_x)
    hash_g = hashes.reshape(cells_y, cells_x)

    for dv in (-1, 0, 1):
        nv = (cell_v + dv) % cells_y
        for du in (-1, 0, 1):
            nu = (cell_u + du) % cells_x
            px = pts_xg[nv, nu]
            py = pts_yg[nv, nu]
            dx = np.abs(u - px)
            dx = np.minimum(dx, 1.0 - dx)
            dy = np.abs(v - py)
            dy = np.minimum(dy, 1.0 - dy)
            dist = np.sqrt(dx * dx + dy * dy)
            h = hash_g[nv, nu]
            m1 = dist < d1
            d2 = np.where(m1, d1, np.minimum(d2, dist))
            d1 = np.where(m1, dist, d1)
            cid = np.where(m1, h, cid)

    scale = float(np.sqrt(cells_x * cells_y))
    return d1 * scale, (d2 - d1) * scale, cid


def smoothstep(edge0: float, edge1: float, x: np.ndarray) -> np.ndarray:
    t = np.clip((x - edge0) / (edge1 - edge0), 0.0, 1.0)
    return t * t * (3.0 - 2.0 * t)


def height_to_normal(h: np.ndarray, strength: float = 3.2, aa_sigma: float = 0.52) -> np.ndarray:
    """Calcule une normal map OpenGL (+Y haut en UV Three.js) sans couture via Scharr toroïdal."""
    h = h.astype(np.float32)
    if aa_sigma > 0.0:
        h = gaussian_filter(h, sigma=aa_sigma, mode='wrap')
    # Dérivée horizontale (+col = +u) et verticale (+row = -v)
    gx = (
        3.0 * (np.roll(np.roll(h, -1, 1), 1, 0) - np.roll(np.roll(h, 1, 1), 1, 0))
        + 10.0 * (np.roll(h, -1, 1) - np.roll(h, 1, 1))
        + 3.0 * (np.roll(np.roll(h, -1, 1), -1, 0) - np.roll(np.roll(h, 1, 1), -1, 0))
    ) / 32.0
    gy = (
        3.0 * (np.roll(np.roll(h, -1, 0), 1, 1) - np.roll(np.roll(h, 1, 0), 1, 1))
        + 10.0 * (np.roll(h, -1, 0) - np.roll(h, 1, 0))
        + 3.0 * (np.roll(np.roll(h, -1, 0), -1, 1) - np.roll(np.roll(h, 1, 0), -1, 1))
    ) / 32.0
    nx = -gx * strength
    ny = gy * strength
    nz = np.ones_like(h)
    inv = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    nrm = np.stack([nx * inv * 0.5 + 0.5, ny * inv * 0.5 + 0.5, nz * inv * 0.5 + 0.5], axis=-1)
    return np.clip(nrm, 0.0, 1.0)


def stamp_toroidal_strokes(
    size: int,
    count: int,
    len_range: tuple[float, float],
    width_range: tuple[float, float],
    angle_center: float | None,
    angle_spread: float,
    seed: int,
    curvature: float = 0.18,
    blur_sigma: float = 0.65,
) -> tuple[np.ndarray, np.ndarray, np.ndarray]:
    """Trace des brins ou aiguilles toroïdaux vectorisés -> (density, height_field, tint_id)."""
    rng = np.random.default_rng(seed)
    den = np.zeros((size, size), dtype=np.float32)
    hmap = np.zeros((size, size), dtype=np.float32)
    tint = np.zeros((size, size), dtype=np.float32)

    cx = rng.uniform(0.0, size, count)
    cy = rng.uniform(0.0, size, count)
    if angle_center is None:
        ang = rng.uniform(0.0, 2.0 * np.pi, count)
    else:
        ang = angle_center + rng.normal(0.0, angle_spread, count)
    lengths = rng.uniform(len_range[0], len_range[1], count)
    widths = rng.uniform(width_range[0], width_range[1], count)
    curves = rng.uniform(-curvature, curvature, count)
    hvals = rng.uniform(0.45, 1.0, count)
    tvals = rng.random(count)

    # Échantillonnage discret le long de chaque courbe (rapide & vectorisé)
    steps = 11
    ts = np.linspace(-0.5, 0.5, steps, dtype=np.float32)[None, :]  # (1, S)
    perp_x = -np.sin(ang)[:, None]
    perp_y = np.cos(ang)[:, None]
    dir_x = np.cos(ang)[:, None]
    dir_y = np.sin(ang)[:, None]
    bend = (1.0 - 4.0 * ts * ts) * (curves * lengths)[:, None]
    px = (cx[:, None] + dir_x * (ts * lengths[:, None]) + perp_x * bend)
    py = (cy[:, None] + dir_y * (ts * lengths[:, None]) + perp_y * bend)

    # Profil d'épaisseur le long du brin (plus fin à la pointe)
    taper = (1.0 - 0.55 * (ts + 0.5)).astype(np.float32)
    rad = np.maximum(0.6, widths[:, None] * taper)

    # Rasterisation par décalages sous-pixelliques [-1, 0, +1]
    ix = np.rint(px).astype(np.int32)
    iy = np.rint(py).astype(np.int32)
    val_h = hvals[:, None] * (0.65 + 0.35 * (ts + 0.5))
    val_t = np.broadcast_to(tvals[:, None], ix.shape)
    val_d = np.clip(rad * 0.65, 0.35, 1.0)

    for ox in (-1, 0, 1):
        for oy in (-1, 0, 1):
            w_sub = 1.0 if (ox == 0 and oy == 0) else 0.42
            tx = (ix + ox) % size
            ty = (iy + oy) % size
            if ox != 0 or oy != 0:
                mask = (rad > 0.92)
                tx = tx[mask]
                ty = ty[mask]
                vh = val_h[mask] * w_sub
                vt = val_t[mask]
                vd = val_d[mask] * w_sub
            else:
                tx = tx.ravel()
                ty = ty.ravel()
                vh = val_h.ravel()
                vt = val_t.ravel()
                vd = val_d.ravel()
            np.maximum.at(hmap, (ty, tx), vh)
            np.add.at(den, (ty, tx), vd)
            np.maximum.at(tint, (ty, tx), vt)

    if blur_sigma > 0.0:
        hmap = gaussian_filter(hmap, sigma=blur_sigma, mode='wrap')
        den = gaussian_filter(den, sigma=blur_sigma * 1.1, mode='wrap')
    den = np.clip(den / max(np.percentile(den, 98), 1.0), 0.0, 1.0)
    return den, np.clip(hmap, 0.0, 1.0), tint


def build_lawn_meadow() -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    soil = periodic_fbm(N, 6, 5, 0.55, seed=101)
    macro = periodic_fbm(N, 3, 4, 0.58, seed=102)
    micro = periodic_fbm(N, 24, 3, 0.50, seed=103)

    # Deux couches de brins d'herbe multi-échelles sans direction imposée (naturel vue 360°)
    d1, h1, t1 = stamp_toroidal_strokes(N, 14500, (8.0, 17.0), (0.75, 1.35), None, 1.0, seed=111, curvature=0.22, blur_sigma=0.58)
    d2, h2, t2 = stamp_toroidal_strokes(N, 8500, (4.5, 10.5), (0.65, 1.10), None, 1.0, seed=112, curvature=0.26, blur_sigma=0.50)
    # Brins secs / paille estivale des Landes
    d_dry, h_dry, _ = stamp_toroidal_strokes(N, 2600, (7.0, 14.0), (0.65, 1.00), None, 1.0, seed=113, curvature=0.22, blur_sigma=0.55)

    # Trèfle & petites touffes
    f1, _, _ = periodic_voronoi(N, 14, 14, 0.82, seed=115)
    clover = smoothstep(0.55, 0.15, f1) * smoothstep(0.42, 0.72, macro)

    height = np.clip(soil * 0.18 + h1 * 0.54 + h2 * 0.34 + h_dry * 0.14, 0.0, 1.0)
    humus_col = np.array([0.33, 0.29, 0.19], dtype=np.float32)
    grass_deep = np.array([0.32, 0.41, 0.18], dtype=np.float32)
    grass_mid = np.array([0.45, 0.54, 0.24], dtype=np.float32)
    grass_tip = np.array([0.57, 0.63, 0.30], dtype=np.float32)
    straw_col = np.array([0.70, 0.61, 0.36], dtype=np.float32)
    clover_col = np.array([0.36, 0.49, 0.21], dtype=np.float32)

    blade_mix = np.clip(h1 * 0.62 + t1 * 0.38, 0.0, 1.0)[..., None]
    blade_rgb = grass_deep * (1.0 - blade_mix) + grass_mid * blade_mix
    blade_rgb = blade_rgb * (1.0 - (h2[..., None] * 0.48)) + grass_tip * (h2[..., None] * 0.48)

    cov = smoothstep(0.06, 0.60, d1 * 0.78 + d2 * 0.58)[..., None]
    rgb = humus_col * (0.80 + 0.34 * soil[..., None]) * (1.0 - cov) + blade_rgb * cov
    rgb = rgb * (1.0 - clover[..., None] * 0.34) + clover_col * (clover[..., None] * 0.34)
    dry_cov = smoothstep(0.16, 0.70, d_dry)[..., None] * (0.48 + 0.52 * macro[..., None])
    rgb = rgb * (1.0 - dry_cov * 0.58) + straw_col * (dry_cov * 0.58)

    # AO subtil à la racine + variation micro naturelle
    ao = 0.78 + 0.22 * smoothstep(0.10, 0.70, height)
    rgb *= ao[..., None] * (0.90 + 0.20 * micro[..., None]) * (0.92 + 0.16 * macro[..., None])

    rough = np.clip(0.95 - 0.12 * smoothstep(0.30, 0.90, height) + 0.05 * (1.0 - cov[..., 0]), 0.76, 0.97)
    nrm = height_to_normal(height, strength=5.0)
    return np.clip(rgb, 0.0, 1.0), nrm, rough, height


def build_pine_humus() -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    sand_n = periodic_fbm(N, 8, 5, 0.55, seed=201)
    humus_n = periodic_fbm(N, 6, 4, 0.58, seed=202)
    micro = periodic_fbm(N, 32, 3, 0.48, seed=203)

    # Aiguilles de pin maritime en couches (brun dessous, roux-ambré & doré dessus)
    d1, h1, t1 = stamp_toroidal_strokes(N, 10500, (10.0, 21.0), (0.75, 1.15), None, 1.0, seed=211, curvature=0.07, blur_sigma=0.52)
    d2, h2, t2 = stamp_toroidal_strokes(N, 7800, (11.0, 24.0), (0.70, 1.05), None, 1.0, seed=212, curvature=0.06, blur_sigma=0.48)

    # Éclats d'écorce & petits cônes
    f1, _, cid = periodic_voronoi(N, 12, 12, 0.85, seed=214)
    bark_mask = smoothstep(0.28, 0.12, f1) * (cid > 0.72)

    height = np.clip(sand_n * 0.20 + humus_n * 0.14 + h1 * 0.36 + h2 * 0.44 + bark_mask * 0.35, 0.0, 1.0)

    sand_col = np.array([0.69, 0.61, 0.47], dtype=np.float32)
    dark_humus = np.array([0.30, 0.23, 0.16], dtype=np.float32)
    needle_old = np.array([0.46, 0.31, 0.19], dtype=np.float32)
    needle_warm = np.array([0.62, 0.42, 0.24], dtype=np.float32)
    bark_col = np.array([0.36, 0.26, 0.20], dtype=np.float32)

    sand_patch = smoothstep(0.46, 0.78, humus_n * 0.58 + sand_n * 0.42)[..., None]
    base = dark_humus * (1.0 - sand_patch * 0.68) + sand_col * (sand_patch * 0.68)

    c1 = smoothstep(0.12, 0.70, d1)[..., None]
    c2 = smoothstep(0.12, 0.70, d2)[..., None]
    rgb = base * (1.0 - c1 * 0.74) + (needle_old * (0.85 + 0.30 * t1[..., None])) * (c1 * 0.74)
    rgb = rgb * (1.0 - c2 * 0.78) + (needle_warm * (0.82 + 0.34 * t2[..., None])) * (c2 * 0.78)
    rgb = rgb * (1.0 - bark_mask[..., None] * 0.75) + bark_col * (bark_mask[..., None] * 0.75)

    ao = 0.76 + 0.24 * smoothstep(0.10, 0.72, height)
    rgb *= ao[..., None] * (0.90 + 0.20 * micro[..., None])

    rough = np.clip(0.95 - 0.14 * smoothstep(0.35, 0.90, h2) - 0.05 * bark_mask, 0.76, 0.97)
    nrm = height_to_normal(height, strength=5.4)
    return np.clip(rgb, 0.0, 1.0), nrm, rough, height


def build_beach_sand() -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    lin = np.linspace(0.0, 2.0 * np.pi, N, endpoint=False, dtype=np.float32)
    u = np.broadcast_to(lin[None, :], (N, N))
    v = np.broadcast_to(lin[:, None], (N, N))

    warp1 = periodic_fbm(N, 4, 4, 0.55, seed=301)
    warp2 = periodic_fbm(N, 6, 4, 0.52, seed=302)
    grain = periodic_fbm(N, 64, 3, 0.58, seed=303)
    rng = np.random.default_rng(304)
    specks = rng.random((N, N), dtype=np.float32)
    shell_light = (specks > 0.992).astype(np.float32)
    mineral_dark = (specks < 0.012).astype(np.float32)

    # Rides éoliennes asymétriques strictement périodiques (10 cycles)
    phase = 10.0 * u + 2.0 * v + (warp1 - 0.5) * 4.2 + (warp2 - 0.5) * 1.4
    ripple = 0.5 + 0.5 * np.sin(phase)
    ripple = np.power(ripple, 0.75) * 0.65 + (0.5 + 0.5 * np.sin(phase * 2.0 - 0.8)) * 0.20

    height = np.clip(ripple * 0.56 + warp1 * 0.24 + grain * 0.20, 0.0, 1.0)

    sand_crest = np.array([0.84, 0.76, 0.59], dtype=np.float32)
    sand_trough = np.array([0.74, 0.65, 0.49], dtype=np.float32)
    rgb = sand_trough * (1.0 - ripple[..., None]) + sand_crest * ripple[..., None]
    rgb *= 0.93 + 0.14 * grain[..., None]
    rgb = rgb * (1.0 - shell_light[..., None] * 0.45) + np.array([0.93, 0.89, 0.80], dtype=np.float32) * (shell_light[..., None] * 0.45)
    rgb = rgb * (1.0 - mineral_dark[..., None] * 0.35) + np.array([0.46, 0.40, 0.32], dtype=np.float32) * (mineral_dark[..., None] * 0.35)

    rough = np.clip(0.86 - 0.08 * ripple + (grain - 0.5) * 0.06, 0.72, 0.90)
    nrm = height_to_normal(height, strength=4.6)
    return np.clip(rgb, 0.0, 1.0), nrm, rough, height


def build_gravel_verge() -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    wu = (periodic_fbm(N, 8, 3, 0.5, seed=401) - 0.5) * 0.018
    wv = (periodic_fbm(N, 8, 3, 0.5, seed=402) - 0.5) * 0.018
    f1_c, e_c, cid_c = periodic_voronoi(N, 20, 20, 0.86, seed=403, warp_u=wu, warp_v=wv)
    f1_f, e_f, cid_f = periodic_voronoi(N, 42, 42, 0.88, seed=404, warp_u=wu * 0.5, warp_v=wv * 0.5)
    dirt = periodic_fbm(N, 6, 5, 0.55, seed=405)
    speck = periodic_fbm(N, 48, 3, 0.52, seed=406)

    # Masques cailloux avec bords arrondis et sélection aléatoire (certains cailloux absents -> liant sableux visible)
    stone_c = smoothstep(0.14, 0.42, e_c) * (cid_c > 0.22)
    dome_c = np.sqrt(np.clip(1.0 - (f1_c / 0.78) ** 2, 0.0, 1.0)) * stone_c

    stone_f = smoothstep(0.10, 0.36, e_f) * (cid_f > 0.16)
    dome_f = np.sqrt(np.clip(1.0 - (f1_f / 0.76) ** 2, 0.0, 1.0)) * stone_f

    height = np.clip(dirt * 0.22 + dome_f * 0.40 + dome_c * 0.56, 0.0, 1.0)

    binder_col = np.array([0.48, 0.43, 0.34], dtype=np.float32)
    # Palette naturelle calcaire landais / gravier roulé (crème, ocre doux, gris ardoise)
    p_warm = np.array([0.74, 0.68, 0.57], dtype=np.float32)
    p_pale = np.array([0.80, 0.77, 0.70], dtype=np.float32)
    p_cool = np.array([0.56, 0.56, 0.54], dtype=np.float32)

    sel_c = cid_c[..., None]
    col_c = np.where(sel_c < 0.48, p_warm, np.where(sel_c < 0.76, p_pale, p_cool))
    col_c = col_c * (0.86 + 0.24 * speck[..., None])

    sel_f = cid_f[..., None]
    col_f = np.where(sel_f < 0.50, p_warm * 0.94, np.where(sel_f < 0.80, p_pale * 0.95, p_cool * 0.92))
    col_f = col_f * (0.88 + 0.22 * speck[..., None])

    rgb = binder_col * (0.82 + 0.32 * dirt[..., None])
    m_f = np.clip(stone_f, 0.0, 1.0)[..., None]
    rgb = rgb * (1.0 - m_f) + col_f * m_f
    m_c = np.clip(stone_c, 0.0, 1.0)[..., None]
    rgb = rgb * (1.0 - m_c) + col_c * m_c

    # AO marqué entre les graviers
    ao = 0.66 + 0.34 * smoothstep(0.12, 0.64, height)
    rgb *= ao[..., None]

    rough = np.clip(0.94 - 0.18 * m_c[..., 0] - 0.12 * m_f[..., 0] + (speck - 0.5) * 0.06, 0.68, 0.96)
    nrm = height_to_normal(height, strength=4.2)
    return np.clip(rgb, 0.0, 1.0), nrm, rough, height


def build_limestone_pavers() -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Dalles calcaires sciées à joints croisés + chanfreins nets pour trottoirs."""
    rows, cols = 4, 4
    lin = np.linspace(0.0, 1.0, N, endpoint=False, dtype=np.float32)
    u = np.broadcast_to(lin[None, :], (N, N))
    v = np.broadcast_to(lin[:, None], (N, N))

    v_cell = v * rows
    row_i = np.floor(v_cell).astype(np.int32) % rows
    vf = v_cell - np.floor(v_cell)

    # Joint quinconce d'un demi-module par rangée
    u_shift = np.where((row_i % 2) == 1, 0.5 / cols, 0.0)
    u_cell = ((u + u_shift) % 1.0) * cols
    col_i = np.floor(u_cell).astype(np.int32) % cols
    uf = u_cell - np.floor(u_cell)

    # Identifiant unique de dalle strictement périodique
    slab_hash = (((row_i * 73 + col_i * 151) ^ (row_i * 29)) % 97) / 96.0

    # Distance au bord (en coordonnées normalisées de dalle : U ~ 2x plus large que V visuellement)
    du = np.minimum(uf, 1.0 - uf)
    dv = np.minimum(vf, 1.0 - vf)
    border = np.minimum(du * 1.15, dv)

    # Joint en creux net + chanfrein doux (bevel)
    noise_edge = (periodic_fbm(N, 12, 3, 0.5, seed=501) - 0.5) * 0.012
    bevel = smoothstep(0.024, 0.072, border + noise_edge)
    joint_mask = 1.0 - smoothstep(0.016, 0.032, border + noise_edge * 0.6)

    stone_grain = periodic_fbm(N, 8, 5, 0.52, seed=502)
    sediment = periodic_fbm(N, 24, 4, 0.55, seed=503)
    pitting = periodic_fbm(N, 48, 3, 0.50, seed=504)
    moss_n = periodic_fbm(N, 6, 4, 0.55, seed=505)

    # Micro-creux sédimentaires réalistes
    pits = smoothstep(0.28, 0.16, pitting) * 0.14
    height = np.clip(0.14 + bevel * 0.78 + (stone_grain - 0.5) * 0.10 + (sediment - 0.5) * 0.06 - pits, 0.0, 1.0)

    # Couleur calcaire chaud des Landes avec variation par dalle
    warm_lime = np.array([0.79, 0.75, 0.67], dtype=np.float32)
    cool_lime = np.array([0.73, 0.71, 0.66], dtype=np.float32)
    mortar_col = np.array([0.36, 0.34, 0.30], dtype=np.float32)
    moss_col = np.array([0.33, 0.37, 0.25], dtype=np.float32)

    sh = slab_hash[..., None]
    slab_col = cool_lime * (1.0 - sh) + warm_lime * sh
    slab_col *= (0.93 + 0.14 * sh) * (0.91 + 0.16 * stone_grain[..., None]) * (0.95 + 0.10 * sediment[..., None])
    # Légère patine claire sur l'arête du chanfrein
    chamfer_hi = smoothstep(0.025, 0.060, border) * (1.0 - smoothstep(0.060, 0.11, border))
    slab_col *= 1.0 + chamfer_hi[..., None] * 0.05

    mortar_mix = mortar_col * (0.85 + 0.30 * sediment[..., None])
    moss_in_joint = joint_mask * smoothstep(0.56, 0.80, moss_n) * 0.45
    mortar_mix = mortar_mix * (1.0 - moss_in_joint[..., None]) + moss_col * moss_in_joint[..., None]

    rgb = slab_col * (1.0 - joint_mask[..., None]) + mortar_mix * joint_mask[..., None]
    # Assombrissement AO au pied du joint
    rgb *= (0.76 + 0.24 * smoothstep(0.015, 0.065, border))[..., None]

    rough = np.clip(0.75 + 0.18 * joint_mask + (stone_grain - 0.5) * 0.10 + pits * 0.4, 0.64, 0.96)
    nrm = height_to_normal(height, strength=3.4)
    return np.clip(rgb, 0.0, 1.0), nrm, rough, height


def build_plaza_cobble() -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Pavés de village (parvis église / mairie) en pierre naturelle bombée + joints sable."""
    wu = (periodic_fbm(N, 8, 3, 0.5, seed=601) - 0.5) * 0.024
    wv = (periodic_fbm(N, 8, 3, 0.5, seed=602) - 0.5) * 0.024
    f1, edge, cid = periodic_voronoi(N, 9, 12, 0.42, seed=603, warp_u=wu, warp_v=wv)
    grain = periodic_fbm(N, 12, 5, 0.54, seed=604)
    micro = periodic_fbm(N, 36, 3, 0.52, seed=605)

    cobble_mask = smoothstep(0.08, 0.24, edge)
    # Dôme bombé usé par le passage
    crown = np.power(smoothstep(0.06, 0.42, edge), 0.58)
    cobble_h = crown * 0.72 + (grain - 0.5) * 0.12 + (micro - 0.5) * 0.06
    mortar_h = 0.08 + micro * 0.10
    height = np.clip(mortar_h * (1.0 - cobble_mask) + (0.20 + cobble_h) * cobble_mask, 0.0, 1.0)

    # Mélange naturel : grès beige chaud, granit gris clair, basalte doux
    c_sandstone = np.array([0.71, 0.65, 0.56], dtype=np.float32)
    c_granite = np.array([0.62, 0.61, 0.59], dtype=np.float32)
    c_slate = np.array([0.48, 0.49, 0.51], dtype=np.float32)
    c_warm_ochre = np.array([0.67, 0.56, 0.46], dtype=np.float32)
    mortar_col = np.array([0.34, 0.31, 0.26], dtype=np.float32)

    s = cid[..., None]
    stone_col = np.where(
        s < 0.30, c_sandstone,
        np.where(s < 0.65, c_granite, np.where(s < 0.86, c_slate, c_warm_ochre))
    )
    stone_col *= (0.88 + 0.22 * grain[..., None]) * (0.93 + 0.14 * micro[..., None])

    rgb = mortar_col * (0.84 + 0.32 * micro[..., None]) * (1.0 - cobble_mask[..., None]) + stone_col * cobble_mask[..., None]
    # AO profond dans les joints
    ao = 0.64 + 0.36 * smoothstep(0.06, 0.36, height)
    rgb *= ao[..., None]

    # Les sommets usés des pavés sont plus lisses (0.58) que les joints sableux (0.94)
    rough = np.clip(0.94 - 0.34 * crown * cobble_mask + (grain - 0.5) * 0.08, 0.56, 0.96)
    nrm = height_to_normal(height, strength=4.4)
    return np.clip(rgb, 0.0, 1.0), nrm, rough, height


def build_weathered_tarmac() -> tuple[np.ndarray, np.ndarray, np.ndarray, np.ndarray]:
    """Enrobé urbain patiné pour parkings et cours (granulats fins + micro-fissures)."""
    macro = periodic_fbm(N, 4, 4, 0.56, seed=701)
    mid = periodic_fbm(N, 16, 4, 0.52, seed=702)
    f1, _, cid = periodic_voronoi(N, 52, 52, 0.90, seed=703)

    # Légère micro-fissure sinueuse périodique très discrète
    warp_c = periodic_fbm(N, 8, 4, 0.55, seed=704)
    lin = np.linspace(0.0, 1.0, N, endpoint=False, dtype=np.float32)
    u = np.broadcast_to(lin[None, :], (N, N))
    v = np.broadcast_to(lin[:, None], (N, N))
    dv = np.abs(v + (warp_c - 0.5) * 0.22 - 0.42)
    dv = np.minimum(dv, 1.0 - dv)
    crack = smoothstep(0.006, 0.001, dv) * smoothstep(0.45, 0.85, np.sin(u * 2.0 * np.pi) * 0.5 + 0.5)

    pebble = smoothstep(0.75, 0.15, f1)
    height = np.clip(0.42 + macro * 0.12 + mid * 0.14 + pebble * 0.28 - crack * 0.22, 0.0, 1.0)

    base = np.array([0.33, 0.35, 0.38], dtype=np.float32)
    spec_light = np.array([0.48, 0.49, 0.50], dtype=np.float32)
    spec_warm = np.array([0.44, 0.41, 0.38], dtype=np.float32)
    stone_pick = np.where((cid > 0.72)[..., None], spec_light, np.where((cid < 0.24)[..., None], spec_warm, base * 0.88))

    rgb = base * (0.86 + 0.22 * macro[..., None] + 0.12 * (mid[..., None] - 0.5))
    rgb = rgb * (1.0 - pebble[..., None] * 0.42) + stone_pick * (pebble[..., None] * 0.42)
    rgb *= (1.0 - crack[..., None] * 0.22)

    rough = np.clip(0.86 - 0.14 * pebble + (macro - 0.5) * 0.14 + crack * 0.10, 0.64, 0.95)
    nrm = height_to_normal(height, strength=3.0)
    return np.clip(rgb, 0.0, 1.0), nrm, rough, height


def to_u8(arr: np.ndarray) -> np.ndarray:
    return np.clip(np.rint(arr * 255.0), 0, 255).astype(np.uint8)


def save_tile(
    name: str,
    rgb: np.ndarray,
    nrm: np.ndarray,
    rough: np.ndarray,
    height: np.ndarray,
    pack_nrh: bool,
) -> dict[str, float]:
    albedo_img = Image.fromarray(to_u8(rgb), mode='RGB')
    normal_img = Image.fromarray(to_u8(nrm), mode='RGB')
    rough_u8 = to_u8(rough)
    rough_img = Image.fromarray(np.stack([rough_u8, rough_u8, rough_u8], axis=-1), mode='RGB')

    p_alb = OUT_DIR / f'{name}_albedo.webp'
    p_nrm = OUT_DIR / f'{name}_normal.webp'
    p_rgh = OUT_DIR / f'{name}_rough.webp'

    albedo_img.save(p_alb, format='WEBP', quality=86, method=6)
    normal_img.save(p_nrm, format='WEBP', quality=88, method=6)
    rough_img.save(p_rgh, format='WEBP', quality=84, method=6)

    stats = {
        'albedo_kb': p_alb.stat().st_size / 1024.0,
        'normal_kb': p_nrm.stat().st_size / 1024.0,
        'rough_kb': p_rgh.stat().st_size / 1024.0,
    }

    if pack_nrh:
        # Remapper height dans [44..255] pour éviter toute altération RGB par alpha=0 en WebP
        h_u8 = np.clip(np.rint(44.0 + height * 211.0), 44, 255).astype(np.uint8)
        nrm_u8 = to_u8(nrm)
        rgba = np.stack([nrm_u8[..., 0], nrm_u8[..., 1], rough_u8, h_u8], axis=-1)
        p_nrh = OUT_DIR / f'{name}_nrh.webp'
        Image.fromarray(rgba, mode='RGBA').save(p_nrh, format='WEBP', quality=88, alpha_quality=95, method=6, exact=True)
        # Vérification round-trip de l'intégrité RGBA WebP (R/G/B YUV420 <= 8.5/255, alpha <= 0.5)
        rt = np.asarray(Image.open(p_nrh).convert('RGBA'), dtype=np.float32)
        err = float(np.mean(np.abs(rt - rgba.astype(np.float32))))
        a_err = float(np.mean(np.abs(rt[..., 3] - rgba[..., 3].astype(np.float32))))
        if err >= 8.5 or a_err >= 0.5:
            raise RuntimeError(f'{name}_nrh.webp round-trip error too high: mean={err:.2f}, a={a_err:.2f}')
        stats['nrh_kb'] = p_nrh.stat().st_size / 1024.0
        stats['nrh_err'] = err

    return stats


def make_contact_sheet(panels: list[tuple[str, np.ndarray, np.ndarray, np.ndarray]], dst: pathlib.Path) -> None:
    dst.parent.mkdir(parents=True, exist_ok=True)
    thumb = 256
    pad = 8
    rows = len(panels)
    cols = 3  # Albedo, Normal, Roughness
    w = cols * thumb + (cols + 1) * pad
    h = rows * thumb + (rows + 1) * pad
    sheet = Image.new('RGB', (w, h), (22, 24, 28))
    for r_idx, (_, rgb, nrm, rough) in enumerate(panels):
        y = pad + r_idx * (thumb + pad)
        r_rgb = np.stack([rough, rough, rough], axis=-1)
        for c_idx, arr in enumerate((rgb, nrm, r_rgb)):
            x = pad + c_idx * (thumb + pad)
            # Mosaïque 2x2 réduite à thumb x thumb pour vérifier immédiatement les coutures !
            u8 = to_u8(arr)
            im = Image.fromarray(u8, mode='RGB').resize((thumb // 2, thumb // 2), Image.Resampling.LANCZOS)
            tiled = Image.new('RGB', (thumb, thumb))
            tiled.paste(im, (0, 0))
            tiled.paste(im, (thumb // 2, 0))
            tiled.paste(im, (0, thumb // 2))
            tiled.paste(im, (thumb // 2, thumb // 2))
            sheet.paste(tiled, (x, y))
    sheet.save(dst)


def main() -> None:
    specs = [
        ('lawn_meadow', build_lawn_meadow, True),
        ('pine_humus', build_pine_humus, True),
        ('beach_sand', build_beach_sand, True),
        ('gravel_verge', build_gravel_verge, True),
        ('limestone_pavers', build_limestone_pavers, False),
        ('plaza_cobble', build_plaza_cobble, False),
        ('weathered_tarmac', build_weathered_tarmac, False),
    ]
    panels = []
    total_kb = 0.0
    for name, fn, pack_nrh in specs:
        rgb, nrm, rough, height = fn()
        st = save_tile(name, rgb, nrm, rough, height, pack_nrh)
        row_kb = sum(v for k, v in st.items() if k.endswith('_kb'))
        total_kb += row_kb
        extra = f" nrh={st['nrh_kb']:.1f}KB(err={st['nrh_err']:.2f})" if pack_nrh else ''
        print(f"[ground_tiles_v2] {name:18s} alb={st['albedo_kb']:5.1f}KB nrm={st['normal_kb']:5.1f}KB rgh={st['rough_kb']:5.1f}KB{extra}")
        panels.append((name, rgb, nrm, rough))

    if len(sys.argv) > 1:
        sheet_path = pathlib.Path(sys.argv[1])
        make_contact_sheet(panels, sheet_path)
        print(f"[ground_tiles_v2] contact sheet -> {sheet_path}")
    print(f"[ground_tiles_v2] DONE total={total_kb:.1f} KB in {OUT_DIR}")


if __name__ == '__main__':
    main()
