#!/usr/bin/env python3
"""Parametric Blender 5.x generator for Sanguinet 3D neighborhood GLB zones.

Produces, for any named zone in tools/sanguinet_quartiers_config.json:
  1. Editable + AI-ready source files in C:/IA/3D/LAC_Sanguinet_Assets/quartiers_sanguinet/<zone>/
       - <zone>.blend           (organized collections, packed PBR textures, flat at Z=0)
       - <zone>_source.glb      (clean uncompressed glTF 2.0 for Blender / Unreal / AI tools)
       - <zone>_meta.json       (origin, bbox, building keys, stats)
  2. Web-ready optimized GLBs in public_v2/models/
       - <zone>.glb             (LOD0, Draco + WebP, <= 2048 KB, 0 KHR_materials_transmission)
       - <zone>_lod1.glb        (LOD1 > 380 m, lightweight silhouette without tiny facade trim)

Usage:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background ^
      --python tools/build_sanguinet_quartier_glb.py -- --zone quartier_bourg_est
"""

import json
import math
import os
import re
import shutil
import subprocess
import sys
import tempfile
from pathlib import Path

import bmesh
import bpy
import numpy as np
from mathutils import Vector

ROOT = Path(__file__).resolve().parent.parent
CONFIG_PATH = ROOT / "tools/sanguinet_quartiers_config.json"
BUILDINGS_PATH = ROOT / "public_v2/data/buildings.json"
PLOTS_PATH = ROOT / "public_v2/data/sanguinet_plots.json"
ROADS_PATH = ROOT / "public_v2/data/roads_cycleways.json"
FILTERS_JS = ROOT / "src/buildingFilters.js"
LAKE5_JSON = ROOT / "public_v2/data/lake_5m.json"
SDF5_BIN = ROOT / "public_v2/data/sdf_5m_i16.bin"
MANIFEST_OUT = ROOT / "public_v2/data/quartiers_glb_manifest.json"

TEX_GRAVEL = ROOT / "public_v2/textures_v2/ground_tiles/gravel_verge_albedo.webp"
TEX_LIMESTONE = ROOT / "public_v2/textures_v2/ground_tiles/limestone_pavers_albedo.webp"


def parse_args():
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    zones = []
    run_all = False
    i = 0
    while i < len(argv):
        if argv[i] == "--zone" and i + 1 < len(argv):
            zones.append(argv[i + 1])
            i += 2
        elif argv[i] == "--all":
            run_all = True
            i += 1
        else:
            i += 1
    return zones, run_all


def load_excluded_building_keys():
    """Collect every building key already replaced by an HD monument, quartier GLB, or patrimony decor."""
    txt = FILTERS_JS.read_text(encoding="utf-8")
    keys = set()
    # Direct single-key checks
    for m in re.finditer(r"b\[0\]\s*===\s*(-?\d+)\s*&&\s*b\[1\]\s*===\s*(-?\d+)", txt):
        keys.add(f"{m.group(1)},{m.group(2)}")
    # All Set([...]) blocks in buildingFilters.js
    for m in re.finditer(r"new Set\(\[(.*?)\]\)", txt, re.S):
        for km in re.finditer(r"'(-?\d+,-?\d+)'", m.group(1)):
            keys.add(km.group(1))
    return keys


def load_sdf():
    meta = json.loads(LAKE5_JSON.read_text(encoding="utf-8"))
    nx, nz = int(meta["nx"]), int(meta["nz"])
    raw = np.fromfile(SDF5_BIN, dtype=np.int16).reshape(nz, nx)
    x0, z0, step = float(meta["xmin"]), float(meta["zmin"]), float(meta["cell"])

    def sample(x, z):
        ix = int(round((x - x0) / step))
        iz = int(round((z - z0) / step))
        if ix < 0 or iz < 0 or ix >= nx or iz >= nz:
            return -50.0
        return float(raw[iz, ix]) * 0.1

    return sample


def deterministic_hash(s):
    h = 2166136261
    for ch in s:
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return h


def is_in_oreades(x, z):
    return 4615.0 <= x <= 5020.0 and -1880.0 <= z <= -1625.0


def is_in_existing_hd_box(x, z):
    # Port de Beaurivage HD, Place du Marché HD, Place Mairie HD, Intermarché HD
    if 4778.0 <= x <= 5162.0 and -932.0 <= z <= -600.0:
        return True
    if 4812.0 <= x <= 4968.0 and -242.0 <= z <= -68.0:
        return True
    if 4865.0 <= x <= 5032.0 and -408.0 <= z <= -242.0:
        return True
    if 4455.0 <= x <= 4652.0 and -215.0 <= z <= 6.0:
        return True
    return False


# ---------------------------------------------------------------------------
# Procedural high-clarity PBR textures (pure numpy + native bpy.data.images)
# ---------------------------------------------------------------------------
def save_rgb_png(arr_u8: np.ndarray, out_path: Path):
    """Save an (H, W, 3) uint8 RGB array to PNG using native Blender image API."""
    h, w, _ = arr_u8.shape
    rgba = np.ones((h, w, 4), dtype=np.float32)
    rgba[:, :, :3] = arr_u8.astype(np.float32) / 255.0
    # Blender images are bottom-up
    rgba = np.flipud(rgba)
    img = bpy.data.images.new(out_path.stem, width=w, height=h, alpha=False)
    img.pixels.foreach_set(rgba.ravel())
    img.filepath_raw = str(out_path)
    img.file_format = "PNG"
    img.save()
    bpy.data.images.remove(img)


def generate_textures(tex_dir: Path):
    tex_dir.mkdir(parents=True, exist_ok=True)
    paths = {}
    N = 256
    yy, xx = np.mgrid[0:N, 0:N]

    # 1. Sunlit olive-leaf hedge texture (calibrated to rue_cafe_eglise)
    p_hedge = tex_dir / "hedge_olive.png"
    arr = np.full((N, N, 3), [110, 143, 68], dtype=np.uint8)
    rng = np.random.default_rng(8419)
    cols = np.array(
        [[83, 112, 49], [101, 133, 61], [121, 156, 74], [142, 176, 88], [164, 195, 104], [181, 207, 120]],
        dtype=np.uint8,
    )
    for _ in range(1200):
        cx = int(rng.integers(0, N))
        cy = int(rng.integers(0, N))
        rx = int(rng.integers(3, 8))
        ry = int(rng.integers(2, 6))
        x0, x1 = max(0, cx - rx), min(N, cx + rx + 1)
        y0, y1 = max(0, cy - ry), min(N, cy + ry + 1)
        sub_x = (xx[y0:y1, x0:x1] - cx) / float(rx)
        sub_y = (yy[y0:y1, x0:x1] - cy) / float(ry)
        m = (sub_x * sub_x + sub_y * sub_y) <= 1.0
        arr[y0:y1, x0:x1][m] = cols[int(rng.integers(0, len(cols)))]
    save_rgb_png(arr, p_hedge)
    paths["hedge"] = p_hedge

    # 2. Terracotta canal-tile roof texture (auto-upgraded to Poly Haven in carte.html)
    p_roof = tex_dir / "roof_canal.png"
    arr = np.full((N, N, 3), [176, 94, 58], dtype=np.float32)
    rng = np.random.default_rng(307)
    cols_n, rows_n = 12, 8
    cw, rh = N / cols_n, N / rows_n
    for r in range(rows_n):
        for c in range(cols_n):
            t = float(rng.uniform(-16, 16))
            x0, x1 = int(c * cw), int((c + 1) * cw)
            y0, y1 = int(r * rh), int((r + 1) * rh)
            wave = np.sin(np.linspace(0, math.pi, max(1, x1 - x0)))[None, :, None]
            base_c = np.array([170 + t, 92 + t * 0.65, 58 + t * 0.48], dtype=np.float32)
            tile = base_c + (wave - 0.5) * 28.0
            arr[y0:y1, x0:x1] = tile
            arr[y0:y1, x0 : min(N, x0 + 2)] *= 0.72
            arr[max(0, y1 - 2) : y1, x0:x1] *= 0.76
    save_rgb_png(np.clip(arr, 30, 240).astype(np.uint8), p_roof)
    paths["roof"] = p_roof

    # 3. Warm Landes lime plaster texture (subtle stucco grain)
    p_plaster = tex_dir / "plaster_grain.png"
    rng = np.random.default_rng(40287)
    base = np.full((N, N, 3), 236.0, dtype=np.float32)
    noise = rng.normal(0.0, 6.5, (N, N, 1))
    save_rgb_png(np.clip(base + noise, 200, 252).astype(np.uint8), p_plaster)
    paths["plaster"] = p_plaster

    # 4. Landes pine horizontal timber slats texture
    p_pine = tex_dir / "fence_pine.png"
    arr = np.full((N, N, 3), [172, 128, 84], dtype=np.float32)
    rng = np.random.default_rng(40287)
    slats = 8
    sh = N // slats
    for i in range(slats):
        y0, y1 = i * sh, (i + 1) * sh
        d = float(rng.uniform(-14, 14))
        arr[y0:y1, :] = [172 + d, 128 + d * 0.78, 86 + d * 0.55]
        arr[y0 : y0 + 2, :] = [72, 48, 28]
    grain = rng.normal(0.0, 5.0, (N, 1, 1))
    save_rgb_png(np.clip(arr + grain, 35, 235).astype(np.uint8), p_pine)
    paths["pine"] = p_pine

    # 5. Pool turquoise water with subtle caustics
    p_pool = tex_dir / "pool_water.png"
    wave = (
        np.sin(xx * 0.14 + np.cos(yy * 0.11) * 1.8) * 0.5
        + np.cos(yy * 0.17 - np.sin(xx * 0.13) * 1.5) * 0.5
    )
    caustic = np.clip((wave - 0.52) * 2.6, 0.0, 1.0)
    arr = np.zeros((N, N, 3), dtype=np.float32)
    arr[:, :, 0] = 48.0 + caustic * 120.0
    arr[:, :, 1] = 192.0 + caustic * 54.0
    arr[:, :, 2] = 222.0 + caustic * 30.0
    save_rgb_png(np.clip(arr, 0, 255).astype(np.uint8), p_pool)
    paths["pool"] = p_pool

    # 6. Use existing WebP ground tiles directly if present (Blender 5.3 loads WebP natively!)
    for key, src, fallback_rgb in (
        ("gravel", TEX_GRAVEL, [216, 208, 194]),
        ("limestone", TEX_LIMESTONE, [232, 224, 206]),
    ):
        if src.exists():
            paths[key] = src
        else:
            dst = tex_dir / f"{key}.png"
            rng = np.random.default_rng(91)
            arr = np.full((N, N, 3), fallback_rgb, dtype=np.float32) + rng.normal(0, 8.0, (N, N, 1))
            save_rgb_png(np.clip(arr, 0, 255).astype(np.uint8), dst)
            paths[key] = dst

    return paths


# ---------------------------------------------------------------------------
# Blender material factory (100% glTF 2.0 Principled BSDF, 0 transmission)
# ---------------------------------------------------------------------------
def hex_to_linear_rgba(hex_str):
    h = hex_str.lstrip("#")
    r, g, b = (int(h[i : i + 2], 16) / 255.0 for i in (0, 2, 4))

    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    return (s2l(r), s2l(g), s2l(b), 1.0)


def make_pbr_mat(name, base_hex="#ffffff", roughness=0.88, metallic=0.0, tex_path=None):
    mat = bpy.data.materials.new(name=name)
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()

    out = nt.nodes.new("ShaderNodeOutputMaterial")
    bsdf = nt.nodes.new("ShaderNodeBsdfPrincipled")
    bsdf.inputs["Roughness"].default_value = roughness
    bsdf.inputs["Metallic"].default_value = metallic
    nt.links.new(bsdf.outputs["BSDF"], out.inputs["Surface"])

    rgba = hex_to_linear_rgba(base_hex)
    if tex_path and Path(tex_path).exists():
        img = bpy.data.images.load(str(tex_path), check_existing=True)
        tex = nt.nodes.new("ShaderNodeTexImage")
        tex.image = img
        if base_hex.lower() != "#ffffff":
            mix = nt.nodes.new("ShaderNodeMix")
            mix.data_type = "RGBA"
            mix.blend_type = "MULTIPLY"
            mix.inputs["Factor"].default_value = 1.0
            mix.inputs["B"].default_value = rgba
            nt.links.new(tex.outputs["Color"], mix.inputs["A"])
            nt.links.new(mix.outputs["Result"], bsdf.inputs["Base Color"])
        else:
            nt.links.new(tex.outputs["Color"], bsdf.inputs["Base Color"])
    else:
        bsdf.inputs["Base Color"].default_value = rgba

    return mat


# ---------------------------------------------------------------------------
# Fast BMesh accumulator per material -> clean named Blender objects
# ---------------------------------------------------------------------------
class MeshBucket:
    def __init__(self, name, mat, collection):
        self.name = name
        self.mat = mat
        self.collection = collection
        self.bm = bmesh.new()
        self.uv_layer = self.bm.loops.layers.uv.new("UVMap")

    def add_quad(self, p0, p1, p2, p3, uvs=None, ensure_up=False):
        pts = [p0, p1, p2, p3]
        if ensure_up:
            v1 = Vector(p1) - Vector(p0)
            v2 = Vector(p2) - Vector(p0)
            if v1.cross(v2).z < 0:
                pts.reverse()
                if uvs:
                    uvs = list(reversed(uvs))
        try:
            vs = [self.bm.verts.new(p) for p in pts]
            f = self.bm.faces.new(vs)
            if uvs:
                for loop, uv in zip(f.loops, uvs):
                    loop[self.uv_layer].uv = uv
            return f
        except ValueError:
            return None

    def add_tri(self, p0, p1, p2, uvs=None, ensure_up=False):
        pts = [p0, p1, p2]
        if ensure_up:
            v1 = Vector(p1) - Vector(p0)
            v2 = Vector(p2) - Vector(p0)
            if v1.cross(v2).z < 0:
                pts.reverse()
                if uvs:
                    uvs = list(reversed(uvs))
        try:
            vs = [self.bm.verts.new(p) for p in pts]
            f = self.bm.faces.new(vs)
            if uvs:
                for loop, uv in zip(f.loops, uvs):
                    loop[self.uv_layer].uv = uv
            return f
        except ValueError:
            return None

    def add_box(self, center, ux, uy, hx, hy, z0, z1, uv_scale=0.5):
        """Add an oriented vertical box in Blender coords (Z-up)."""
        cx, cy = center
        c = [
            (cx - ux[0] * hx - uy[0] * hy, cy - ux[1] * hx - uy[1] * hy),
            (cx + ux[0] * hx - uy[0] * hy, cy + ux[1] * hx - uy[1] * hy),
            (cx + ux[0] * hx + uy[0] * hy, cy + ux[1] * hx + uy[1] * hy),
            (cx - ux[0] * hx + uy[0] * hy, cy - ux[1] * hx + uy[1] * hy),
        ]
        # Ensure CCW
        area = sum(c[i][0] * c[(i + 1) % 4][1] - c[(i + 1) % 4][0] * c[i][1] for i in range(4))
        if area < 0:
            c.reverse()
        h = z1 - z0
        # 4 side faces (CCW viewed from outside)
        for i in range(4):
            a = c[i]
            b = c[(i + 1) % 4]
            elen = math.hypot(b[0] - a[0], b[1] - a[1])
            self.add_quad(
                (a[0], a[1], z0),
                (b[0], b[1], z0),
                (b[0], b[1], z1),
                (a[0], a[1], z1),
                [(0, 0), (elen * uv_scale, 0), (elen * uv_scale, h * uv_scale), (0, h * uv_scale)],
            )
        # Top cap
        self.add_quad(
            (c[0][0], c[0][1], z1),
            (c[1][0], c[1][1], z1),
            (c[2][0], c[2][1], z1),
            (c[3][0], c[3][1], z1),
            [(0, 0), (2 * hx * uv_scale, 0), (2 * hx * uv_scale, 2 * hy * uv_scale), (0, 2 * hy * uv_scale)],
        )

    def add_extruded_profile(self, pts_xy, prof, uv_scale_u=0.5, closed_caps=True):
        """Extrude a 2D profile [(r_off, z_val, v_uv), ...] along Blender XY polyline."""
        n_pts = len(pts_xy)
        n_prof = len(prof)
        if n_pts < 2 or n_prof < 2:
            return
        rings = []
        dist = 0.0
        for s in range(n_pts):
            x, y, h_mul, w_mul = pts_xy[s]
            if s > 0:
                dist += math.hypot(x - pts_xy[s - 1][0], y - pts_xy[s - 1][1])
            p0 = pts_xy[max(0, s - 1)]
            p1 = pts_xy[min(n_pts - 1, s + 1)]
            tx, ty = p1[0] - p0[0], p1[1] - p0[1]
            tl = math.hypot(tx, ty) or 1.0
            tx /= tl
            ty /= tl
            # Right vector in Blender XY (t x +Z = (ty, -tx))
            rx, ry = ty, -tx
            u = dist * uv_scale_u
            ring = []
            for r_off, z_val, v_uv in prof:
                vx = x + rx * (r_off * w_mul)
                vy = y + ry * (r_off * w_mul)
                vz = z_val * h_mul if z_val > 0 else z_val
                ring.append((self.bm.verts.new((vx, vy, vz)), u, v_uv))
            rings.append(ring)

            if s > 0:
                r0 = rings[s - 1]
                r1 = rings[s]
                for k in range(n_prof - 1):
                    # In Blender Z-up: r = t x Z => (up) x t = -r (left outward); (+r) x t = +Z (top outward)!
                    # Check (r0[k+1]-r0[k]) x (r1[k]-r0[k]): left side (+Z) x t = -r? Wait: Z x t = (-ty, tx) = -r!
                    # Top (+r) x t = (ty,-tx,0) x (tx,ty,0) = (0, 0, ty^2+tx^2) = +Z UP!
                    # Right (-Z) x t = +r OUTWARD!
                    # So (r0[k], r0[k+1], r1[k+1], r1[k]) is 100% OUTWARD-FACING!
                    try:
                        f = self.bm.faces.new((r0[k][0], r0[k + 1][0], r1[k + 1][0], r1[k][0]))
                        f.loops[0][self.uv_layer].uv = (r0[k][1], r0[k][2])
                        f.loops[1][self.uv_layer].uv = (r0[k + 1][1], r0[k + 1][2])
                        f.loops[2][self.uv_layer].uv = (r1[k + 1][1], r1[k + 1][2])
                        f.loops[3][self.uv_layer].uv = (r1[k][1], r1[k][2])
                    except ValueError:
                        pass

        if closed_caps and n_prof >= 4:
            for ring_end, rev in ((rings[0], True), (rings[-1], False)):
                verts_cap = [p[0] for p in ring_end]
                if rev:
                    verts_cap = list(reversed(verts_cap))
                try:
                    f = self.bm.faces.new(verts_cap)
                    for loop in f.loops:
                        loop[self.uv_layer].uv = (0.2, 0.2)
                except ValueError:
                    pass

    def finalize(self, recalc_normals=True):
        if len(self.bm.faces) == 0:
            self.bm.free()
            return None
        if recalc_normals:
            bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        mesh = bpy.data.meshes.new(self.name)
        self.bm.to_mesh(mesh)
        self.bm.free()
        mesh.materials.append(self.mat)
        obj = bpy.data.objects.new(self.name, mesh)
        self.collection.objects.link(obj)
        return obj


# ---------------------------------------------------------------------------
# Geometry helpers for buildings (in Blender local XY, Z-up)
# ---------------------------------------------------------------------------
def poly_signed_area(pts):
    a = 0.0
    n = len(pts)
    for i in range(n):
        x0, y0 = pts[i]
        x1, y1 = pts[(i + 1) % n]
        a += x0 * y1 - x1 * y0
    return 0.5 * a


def clean_footprint(pts):
    """Ensure clean CCW non-degenerate polygon in Blender XY."""
    out = []
    for p in pts:
        if not out or math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) > 0.25:
            out.append(p)
    if len(out) >= 2 and math.hypot(out[0][0] - out[-1][0], out[0][1] - out[-1][1]) < 0.25:
        out.pop()
    if len(out) < 3:
        return None
    area = poly_signed_area(out)
    if abs(area) < 4.0:
        return None
    if area < 0:
        out.reverse()
    return out


def compute_obb(pts):
    """Compute oriented bounding box aligned with longest polygon edge."""
    n = len(pts)
    best_len = -1.0
    ux, uy = 1.0, 0.0
    for i in range(n):
        ax, ay = pts[i]
        bx, by = pts[(i + 1) % n]
        el = math.hypot(bx - ax, by - ay)
        if el > best_len:
            best_len = el
            ux, uy = (bx - ax) / el, (by - ay) / el
    vx, vy = -uy, ux
    ps_u = [p[0] * ux + p[1] * uy for p in pts]
    ps_v = [p[0] * vx + p[1] * vy for p in pts]
    u0, u1 = min(ps_u), max(ps_u)
    v0, v1 = min(ps_v), max(ps_v)
    L = u1 - u0
    W = v1 - v0
    if L < W:
        u0, u1, v0, v1 = v0, v1, u0, u1
        L, W = W, L
        ux, uy, vx, vy = vx, vy, -ux, -uy
    cu = 0.5 * (u0 + u1)
    cv = 0.5 * (v0 + v1)
    cx = cu * ux + cv * vx
    cy = cu * uy + cv * vy
    return (cx, cy), (ux, uy), (vx, vy), L, W


def build_house(
    pts,
    raw_h,
    bhash,
    wall_bucket,
    plinth_bucket,
    roof_bucket,
    shutter_bucket,
    frame_bucket,
    glass_bucket,
    chimney_bucket,
    terrace_bucket,
    cap_bucket,
):
    """Construct a complete Landes house with walls, plinth, overhanging pitched roof,
    recessed windows, colored shutters, entrance door, and chimney."""
    area = abs(poly_signed_area(pts))
    (cx, cy), (ux, uy), (vx, vy), L, W = compute_obb(pts)

    # Calibrate authentic Landes wall height (plain-pied 3.1-3.6m, R+1 5.6-6.6m)
    wall_h = max(2.5, min(9.5, raw_h))
    is_annex = area < 24.0 or wall_h < 2.8
    eave_z = wall_h
    n = len(pts)

    # 1. Plinth base (-0.25m to +0.36m) + Plaster walls (+0.36m to eave_z)
    plinth_top = 0.36
    for i in range(n):
        ax, ay = pts[i]
        bx, by = pts[(i + 1) % n]
        elen = math.hypot(bx - ax, by - ay)
        if elen < 0.2:
            continue
        plinth_bucket.add_quad(
            (ax, ay, -0.25),
            (bx, by, -0.25),
            (bx, by, plinth_top),
            (ax, ay, plinth_top),
            [(0, 0), (elen * 0.4, 0), (elen * 0.4, 0.25), (0, 0.25)],
        )
        wall_bucket.add_quad(
            (ax, ay, plinth_top),
            (bx, by, plinth_top),
            (bx, by, eave_z),
            (ax, ay, eave_z),
            [(0, 0), (elen * 0.28, 0), (elen * 0.28, (eave_z - plinth_top) * 0.28), (0, (eave_z - plinth_top) * 0.28)],
        )

    # 2. Pitched terracotta canal-tile roof with overhanging eaves
    rect_fill = area / max(L * W, 1e-6)
    pitch = 0.36 if is_annex else (0.44 + ((bhash % 7) * 0.015))  # ~24°-28° authentic Landes slope
    ridge_rise = min(3.3, max(0.65, W * 0.5 * pitch))
    ridge_z = eave_z + ridge_rise
    ovh = 0.24 if is_annex else 0.44  # overhanging eaves

    if n <= 6 and rect_fill >= 0.84 and W >= 2.6:
        # Clean OBB hipped (60%) or gabled (40%) roof!
        is_gable = (not is_annex) and ((bhash % 10) < 4) and (L / max(W, 0.1) >= 1.18)
        hl = L * 0.5 + ovh
        hw = W * 0.5 + ovh
        # 4 eave corners in CCW order: (-hl,-hw), (+hl,-hw), (+hl,+hw), (-hl,+hw)
        e0 = (cx - ux * hl - vx * hw, cy - uy * hl - vy * hw, eave_z - 0.06)
        e1 = (cx + ux * hl - vx * hw, cy + uy * hl - vy * hw, eave_z - 0.06)
        e2 = (cx + ux * hl + vx * hw, cy + uy * hl + vy * hw, eave_z - 0.06)
        e3 = (cx - ux * hl + vx * hw, cy - uy * hl + vy * hw, eave_z - 0.06)

        r_hl = hl if is_gable else max(0.35, hl - hw * 0.82)
        r0 = (cx - ux * r_hl, cy - uy * r_hl, ridge_z)
        r1 = (cx + ux * r_hl, cy + uy * r_hl, ridge_z)

        # Two main long roof slopes (explicit upward normal)
        roof_bucket.add_quad(e0, e1, r1, r0, [(0, 0), (L * 0.5, 0), (L * 0.5, W * 0.3), (0, W * 0.3)], ensure_up=True)
        roof_bucket.add_quad(e2, e3, r0, r1, [(0, 0), (L * 0.5, 0), (L * 0.5, W * 0.3), (0, W * 0.3)], ensure_up=True)

        # Crisp terracotta ridge cap beam along roof crest
        if not is_annex:
            roof_bucket.add_box((cx, cy), (ux, uy), (vx, vy), r_hl + 0.06, 0.13, ridge_z - 0.05, ridge_z + 0.11)
            # Crisp white eaves fascia along both long roof eaves
            for sgn_v in (-1.0, 1.0):
                fx = cx + vx * sgn_v * (hw - 0.04)
                fy = cy + vy * sgn_v * (hw - 0.04)
                frame_bucket.add_box((fx, fy), (ux, uy), (vx, vy), hl, 0.05, eave_z - 0.18, eave_z - 0.04)

        if is_gable:
            # Close both plaster gable triangles cleanly (flush with building ends L*0.5)
            gl = L * 0.5
            gw = W * 0.5
            g0 = (cx - ux * gl - vx * gw, cy - uy * gl - vy * gw, eave_z)
            g3 = (cx - ux * gl + vx * gw, cy - uy * gl + vy * gw, eave_z)
            gr0 = (cx - ux * gl, cy - uy * gl, ridge_z)
            wall_bucket.add_tri(g3, g0, gr0, [(0, 0), (W * 0.28, 0), (W * 0.14, ridge_rise * 0.28)])

            g1 = (cx + ux * gl - vx * gw, cy + uy * gl - vy * gw, eave_z)
            g2 = (cx + ux * gl + vx * gw, cy + uy * gl + vy * gw, eave_z)
            gr1 = (cx + ux * gl, cy + uy * gl, ridge_z)
            wall_bucket.add_tri(g1, g2, gr1, [(0, 0), (W * 0.28, 0), (W * 0.14, ridge_rise * 0.28)])
        else:
            # Two hip end slopes (explicit upward normal)
            roof_bucket.add_tri(e1, e2, r1, [(0, 0), (W * 0.5, 0), (W * 0.25, W * 0.3)], ensure_up=True)
            roof_bucket.add_tri(e3, e0, r0, [(0, 0), (W * 0.5, 0), (W * 0.25, W * 0.3)], ensure_up=True)
    else:
        # Complex / L-shaped / T-shaped polygon: native BMesh hipped roof via inset_region
        # 100% watertight on arbitrary concave footprints with guaranteed upward-facing normals!
        sub_bm = bmesh.new()
        ring_vs = [sub_bm.verts.new((px, py, eave_z - 0.04)) for px, py in pts]
        try:
            base_f = sub_bm.faces.new(ring_vs)
            if base_f.normal.z < 0:
                base_f.normal_flip()
            # Step 1: subtle outward overhang expansion along averaged vertex normals? Keep exact watertight footprint + clean hip inset!
            inset_t = min(2.4, max(0.75, min(L, W) * 0.28))
            res = bmesh.ops.inset_region(
                sub_bm,
                faces=[base_f],
                thickness=inset_t,
                depth=ridge_rise * 0.78,
                use_even_offset=True,
                use_interpolate=True,
                use_outset=False,
            )
            # Triangulate all resulting faces (concave inner cap + hip slopes) cleanly
            bmesh.ops.triangulate(sub_bm, faces=list(sub_bm.faces))
            for f in sub_bm.faces:
                coords = [(v.co.x, v.co.y, v.co.z) for v in f.verts]
                if len(coords) == 3:
                    uvs = [((c[0] - cx) * 0.35, (c[1] - cy) * 0.35) for c in coords]
                    roof_bucket.add_tri(coords[0], coords[1], coords[2], uvs, ensure_up=True)
        except ValueError:
            pass
        finally:
            sub_bm.free()

    # 3. Facade Windows, Landes Colored Shutters & Entrance Door (LOD0 detail)
    if not is_annex:
        n_floors = 2 if wall_h >= 5.3 else 1
        # Pick longest wall edge as front facade for door
        longest_i = max(range(n), key=lambda k: math.hypot(pts[(k + 1) % n][0] - pts[k][0], pts[(k + 1) % n][1] - pts[k][1]))

        for i in range(n):
            ax, ay = pts[i]
            bx, by = pts[(i + 1) % n]
            dx, dy = bx - ax, by - ay
            elen = math.hypot(dx, dy)
            if elen < 3.4:
                continue
            tx, ty = dx / elen, dy / elen
            # Outward normal for CCW polygon in Blender XY: (ty, -tx)
            nx, ny = ty, -tx
            n_win = max(1, min(6, int((elen - 1.6) / 3.1)))
            spacing = (elen - 1.4) / n_win

            for fl in range(n_floors):
                sill_z = 0.95 + fl * 2.75
                win_h = 1.25
                if sill_z + win_h > eave_z - 0.35:
                    continue
                for wi in range(n_win):
                    t_along = 0.7 + (wi + 0.5) * spacing
                    wx = ax + tx * t_along
                    wy = ay + ty * t_along
                    is_door = (fl == 0) and (i == longest_i) and (wi == n_win // 2)

                    if is_door:
                        # Wooden entrance door + crisp white frame + stone doorstep + protective porch awning
                        dw, dh = 1.02, min(2.12, eave_z - 0.45)
                        frame_bucket.add_box(
                            (wx + nx * 0.04, wy + ny * 0.04), (tx, ty), (nx, ny), dw * 0.5 + 0.07, 0.05, 0.05, dh + 0.08
                        )
                        shutter_bucket.add_box(
                            (wx + nx * 0.06, wy + ny * 0.06), (tx, ty), (nx, ny), dw * 0.5, 0.035, 0.08, dh
                        )
                        cap_bucket.add_box(
                            (wx + nx * 0.48, wy + ny * 0.48), (tx, ty), (nx, ny), 0.78, 0.46, -0.14, 0.12
                        )
                        if dh + 0.38 < eave_z:
                            roof_bucket.add_box(
                                (wx + nx * 0.42, wy + ny * 0.42), (tx, ty), (nx, ny), 0.84, 0.42, dh + 0.12, dh + 0.24
                            )
                        # Back garden wooden terrace on opposite side of residential houses >= 55 m²
                        if area >= 55.0:
                            ter_w = min(4.2, max(2.4, L * 0.36))
                            ter_d = 2.2
                            bx_t = cx - nx * (W * 0.5 + ter_d * 0.5 - 0.08)
                            by_t = cy - ny * (W * 0.5 + ter_d * 0.5 - 0.08)
                            terrace_bucket.add_box((bx_t, by_t), (tx, ty), (nx, ny), ter_w * 0.5, ter_d * 0.5, -0.16, 0.10)
                    else:
                        ww = 1.02
                        # White frame surround
                        frame_bucket.add_box(
                            (wx + nx * 0.035, wy + ny * 0.035), (tx, ty), (nx, ny), ww * 0.5 + 0.07, 0.045, sill_z - 0.06, sill_z + win_h + 0.06
                        )
                        # Dark reflective glass pane
                        glass_bucket.add_box(
                            (wx + nx * 0.06, wy + ny * 0.06), (tx, ty), (nx, ny), ww * 0.5, 0.025, sill_z, sill_z + win_h
                        )
                        # Left & right painted Landes shutters (if edge has room)
                        if t_along > 1.05 and (elen - t_along) > 1.05:
                            sw = 0.44
                            for sgn in (-1.0, 1.0):
                                sx = wx + tx * sgn * (ww * 0.5 + sw * 0.5 + 0.05) + nx * 0.07
                                sy = wy + ty * sgn * (ww * 0.5 + sw * 0.5 + 0.05) + ny * 0.07
                                shutter_bucket.add_box((sx, sy), (tx, ty), (nx, ny), sw * 0.5, 0.03, sill_z, sill_z + win_h)

        # 4. Chimney stack on houses >= 48 m²
        if area >= 48.0:
            ch_x = cx + ux * (L * 0.16) + vx * (W * 0.12)
            ch_y = cy + uy * (L * 0.16) + vy * (W * 0.12)
            chimney_bucket.add_box((ch_x, ch_y), (ux, uy), (vx, vy), 0.28, 0.28, eave_z, ridge_z + 0.72)


# ---------------------------------------------------------------------------
# Cadastral parcel elements (wavy hedges, low walls, fences, driveways, pools, bushes)
# ---------------------------------------------------------------------------
def build_wavy_hedge(bucket, x0, y0, x1, y1, h):
    dx, dy = x1 - x0, y1 - y0
    elen = math.hypot(dx, dy)
    if elen < 1.2:
        return
    ux, uy = dx / elen, dy / elen
    rx, ry = uy, -ux
    n_segs = max(2, int(math.ceil(elen / 2.1)))
    pts = []
    for s in range(n_segs + 1):
        t = s / n_segs
        env = math.sin(t * math.pi)
        bx, by = x0 + dx * t, y0 + dy * t
        wave = math.sin(bx * 0.55 - by * 0.42) * 0.65 + math.cos(bx * 1.15 + by * 0.88) * 0.35
        wx = bx + rx * (wave * 0.11 * env)
        wy = by + ry * (wave * 0.11 * env)
        h_mul = 1.0 + math.sin(bx * 0.72 + by * 0.63) * 0.085
        w_mul = 1.0 + math.cos(bx * 0.91 - by * 0.57) * 0.11
        pts.append((wx, wy, h_mul, w_mul))

    prof = [
        (-0.40, -0.16, 0.0),
        (-0.45, h * 0.66, 0.65),
        (-0.22, h * 0.98, 1.05),
        ( 0.22, h * 0.98, 1.45),
        ( 0.45, h * 0.66, 1.85),
        ( 0.40, -0.16, 2.50),
    ]
    bucket.add_extruded_profile(pts, prof, uv_scale_u=0.55, closed_caps=True)


def build_low_wall(wall_b, cap_b, x0, y0, x1, y1, h):
    dx, dy = x1 - x0, y1 - y0
    elen = math.hypot(dx, dy)
    if elen < 1.2:
        return
    n_segs = max(1, int(math.ceil(elen / 3.2)))
    pts = [(x0 + dx * (s / n_segs), y0 + dy * (s / n_segs), 1.0, 1.0) for s in range(n_segs + 1)]
    body_h = max(0.65, h - 0.08)
    wall_b.add_extruded_profile(
        pts, [(-0.15, -0.16, 0.0), (-0.15, body_h, 0.8), (0.15, body_h, 1.05), (0.15, -0.16, 1.85)], 0.45, True
    )
    cap_b.add_extruded_profile(
        pts, [(-0.20, body_h, 0.0), (-0.18, body_h + 0.085, 0.15), (0.18, body_h + 0.085, 0.45), (0.20, body_h, 0.6)], 0.45, True
    )
    # Gate / end pillars
    for px, py in ((x0, y0), (x1, y1)):
        wall_b.add_box((px, py), (1, 0), (0, 1), 0.21, 0.21, -0.18, h + 0.08)
        cap_b.add_box((px, py), (1, 0), (0, 1), 0.25, 0.25, h + 0.08, h + 0.17)


def build_timber_fence(wall_b, fence_b, x0, y0, x1, y1, h):
    dx, dy = x1 - x0, y1 - y0
    elen = math.hypot(dx, dy)
    if elen < 1.2:
        return
    n_segs = max(1, int(math.ceil(elen / 3.2)))
    pts = [(x0 + dx * (s / n_segs), y0 + dy * (s / n_segs), 1.0, 1.0) for s in range(n_segs + 1)]
    plinth_h = 0.42
    wall_b.add_extruded_profile(
        pts, [(-0.14, -0.16, 0.0), (-0.14, plinth_h, 0.4), (0.14, plinth_h, 0.65), (0.14, -0.16, 1.05)], 0.45, True
    )
    fence_b.add_extruded_profile(
        pts, [(-0.045, plinth_h - 0.02, 0.0), (-0.045, h, 1.0), (0.045, h, 1.08), (0.045, plinth_h - 0.02, 2.08)], 0.55, True
    )


def build_driveway(bucket, wall_b, cap_b, gate_b, x0, y0, x1, y1, width):
    dx, dy = x1 - x0, y1 - y0
    elen = math.hypot(dx, dy)
    if elen < 1.5:
        return
    hw = width * 0.5
    n_segs = max(2, int(math.ceil(elen / 2.5)))
    pts = [(x0 + dx * (s / n_segs), y0 + dy * (s / n_segs), 1.0, 1.0) for s in range(n_segs + 1)]
    prof = [(-hw - 0.08, -0.10, 0.0), (-hw, 0.075, 0.1), (hw, 0.075, 1.1), (hw + 0.08, -0.10, 1.2)]
    bucket.add_extruded_profile(pts, prof, uv_scale_u=0.35, closed_caps=True)

    # Residential entrance gate + stone pillars positioned cleanly 1.7 m inside property line
    if elen >= 4.4:
        ux, uy = dx / elen, dy / elen
        rx, ry = uy, -ux
        gx = x1 - ux * 1.75
        gy = y1 - uy * 1.75
        for sgn in (-1.0, 1.0):
            px = gx + rx * sgn * (hw + 0.22)
            py = gy + ry * sgn * (hw + 0.22)
            wall_b.add_box((px, py), (ux, uy), (rx, ry), 0.19, 0.19, -0.16, 1.32)
            cap_b.add_box((px, py), (ux, uy), (rx, ry), 0.23, 0.23, 1.32, 1.40)
        # Double-leaf anthracite gate slightly recessed between pillars
        leaf_w = max(0.8, hw - 0.08)
        for sgn in (-1.0, 1.0):
            lx = gx + rx * sgn * (leaf_w * 0.5 + 0.03)
            ly = gy + ry * sgn * (leaf_w * 0.5 + 0.03)
            gate_b.add_box((lx, ly), (rx, ry), (ux, uy), leaf_w * 0.5, 0.035, 0.12, 1.18)


def build_pool(coping_b, water_b, cx, cy, length, width, yaw):
    # World yaw: ux_w = sin(yaw), uz_w = cos(yaw) -> Blender XY: ux = sin(yaw), uy = -cos(yaw)
    ux, uy = math.sin(yaw), -math.cos(yaw)
    vx, vy = -uy, ux
    hl, hw = length * 0.5, width * 0.5
    pad = 0.62
    ohl, ohw = hl + pad, hw + pad
    deck_z = 0.14
    skirt_z = -0.22
    water_z = 0.105

    def pt(sl, sw, ml, mw, z):
        return (cx + ux * sl * ml + vx * sw * mw, cy + uy * sl * ml + vy * sw * mw, z)

    signs = [(-1, -1), (1, -1), (1, 1), (-1, 1)]  # CCW in Blender XY
    out_t = [pt(sl, sw, ohl, ohw, deck_z) for sl, sw in signs]
    out_b = [pt(sl, sw, ohl, ohw, skirt_z) for sl, sw in signs]
    in_t = [pt(sl, sw, hl, hw, deck_z) for sl, sw in signs]

    for i in range(4):
        j = (i + 1) % 4
        coping_b.add_quad(out_t[i], out_t[j], in_t[j], in_t[i], [(0, 0), (1, 0), (1, 0.3), (0, 0.3)])
        coping_b.add_quad(out_b[i], out_b[j], out_t[j], out_t[i], [(0, 0), (1, 0), (1, 0.2), (0, 0.2)])

    w_pts = [pt(sl, sw, hl + 0.04, hw + 0.04, water_z) for sl, sw in signs]
    water_b.add_quad(w_pts[0], w_pts[1], w_pts[2], w_pts[3], [(0, 0), (1, 0), (1, 1), (0, 1)])


def build_bush(bucket, cx, cy, rad, h):
    ret = bmesh.ops.create_icosphere(bucket.bm, subdivisions=1, radius=1.0)
    verts = ret["verts"]
    rot = (cx * 13.7 - cy * 7.3) % 6.283
    cr, sr = math.cos(rot), math.sin(rot)
    for v in verts:
        vx, vy, vz = v.co.x, v.co.y, v.co.z
        bump = 1.0 + 0.16 * math.sin(vx * 5.2 + vy * 4.1) * math.cos(vz * 3.8)
        pz = max(-0.35, vz)
        nx = (vx * cr - vy * sr) * rad * bump
        ny = (vx * sr + vy * cr) * rad * bump
        nz = ((pz + 0.35) / 1.35) * h - 0.08
        v.co = Vector((cx + nx, cy + ny, nz))
    for f in set(f for v in verts for f in v.link_faces):
        for loop in f.loops:
            co = loop.vert.co
            loop[bucket.uv_layer].uv = ((co.x - cx) * 0.7 + 0.5, (co.z) * 0.9)


# ---------------------------------------------------------------------------
# Build one complete zone
# ---------------------------------------------------------------------------
def build_zone(zone_cfg, assets_root: Path, web_dir: Path, excl_keys, buildings_raw, plots_data, sample_sdf):
    zid = zone_cfg["id"]
    x0, x1, z0, z1 = zone_cfg["x0"], zone_cfg["x1"], zone_cfg["z0"], zone_cfg["z1"]
    ox, oz = zone_cfg["ox"], zone_cfg["oz"]
    print(f"\n=== Building {zid} [{x0}..{x1}, {z0}..{z1}] origin=({ox}, {oz}) ===")

    # Reset Blender scene cleanly
    bpy.ops.wm.read_factory_settings(use_empty=True)
    scene = bpy.context.scene

    def make_col(name):
        c = bpy.data.collections.new(name)
        scene.collection.children.link(c)
        return c

    col_walls = make_col("01_Maisons_Murs")
    col_roofs = make_col("02_Toitures")
    col_trim = make_col("03_Menuiseries_Volets")
    col_hedges = make_col("04_Haies_Arbustes")
    col_murets = make_col("05_Murets_Clotures")
    col_yards = make_col("06_Allees_Piscines")

    tmp_dir = Path(tempfile.mkdtemp(prefix=f"sanguinet_{zid}_"))
    try:
        tex_paths = generate_textures(tmp_dir / "tex")

        # Materials (named cleanly for both Blender editing & sanguinetQuartiersHD.js auto-upgrade!)
        mat_plaster_w = make_pbr_mat("plaster_white", "#f4efe4", 0.88, 0.0, tex_paths["plaster"])
        mat_plaster_c = make_pbr_mat("plaster_cream", "#ece1cc", 0.88, 0.0, tex_paths["plaster"])
        mat_plaster_o = make_pbr_mat("plaster_ochre", "#e5d5bc", 0.88, 0.0, tex_paths["plaster"])
        mat_plinth = make_pbr_mat("plinth_stone", "#cec5b4", 0.90, 0.0, tex_paths["plaster"])
        mat_roof = make_pbr_mat("roof", "#ffffff", 0.82, 0.0, tex_paths["roof"])
        mat_frame = make_pbr_mat("window_frame", "#f4f1ea", 0.65, 0.0)
        mat_glass = make_pbr_mat("glass", "#1e3446", 0.12, 0.25)
        mat_chimney = make_pbr_mat("chimney", "#c79e82", 0.88, 0.0)

        shutter_mats = [
            make_pbr_mat("house_shutter_blue", "#4c7490", 0.72, 0.0),
            make_pbr_mat("house_shutter_green", "#3c6348", 0.72, 0.0),
            make_pbr_mat("house_shutter_wood", "#966b44", 0.76, 0.0),
            make_pbr_mat("house_shutter_slate", "#4c535b", 0.72, 0.0),
        ]

        mat_hedge = make_pbr_mat("hedge", "#e6ecc4", 0.90, 0.0, tex_paths["hedge"])
        mat_bush = make_pbr_mat("bush", "#d8e4b6", 0.90, 0.0, tex_paths["hedge"])
        mat_wall_cream = make_pbr_mat("wall_cream", "#efe7d6", 0.88, 0.0, tex_paths["plaster"])
        mat_wall_cap = make_pbr_mat("wall_cap", "#dcd0b8", 0.86, 0.0, tex_paths["limestone"])
        mat_fence_pine = make_pbr_mat("fence_pine", "#ffffff", 0.86, 0.0, tex_paths["pine"])
        mat_terrace_wood = make_pbr_mat("terrace_wood", "#cfa67e", 0.84, 0.0, tex_paths["pine"])
        mat_gate_metal = make_pbr_mat("gate_anthracite", "#3b424a", 0.45, 0.62)
        mat_gravel = make_pbr_mat("gravel", "#e8e0d0", 0.92, 0.0, tex_paths["gravel"])
        mat_asphalt = make_pbr_mat("asphalt_dw", "#787e86", 0.88, 0.0, tex_paths["gravel"])
        mat_pool_coping = make_pbr_mat("pool_coping", "#ebe2cf", 0.86, 0.0, tex_paths["limestone"])
        mat_pool_water = make_pbr_mat("pool_water", "#ffffff", 0.14, 0.08, tex_paths["pool"])

        # Buckets
        plaster_buckets = [
            MeshBucket("plaster_white", mat_plaster_w, col_walls),
            MeshBucket("plaster_cream", mat_plaster_c, col_walls),
            MeshBucket("plaster_ochre", mat_plaster_o, col_walls),
        ]
        plinth_b = MeshBucket("plinth_stone", mat_plinth, col_walls)
        roof_b = MeshBucket("roof", mat_roof, col_roofs)
        frame_b = MeshBucket("window_frame", mat_frame, col_trim)
        glass_b = MeshBucket("glass", mat_glass, col_trim)
        chimney_b = MeshBucket("chimney", mat_chimney, col_trim)
        shutter_buckets = [
            MeshBucket(f"house_shutter_{k}", m, col_trim)
            for k, m in zip(("blue", "green", "wood", "slate"), shutter_mats)
        ]

        hedge_b = MeshBucket("hedge", mat_hedge, col_hedges)
        bush_b = MeshBucket("bush", mat_bush, col_hedges)
        wall_b = MeshBucket("wall_cream", mat_wall_cream, col_murets)
        cap_b = MeshBucket("wall_cap", mat_wall_cap, col_murets)
        fence_b = MeshBucket("fence_pine", mat_fence_pine, col_murets)
        gate_b = MeshBucket("gate_anthracite", mat_gate_metal, col_murets)
        terrace_b = MeshBucket("terrace_wood", mat_terrace_wood, col_yards)
        gravel_b = MeshBucket("gravel", mat_gravel, col_yards)
        asphalt_b = MeshBucket("asphalt_dw", mat_asphalt, col_yards)
        coping_b = MeshBucket("pool_coping", mat_pool_coping, col_yards)
        water_b = MeshBucket("pool_water", mat_pool_water, col_yards)

        def to_bl(wx, wz):
            return (wx - ox, -(wz - oz))

        # 1. Build all IGN houses inside zone (excluding existing HD monuments/quartiers)
        covered_keys = []
        n_houses = 0
        for b in buildings_raw:
            bx_w, bz_w = b[0] * 0.1, b[1] * 0.1
            if not (x0 <= bx_w < x1 and z0 <= bz_w < z1):
                continue
            bkey = f"{b[0]},{b[1]}"
            if bkey in excl_keys:
                continue
            if is_in_oreades(bx_w, bz_w) or is_in_existing_hd_box(bx_w, bz_w):
                continue
            if sample_sdf(bx_w, bz_w) > -2.5:
                continue
            rel = b[3]
            if not rel or len(rel) < 6:
                continue
            pts = [to_bl(bx_w + rel[i] * 0.1, bz_w + rel[i + 1] * 0.1) for i in range(0, len(rel), 2)]
            pts = clean_footprint(pts)
            if pts is None:
                continue

            bh = deterministic_hash(bkey)
            build_house(
                pts,
                b[2] * 0.1,
                bh,
                plaster_buckets[bh % len(plaster_buckets)],
                plinth_b,
                roof_b,
                shutter_buckets[(bh >> 3) % len(shutter_buckets)],
                frame_b,
                glass_b,
                chimney_b,
                terrace_b,
                cap_b,
            )
            covered_keys.append(bkey)
            n_houses += 1

        # 2. Build all cadastral hedges, walls, fences, driveways, real pools, and bushes inside zone
        n_hedges = n_walls = n_fences = n_dw = n_pools = n_bushes = 0
        for tile in plots_data.get("tiles", []):
            for h in tile.get("h", []):
                mx, mz = 0.5 * (h[0] + h[2]), 0.5 * (h[1] + h[3])
                if x0 <= mx < x1 and z0 <= mz < z1:
                    p0 = to_bl(h[0], h[1])
                    p1 = to_bl(h[2], h[3])
                    build_wavy_hedge(hedge_b, p0[0], p0[1], p1[0], p1[1], h[4])
                    n_hedges += 1
            for w in tile.get("w", []):
                mx, mz = 0.5 * (w[0] + w[2]), 0.5 * (w[1] + w[3])
                if x0 <= mx < x1 and z0 <= mz < z1:
                    p0 = to_bl(w[0], w[1])
                    p1 = to_bl(w[2], w[3])
                    build_low_wall(wall_b, cap_b, p0[0], p0[1], p1[0], p1[1], w[4])
                    n_walls += 1
            for f in tile.get("f", []):
                mx, mz = 0.5 * (f[0] + f[2]), 0.5 * (f[1] + f[3])
                if x0 <= mx < x1 and z0 <= mz < z1:
                    p0 = to_bl(f[0], f[1])
                    p1 = to_bl(f[2], f[3])
                    build_timber_fence(wall_b, fence_b, p0[0], p0[1], p1[0], p1[1], f[4])
                    n_fences += 1
            for d in tile.get("d", []):
                mx, mz = 0.5 * (d[0] + d[2]), 0.5 * (d[1] + d[3])
                if x0 <= mx < x1 and z0 <= mz < z1:
                    p0 = to_bl(d[0], d[1])
                    p1 = to_bl(d[2], d[3])
                    build_driveway(asphalt_b if d[5] == 1 else gravel_b, wall_b, cap_b, gate_b, p0[0], p0[1], p1[0], p1[1], d[4])
                    n_dw += 1
            for p in tile.get("p", []):
                if x0 <= p[0] < x1 and z0 <= p[1] < z1:
                    pc = to_bl(p[0], p[1])
                    build_pool(coping_b, water_b, pc[0], pc[1], p[2], p[3], p[4])
                    n_pools += 1
            for bu in tile.get("b", []):
                if x0 <= bu[0] < x1 and z0 <= bu[1] < z1:
                    bc = to_bl(bu[0], bu[1])
                    build_bush(bush_b, bc[0], bc[1], bu[2], bu[3])
                    n_bushes += 1

        # Finalize all BMesh buckets into Blender objects
        all_buckets = [
            *plaster_buckets,
            plinth_b,
            roof_b,
            frame_b,
            glass_b,
            chimney_b,
            *shutter_buckets,
            hedge_b,
            bush_b,
            wall_b,
            cap_b,
            fence_b,
            gate_b,
            terrace_b,
            gravel_b,
            asphalt_b,
            coping_b,
            water_b,
        ]
        objs = {}
        no_recalc = {"roof", "plaster_white", "plaster_cream", "plaster_ochre", "plinth_stone", "pool_water", "pool_coping"}
        for b in all_buckets:
            obj = b.finalize(recalc_normals=(b.name not in no_recalc))
            if obj:
                objs[b.name] = obj

        # Pack all textures cleanly into the .blend file
        bpy.ops.file.pack_all()

        # 1. Save editable .blend + uncompressed _source.glb in LAC_Sanguinet_Assets
        zone_asset_dir = assets_root / zid
        zone_asset_dir.mkdir(parents=True, exist_ok=True)
        blend_path = zone_asset_dir / f"{zid}.blend"
        source_glb_path = zone_asset_dir / f"{zid}_source.glb"

        bpy.ops.wm.save_as_mainfile(filepath=str(blend_path))
        bpy.ops.export_scene.gltf(
            filepath=str(source_glb_path),
            export_format="GLB",
            export_yup=True,
            export_texcoords=True,
            export_normals=True,
            export_materials="EXPORT",
            export_draco_mesh_compression_enable=False,
        )

        # 2. Export LOD1 raw GLB (hide fine facade trim, gates, terraces & bushes for lightweight distant silhouette)
        lod1_hide = ("window_frame", "glass", "chimney", "bush", "wall_cap", "gate_anthracite", "terrace_wood")
        for nm, obj in objs.items():
            if nm in lod1_hide or nm.startswith("house_shutter_"):
                obj.hide_viewport = True
                obj.hide_render = True
        raw_lod1 = tmp_dir / f"{zid}_lod1_raw.glb"
        bpy.ops.export_scene.gltf(
            filepath=str(raw_lod1),
            export_format="GLB",
            use_visible=True,
            export_yup=True,
            export_texcoords=True,
            export_normals=True,
            export_materials="EXPORT",
            export_draco_mesh_compression_enable=False,
        )

        # 3. Optimize LOD0 & LOD1 for web with gltf-transform (Draco + WebP <= 2048 KB)
        web_lod0 = web_dir / f"{zid}.glb"
        web_lod1 = web_dir / f"{zid}_lod1.glb"
        gltf_tf = shutil.which("gltf-transform") or "gltf-transform"

        for src_p, dst_p, tex_sz in ((source_glb_path, web_lod0, 256), (raw_lod1, web_lod1, 128)):
            cmd = [
                gltf_tf,
                "optimize",
                str(src_p),
                str(dst_p),
                "--compress",
                "draco",
                "--texture-compress",
                "webp",
                "--texture-size",
                str(tex_sz),
            ]
            subprocess.run(cmd, check=True, shell=True)

        sz_src = source_glb_path.stat().st_size / 1024.0
        sz_lod0 = web_lod0.stat().st_size / 1024.0
        sz_lod1 = web_lod1.stat().st_size / 1024.0
        meta = {
            "id": zid,
            "label": zone_cfg["label"],
            "origin": [ox, oz],
            "bbox": [x0, x1, z0, z1],
            "yOff": zone_cfg.get("yOff", 0.04),
            "lodDist": zone_cfg.get("lodDist", 380),
            "stats": {
                "houses": n_houses,
                "hedges": n_hedges,
                "walls": n_walls,
                "fences": n_fences,
                "driveways": n_dw,
                "pools": n_pools,
                "bushes": n_bushes,
                "source_glb_kb": round(sz_src, 1),
                "web_lod0_kb": round(sz_lod0, 1),
                "web_lod1_kb": round(sz_lod1, 1),
            },
            "buildingKeys": covered_keys,
        }
        (zone_asset_dir / f"{zid}_meta.json").write_text(json.dumps(meta, indent=2), encoding="utf-8")

        print(f"  [OK] {zid}: {n_houses} houses | {n_hedges} hedges | {n_walls} walls | {n_fences} fences | {n_dw} driveways | {n_pools} pools | {n_bushes} bushes")
        print(f"       Source: {blend_path.name} + {source_glb_path.name} ({sz_src:.1f} KB)")
        print(f"       Web   : {web_lod0.name} ({sz_lod0:.1f} KB) | {web_lod1.name} ({sz_lod1:.1f} KB)")
        if sz_lod0 > 2048.0:
            print(f"  [WARN] {web_lod0.name} exceeds 2048 KB ({sz_lod0:.1f} KB)!")
        return meta
    finally:
        shutil.rmtree(tmp_dir, ignore_errors=True)


def update_manifest(new_metas):
    existing = {}
    if MANIFEST_OUT.exists():
        try:
            old = json.loads(MANIFEST_OUT.read_text(encoding="utf-8"))
            for z in old.get("zones", []):
                existing[z["id"]] = z
        except Exception:
            pass
    for m in new_metas:
        existing[m["id"]] = m
    out = {"version": 1, "zones": sorted(existing.values(), key=lambda z: z["id"])}
    MANIFEST_OUT.write_text(json.dumps(out, separators=(",", ":")), encoding="utf-8")
    print(f"\nUpdated {MANIFEST_OUT.relative_to(ROOT)} ({len(out['zones'])} active GLB zone(s)).")


def main():
    req_zones, run_all = parse_args()
    cfg = json.loads(CONFIG_PATH.read_text(encoding="utf-8"))
    assets_root = Path(cfg["assets_root"])
    web_dir = ROOT / cfg["web_models_dir"]

    all_zones = cfg["zones"]
    if run_all:
        targets = all_zones
    elif req_zones:
        targets = [z for z in all_zones if z["id"] in req_zones]
    else:
        targets = [z for z in all_zones if z.get("active")]

    if not targets:
        print("No target zones selected. Use --zone <id> or --all.")
        return

    excl_keys = load_excluded_building_keys()
    buildings_raw = json.loads(BUILDINGS_PATH.read_text(encoding="utf-8"))
    plots_data = json.loads(PLOTS_PATH.read_text(encoding="utf-8"))
    sample_sdf = load_sdf()

    metas = []
    for z in targets:
        metas.append(build_zone(z, assets_root, web_dir, excl_keys, buildings_raw, plots_data, sample_sdf))
    update_manifest(metas)


if __name__ == "__main__":
    main()
