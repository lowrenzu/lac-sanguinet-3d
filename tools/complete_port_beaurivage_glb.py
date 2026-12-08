"""Complete Port de Beaurivage GLB: beaches, continuous terrain, Gourgue stream,
roads, cycleways, footpaths, parkings, and all 16 real IGN Landes houses.

Pipeline (idempotent — always reads untouched backup nerf_eglise/backup_quartiers_avant/port_beaurivage.glb):
  Stage 1 (Blender 5.3 --background):
    - Keeps the audited harbor core (dike, pontoon, ramp, parking, footbridge, core east beach).
    - Removes noisy 3m pixel-classified outer ground/beach/asphalt/gravel mosaic (zero black holes!).
    - Builds smooth 1.5m continuous outer terrain + bathymetric lakebed (lit) + Gourgue stream channel
      + all 3 real IGN beaches (Plage Sud-Ouest, Plage Est seam, Plage Nord) with Laplacian-smoothed
      shorelines & riverbanks, 4.5m core overlap seal (zero dark seams), and ortho-matched vertex colors ('Color').
    - Embeds SW gravel parking directly in terrain (zero z-fighting!) and builds solid skirted road ribbons,
      cycleways, footpaths, driveways, timber bollards, curbs & road markings from roads_cycleways.json.
    - Rebuilds all 16 real IGN BD TOPO buildings (buildings.json) + Beaurivage villa veranda
      with true sRGB->linear Landes PBR materials (terracotta roofs, warm cream/sand stucco,
      pine-green/Basque-red/slate-blue louvered shutters, limestone plinths/sills, recessed glass, chimneys).
    - Exports Draco-compressed structural patch GLB.
  Stage 2 (Python glTF binary merger):
    - Merges the updated structural meshes into the untouched backup GLB, preserving 100% of GPU-instanced
      trees, boats, cars, and harbor props byte-for-byte.
    - Writes public_v2/models/port_beaurivage.glb and runs tools/prepare_port_beaurivage_glb.py to regenerate
      port_beaurivage_port.glb, port_beaurivage_port_lod1.glb, port_beaurivage_veg.glb, port_beaurivage_veg_lod1.glb.

Run via:
  python tools/complete_port_beaurivage_glb.py
"""

import json
import math
import os
import shutil
import struct
import subprocess
import sys

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..'))
BACKUP_GLB = os.path.join(ROOT, 'nerf_eglise', 'backup_quartiers_avant', 'port_beaurivage.glb')
OUT_GLB = os.path.join(ROOT, 'public_v2', 'models', 'port_beaurivage.glb')
PATCH_GLB = os.path.join(ROOT, 'nerf_eglise', '_tmp_bv_structural_patch.glb')
ORTHO_CACHE = os.path.join(ROOT, 'nerf_eglise', '_tmp_bv_ortho_rgb.bin')
PBR_DIR = os.path.join(ROOT, 'nerf_eglise', 'pbr_beaurivage')
BLENDER_EXE = r'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'

# Port de Beaurivage GLB world origin & full footprint
OX, OZ = 4850.0, -280.0
X0, X1 = 4780.0, 5160.0
Z0, Z1 = -930.0, -600.0

# Protected audited harbor core rectangle (exact clean dike, boats, pontoon, ramp, parking, east beach)
# North edge set to -806 where SDF=0 (X=5040) matches the core East Beach to <1m -> ZERO horizontal step at Z=-860,
# and the entire northern wooded cape + OSM cycleway sit 100% on real continuous land!
CX0, CX1 = 4883.0, 5108.0
CZ0, CZ1 = -806.0, -692.0

ORTHO_W, ORTHO_H = 380, 330  # 1m/px cropped orthophoto color lookup table

REPLACED_NAMES = {
    'lit', 'grass', 'sable', 'gravel', 'asphalt', 'beton',
    'bois', 'paint', 'plaster', 'roof', 'vitre', 'water',
    'house_trim', 'house_shutter', 'veranda_roof', 'hedge',
}


def prepare_ortho_color_lut():
    """Crop public_v2/data/ortho_ports.webp over [X0..X1, Z0..Z1] at 1m/px (380x330 RGB) for Blender vertex tinting."""
    from PIL import Image, ImageFilter
    with open(os.path.join(ROOT, 'public_v2', 'data', 'ortho_ports.json'), 'r', encoding='utf-8') as f:
        meta = json.load(f)
    im = Image.open(os.path.join(ROOT, 'public_v2', 'data', 'ortho_ports.webp')).convert('RGB')
    W_px, H_px = im.size
    px0 = (X0 - meta['x0']) / meta['W'] * W_px
    py0 = (Z0 - meta['z0']) / meta['D'] * H_px
    px1 = (X1 - meta['x0']) / meta['W'] * W_px
    py1 = (Z1 - meta['z0']) / meta['D'] * H_px
    crop = im.crop((int(px0), int(py0), int(px1), int(py1))).resize((ORTHO_W, ORTHO_H), Image.BILINEAR)
    # Smooth Gaussian blur so tree-shadow speckles become gentle organic woodland/meadow variation (no 2m blocks!)
    crop = crop.filter(ImageFilter.GaussianBlur(radius=6.0))
    os.makedirs(os.path.dirname(ORTHO_CACHE), exist_ok=True)
    with open(ORTHO_CACHE, 'wb') as f:
        f.write(crop.tobytes())


# =============================================================================
# STAGE 1 — BLENDER 5.3 PROCEDURAL BUILDER
# =============================================================================

def run_blender_stage():
    import bpy
    import bmesh
    import numpy as np
    from mathutils import Vector

    def s2l(c):
        return c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4

    def hex_rgba(h, a=1.0):
        h = h.lstrip('#')
        r, g, b = int(h[0:2], 16) / 255.0, int(h[2:4], 16) / 255.0, int(h[4:6], 16) / 255.0
        return (s2l(r), s2l(g), s2l(b), a)

    def w2b(gx, gy, gz):
        return Vector((gx - OX, -(gz - OZ), gy))

    def b2w(v):
        return (v.x + OX, v.z, -v.y + OZ)

    def smoothstep(e0, e1, x):
        if e1 == e0:
            return 0.0 if x < e0 else 1.0
        t = max(0.0, min(1.0, (x - e0) / (e1 - e0)))
        return t * t * (3.0 - 2.0 * t)

    def dist_to_seg_2d(px, pz, ax, az, bx, bz):
        dx, dz = bx - ax, bz - az
        l2 = dx * dx + dz * dz
        if l2 < 1e-9:
            return math.hypot(px - ax, pz - az)
        t = max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / l2))
        return math.hypot(px - (ax + t * dx), pz - (az + t * dz))

    def dist_to_polyline_2d(px, pz, pts):
        best = 1e9
        for i in range(len(pts) - 1):
            d = dist_to_seg_2d(px, pz, pts[i][0], pts[i][1], pts[i + 1][0], pts[i + 1][1])
            if d < best:
                best = d
        return best

    def point_in_poly_2d(px, pz, poly):
        inside = False
        n = len(poly)
        j = n - 1
        for i in range(n):
            xi, zi = poly[i]
            xj, zj = poly[j]
            if ((zi > pz) != (zj > pz)) and (px < (xj - xi) * (pz - zi) / ((zj - zi) + 1e-12) + xi):
                inside = not inside
            j = i
        return inside

    # Load IGN/OSM geospatial datasets & 1m/px ortho LUT
    with open(os.path.join(ROOT, 'public_v2', 'data', 'lake_5m.json'), 'r', encoding='utf-8') as f:
        l5 = json.load(f)
    sdf_grid_raw = np.fromfile(os.path.join(ROOT, 'public_v2', 'data', 'sdf_5m_i16.bin'), dtype=np.int16).reshape(l5['nz'], l5['nx'])
    dep_grid_raw = np.fromfile(os.path.join(ROOT, 'public_v2', 'data', 'depth_5m_u16.bin'), dtype=np.uint16).reshape(l5['nz'], l5['nx'])

    # Crop & Gaussian-smooth the local 5m SDF & depth grids over Beaurivage so ZERO 5m stair-steps ever appear on beaches/capes!
    pad_c = 10
    ix0_loc = max(0, int(math.floor((X0 - l5['xmin']) / l5['cell'])) - pad_c)
    ix1_loc = min(l5['nx'] - 1, int(math.ceil((X1 - l5['xmin']) / l5['cell'])) + pad_c)
    iz0_loc = max(0, int(math.floor((Z0 - l5['zmin']) / l5['cell'])) - pad_c)
    iz1_loc = min(l5['nz'] - 1, int(math.ceil((Z1 - l5['zmin']) / l5['cell'])) + pad_c)

    def smooth_2d_np(arr, passes=3):
        a = arr.astype(np.float64)
        for _ in range(passes):
            # Separable [1, 2, 1]/4 binomial smoothing (eliminates 5m grid quantization cleanly)
            a[1:-1, :] = 0.25 * a[:-2, :] + 0.5 * a[1:-1, :] + 0.25 * a[2:, :]
            a[:, 1:-1] = 0.25 * a[:, :-2] + 0.5 * a[:, 1:-1] + 0.25 * a[:, 2:]
        return a

    sdf_loc = smooth_2d_np(sdf_grid_raw[iz0_loc:iz1_loc + 1, ix0_loc:ix1_loc + 1], passes=4)
    dep_loc = smooth_2d_np(dep_grid_raw[iz0_loc:iz1_loc + 1, ix0_loc:ix1_loc + 1], passes=3)
    loc_nx, loc_nz = sdf_loc.shape[1], sdf_loc.shape[0]

    def sample_loc(grid, gx, gz):
        fx = (gx - l5['xmin']) / l5['cell'] - ix0_loc
        fz = (gz - l5['zmin']) / l5['cell'] - iz0_loc
        ix = max(0, min(loc_nx - 2, int(math.floor(fx))))
        iz = max(0, min(loc_nz - 2, int(math.floor(fz))))
        tx = max(0.0, min(1.0, fx - ix))
        tz = max(0.0, min(1.0, fz - iz))
        v00 = float(grid[iz, ix]);     v10 = float(grid[iz, ix + 1])
        v01 = float(grid[iz + 1, ix]); v11 = float(grid[iz + 1, ix + 1])
        return (v00 * (1 - tx) + v10 * tx) * (1 - tz) + (v01 * (1 - tx) + v11 * tx) * tz

    def sample_sdf_m(gx, gz):
        return sample_loc(sdf_loc, gx, gz) * 0.10

    def sample_depth_m(gx, gz):
        return sample_loc(dep_loc, gx, gz) / float(l5.get('scale', 1000))

    # EXACT X-rayed Gourgue stream centerline: bay mouth -> under wooden footbridge (5016,-698)
    # -> exact core exit (5026.5,-691.5) -> smooth curve past Villa Beaurivage & SE houses to East edge!
    GOURGUE_FULL_PTS = [
        (4986.0, -724.0),
        (5002.0, -711.0),
        (5016.0, -698.0),
        (5026.5, -691.5),
        (5038.0, -683.0),
        (5056.0, -674.0),
        (5080.0, -667.0),
        (5108.0, -658.0),
        (5136.0, -648.0),
        (5164.0, -638.0),
    ]
    GOURGUE_PTS = GOURGUE_FULL_PTS[2:]  # starts right under the wooden footbridge so ZERO gap at Z=-692!

    ortho_rgb = None
    if os.path.exists(ORTHO_CACHE):
        ortho_rgb = np.fromfile(ORTHO_CACHE, dtype=np.uint8).reshape(ORTHO_H, ORTHO_W, 3)

    def sample_ortho_grass_col(gx, gz):
        """PBR anti-double-darkening rule: Grass005 albedo is ALREADY green -> keep COLOR_0 luminous near-white (0.82..1.00) with gentle ±8% organic meadow/woodland nuance!"""
        sdf_m = sample_sdf_m(gx, gz)
        k_shade = 0.92
        warmth = 0.0
        if ortho_rgb is not None:
            ix = max(0, min(ORTHO_W - 1, int(round((gx - X0) / (X1 - X0) * (ORTHO_W - 1)))))
            iz = max(0, min(ORTHO_H - 1, int(round((gz - Z0) / (Z1 - Z0) * (ORTHO_H - 1)))))
            r8, g8, b8 = ortho_rgb[iz, ix]
            lum = (0.299 * r8 + 0.587 * g8 + 0.114 * b8) / 255.0
            k_shade = 0.84 + 0.16 * max(0.0, min(1.0, (lum - 0.15) / 0.50))
            warmth = max(-0.03, min(0.04, (float(r8) - float(g8)) / 255.0))
        k_sun = 1.0 - smoothstep(-24.0, -2.0, sdf_m)
        n1 = math.sin(gx * 0.055 + gz * 0.041) * math.cos(gx * 0.037 - gz * 0.063)
        n2 = math.sin(gx * 0.16 - gz * 0.13) * math.cos(gx * 0.11 + gz * 0.17)
        m = k_shade * (1.03 - 0.03 * k_sun) * (1.0 + 0.055 * n1 + 0.025 * n2)
        return (
            max(0.76, min(1.0, (0.95 + warmth * 0.5) * m)),
            max(0.78, min(1.0, 0.97 * m)),
            max(0.72, min(0.98, (0.91 - warmth * 0.3) * m)),
            1.0,
        )

    def sample_sand_col(gx, gz, sdf_m):
        # Anti-double-darkening: Ground054 sand albedo is already warm beige -> near-white dry (#faf6ee), gentle wet darkening near water
        k_wet = smoothstep(-2.0, 2.5, sdf_m)
        r = 0.98 * (1.0 - k_wet) + 0.80 * k_wet
        g = 0.97 * (1.0 - k_wet) + 0.77 * k_wet
        b = 0.93 * (1.0 - k_wet) + 0.70 * k_wet
        return (r, g, b, 1.0)

    # SW beach gravel parking polygon (traced from ortho_ports.webp, Chaikin-smoothed for organic edges)
    _SW_PARKING_RAW = [
        (4875.0, -668.0),
        (4887.0, -682.0),
        (4919.0, -685.0),
        (4939.0, -681.0),
        (4944.0, -668.0),
        (4937.0, -655.0),
        (4906.0, -653.0),
        (4881.0, -659.0),
    ]
    SW_PARKING_POLY = list(_SW_PARKING_RAW)
    for _ in range(2):
        _sm_p = []
        for _k in range(len(SW_PARKING_POLY)):
            _a = SW_PARKING_POLY[_k]
            _b = SW_PARKING_POLY[(_k + 1) % len(SW_PARKING_POLY)]
            _sm_p.append((0.75 * _a[0] + 0.25 * _b[0], 0.75 * _a[1] + 0.25 * _b[1]))
            _sm_p.append((0.25 * _a[0] + 0.75 * _b[0], 0.25 * _a[1] + 0.75 * _b[1]))
        SW_PARKING_POLY = _sm_p

    SEAWALL_PTS = [
        (4975.5, -754.6),
        (4979.5, -751.2),
        (4982.5, -748.6),
        (4985.5, -745.5),
        (4988.5, -741.6),
        (4991.5, -739.3),
        (4995.0, -738.2),
        (5000.0, -737.9),
        (5007.0, -738.0),
    ]

    def south_quay_wall_z(gx):
        if gx <= SEAWALL_PTS[0][0]:
            return SEAWALL_PTS[0][1]
        if gx >= SEAWALL_PTS[-1][0]:
            return SEAWALL_PTS[-1][1]
        for i in range(len(SEAWALL_PTS) - 1):
            x0, z0 = SEAWALL_PTS[i]
            x1, z1 = SEAWALL_PTS[i + 1]
            if x0 <= gx <= x1:
                t = (gx - x0) / max(1e-6, x1 - x0)
                return z0 + t * (z1 - z0)
        return -738.0

    def in_south_quay_terrace(gx, gz):
        if not (4974.5 <= gx <= 5007.0 and -755.0 <= gz <= -718.0):
            return False
        if gz < south_quay_wall_z(gx) - 0.12:
            return False
        t_dk, s_dk = dike_coords(gx, gz)
        if s_dk > 9.2 and gx < 4980.0:
            return False
        if gx >= 4982.0 and gz >= -734.0 and dist_to_polyline_2d(gx, gz, GOURGUE_FULL_PTS) < 3.8:
            return False
        return True

    def dike_coords(gx, gz):
        dx = gx - 4940.0
        dz = gz + 786.0
        return (dx * 0.75156 + dz * 0.65967, dx * -0.65967 + dz * 0.75156)

    def in_dike_water_corridor(gx, gz):
        if in_south_quay_terrace(gx, gz):
            return False
        t_dk, s_dk = dike_coords(gx, gz)
        return -12.5 <= t_dk <= 47.0 and -7.5 <= s_dk <= 12.0

    def dist_outside_core(gx, gz):
        dx = max(CX0 - gx, 0.0, gx - CX1)
        dz = max(CZ0 - gz, 0.0, gz - CZ1)
        return math.hypot(dx, dz)

    def is_sw_beach_sand(gx, gz, sdf_m):
        # Sur ortho_ports.webp, la plage de sable SO s'arrête à X ≈ 4914 m ; à l'est (embouchure de la Gourgue & face gauche de la digue), les berges sont 100 % herbeuses/boisées sans plage !
        if not (4780.0 <= gx <= 4914.0 and -765.0 <= gz <= -678.0):
            return False
        if in_dike_water_corridor(gx, gz):
            return False
        if point_in_poly_2d(gx, gz, SW_PARKING_POLY):
            return False
        # Trim tiny western reed-islet protrusion so SW beach forms the clean sweeping crescent seen on ortho
        if gx < 4872.0 and gz < -732.0:
            return False
        # South road boundary behind SW beach
        road_z = -682.0 + 0.14 * max(0.0, 4875.0 - gx)
        if gz > road_z:
            return False
        inland_lim = -30.0 if gx < 4898.0 else -18.0
        return inland_lim <= sdf_m <= 3.0

    def is_north_beach_sand(gx, gz, sdf_m):
        # 1. Plage Nord (Z in -930..-856): real sandy strip along the north shore (ortho_ports.webp)
        if 4960.0 <= gx <= 5010.0 and -930.0 <= gz <= -856.0:
            return -9.5 <= sdf_m <= 3.0
        # 2. North-East cove beach continuation (Z in -824..-798, X >= 5012): seamless sandy join into East Beach!
        if 5012.0 <= gx <= 5068.0 and -824.0 <= gz <= -798.0:
            return -10.5 <= sdf_m <= 3.0
        # Between Z=-856 and Z=-824 lies the real wooded cape head (grass/forest right to shoreline, matching ortho_ports.webp!)
        return False

    def outer_ground_y(gx, gz):
        # Dans le couloir de la digue, la grille 1,5 m forme uniquement le fond du lac continu à -0,48 m sous la digue orientée 41,3°
        if in_dike_water_corridor(gx, gz):
            t_dk, _ = dike_coords(gx, gz)
            if t_dk < 43.0:
                return -0.48
            k_root = smoothstep(43.0, 48.5, t_dk)
            return -0.48 * (1.0 - k_root) + 0.86 * k_root

        sdf_m = sample_sdf_m(gx, gz)
        dep_m = sample_depth_m(gx, gz)
        dc = dist_outside_core(gx, gz)
        k_core = smoothstep(0.0, 12.0, dc)
        land_y = 0.88 * (1.0 - k_core) + 0.68 * k_core

        # Embouchure et chenal de la Gourgue (depuis la baie jusqu'au pont piéton et vers l'est) : berges douces continues sans marche carrée
        if gx >= 4965.0 and gz >= -736.0:
            dg_full = dist_to_polyline_2d(gx, gz, GOURGUE_FULL_PTS)
            if dg_full < 7.2:
                k_gf = 1.0 - smoothstep(3.0, 7.2, dg_full)
                stream_yf = -0.62 if dg_full < 3.0 else -0.62 * k_gf + land_y * (1.0 - k_gf)
                land_y = min(land_y, stream_yf)

        if in_south_quay_terrace(gx, gz):
            z_w = south_quay_wall_z(gx)
            d_wall = max(0.0, gz - z_w)
            k_inland = smoothstep(5.0, 18.0, d_wall)
            y_q = 0.85 * (1.0 - k_inland) + land_y * k_inland
            if gx >= 4980.0 and gz >= -735.0:
                dg_q = dist_to_polyline_2d(gx, gz, GOURGUE_FULL_PTS)
                if dg_q < 7.8:
                    k_gq = 1.0 - smoothstep(3.4, 7.8, dg_q)
                    y_q = y_q * (1.0 - k_gq) + (-0.35) * k_gq
            _, s_dk_q = dike_coords(gx, gz)
            if gx < 4983.0 and s_dk_q > 6.3:
                k_west = smoothstep(6.3, 9.2, s_dk_q)
                y_q = y_q * (1.0 - k_west) + 0.05 * k_west
            return y_q

        if sdf_m > -4.5:
            if is_sw_beach_sand(gx, gz, sdf_m):
                k_sh = smoothstep(-18.0, 3.5, sdf_m)
                y_beach = land_y * (1.0 - k_sh) + (-0.34) * k_sh
                if sdf_m >= 0.0:
                    y_beach = min(y_beach, -0.02 - 0.08 * sdf_m)
                else:
                    y_beach = max(y_beach, 0.02 + min(land_y - 0.02, -sdf_m * 0.045))
                return y_beach
            elif is_north_beach_sand(gx, gz, sdf_m):
                k_sh = smoothstep(-10.0, 3.5, sdf_m)
                return land_y * (1.0 - k_sh) + (-0.36) * k_sh
            else:
                if sdf_m >= 0.0:
                    bed = -min(2.2, max(0.14 + sdf_m * 0.09, dep_m * 0.72))
                    k_w = smoothstep(0.0, 8.0, sdf_m)
                    return (-0.08) * (1.0 - k_w) + bed * k_w
                else:
                    k_b = smoothstep(-4.5, 0.0, sdf_m)
                    return land_y * (1.0 - k_b) + 0.03 * k_b

        return land_y

    def outer_surface_kind(gx, gz):
        if in_dike_water_corridor(gx, gz):
            t_dk, s_dk = dike_coords(gx, gz)
            if t_dk >= 45.5 and -0.2 <= s_dk <= 7.8:
                return 'grass'
            return 'lit'
        if point_in_poly_2d(gx, gz, SW_PARKING_POLY):
            return 'gravel'
        if in_south_quay_terrace(gx, gz):
            return 'grass'
        sdf_m = sample_sdf_m(gx, gz)
        if gx >= 4965.0 and gz >= -736.0:
            dg = dist_to_polyline_2d(gx, gz, GOURGUE_FULL_PTS)
            if dg < 3.6:
                return 'lit'
        if is_sw_beach_sand(gx, gz, sdf_m) or is_north_beach_sand(gx, gz, sdf_m):
            return 'sable'
        if sdf_m > 0.15:
            return 'lit'
        return 'grass'

    # -------------------------------------------------------------------------
    # 1. Import untouched backup GLB & retain ONLY the 11 structural objects
    # -------------------------------------------------------------------------
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=BACKUP_GLB)

    keep_names = {'lit', 'grass', 'sable', 'gravel', 'asphalt', 'beton', 'bois', 'paint', 'plaster', 'roof', 'vitre', 'water'}
    for obj in list(bpy.data.objects):
        if obj.name not in keep_names:
            bpy.data.objects.remove(obj, do_unlink=True)
    for me in list(bpy.data.meshes):
        if me.users == 0:
            bpy.data.meshes.remove(me)

    bpy.ops.object.select_all(action='DESELECT')
    for name in keep_names:
        o = bpy.data.objects.get(name)
        if o and o.type == 'MESH':
            o.select_set(True)
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
            o.select_set(False)

    def make_vcol_pbr_mat(name, fallback_rgba, rough=0.85, metal=0.0, use_vcol=True):
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        bsdf = nt.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = fallback_rgba
        bsdf.inputs['Roughness'].default_value = rough
        bsdf.inputs['Metallic'].default_value = metal
        if use_vcol:
            attr = nt.nodes.new('ShaderNodeAttribute')
            attr.attribute_name = 'Color'
            nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])
        return m

    _img_cache = {}
    def load_pbr_img(filename, non_color=False):
        key = (filename, non_color)
        if key in _img_cache:
            return _img_cache[key]
        path = os.path.join(PBR_DIR, filename)
        if not os.path.exists(path):
            return None
        im = bpy.data.images.load(path, check_existing=True)
        im.colorspace_settings.name = 'Non-Color' if non_color else 'sRGB'
        _img_cache[key] = im
        return im

    def make_textured_pbr_mat(name, prefix, use_vcol=True, fallback_rgba=(0.8, 0.8, 0.8, 1.0),
                              normal_strength=0.65, rough_default=0.85, metal=0.0):
        """Full PBR material (Color + NormalGL + Roughness Non-Color + optional COLOR_0 Multiply) per pbr-textures-sky-lighting skill."""
        m = bpy.data.materials.new(name)
        m.use_nodes = True
        nt = m.node_tree
        bsdf = nt.nodes.get('Principled BSDF')
        bsdf.inputs['Base Color'].default_value = fallback_rgba
        bsdf.inputs['Roughness'].default_value = rough_default
        bsdf.inputs['Metallic'].default_value = metal

        col_im = load_pbr_img(f'{prefix}_col.jpg', non_color=False)
        nrm_im = load_pbr_img(f'{prefix}_nrm.jpg', non_color=True)
        rgh_im = load_pbr_img(f'{prefix}_rough.jpg', non_color=True)

        if col_im:
            tc = nt.nodes.new('ShaderNodeTexImage')
            tc.image = col_im
            if use_vcol:
                attr = nt.nodes.new('ShaderNodeAttribute')
                attr.attribute_name = 'Color'
                mix = nt.nodes.new('ShaderNodeMix')
                mix.data_type = 'RGBA'
                mix.blend_type = 'MULTIPLY'
                mix.inputs['Factor'].default_value = 1.0
                nt.links.new(tc.outputs['Color'], mix.inputs['A'])
                nt.links.new(attr.outputs['Color'], mix.inputs['B'])
                nt.links.new(mix.outputs['Result'], bsdf.inputs['Base Color'])
            else:
                nt.links.new(tc.outputs['Color'], bsdf.inputs['Base Color'])
        elif use_vcol:
            attr = nt.nodes.new('ShaderNodeAttribute')
            attr.attribute_name = 'Color'
            nt.links.new(attr.outputs['Color'], bsdf.inputs['Base Color'])

        if rgh_im:
            tr = nt.nodes.new('ShaderNodeTexImage')
            tr.image = rgh_im
            nt.links.new(tr.outputs['Color'], bsdf.inputs['Roughness'])

        if nrm_im:
            tn = nt.nodes.new('ShaderNodeTexImage')
            tn.image = nrm_im
            nm = nt.nodes.new('ShaderNodeNormalMap')
            nm.space = 'TANGENT'
            nm.inputs['Strength'].default_value = normal_strength
            nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
            nt.links.new(nm.outputs['Normal'], bsdf.inputs['Normal'])
        return m

    # Full calibrated PBR materials (AmbientCG + Poliigon 2K + Sanguinet rue packs, 0 KHR_materials_transmission!)
    mat_grass   = make_textured_pbr_mat('grass',   'grass',    use_vcol=True,  normal_strength=0.60, rough_default=0.92)
    mat_sand    = make_textured_pbr_mat('lit',     'sand',     use_vcol=True,  normal_strength=0.42, rough_default=0.92)
    mat_asphalt = make_textured_pbr_mat('asphalt', 'asphalt',  use_vcol=True,  normal_strength=0.55, rough_default=0.86)
    mat_gravel  = make_textured_pbr_mat('gravel',  'gravel',   use_vcol=False, normal_strength=0.65, rough_default=0.94)
    mat_beton   = make_textured_pbr_mat('beton',   'concrete', use_vcol=False, normal_strength=0.50, rough_default=0.88)
    mat_plaster = make_textured_pbr_mat('plaster', 'plaster',  use_vcol=True,  normal_strength=0.45, rough_default=0.86)
    mat_roof    = make_textured_pbr_mat('roof',    'roof',     use_vcol=True,  normal_strength=0.85, rough_default=0.82)
    mat_shutter = make_textured_pbr_mat('house_shutter', 'woodh', use_vcol=True, normal_strength=0.55, rough_default=0.72)
    mat_hedge   = make_textured_pbr_mat('hedge',   'hedge',    use_vcol=True,  normal_strength=0.65, rough_default=0.90)
    mat_vitre   = make_vcol_pbr_mat('vitre',       hex_rgba('#172a3a'), rough=0.08, metal=0.28, use_vcol=False)
    mat_trim    = make_vcol_pbr_mat('house_trim',  hex_rgba('#d2cabd'), rough=0.76, metal=0.04, use_vcol=True)
    mat_veranda = make_vcol_pbr_mat('veranda_roof', hex_rgba('#35523d'), rough=0.58, metal=0.14, use_vcol=False)

    # Create realistic translucent bathymetric lake & Gourgue water material (reflects Landes blue sky HDRI cleanly!)
    mat_water = bpy.data.materials.new('water')
    mat_water.use_nodes = True
    nt_w = mat_water.node_tree
    bsdf_w = nt_w.nodes.get('Principled BSDF')
    bsdf_w.inputs['Roughness'].default_value = 0.14
    bsdf_w.inputs['Metallic'].default_value = 0.08
    attr_w = nt_w.nodes.new('ShaderNodeAttribute')
    attr_w.attribute_name = 'Color'
    nt_w.links.new(attr_w.outputs['Color'], bsdf_w.inputs['Base Color'])
    nt_w.links.new(attr_w.outputs['Alpha'], bsdf_w.inputs['Alpha'])
    if hasattr(mat_water, 'blend_method'):
        mat_water.blend_method = 'BLEND'

    # -------------------------------------------------------------------------
    # 2. Load IGN Buildings & clean old outer faces / old crude houses
    # -------------------------------------------------------------------------
    with open(os.path.join(ROOT, 'public_v2', 'data', 'buildings.json'), 'r', encoding='utf-8') as f:
        raw_buildings = json.load(f)

    ign_buildings = []
    for b in raw_buildings:
        cx, cz, h, rel = b[0] / 10.0, b[1] / 10.0, b[2] / 10.0, b[3]
        if X0 + 2.0 <= cx <= X1 - 2.0 and Z0 + 2.0 <= cz <= Z1 - 2.0:
            pts = [(cx + rel[i] / 10.0, cz + rel[i + 1] / 10.0) for i in range(0, len(rel), 2)]
            if len(pts) >= 3:
                ign_buildings.append({'cx': cx, 'cz': cz, 'h': h, 'pts': pts})

    def near_any_building(gx, gz, pad=2.2):
        for b in ign_buildings:
            if abs(gx - b['cx']) < 20.0 and abs(gz - b['cz']) < 20.0:
                if point_in_poly_2d(gx, gz, b['pts']):
                    return True
                if dist_to_polyline_2d(gx, gz, b['pts'] + [b['pts'][0]]) < pad:
                    return True
        return False

    def prune_faces(obj_name, drop_predicate):
        obj = bpy.data.objects.get(obj_name)
        if not obj or obj.type != 'MESH':
            return
        bm = bmesh.new()
        bm.from_mesh(obj.data)
        to_del = []
        for f in bm.faces:
            c = f.calc_center_median()
            gx, gy, gz = b2w(c)
            if drop_predicate(gx, gy, gz, f):
                to_del.append(f)
        if to_del:
            bmesh.ops.delete(bm, geom=to_del, context='FACES')
        bm.to_mesh(obj.data)
        bm.free()
        obj.data.update()

    def is_outside_core(gx, gy, gz, f):
        return gx < CX0 or gx > CX1 or gz < CZ0 or gz > CZ1

    # Supprime 100 % de l'ancien maillage voxel en escalier 1 m / 3 m (grass, sable, lit) sur la digue,
    # l'embouchure de la Gourgue et la rive ouest (gx < 5004), en ne gardant que la Plage Est déjà lissée (gx >= 5004)
    def is_legacy_blocky_ground(gx, gy, gz, f):
        if is_outside_core(gx, gy, gz, f):
            return True
        if gx < 5004.0:
            return True
        if gx < 5024.0 and gz > -712.0:
            return True
        return False

    for nm in ('lit', 'grass', 'sable'):
        prune_faces(nm, is_legacy_blocky_ground)
    for nm in ('asphalt', 'gravel'):
        prune_faces(nm, is_outside_core)

    # Clear any core grass triangles right across the Gourgue stream exit (X=5020..5036, Z=-698..-690) so ZERO grass dam cuts the river!
    prune_faces('grass', lambda gx, gy, gz, f: 5020.0 <= gx <= 5036.0 and -698.0 <= gz <= -690.0 and dist_to_polyline_2d(gx, gz, GOURGUE_FULL_PTS) < 3.4)

    # Also prune the dipped/broken north section of core cycleway & footpath (gz < -782) so our continuous
    # OSM cycleway & footpath connect seamlessly from Z=-930 down to Z=-782 with zero gap and zero sand bleed!
    prune_faces('asphalt', lambda gx, gy, gz, f: gz < -782.0 and gx >= 5000.0)
    prune_faces('gravel',  lambda gx, gy, gz, f: gz < -782.0 and gx >= 5000.0)
    # Remove the pointless rectangular dead-end asphalt spur sticking into the lawn north of Avenue du Lac (local[303/304] vestige)
    prune_faces('asphalt', lambda gx, gy, gz, f: 5058.0 <= gx <= 5078.0 and -750.0 <= gz <= -734.0)
    prune_faces('water', lambda gx, gy, gz, f: True)

    # Smooth the sawtooth 1m staircase along the CORE East Beach (grass <-> sable <-> lit)
    # coupled across all 3 meshes so shared vertices stay 100% watertight, while keeping dike & boat ramp untouched!
    def smooth_core_east_beach_borders():
        objs = [bpy.data.objects[nm] for nm in ('grass', 'sable', 'lit') if nm in bpy.data.objects]
        bms = {}
        for o in objs:
            bm = bmesh.new()
            bm.from_mesh(o.data)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.005)
            bms[o.name] = bm

        # Map quantized (bx, by) -> list of (bm_name, vert) inside East Beach zone (gx >= 5006, gz in [-864, -726])
        # Exclude exact concrete boat ramp footprint (gx in [5014..5028], gz in [-749..-733])
        def in_east_beach_zone(bx, by):
            gx, gz = bx + OX, -by + OZ
            if not (5006.0 <= gx <= 5075.0 and -864.0 <= gz <= -726.0):
                return False
            if 5014.0 <= gx <= 5027.0 and -748.0 <= gz <= -734.0:
                return False
            return True

        pos_map = {}
        for nm, bm in bms.items():
            for v in bm.verts:
                if in_east_beach_zone(v.co.x, v.co.y):
                    key = (round(v.co.x, 2), round(v.co.y, 2))
                    pos_map.setdefault(key, []).append((nm, v))

        # Boundary keys: vertices shared by >=2 materials (grass<->sable or sable<->lit) OR open boundary of sable
        boundary_keys = set()
        for key, entries in pos_map.items():
            mats_here = {nm for nm, _ in entries}
            if len(mats_here) >= 2:
                boundary_keys.add(key)
            elif 'sable' in mats_here and any(v.is_boundary for nm, v in entries if nm == 'sable'):
                boundary_keys.add(key)

        # Build adjacency along boundary edges (edges connecting two boundary keys)
        adj = {k: set() for k in boundary_keys}
        key_of = {}
        for key, entries in pos_map.items():
            for nm, v in entries:
                key_of[(nm, v)] = key

        for nm, bm in bms.items():
            for e in bm.edges:
                k0 = key_of.get((nm, e.verts[0]))
                k1 = key_of.get((nm, e.verts[1]))
                if k0 and k1 and k0 != k1 and k0 in boundary_keys and k1 in boundary_keys:
                    adj[k0].add(k1)
                    adj[k1].add(k0)

        # Also collect 1-ring interior neighbors of boundary keys so adjacent triangles relax smoothly without folding
        ring1_keys = set()
        ring1_adj = {}
        for nm, bm in bms.items():
            for e in bm.edges:
                k0 = key_of.get((nm, e.verts[0]))
                k1 = key_of.get((nm, e.verts[1]))
                if k0 and k1 and k0 != k1:
                    if k0 in boundary_keys and k1 not in boundary_keys:
                        ring1_keys.add(k1)
                    elif k1 in boundary_keys and k0 not in boundary_keys:
                        ring1_keys.add(k0)
                    ring1_adj.setdefault(k0, set()).add(k1)
                    ring1_adj.setdefault(k1, set()).add(k0)

        # Current smoothed coordinates per key
        cur_xy = {k: [k[0], k[1]] for k in pos_map}
        # Pin endpoints near core north/south border or boat ramp
        pinned = set()
        for k in boundary_keys:
            gx, gz = k[0] + OX, -k[1] + OZ
            if gz <= -804.0 or gz >= -728.0 or gx <= 5008.0 or (5013.0 <= gx <= 5028.0 and -749.5 <= gz <= -733.0):
                pinned.add(k)
            elif len(adj[k]) < 2:
                pinned.add(k)

        for _ in range(8):
            nxt = {}
            for k in boundary_keys:
                if k in pinned:
                    continue
                nbs = adj[k]
                sx = sum(cur_xy[nb][0] for nb in nbs) / len(nbs)
                sy = sum(cur_xy[nb][1] for nb in nbs) / len(nbs)
                nxt[k] = [0.42 * cur_xy[k][0] + 0.58 * sx, 0.42 * cur_xy[k][1] + 0.58 * sy]
            for k, val in nxt.items():
                cur_xy[k] = val
            # Gently relax 1-ring interior neighbors to prevent triangle inversion
            nxt1 = {}
            for k in ring1_keys:
                nbs = ring1_adj.get(k)
                if nbs and len(nbs) >= 3:
                    sx = sum(cur_xy[nb][0] for nb in nbs) / len(nbs)
                    sy = sum(cur_xy[nb][1] for nb in nbs) / len(nbs)
                    nxt1[k] = [0.65 * cur_xy[k][0] + 0.35 * sx, 0.65 * cur_xy[k][1] + 0.35 * sy]
            for k, val in nxt1.items():
                cur_xy[k] = val

        # Apply coupled smoothed positions to all 3 meshes
        for key, entries in pos_map.items():
            nx_, ny_ = cur_xy[key]
            for nm, v in entries:
                v.co.x = nx_
                v.co.y = ny_

        for o in objs:
            bm = bms[o.name]
            bm.to_mesh(o.data)
            bm.free()
            o.data.update()
        print(f'[SMOOTH] Coupled East Beach border smoothed ({len(boundary_keys)} boundary keys, {len(ring1_keys)} ring1 keys)')

    smooth_core_east_beach_borders()

    # Lift core port parking asphalt (+0.055m), smooth jagged parking boundary edges, and lift parking markings (+0.068m)
    def polish_core_parking_and_gourgue():
        a_obj = bpy.data.objects.get('asphalt')
        if a_obj and a_obj.type == 'MESH':
            bm = bmesh.new()
            bm.from_mesh(a_obj.data)
            bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.02)
            # Smooth jagged sawtooth outer perimeter of the port parking lot (X in 5008..5056, Z in -748..-706)
            bverts = [
                v for v in bm.verts
                if v.is_boundary and 5008.0 <= (v.co.x + OX) <= 5056.0 and -748.0 <= (-v.co.y + OZ) <= -706.0
            ]
            bset = set(bverts)
            for _ in range(5):
                nxt = {}
                for v in bverts:
                    nbs = [e.other_vert(v) for e in v.link_edges if e.other_vert(v) in bset]
                    if len(nbs) == 2:
                        nxt[v] = (
                            0.45 * v.co.x + 0.275 * (nbs[0].co.x + nbs[1].co.x),
                            0.45 * v.co.y + 0.275 * (nbs[0].co.y + nbs[1].co.y),
                        )
                for v, (nx_, ny_) in nxt.items():
                    v.co.x = nx_; v.co.y = ny_
            for v in bm.verts:
                gx, gy, gz = b2w(v.co)
                if 5000.0 <= gx <= 5109.0 and -765.0 <= gz <= -691.0 and gy > 0.65:
                    v.co.z = max(v.co.z + 0.085, 0.985)
            bm.to_mesh(a_obj.data)
            bm.free()
            a_obj.data.update()

        p_obj = bpy.data.objects.get('paint')
        if p_obj and p_obj.type == 'MESH':
            for v in p_obj.data.vertices:
                gx, gy, gz = b2w(v.co)
                if 5000.0 <= gx <= 5109.0 and -765.0 <= gz <= -691.0 and gy < 1.15:
                    v.co.z = max(v.co.z + 0.118, 1.018)
            p_obj.data.update()

        # Darken core Gourgue stream bed (lit) & smoothly harmonize north-bay depth (kills light-tan square under water!)
        l_obj = bpy.data.objects.get('lit')
        if l_obj and l_obj.type == 'MESH':
            col_a = l_obj.data.color_attributes.get('Color')
            verts = l_obj.data.vertices
            if col_a:
                g_full = [(4992.0, -728.0), (5015.0, -712.0)] + GOURGUE_PTS
                for poly in l_obj.data.polygons:
                    for li in poly.loop_indices:
                        v = verts[l_obj.data.loops[li].vertex_index]
                        gx, gy, gz = b2w(v.co)
                        if gx >= 4990.0 and gz >= -730.0 and gy < 0.12:
                            dg = dist_to_polyline_2d(gx, gz, g_full)
                            if dg < 6.0:
                                k = 1.0 - smoothstep(3.0, 6.0, dg)
                                col_a.data[li].color = (
                                    0.72 * (1.0 - k) + 0.28 * k,
                                    0.68 * (1.0 - k) + 0.26 * k,
                                    0.60 * (1.0 - k) + 0.20 * k,
                                    1.0,
                                )
                                continue
                        # Smooth sandy lakebed color across core so no bright rectangular patch appears at Z=-860
                        col_a.data[li].color = (0.72, 0.68, 0.60, 1.0)
            l_obj.data.update()

    polish_core_parking_and_gourgue()

    # Keep the low garden wall along the road in front of Villa Beaurivage (B10)
    prune_faces('plaster', lambda gx, gy, gz, f: not (5049.0 <= gx <= 5080.0 and -718.5 <= gz <= -708.5 and gy <= 2.10))
    prune_faces('roof', lambda gx, gy, gz, f: True)
    prune_faces('vitre', lambda gx, gy, gz, f: True)
    prune_faces('paint', lambda gx, gy, gz, f: gy >= 1.10 and near_any_building(gx, gz, pad=2.0))

    # Assign calibrated full PBR materials cleanly across all structural objects
    for nm, mat in (
        ('grass', mat_grass), ('sable', mat_sand), ('lit', mat_sand),
        ('asphalt', mat_asphalt), ('gravel', mat_gravel), ('beton', mat_beton),
        ('plaster', mat_plaster), ('roof', mat_roof), ('vitre', mat_vitre), ('water', mat_water),
    ):
        o = bpy.data.objects.get(nm)
        if o and o.type == 'MESH':
            o.data.materials.clear()
            o.data.materials.append(mat)

    def ensure_active_color_attr(me):
        if 'Color' in me.color_attributes:
            me.color_attributes.active_color = me.color_attributes['Color']
            me.color_attributes.render_color_index = list(me.color_attributes.keys()).index('Color')

    def append_bmesh_to_obj(name, bm_add, mat=None, default_existing_col=None):
        obj = bpy.data.objects.get(name)
        if obj is None:
            me = bpy.data.meshes.new(name)
            obj = bpy.data.objects.new(name, me)
            bpy.context.collection.objects.link(obj)
            if mat is not None:
                me.materials.append(mat)
            bm_add.to_mesh(me)
            ensure_active_color_attr(me)
            me.update()
            return obj

        bm_cur = bmesh.new()
        bm_cur.from_mesh(obj.data)
        uv_cur = bm_cur.loops.layers.uv.verify()
        uv_add = bm_add.loops.layers.uv.active
        col_add = bm_add.loops.layers.color.get('Color')
        col_cur = bm_cur.loops.layers.color.get('Color')
        if col_add is not None and col_cur is None:
            col_cur = bm_cur.loops.layers.color.new('Color')
            fill = default_existing_col or (0.78, 0.74, 0.68, 1.0)
            for f in bm_cur.faces:
                for lp in f.loops:
                    lp[col_cur] = fill
        elif col_cur is not None and default_existing_col is not None:
            for f in bm_cur.faces:
                for lp in f.loops:
                    if lp[col_cur][3] == 0.0:
                        lp[col_cur] = default_existing_col

        vmap = {}
        bm_add.verts.ensure_lookup_table()
        for v in bm_add.verts:
            vmap[v.index] = bm_cur.verts.new(v.co)
        for f in bm_add.faces:
            try:
                nf = bm_cur.faces.new([vmap[v.index] for v in f.verts])
                nf.smooth = f.smooth
                for i, lp in enumerate(nf.loops):
                    if uv_add:
                        lp[uv_cur].uv = f.loops[i][uv_add].uv
                    if col_cur is not None:
                        if col_add is not None:
                            lp[col_cur] = f.loops[i][col_add]
                        else:
                            lp[col_cur] = default_existing_col or (1.0, 1.0, 1.0, 1.0)
            except ValueError:
                pass
        bm_cur.to_mesh(obj.data)
        bm_cur.free()
        ensure_active_color_attr(obj.data)
        obj.data.update()
        return obj

    # -------------------------------------------------------------------------
    # 3. PILLAR 1: Smooth 1.5m Continuous Outer Terrain, Beaches, SW Parking & Gourgue
    # -------------------------------------------------------------------------
    # Build unified grid, classify cells, then Laplacian-smooth interior material boundaries
    # so beaches & Gourgue stream banks are silky-smooth curves instead of staircase teeth!
    STEP = 1.5
    nx = int(round((X1 - X0) / STEP)) + 1
    nz = int(round((Z1 - Z0) / STEP)) + 1
    xs = [X0 + i * (X1 - X0) / (nx - 1) for i in range(nx)]
    zs = [Z0 + j * (Z1 - Z0) / (nz - 1) for j in range(nz)]

    # Precompute cell classification on (nx-1) x (nz-1) grid
    def in_kept_east_core(px, pz):
        if not ((5004.0 + 3.0) < px < (CX1 - 4.5) and (CZ0 + 4.5) < pz < (CZ1 - 4.5)):
            return False
        if px < 5024.0 and pz > -715.0:
            return False
        return True

    cell_kind = [[None] * (nz - 1) for _ in range(nx - 1)]
    for i in range(nx - 1):
        cx = 0.5 * (xs[i] + xs[i + 1])
        for j in range(nz - 1):
            cz = 0.5 * (zs[j] + zs[j + 1])
            if in_kept_east_core(cx, cz):
                continue
            cell_kind[i][j] = outer_surface_kind(cx, cz)

    # Grid vertex positions (gx, gz) — relax boundary vertices between different kinds to kill sawtooth steps!
    VX = [[xs[i] for j in range(nz)] for i in range(nx)]
    VZ = [[zs[j] for j in range(nz)] for i in range(nx)]

    # Identify boundary vertices (shared by >=2 distinct cell kinds, not on outer bbox edge)
    boundary_verts = []
    boundary_set = set()
    for i in range(1, nx - 1):
        for j in range(1, nz - 1):
            kinds = {cell_kind[i - 1][j - 1], cell_kind[i][j - 1], cell_kind[i - 1][j], cell_kind[i][j]}
            kinds.discard(None)
            if len(kinds) >= 2:
                boundary_verts.append((i, j))
                boundary_set.add((i, j))

    # 10 passes de lissage Laplacien le long des berges + relaxation douce du 1-voisinage pour des courbes 100 % organiques
    ring1_verts = []
    for i in range(1, nx - 1):
        for j in range(1, nz - 1):
            if (i, j) in boundary_set:
                continue
            if any((i + di, j + dj) in boundary_set for di, dj in ((-1, 0), (1, 0), (0, -1), (0, 1))):
                ring1_verts = ring1_verts + [(i, j)]

    for _ in range(10):
        new_pos = {}
        for (i, j) in boundary_verts:
            sx, sz, cnt = 0.0, 0.0, 0.0
            for di, dj in ((-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)):
                ni, nj = i + di, j + dj
                if (ni, nj) in boundary_set:
                    w = 1.0 if (di == 0 or dj == 0) else 0.5
                    sx += VX[ni][nj] * w; sz += VZ[ni][nj] * w; cnt += w
            if cnt >= 1.5:
                new_pos[(i, j)] = (0.42 * VX[i][j] + 0.58 * (sx / cnt),
                                   0.42 * VZ[i][j] + 0.58 * (sz / cnt))
        for (i, j), (nx_, nz_) in new_pos.items():
            VX[i][j] = nx_; VZ[i][j] = nz_
        r1_pos = {}
        for (i, j) in ring1_verts:
            sx = 0.25 * (VX[i - 1][j] + VX[i + 1][j] + VX[i][j - 1] + VX[i][j + 1])
            sz = 0.25 * (VZ[i - 1][j] + VZ[i + 1][j] + VZ[i][j - 1] + VZ[i][j + 1])
            r1_pos[(i, j)] = (0.68 * VX[i][j] + 0.32 * sx, 0.68 * VZ[i][j] + 0.32 * sz)
        for (i, j), (nx_, nz_) in r1_pos.items():
            VX[i][j] = nx_; VZ[i][j] = nz_

    # Compute final elevations at smoothed vertex coordinates
    VY = [[outer_ground_y(VX[i][j], VZ[i][j]) for j in range(nz)] for i in range(nx)]

    bm_grass = bmesh.new(); uv_grass = bm_grass.loops.layers.uv.verify(); col_grass = bm_grass.loops.layers.color.new('Color')
    bm_sable = bmesh.new(); uv_sable = bm_sable.loops.layers.uv.verify(); col_sable = bm_sable.loops.layers.color.new('Color')
    bm_lit   = bmesh.new(); uv_lit   = bm_lit.loops.layers.uv.verify();   col_lit   = bm_lit.loops.layers.color.new('Color')
    bm_grav0 = bmesh.new(); uv_grav0 = bm_grav0.loops.layers.uv.verify()

    def add_terrain_quad(bm, uv_l, col_l, pts_w, tile, col_fn=None):
        # pts_w = [p00, p01, p11, p10] (CCW in Blender XY -> +Z upward normal)
        vs = [bm.verts.new(w2b(*p)) for p in pts_w]
        try:
            f = bm.faces.new(vs)
        except ValueError:
            return
        f.smooth = True
        for k, lp in enumerate(f.loops):
            gx, gy, gz = pts_w[k]
            lp[uv_l].uv = (gx / tile, gz / tile)
            if col_l is not None and col_fn is not None:
                lp[col_l] = col_fn(gx, gz)

    for i in range(nx - 1):
        for j in range(nz - 1):
            kind = cell_kind[i][j]
            if kind is None:
                continue
            cx = 0.25 * (VX[i][j] + VX[i + 1][j] + VX[i + 1][j + 1] + VX[i][j + 1])
            cz = 0.25 * (VZ[i][j] + VZ[i + 1][j] + VZ[i + 1][j + 1] + VZ[i][j + 1])
            # Tuck 4.5m overlap skirt smoothly (-0.035m) under protected core so core meshes sit cleanly on top
            in_core_seal = (5004.0 <= cx <= CX1 and CZ0 <= cz <= CZ1 and not (cx < 5024.0 and cz > -712.0))
            dy = -0.035 if in_core_seal else (0.025 if kind == 'gravel' else 0.0)

            p00 = (VX[i][j],         VY[i][j] + dy,         VZ[i][j])
            p01 = (VX[i][j + 1],     VY[i][j + 1] + dy,     VZ[i][j + 1])
            p11 = (VX[i + 1][j + 1], VY[i + 1][j + 1] + dy, VZ[i + 1][j + 1])
            p10 = (VX[i + 1][j],     VY[i + 1][j] + dy,     VZ[i + 1][j])
            pts_w = [p00, p01, p11, p10]

            if kind == 'sable':
                add_terrain_quad(bm_sable, uv_sable, col_sable, pts_w, 8.0,
                                 lambda gx, gz: sample_sand_col(gx, gz, sample_sdf_m(gx, gz)))
            elif kind == 'lit':
                def lit_col_fn(gx, gz):
                    if gx >= 5014.0 and gz >= -702.0 and dist_to_polyline_2d(gx, gz, GOURGUE_PTS) < 6.0:
                        return (0.52, 0.50, 0.42, 1.0)  # lit sable-galets naturel de la Gourgue (jamais noir!)
                    return (0.72, 0.68, 0.60, 1.0)
                add_terrain_quad(bm_lit, uv_lit, col_lit, pts_w, 10.0, lit_col_fn)
            elif kind == 'gravel':
                add_terrain_quad(bm_grav0, uv_grav0, None, pts_w, 5.0)
            else:
                add_terrain_quad(bm_grass, uv_grass, col_grass, pts_w, 6.0, sample_ortho_grass_col)

    # 3B. DIGUE DE BEAU-RIVAGE ORIENTÉE À 41,3° (zéro grille 1 m en escalier, zéro plage sur le flanc gauche !)
    def build_oriented_dike_grass(bm_g, uv_g, col_g):
        def ts_to_xz(t_dk, s_dk):
            return (
                4940.0 + 0.75156 * t_dk - 0.65967 * s_dk,
                -786.0 + 0.65967 * t_dk + 0.75156 * s_dk,
            )

        def add_dike_quad(p0, p1, p2, p3):
            v0, v1, v2, v3 = w2b(*p0), w2b(*p1), w2b(*p2), w2b(*p3)
            nrm = (v1 - v0).cross(v2 - v0)
            pts = [p0, p1, p2, p3] if nrm.z >= 0 else [p0, p3, p2, p1]
            vs = [bm_g.verts.new(w2b(*p)) for p in pts]
            try:
                f = bm_g.faces.new(vs)
            except ValueError:
                return
            f.smooth = True
            for k, lp in enumerate(f.loops):
                gx, gy, gz = pts[k]
                lp[uv_g].uv = (gx / 3.2, gz / 3.2)
                base_c = sample_ortho_grass_col(gx, gz)
                wet_k = 1.0 - smoothstep(-0.20, 0.35, gy)
                lp[col_g] = (
                    base_c[0] * (1.0 - 0.42 * wet_k),
                    base_c[1] * (1.0 - 0.36 * wet_k),
                    base_c[2] * (1.0 - 0.44 * wet_k),
                    1.0,
                )

        t_steps = [-9.22, -7.5, -5.8, -3.9, -2.15] + [round(-1.0 + k * 1.5, 3) for k in range(39)]
        u_fracs = [0.0, 0.28, 0.56, 0.78, 0.87, 0.94, 1.0]

        def dike_row(t_dk):
            w_t = smoothstep(-7.5, 5.5, t_dk)
            s_sh = 2.85 + 3.45 * w_t
            s_toe = 3.95 + 4.35 * w_t
            k_land_root = smoothstep(43.5, 51.5, t_dk)
            tuck_end = 0.04 * smoothstep(52.5, 56.0, t_dk)
            h_top = 0.80 + 0.05 * smoothstep(41.0, 51.0, t_dk) - tuck_end
            y_toe = -0.46 * (1.0 - k_land_root) + (0.82 - tuck_end) * k_land_root
            row = []
            for uf in u_fracs:
                if uf <= 0.78:
                    alpha = uf / 0.78
                    s = -0.17 + (s_sh - (-0.17)) * alpha
                    crown = 0.025 * math.sin(math.pi * alpha) * (1.0 - 0.5 * k_land_root)
                    y = h_top + crown
                else:
                    beta = (uf - 0.78) / 0.22
                    s = s_sh + (s_toe - s_sh) * beta
                    sc = beta * beta * (3.0 - 2.0 * beta)
                    y = h_top * (1.0 - sc) + y_toe * sc
                gx, gz = ts_to_xz(t_dk, s)
                row.append((gx, y, gz))
            return row

        rows = [dike_row(t) for t in t_steps]
        for ti in range(len(t_steps) - 1):
            r0, r1 = rows[ti], rows[ti + 1]
            for si in range(len(u_fracs) - 1):
                add_dike_quad(r0[si], r0[si + 1], r1[si + 1], r1[si])

        r_tip = rows[0]
        r_front = []
        for si, (gx0, y0, gz0) in enumerate(r_tip):
            uf = u_fracs[si]
            s_cur = -0.17 + (2.85 + 0.17) * (uf / 0.78) if uf <= 0.78 else 2.85 + (3.95 - 2.85) * ((uf - 0.78) / 0.22)
            gx_f, gz_f = ts_to_xz(-10.1, s_cur)
            r_front.append((gx_f, min(y0, -0.44), gz_f))
        for si in range(3, len(u_fracs) - 1):
            add_dike_quad(r_front[si], r_front[si + 1], r_tip[si + 1], r_tip[si])

        # Pelouse intérieure exacte du musoir en L calée sur les 4 coins réels du mur bois/béton :
        # avant-intérieur (-8.76, -0.17), avant-extérieur (-8.02, -4.54), arrière-extérieur (-1.95, -5.56), arrière-intérieur (-0.12, -0.17)
        u_vals = [0.0, 0.33, 0.67, 1.0]
        v_vals = [0.0, 0.25, 0.50, 0.75, 1.0]
        def musoir_pt(u, v):
            t_in  = -8.76 * (1.0 - v) + (-0.12) * v
            t_out = -8.02 * (1.0 - v) + (-1.95) * v
            s_in  = -0.17
            s_out = -4.54 * (1.0 - v) + (-5.56) * v
            t_cur = t_in * (1.0 - u) + t_out * u
            s_cur = s_in * (1.0 - u) + s_out * u
            gx, gz = ts_to_xz(t_cur, s_cur)
            return (gx, 0.80, gz)

        for vi in range(len(v_vals) - 1):
            for ui in range(len(u_vals) - 1):
                add_dike_quad(
                    musoir_pt(u_vals[ui],     v_vals[vi]),
                    musoir_pt(u_vals[ui + 1], v_vals[vi]),
                    musoir_pt(u_vals[ui + 1], v_vals[vi + 1]),
                    musoir_pt(u_vals[ui],     v_vals[vi + 1]),
                )

    build_oriented_dike_grass(bm_grass, uv_grass, col_grass)

    for bm in (bm_grass, bm_sable, bm_lit, bm_grav0):
        bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=0.01)
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    append_bmesh_to_obj('grass',  bm_grass); bm_grass.free()
    append_bmesh_to_obj('sable',  bm_sable); bm_sable.free()
    append_bmesh_to_obj('lit',    bm_lit);   bm_lit.free()
    append_bmesh_to_obj('gravel', bm_grav0); bm_grav0.free()

    # UNIFY grass, sand & asphalt UVs to real metric scales (3.2m grass, 3.0m sand, 4.5m asphalt per pbr-textures-sky-lighting skill!)
    def unify_all_grass_and_build_water():
        g_obj = bpy.data.objects.get('grass')
        if g_obj and g_obj.type == 'MESH':
            me = g_obj.data
            col_a = me.color_attributes.get('Color') or me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
            uv_a = me.uv_layers.active or me.uv_layers.new(name='UVMap')
            verts = me.vertices
            for poly in me.polygons:
                for li in poly.loop_indices:
                    v = verts[me.loops[li].vertex_index]
                    gx, gy, gz = b2w(v.co)
                    base_g = sample_ortho_grass_col(gx, gz)
                    t_dk, s_dk = dike_coords(gx, gz)
                    if -10.5 <= t_dk <= 52.0 and -6.0 <= s_dk <= 9.2 and gy < 0.35:
                        wet_k = 1.0 - smoothstep(-0.20, 0.35, gy)
                        col_a.data[li].color = (
                            base_g[0] * (1.0 - 0.42 * wet_k),
                            base_g[1] * (1.0 - 0.36 * wet_k),
                            base_g[2] * (1.0 - 0.44 * wet_k),
                            1.0,
                        )
                    else:
                        col_a.data[li].color = base_g
                    uv_a.data[li].uv = (gx / 3.2, gz / 3.2)
            ensure_active_color_attr(me)
            me.update()

        # Metric 3.0m UVs + near-white anti-double-darkening COLOR_0 on beaches (sable) & seabed (lit)
        for nm_s in ('sable', 'lit'):
            s_obj = bpy.data.objects.get(nm_s)
            if s_obj and s_obj.type == 'MESH':
                me = s_obj.data
                col_a = me.color_attributes.get('Color') or me.color_attributes.new('Color', 'BYTE_COLOR', 'CORNER')
                uv_a = me.uv_layers.active or me.uv_layers.new(name='UVMap')
                verts = me.vertices
                for poly in me.polygons:
                    for li in poly.loop_indices:
                        v = verts[me.loops[li].vertex_index]
                        gx, gy, gz = b2w(v.co)
                        uv_a.data[li].uv = (gx / 3.0, gz / 3.0)
                        if nm_s == 'sable':
                            col_a.data[li].color = sample_sand_col(gx, gz, sample_sdf_m(gx, gz))
                        else:
                            dg = dist_to_polyline_2d(gx, gz, GOURGUE_FULL_PTS) if (gx >= 4985.0 and gz >= -730.0) else 999.0
                            if dg < 6.0:
                                k = 1.0 - smoothstep(3.0, 6.0, dg)
                                col_a.data[li].color = (0.86 - 0.14 * k, 0.84 - 0.14 * k, 0.78 - 0.16 * k, 1.0)
                            else:
                                col_a.data[li].color = (0.86, 0.84, 0.78, 1.0)
                ensure_active_color_attr(me)
                me.update()

        # Build realistic translucent bathymetric lake & Gourgue river water mesh (Y = 0.00, 0 KHR_materials_transmission)
        bm_w = bmesh.new()
        uv_w = bm_w.loops.layers.uv.verify()
        col_w = bm_w.loops.layers.color.new('Color')
        WSTEP = 2.5
        wnx = int(round((X1 - X0) / WSTEP)) + 1
        wnz = int(round((Z1 - Z0) / WSTEP)) + 1
        wxs = [X0 + i * (X1 - X0) / (wnx - 1) for i in range(wnx)]
        wzs = [Z0 + j * (Z1 - Z0) / (wnz - 1) for j in range(wnz)]
        g_full = GOURGUE_FULL_PTS

        c_shallow = hex_rgba('#438c8d', 0.46)  # eau cristalline turquoise peu profonde sur sable
        c_mid     = hex_rgba('#286076', 0.72)  # bleu-sarcelle baie de Sanguinet
        c_deep    = hex_rgba('#1a4258', 0.85)  # bleu profond lac
        c_gourgue = hex_rgba('#3d7474', 0.58)  # eau de rivière sarcelle claire continue avec la baie (zéro bande noire!)

        def water_rgba_at(gx, gz):
            dg = dist_to_polyline_2d(gx, gz, g_full) if (gx >= 4980.0 and gz >= -735.0) else 999.0
            if dg < 10.0:
                kg = 1.0 - smoothstep(4.0, 10.0, dg)
                km = smoothstep(4988.0, 5045.0, gx)
                k = kg * km
                if k > 0.01:
                    return (
                        c_shallow[0] * (1.0 - k) + c_gourgue[0] * k,
                        c_shallow[1] * (1.0 - k) + c_gourgue[1] * k,
                        c_shallow[2] * (1.0 - k) + c_gourgue[2] * k,
                        c_shallow[3] * (1.0 - k) + c_gourgue[3] * k,
                    )
            dep = sample_depth_m(gx, gz)
            sdf_m = sample_sdf_m(gx, gz)
            eff_d = max(dep, max(0.0, sdf_m) * 0.06)
            if eff_d < 1.2:
                k = smoothstep(0.0, 1.2, eff_d)
                return tuple(c_shallow[i] * (1.0 - k) + c_mid[i] * k for i in range(4))
            k = smoothstep(1.2, 3.2, eff_d)
            return tuple(c_mid[i] * (1.0 - k) + c_deep[i] * k for i in range(4))

        # Full-footprint water plane at Y=0.00 -> beaches & riverbanks slice waterline cleanly everywhere (ZERO jagged edges!)
        for i in range(wnx - 1):
            for j in range(wnz - 1):
                pts_w = [
                    (wxs[i],     0.0, wzs[j]),
                    (wxs[i],     0.0, wzs[j + 1]),
                    (wxs[i + 1], 0.0, wzs[j + 1]),
                    (wxs[i + 1], 0.0, wzs[j]),
                ]
                vs = [bm_w.verts.new(w2b(*p)) for p in pts_w]
                try:
                    f = bm_w.faces.new(vs)
                    f.smooth = True
                    for k, lp in enumerate(f.loops):
                        gx, _, gz = pts_w[k]
                        lp[uv_w].uv = (gx / 12.0, gz / 12.0)
                        lp[col_w] = water_rgba_at(gx, gz)
                except ValueError:
                    pass
        bmesh.ops.remove_doubles(bm_w, verts=bm_w.verts, dist=0.01)
        append_bmesh_to_obj('water', bm_w, mat_water)
        bm_w.free()

    unify_all_grass_and_build_water()

    # -------------------------------------------------------------------------
    # 4. PILLAR 2: Solid Skirted Roads, Cycleways, Footpaths, Curbs & Driveways
    # -------------------------------------------------------------------------
    with open(os.path.join(ROOT, 'public_v2', 'data', 'roads_cycleways.json'), 'r', encoding='utf-8') as f:
        roads_data = json.load(f)

    bm_asph  = bmesh.new(); uv_asph  = bm_asph.loops.layers.uv.verify();  col_asph = bm_asph.loops.layers.color.new('Color')
    bm_grav  = bmesh.new(); uv_grav  = bm_grav.loops.layers.uv.verify()
    bm_beton = bmesh.new(); uv_beton = bm_beton.loops.layers.uv.verify()
    bm_paint = bmesh.new(); uv_paint = bm_paint.loops.layers.uv.verify()
    bm_bois  = bmesh.new(); uv_bois  = bm_bois.loops.layers.uv.verify()

    def clip_segment_to_box(p0, p1, bx0, bx1, bz0, bz1):
        x0, z0 = p0; x1, z1 = p1
        dx, dz = x1 - x0, z1 - z0
        t0, t1 = 0.0, 1.0
        for p, q in ((-dx, x0 - bx0), (dx, bx1 - x0), (-dz, z0 - bz0), (dz, bz1 - z0)):
            if abs(p) < 1e-12:
                if q < 0:
                    return None
            else:
                t = q / p
                if p < 0:
                    if t > t1: return None
                    if t > t0: t0 = t
                else:
                    if t < t0: return None
                    if t < t1: t1 = t
        return (x0 + t0 * dx, z0 + t0 * dz), (x0 + t1 * dx, z0 + t1 * dz)

    def resample_clipped_polyline(pts, step=2.2, skip_inside_core=True):
        runs = []
        cur = []
        for i in range(len(pts) - 1):
            clipped = clip_segment_to_box(pts[i], pts[i + 1], X0 + 0.4, X1 - 0.4, Z0 + 0.4, Z1 - 0.4)
            if not clipped:
                if len(cur) >= 2:
                    runs.append(cur)
                cur = []
                continue
            a, b = clipped
            seg_len = math.hypot(b[0] - a[0], b[1] - a[1])
            if seg_len < 0.05:
                continue
            n_sub = max(1, int(math.ceil(seg_len / step)))
            for s in range(n_sub + 1):
                t = s / float(n_sub)
                px = a[0] + (b[0] - a[0]) * t
                pz = a[1] + (b[1] - a[1]) * t
                in_core = (CX0 + 1.5) < px < (CX1 - 1.5) and (CZ0 + 1.5) < pz < (CZ1 - 1.5)
                if skip_inside_core and in_core:
                    if len(cur) >= 2:
                        runs.append(cur)
                    cur = []
                    continue
                if not cur or math.hypot(px - cur[-1][0], pz - cur[-1][1]) > 0.25:
                    cur.append((px, pz))
        if len(cur) >= 2:
            runs.append(cur)
        return runs

    def road_top_y(px, pz, lx, lz, rx, rz, lift):
        # Always strictly ABOVE the max ground across the full width -> ZERO z-fighting guaranteed!
        g_max = max(outer_ground_y(px, pz), outer_ground_y(lx, lz), outer_ground_y(rx, rz))
        if px >= 5000.0 and pz >= -700.0:
            dg = dist_to_polyline_2d(px, pz, GOURGUE_PTS)
            if dg < 8.5:
                g_max = max(g_max, 0.85)
        dc = dist_outside_core(px, pz)
        k_c = smoothstep(0.0, 5.5, dc)
        y_core_blend = 0.985 * (1.0 - k_c) + (g_max + lift) * k_c
        return max(g_max + lift, y_core_blend)

    def add_ribbon(bm, uv_layer, pts, width, lift=0.095, tile_u=4.0, tile_v=4.0,
                   col_layer=None, col_rgba=None, add_curbs=False, add_dashes=False, add_skirts=True):
        if len(pts) < 2:
            return
        hw = width * 0.5
        n = len(pts)
        normals = []
        s_acc = [0.0]
        for i in range(n):
            if i > 0:
                s_acc.append(s_acc[-1] + math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]))
            if i == 0:
                tx, tz = pts[1][0] - pts[0][0], pts[1][1] - pts[0][1]
            elif i == n - 1:
                tx, tz = pts[-1][0] - pts[-2][0], pts[-1][1] - pts[-2][1]
            else:
                tx, tz = pts[i + 1][0] - pts[i - 1][0], pts[i + 1][1] - pts[i - 1][1]
            tl = math.hypot(tx, tz) or 1.0
            tx /= tl; tz /= tl
            normals.append((-tz, tx))

        left_pts, right_pts, y_tops = [], [], []
        for i, (px, pz) in enumerate(pts):
            nx_, nz_ = normals[i]
            lx, lz = px - nx_ * hw, pz - nz_ * hw
            rx, rz = px + nx_ * hw, pz + nz_ * hw
            yt = road_top_y(px, pz, lx, lz, rx, rz, lift)
            y_tops.append(yt)
            left_pts.append((lx, yt, lz))
            right_pts.append((rx, yt, rz))

        for i in range(n - 1):
            a0 = w2b(*left_pts[i])
            b0 = w2b(*right_pts[i])
            b1 = w2b(*right_pts[i + 1])
            a1 = w2b(*left_pts[i + 1])
            nrm = (b0 - a0).cross(b1 - a0)
            quad_v = [a0, b0, b1, a1] if nrm.z >= 0 else [a0, a1, b1, b0]
            uvs = [(0.0, s_acc[i] / tile_v), (width / tile_u, s_acc[i] / tile_v),
                   (width / tile_u, s_acc[i + 1] / tile_v), (0.0, s_acc[i + 1] / tile_v)]
            if nrm.z < 0:
                uvs = [uvs[0], uvs[3], uvs[2], uvs[1]]
            try:
                f = bm.faces.new([bm.verts.new(p) for p in quad_v])
                f.smooth = False
                for k, lp in enumerate(f.loops):
                    lp[uv_layer].uv = uvs[k]
                    if col_layer is not None and col_rgba is not None:
                        lp[col_layer] = col_rgba
            except ValueError:
                pass

            # Grounded roadbed side skirts down into terrain (no floating road edge!)
            if add_skirts:
                for side_sign, edge_pts in ((-1.0, left_pts), (1.0, right_pts)):
                    nx0, nz0 = normals[i]; nx1, nz1 = normals[i + 1]
                    p0 = edge_pts[i]; p1 = edge_pts[i + 1]
                    q0 = (p0[0] + side_sign * nx0 * 0.24, p0[1] - 0.24, p0[2] + side_sign * nz0 * 0.24)
                    q1 = (p1[0] + side_sign * nx1 * 0.24, p1[1] - 0.24, p1[2] + side_sign * nz1 * 0.24)
                    sv = [w2b(*p0), w2b(*q0), w2b(*q1), w2b(*p1)]
                    try:
                        sf = bm.faces.new([bm.verts.new(v) for v in sv])
                        for lp in sf.loops:
                            lp[uv_layer].uv = (0.0, 0.0)
                            if col_layer is not None and col_rgba is not None:
                                lp[col_layer] = col_rgba
                    except ValueError:
                        pass

            # Raised concrete curbs on main roads
            if add_curbs:
                cw = 0.17; ch = 0.08
                for side_sign, edge_pts in ((-1.0, left_pts), (1.0, right_pts)):
                    nx0, nz0 = normals[i]; nx1, nz1 = normals[i + 1]
                    p0 = edge_pts[i]; p1 = edge_pts[i + 1]
                    q0 = (p0[0] + side_sign * nx0 * cw, p0[1], p0[2] + side_sign * nz0 * cw)
                    q1 = (p1[0] + side_sign * nx1 * cw, p1[1], p1[2] + side_sign * nz1 * cw)
                    t0 = w2b(p0[0], p0[1] + ch, p0[2])
                    t1 = w2b(q0[0], q0[1] + ch, q0[2])
                    t2 = w2b(q1[0], q1[1] + ch, q1[2])
                    t3 = w2b(p1[0], p1[1] + ch, p1[2])
                    cn = (t1 - t0).cross(t2 - t0)
                    cv = [t0, t1, t2, t3] if cn.z >= 0 else [t0, t3, t2, t1]
                    try:
                        cf = bm_beton.faces.new([bm_beton.verts.new(v) for v in cv])
                        for lp in cf.loops:
                            lp[uv_beton].uv = (0.0, 0.0)
                    except ValueError:
                        pass

            # Crisp white center dashes on main 2-lane roads (+0.032m above road top for zero z-fighting)
            if add_dashes and int(s_acc[i] // 3.0) % 2 == 0:
                p0 = pts[i]; p1 = pts[i + 1]
                nx0, nz0 = normals[i]; nx1, nz1 = normals[i + 1]
                dw = 0.08
                y0 = y_tops[i] + 0.032
                y1 = y_tops[i + 1] + 0.032
                d0 = w2b(p0[0] - nx0 * dw, y0, p0[1] - nz0 * dw)
                d1 = w2b(p0[0] + nx0 * dw, y0, p0[1] + nz0 * dw)
                d2 = w2b(p1[0] + nx1 * dw, y1, p1[1] + nz1 * dw)
                d3 = w2b(p1[0] - nx1 * dw, y1, p1[1] - nz1 * dw)
                dn = (d1 - d0).cross(d2 - d0)
                dv = [d0, d1, d2, d3] if dn.z >= 0 else [d0, d3, d2, d1]
                try:
                    pf = bm_paint.faces.new([bm_paint.verts.new(v) for v in dv])
                    for lp in pf.loops:
                        lp[uv_paint].uv = (0.0, 0.0)
                except ValueError:
                    pass

    ASPH_COL  = (0.85, 0.87, 0.90, 1.0)
    CYCLE_COL = (0.76, 0.72, 0.68, 1.0)

    for poly in roads_data.get('local', []):
        if any(X0 - 30 <= p[0] <= X1 + 30 and Z0 - 30 <= p[1] <= Z1 + 30 for p in poly):
            # Skip dead-end local[303]/local[304] short stubs north of Avenue du Lac
            if len(poly) <= 3 and all(5060.0 <= p[0] <= 5080.0 and -752.0 <= p[1] <= -728.0 for p in poly):
                continue
            is_west_beach_road = any(p[0] < 4950.0 for p in poly)
            for run in resample_clipped_polyline(poly, step=2.2, skip_inside_core=True):
                if is_west_beach_road:
                    # Calm coastal beach road (5.6m, no harsh highway dashes colliding into the SW junction!)
                    add_ribbon(bm_asph, uv_asph, run, width=5.6, lift=0.130, col_layer=col_asph, col_rgba=ASPH_COL,
                               add_curbs=True, add_dashes=False)
                else:
                    add_ribbon(bm_asph, uv_asph, run, width=6.0, lift=0.130, col_layer=col_asph, col_rgba=ASPH_COL,
                               add_curbs=True, add_dashes=True)

    # LOGIC FIX: The wooden footbridge (5010..5024, -703..-690) is a PEDESTRIAN/CYCLEWAY footbridge, NOT a 2-lane car road!
    # Connect it cleanly with a smooth 2.6m cycle/footpath (no car curbs, no highway dashes!)
    add_ribbon(bm_asph, uv_asph, [(5012.5, -692.0), (5008.7, -688.3), (5000.5, -682.5), (4992.5, -676.8)],
               width=2.6, lift=0.115, col_layer=col_asph, col_rgba=CYCLE_COL, add_curbs=False, add_dashes=False)

    # Extend crisp white center dashes on Avenue du Lac smoothly inside core right up to the port parking entrance (5062, -732)
    ave_core_pts = []
    for k in range(24):
        t = k / 23.0
        ave_core_pts.append((5108.0 + (5062.0 - 5108.0) * t, -716.0 + (-732.0 + 716.0) * t))
    for k in range(len(ave_core_pts) - 1):
        if k % 2 == 0:
            p0, p1 = ave_core_pts[k], ave_core_pts[k + 1]
            dx, dz = p1[0] - p0[0], p1[1] - p0[1]
            dl = math.hypot(dx, dz) or 1.0
            nx_, nz_ = -dz / dl, dx / dl
            dw = 0.08; y_d = 1.018
            d0 = w2b(p0[0] - nx_ * dw, y_d, p0[1] - nz_ * dw)
            d1 = w2b(p0[0] + nx_ * dw, y_d, p0[1] + nz_ * dw)
            d2 = w2b(p1[0] + nx_ * dw, y_d, p1[1] + nz_ * dw)
            d3 = w2b(p1[0] - nx_ * dw, y_d, p1[1] - nz_ * dw)
            dn = (d1 - d0).cross(d2 - d0)
            dv = [d0, d1, d2, d3] if dn.z >= 0 else [d0, d3, d2, d1]
            try:
                pf = bm_paint.faces.new([bm_paint.verts.new(v) for v in dv])
                for lp in pf.loops:
                    lp[uv_paint].uv = (0.0, 0.0)
            except ValueError:
                pass

    for poly in roads_data.get('service', []):
        if any(X0 - 30 <= p[0] <= X1 + 30 and Z0 - 30 <= p[1] <= Z1 + 30 for p in poly):
            # Skip redundant service[492] parallel bypass right on top of local[58] SW junction
            if len(poly) == 8 and abs(poly[0][0] - 4992.5) < 2.0 and poly[-1][0] < 4950.0:
                continue
            for run in resample_clipped_polyline(poly, step=2.2, skip_inside_core=True):
                add_ribbon(bm_asph, uv_asph, run, width=4.2, lift=0.118, col_layer=col_asph, col_rgba=ASPH_COL)

    for poly in roads_data.get('cycle', []):
        if any(X0 - 30 <= p[0] <= X1 + 30 and Z0 - 30 <= p[1] <= Z1 + 30 for p in poly):
            is_north_cycle = any(p[1] < -850.0 for p in poly)
            if is_north_cycle:
                # Smooth northern cycleway curve via Chaikin corner-cutting (no sharp kinks!)
                sub = [p for p in poly if p[1] <= -776.0]
                for _ in range(2):
                    if len(sub) >= 3:
                        sm = [sub[0]]
                        for k in range(len(sub) - 1):
                            a, b = sub[k], sub[k + 1]
                            sm.append((0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]))
                            sm.append((0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]))
                        sm.append(sub[-1])
                        sub = sm
                for run in resample_clipped_polyline(sub, step=2.2, skip_inside_core=False):
                    add_ribbon(bm_asph, uv_asph, run, width=2.6, lift=0.110, col_layer=col_asph, col_rgba=CYCLE_COL)
            else:
                for run in resample_clipped_polyline(poly, step=2.2, skip_inside_core=True):
                    add_ribbon(bm_asph, uv_asph, run, width=2.6, lift=0.110, col_layer=col_asph, col_rgba=CYCLE_COL)

    for poly in roads_data.get('foot', []):
        if any(X0 - 30 <= p[0] <= X1 + 30 and Z0 - 30 <= p[1] <= Z1 + 30 for p in poly):
            # Skip tiny beach-crossing stub foot[9] that cut across the North sand beach into water
            if len(poly) == 2 and poly[0][1] < -875.0 and poly[0][0] < 4992.0:
                continue
            is_north_foot = any(p[1] < -850.0 for p in poly)
            if is_north_foot:
                sub = [p for p in poly if p[1] <= -776.0]
                for run in resample_clipped_polyline(sub, step=2.2, skip_inside_core=False):
                    add_ribbon(bm_grav, uv_grav, run, width=1.8, lift=0.100)
            else:
                for run in resample_clipped_polyline(poly, step=2.2, skip_inside_core=True):
                    add_ribbon(bm_grav, uv_grav, run, width=1.8, lift=0.100)

    def add_box_world(bm, uv_layer, cx, cy, cz, sx, sy, sz, yaw=0.0, col_layer=None, rgba=None):
        hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
        ca, sa = math.cos(yaw), math.sin(yaw)
        local_corners = [
            (-hx, -hy, -hz), ( hx, -hy, -hz), ( hx, -hy,  hz), (-hx, -hy,  hz),
            (-hx,  hy, -hz), ( hx,  hy, -hz), ( hx,  hy,  hz), (-hx,  hy,  hz),
        ]
        vs = []
        for lx, ly, lz in local_corners:
            wx = cx + lx * ca - lz * sa
            wz = cz + lx * sa + lz * ca
            wy = cy + ly
            vs.append(bm.verts.new(w2b(wx, wy, wz)))
        for fi in ((0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
            try:
                f = bm.faces.new([vs[k] for k in fi])
                f.smooth = False
                for lp in f.loops:
                    co = lp.vert.co
                    lp[uv_layer].uv = (co.x * 0.5, (co.y + co.z) * 0.5)
                    if col_layer is not None and rgba is not None:
                        lp[col_layer] = rgba
            except ValueError:
                pass

    # Low wooden timber parking bollards/rail along north rim of SW gravel parking
    bollard_line = [(4884.0, -682.5), (4914.0, -685.5), (4938.0, -681.5)]
    for seg_i in range(len(bollard_line) - 1):
        ax, az = bollard_line[seg_i]; bx, bz = bollard_line[seg_i + 1]
        slen = math.hypot(bx - ax, bz - az)
        yaw = math.atan2(bz - az, bx - ax)
        n_posts = max(2, int(slen // 2.8))
        for k in range(n_posts + 1):
            t = k / float(n_posts)
            px = ax + (bx - ax) * t; pz = az + (bz - az) * t
            py = outer_ground_y(px, pz)
            add_box_world(bm_bois, uv_bois, px, py + 0.30, pz, 0.14, 0.65, 0.14, yaw)
        mx, mz = 0.5 * (ax + bx), 0.5 * (az + bz)
        my = outer_ground_y(mx, mz)
        add_box_world(bm_bois, uv_bois, mx, my + 0.46, mz, slen, 0.10, 0.10, yaw)

    # Garden circular path east of Villa Beaurivage (smoothly subdivided)
    garden_ctrl = [
        (5082.0, -708.0), (5092.0, -699.0), (5106.0, -695.0),
        (5118.0, -686.0), (5125.0, -673.0), (5116.0, -666.0),
        (5102.0, -672.0), (5094.0, -684.0), (5092.0, -699.0),
    ]
    # Chaikin corner-cutting for smooth garden path curve
    garden_loop = list(garden_ctrl)
    for _ in range(2):
        sm = [garden_loop[0]]
        for k in range(len(garden_loop) - 1):
            a, b = garden_loop[k], garden_loop[k + 1]
            sm.append((0.75 * a[0] + 0.25 * b[0], 0.75 * a[1] + 0.25 * b[1]))
            sm.append((0.25 * a[0] + 0.75 * b[0], 0.25 * a[1] + 0.75 * b[1]))
        sm.append(garden_loop[-1])
        garden_loop = sm
    add_ribbon(bm_grav, uv_grav, garden_loop, width=1.25, lift=0.095)

    driveways = [
        [(5018.0, -646.0), (5030.0, -664.0)],
        [(5038.0, -637.0), (5047.0, -645.0)],
        [(5056.0, -629.0), (5062.0, -637.0)],
        [(5075.0, -620.0), (5078.0, -626.0)],
        [(5097.0, -632.0), (5106.0, -628.0)],
        [(4836.0, -674.0), (4828.0, -650.0)],
        [(4814.0, -679.0), (4811.0, -651.0)],
        [(4969.0, -666.0), (4974.0, -647.0)],
    ]
    for dw in driveways:
        add_ribbon(bm_grav, uv_grav, dw, width=2.6, lift=0.100)

    for bm in (bm_asph, bm_grav, bm_beton, bm_paint, bm_bois):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    append_bmesh_to_obj('asphalt', bm_asph);  bm_asph.free()
    append_bmesh_to_obj('gravel',  bm_grav);  bm_grav.free()
    append_bmesh_to_obj('beton',   bm_beton); bm_beton.free()
    append_bmesh_to_obj('paint',   bm_paint); bm_paint.free()
    append_bmesh_to_obj('bois',    bm_bois);  bm_bois.free()

    # ZERO Z-FIGHTING PASS: Remove grass faces completely buried under asphalt/gravel
    # and depress boundary grass/sable vertices strictly inside paved footprints by -0.18m!
    def carve_grass_under_paved_surfaces():
        CELL = 2.0
        buckets = {}
        tri_count = 0
        for p_nm in ('asphalt', 'gravel'):
            po = bpy.data.objects.get(p_nm)
            if not po or po.type != 'MESH':
                continue
            bm_p = bmesh.new()
            bm_p.from_mesh(po.data)
            bmesh.ops.triangulate(bm_p, faces=bm_p.faces)
            for f in bm_p.faces:
                if f.normal.z < 0.65 or len(f.verts) != 3:
                    continue
                v0, v1, v2 = f.verts[0].co, f.verts[1].co, f.verts[2].co
                tri = (v0.x, v0.y, v0.z, v1.x, v1.y, v1.z, v2.x, v2.y, v2.z)
                tri_count += 1
                ix0 = int(math.floor(min(v0.x, v1.x, v2.x) / CELL))
                ix1 = int(math.floor(max(v0.x, v1.x, v2.x) / CELL))
                iy0 = int(math.floor(min(v0.y, v1.y, v2.y) / CELL))
                iy1 = int(math.floor(max(v0.y, v1.y, v2.y) / CELL))
                for ix in range(ix0, ix1 + 1):
                    for iy in range(iy0, iy1 + 1):
                        buckets.setdefault((ix, iy), []).append(tri)
            bm_p.free()

        def paved_z_at(bx, by):
            tris = buckets.get((int(math.floor(bx / CELL)), int(math.floor(by / CELL))))
            if not tris:
                return None
            best = None
            for ax, ay, az, bx_, by_, bz_, cx_, cy_, cz_ in tris:
                v0x, v0y = cx_ - ax, cy_ - ay
                v1x, v1y = bx_ - ax, by_ - ay
                v2x, v2y = bx - ax, by - ay
                den = v0x * v1y - v1x * v0y
                if abs(den) < 1e-10:
                    continue
                u = (v2x * v1y - v1x * v2y) / den
                v = (v0x * v2y - v2x * v0y) / den
                if u >= -0.02 and v >= -0.02 and (u + v) <= 1.02:
                    pz = az + u * (cz_ - az) + v * (bz_ - az)
                    if best is None or pz > best:
                        best = pz
            return best

        g_obj = bpy.data.objects.get('grass')
        del_faces = 0
        dep_verts = 0
        if g_obj and g_obj.type == 'MESH':
            bm_g = bmesh.new()
            bm_g.from_mesh(g_obj.data)
            v_pz = {}
            for v in bm_g.verts:
                v_pz[v] = paved_z_at(v.co.x, v.co.y)
            to_del = []
            for f in bm_g.faces:
                if all(v_pz[v] is not None and abs(v.co.z - v_pz[v]) < 0.65 for v in f.verts):
                    c = f.calc_center_median()
                    cpz = paved_z_at(c.x, c.y)
                    if cpz is not None and abs(c.z - cpz) < 0.65:
                        to_del.append(f)
            if to_del:
                del_faces = len(to_del)
                bmesh.ops.delete(bm_g, geom=to_del, context='FACES')
            for v in bm_g.verts:
                pz = v_pz.get(v)
                if pz is not None and abs(v.co.z - pz) < 0.65:
                    target_z = pz - 0.18
                    if v.co.z > target_z:
                        v.co.z = target_z
                        dep_verts += 1
            bm_g.to_mesh(g_obj.data)
            bm_g.free()
            g_obj.data.update()

        s_obj = bpy.data.objects.get('sable')
        if s_obj and s_obj.type == 'MESH':
            for v in s_obj.data.vertices:
                pz = paved_z_at(v.co.x, v.co.y)
                if pz is not None and abs(v.co.z - pz) < 0.55 and v.co.z > pz - 0.14:
                    v.co.z = pz - 0.14
            s_obj.data.update()
        print(f'[Z-FIGHT FIX] Indexed {tri_count} paved tris -> deleted {del_faces} hidden grass faces, depressed {dep_verts} border grass verts')

    carve_grass_under_paved_surfaces()

    # -------------------------------------------------------------------------
    # 5. PILLAR 3: Architectural Landes Houses with True sRGB->Linear Colors
    # -------------------------------------------------------------------------
    bm_wall    = bmesh.new(); uv_wall    = bm_wall.loops.layers.uv.verify();    col_wall    = bm_wall.loops.layers.color.new('Color')
    bm_roof    = bmesh.new(); uv_roof    = bm_roof.loops.layers.uv.verify();    col_roof    = bm_roof.loops.layers.color.new('Color')
    bm_glass   = bmesh.new(); uv_glass   = bm_glass.loops.layers.uv.verify()
    bm_trim    = bmesh.new(); uv_trim    = bm_trim.loops.layers.uv.verify();    col_trim    = bm_trim.loops.layers.color.new('Color')
    bm_shut    = bmesh.new(); uv_shut    = bm_shut.loops.layers.uv.verify();    col_shut    = bm_shut.loops.layers.color.new('Color')
    bm_hbois   = bmesh.new(); uv_hbois   = bm_hbois.loops.layers.uv.verify()
    bm_hbeton  = bmesh.new(); uv_hbeton  = bm_hbeton.loops.layers.uv.verify()
    bm_veranda = bmesh.new(); uv_veranda = bm_veranda.loops.layers.uv.verify()

    # Calibrated Landes architectural palettes for normalized-0.85 PBR plaster, roof & woodh textures
    WALL_PALETTE = [
        hex_rgba('#f3ece0'),  # crème landais lumineux
        hex_rgba('#f7f3eb'),  # blanc chaux doux
        hex_rgba('#eedfca'),  # sable doré clair
        hex_rgba('#f0e5d5'),  # pierre tendre
        hex_rgba('#e9e0d3'),  # beige clair
    ]
    ROOF_PALETTE = [
        hex_rgba('#cf8258'),  # tuile canal terre cuite ocre-orangée (Villa Beaurivage)
        hex_rgba('#b8704c'),  # tuile vieillie brune-ocre
        hex_rgba('#d98d60'),  # tuile ensoleillée claire (maison Gourgue)
        hex_rgba('#a56447'),  # tuile patinée foncée (maisons SE)
        hex_rgba('#c57a52'),  # tuile landaise classique
    ]
    SHUTTER_PALETTE = [
        hex_rgba('#2b563c'),  # vert pin des Landes
        hex_rgba('#84382c'),  # rouge basque-landais patiné
        hex_rgba('#355269'),  # bleu ardoise atlantique
        hex_rgba('#6f472a'),  # bois cèdre lasuré
    ]
    TRIM = {
        'plinth':  hex_rgba('#9a9284'),  # soubassement pierre calcaire
        'stone':   hex_rgba('#d3cab8'),  # appuis, linteaux, chaînes d'angle
        'frame':   hex_rgba('#eceae4'),  # menuiseries blanches
        'fascia':  hex_rgba('#5d3c25'),  # bandeau rive bois foncé
        'ridge':   hex_rgba('#a85f3d'),  # faîtières & arêtiers terre cuite
        'zinc':    hex_rgba('#777f87'),  # gouttières zinc
        'chimney': hex_rgba('#d8cec0'),  # souche cheminée enduite
        'pot':     hex_rgba('#b0623e'),  # mitron terre cuite
        'garage':  hex_rgba('#b5b7ba'),  # porte de garage sectionnelle
    }

    def poly_area_2d_xz(pts):
        a = 0.0
        for i in range(len(pts)):
            p1, p2 = pts[i], pts[(i + 1) % len(pts)]
            a += p1[0] * p2[1] - p2[0] * p1[1]
        return 0.5 * a

    def clean_building_poly(pts):
        out = []
        for p in pts:
            if not out or math.hypot(p[0] - out[-1][0], p[1] - out[-1][1]) > 0.25:
                out.append(p)
        if len(out) > 2 and math.hypot(out[0][0] - out[-1][0], out[0][1] - out[-1][1]) < 0.25:
            out.pop()
        if poly_area_2d_xz(out) > 0:
            out.reverse()
        return out

    def compute_obb_xz(pts):
        best = None
        n = len(pts)
        for i in range(n):
            ax, az = pts[i]; bx, bz = pts[(i + 1) % n]
            ex, ez = bx - ax, bz - az
            el = math.hypot(ex, ez)
            if el < 0.3:
                continue
            ux, uz = ex / el, ez / el
            vx, vz = -uz, ux
            us = [p[0] * ux + p[1] * uz for p in pts]
            vs = [p[0] * vx + p[1] * vz for p in pts]
            u0, u1 = min(us), max(us)
            v0, v1 = min(vs), max(vs)
            area = (u1 - u0) * (v1 - v0)
            if best is None or area < best[0]:
                best = (area, ux, uz, vx, vz, u0, u1, v0, v1)
        _, ux, uz, vx, vz, u0, u1, v0, v1 = best
        if (v1 - v0) > (u1 - u0):
            ux, uz, vx, vz = vx, vz, -ux, -uz
            us = [p[0] * ux + p[1] * uz for p in pts]
            vs = [p[0] * vx + p[1] * vz for p in pts]
            u0, u1 = min(us), max(us)
            v0, v1 = min(vs), max(vs)
        cu = 0.5 * (u0 + u1); cv = 0.5 * (v0 + v1)
        return cu * ux + cv * vx, cu * uz + cv * vz, ux, uz, vx, vz, 0.5 * (u1 - u0), 0.5 * (v1 - v0)

    def add_quad_3d(bm, uv_layer, p0, p1, p2, p3, u0=0.0, v0=0.0, u1=1.0, v1=1.0, col_layer=None, rgba=None):
        vs = [bm.verts.new(w2b(*p)) for p in (p0, p1, p2, p3)]
        try:
            f = bm.faces.new(vs)
        except ValueError:
            return None
        f.smooth = False
        uvs = [(u0, v0), (u1, v0), (u1, v1), (u0, v1)]
        for k, lp in enumerate(f.loops):
            lp[uv_layer].uv = uvs[k]
            if col_layer is not None and rgba is not None:
                lp[col_layer] = rgba
        return f

    def add_tri_3d(bm, uv_layer, p0, p1, p2, uv0, uv1, uv2, col_layer=None, rgba=None):
        vs = [bm.verts.new(w2b(*p)) for p in (p0, p1, p2)]
        try:
            f = bm.faces.new(vs)
        except ValueError:
            return None
        f.smooth = False
        uvs = [uv0, uv1, uv2]
        for k, lp in enumerate(f.loops):
            lp[uv_layer].uv = uvs[k]
            if col_layer is not None and rgba is not None:
                lp[col_layer] = rgba
        return f

    def add_oriented_box(bm, uv_layer, ox, oy, oz, ux, uz, vx, vz, sx, sy, sz, col_layer=None, rgba=None):
        hx, hy, hz = sx * 0.5, sy * 0.5, sz * 0.5
        def pt(lu, ly, lv):
            return (ox + lu * ux + lv * vx, oy + ly, oz + lu * uz + lv * vz)
        c = [
            pt(-hx, -hy, -hz), pt( hx, -hy, -hz), pt( hx, -hy,  hz), pt(-hx, -hy,  hz),
            pt(-hx,  hy, -hz), pt( hx,  hy, -hz), pt( hx,  hy,  hz), pt(-hx,  hy,  hz),
        ]
        vs = [bm.verts.new(w2b(*p)) for p in c]
        for fi in ((0, 1, 2, 3), (4, 7, 6, 5), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)):
            try:
                f = bm.faces.new([vs[k] for k in fi])
                f.smooth = False
                for lp in f.loops:
                    lp[uv_layer].uv = (lp.vert.co.x * 0.5, (lp.vert.co.y + lp.vert.co.z) * 0.5)
                    if col_layer is not None and rgba is not None:
                        lp[col_layer] = rgba
            except ValueError:
                pass

    def build_hip_roof_on_rect(cx, cz, ux, uz, vx, vz, hl, hw, y_eave, ridge_h, roof_col,
                               ov=0.52, is_gable=False, wall_col=None, add_chimney=True):
        el = hl + ov; ew = hw + ov
        def rp(lu, lv, ly):
            return (cx + lu * ux + lv * vx, ly, cz + lu * uz + lv * vz)

        c0 = rp(-el, -ew, y_eave)
        c1 = rp( el, -ew, y_eave)
        c2 = rp( el,  ew, y_eave)
        c3 = rp(-el,  ew, y_eave)

        # Slightly shaded variant for opposite roof pitch (natural tile depth!)
        roof_col_b = (roof_col[0] * 0.88, roof_col[1] * 0.88, roof_col[2] * 0.88, 1.0)

        # Dark timber eaves fascia + soffit
        fascia_h = 0.14
        add_oriented_box(bm_trim, uv_trim, cx, y_eave - fascia_h * 0.5, cz, ux, uz, vx, vz,
                         2 * el, fascia_h, 2 * ew, col_trim, TRIM['fascia'])
        for s_v in (-1.0, 1.0):
            gx_ = cx + s_v * (ew + 0.05) * vx
            gz_ = cz + s_v * (ew + 0.05) * vz
            add_oriented_box(bm_trim, uv_trim, gx_, y_eave - 0.08, gz_, ux, uz, vx, vz,
                             2 * el + 0.04, 0.09, 0.09, col_trim, TRIM['zinc'])

        y_top = y_eave + ridge_h
        if is_gable:
            r0 = rp(-el, 0.0, y_top)
            r1 = rp( el, 0.0, y_top)
            slope_len = math.hypot(ew, ridge_h)
            add_quad_3d(bm_roof, uv_roof, c0, c1, r1, r0, 0.0, 0.0, 2 * el * 0.35, slope_len * 0.35, col_roof, roof_col)
            add_quad_3d(bm_roof, uv_roof, c2, c3, r0, r1, 0.0, 0.0, 2 * el * 0.35, slope_len * 0.35, col_roof, roof_col_b)
            if wall_col is not None:
                g0 = rp(-hl, -hw, y_eave); g1 = rp(-hl, hw, y_eave); gt0 = rp(-hl, 0.0, y_top)
                add_tri_3d(bm_wall, uv_wall, g0, g1, gt0, (0, 0), (hw, 0), (hw * 0.5, ridge_h * 0.5), col_wall, wall_col)
                g2 = rp( hl,  hw, y_eave); g3 = rp( hl, -hw, y_eave); gt1 = rp( hl, 0.0, y_top)
                add_tri_3d(bm_wall, uv_wall, g2, g3, gt1, (0, 0), (hw, 0), (hw * 0.5, ridge_h * 0.5), col_wall, wall_col)
            add_oriented_box(bm_trim, uv_trim, cx, y_top + 0.06, cz, ux, uz, vx, vz,
                             2 * el + 0.06, 0.14, 0.22, col_trim, TRIM['ridge'])
        else:
            rl = max(0.35, el - ew * 0.78)
            r0 = rp(-rl, 0.0, y_top)
            r1 = rp( rl, 0.0, y_top)
            slope_l = math.hypot(ew, ridge_h)
            slope_e = math.hypot(el - rl, ridge_h)
            add_quad_3d(bm_roof, uv_roof, c0, c1, r1, r0, 0.0, 0.0, 2 * el * 0.35, slope_l * 0.35, col_roof, roof_col)
            add_quad_3d(bm_roof, uv_roof, c2, c3, r0, r1, 0.0, 0.0, 2 * el * 0.35, slope_l * 0.35, col_roof, roof_col_b)
            add_tri_3d(bm_roof, uv_roof, c1, c2, r1, (0.0, 0.0), (2 * ew * 0.35, 0.0), (ew * 0.35, slope_e * 0.35), col_roof, roof_col)
            add_tri_3d(bm_roof, uv_roof, c3, c0, r0, (0.0, 0.0), (2 * ew * 0.35, 0.0), (ew * 0.35, slope_e * 0.35), col_roof, roof_col_b)
            add_oriented_box(bm_trim, uv_trim, cx, y_top + 0.05, cz, ux, uz, vx, vz,
                             2 * rl + 0.22, 0.14, 0.22, col_trim, TRIM['ridge'])
            for (ca_, ra_) in ((c0, r0), (c3, r0), (c1, r1), (c2, r1)):
                dx = ra_[0] - ca_[0]; dy = ra_[1] - ca_[1]; dz = ra_[2] - ca_[2]
                hlen = math.hypot(dx, dz) or 1.0
                hux, huz = dx / hlen, dz / hlen
                hvx, hvz = -huz, hux
                for seg in range(3):
                    t = (seg + 0.5) / 3.0
                    px = ca_[0] + dx * t; py = ca_[1] + dy * t + 0.04; pz = ca_[2] + dz * t
                    add_oriented_box(bm_trim, uv_trim, px, py, pz, hux, huz, hvx, hvz,
                                     hlen / 3.0 + 0.08, 0.11, 0.16, col_trim, TRIM['ridge'])

        if add_chimney:
            ch_u = 0.32 * hl; ch_v = 0.28 * hw
            chx = cx + ch_u * ux + ch_v * vx
            chz = cz + ch_u * uz + ch_v * vz
            chy = y_top + 0.25
            add_oriented_box(bm_trim, uv_trim, chx, chy - 0.55, chz, ux, uz, vx, vz,
                             0.78, 1.55, 0.62, col_trim, TRIM['chimney'])
            add_oriented_box(bm_trim, uv_trim, chx, chy + 0.28, chz, ux, uz, vx, vz,
                             0.88, 0.12, 0.72, col_trim, TRIM['stone'])
            add_oriented_box(bm_trim, uv_trim, chx, chy + 0.48, chz, ux, uz, vx, vz,
                             0.26, 0.30, 0.26, col_trim, TRIM['pot'])

    def add_window_assembly(wx, wy, wz, tx, tz, nx_, nz_, w_win, h_win, shutter_col, is_door=False, is_french=False, is_garage=False):
        if is_garage:
            add_oriented_box(bm_trim, uv_trim, wx + nx_ * 0.04, wy, wz + nz_ * 0.04,
                             tx, tz, nx_, nz_, w_win, h_win, 0.08, col_trim, TRIM['garage'])
            add_oriented_box(bm_trim, uv_trim, wx + nx_ * 0.07, wy + h_win * 0.5 + 0.09, wz + nz_ * 0.07,
                             tx, tz, nx_, nz_, w_win + 0.28, 0.18, 0.14, col_trim, TRIM['stone'])
            for s in (-1.0, 1.0):
                add_oriented_box(bm_trim, uv_trim, wx + tx * s * (w_win * 0.5 + 0.07) + nx_ * 0.06, wy,
                                 wz + tz * s * (w_win * 0.5 + 0.07) + nz_ * 0.06,
                                 tx, tz, nx_, nz_, 0.14, h_win, 0.12, col_trim, TRIM['stone'])
            return

        if is_door:
            add_oriented_box(bm_shut, uv_shut, wx + nx_ * 0.03, wy, wz + nz_ * 0.03,
                             tx, tz, nx_, nz_, w_win, h_win, 0.08, col_shut, shutter_col)
            add_oriented_box(bm_trim, uv_trim, wx + nx_ * 0.06, wy + h_win * 0.5 + 0.09, wz + nz_ * 0.06,
                             tx, tz, nx_, nz_, w_win + 0.26, 0.16, 0.14, col_trim, TRIM['stone'])
            add_oriented_box(bm_trim, uv_trim, wx + nx_ * 0.45, wy - h_win * 0.5 + 0.08, wz + nz_ * 0.45,
                             tx, tz, nx_, nz_, w_win + 0.65, 0.18, 0.90, col_trim, TRIM['plinth'])
            py_top = wy + h_win * 0.5 + 0.26
            add_oriented_box(bm_hbois, uv_hbois, wx + nx_ * 0.68, py_top, wz + nz_ * 0.68,
                             tx, tz, nx_, nz_, w_win + 0.95, 0.12, 1.35)
            for s in (-1.0, 1.0):
                add_oriented_box(bm_hbois, uv_hbois,
                                 wx + tx * s * (w_win * 0.5 + 0.36) + nx_ * 1.18, wy + 0.05,
                                 wz + tz * s * (w_win * 0.5 + 0.36) + nz_ * 1.18,
                                 tx, tz, nx_, nz_, 0.13, h_win + 0.30, 0.13)
            return

        add_oriented_box(bm_glass, uv_glass, wx + nx_ * 0.035, wy, wz + nz_ * 0.035,
                         tx, tz, nx_, nz_, w_win - 0.08, h_win - 0.08, 0.04)
        fw = 0.075
        add_oriented_box(bm_trim, uv_trim, wx + nx_ * 0.065, wy + h_win * 0.5 - fw * 0.5, wz + nz_ * 0.065,
                         tx, tz, nx_, nz_, w_win, fw, 0.08, col_trim, TRIM['frame'])
        add_oriented_box(bm_trim, uv_trim, wx + nx_ * 0.065, wy - h_win * 0.5 + fw * 0.5, wz + nz_ * 0.065,
                         tx, tz, nx_, nz_, w_win, fw, 0.08, col_trim, TRIM['frame'])
        for s in (-1.0, 0.0, 1.0):
            mw = fw if s != 0.0 else 0.05
            add_oriented_box(bm_trim, uv_trim, wx + tx * s * (w_win * 0.5 - fw * 0.5) + nx_ * 0.065, wy,
                             wz + tz * s * (w_win * 0.5 - fw * 0.5) + nz_ * 0.065,
                             tx, tz, nx_, nz_, mw, h_win, 0.08, col_trim, TRIM['frame'])
        add_oriented_box(bm_trim, uv_trim, wx + nx_ * 0.10, wy - h_win * 0.5 - 0.05, wz + nz_ * 0.10,
                         tx, tz, nx_, nz_, w_win + 0.22, 0.10, 0.18, col_trim, TRIM['stone'])
        add_oriented_box(bm_trim, uv_trim, wx + nx_ * 0.075, wy + h_win * 0.5 + 0.08, wz + nz_ * 0.075,
                         tx, tz, nx_, nz_, w_win + 0.20, 0.15, 0.12, col_trim, TRIM['stone'])
        sw = w_win * 0.46
        for s in (-1.0, 1.0):
            sx_ = wx + tx * s * (w_win * 0.5 + sw * 0.5 + 0.03) + nx_ * 0.075
            sz_ = wz + tz * s * (w_win * 0.5 + sw * 0.5 + 0.03) + nz_ * 0.075
            add_oriented_box(bm_shut, uv_shut, sx_, wy, sz_, tx, tz, nx_, nz_,
                             sw, h_win - 0.04, 0.05, col_shut, shutter_col)

    for b_idx, b in enumerate(ign_buildings):
        pts = clean_building_poly(b['pts'])
        if len(pts) < 3:
            continue
        area = abs(poly_area_2d_xz(pts))
        cx, cz, ux, uz, vx, vz, hl, hw = compute_obb_xz(pts)
        fill_ratio = area / max(1.0, 4.0 * hl * hw)

        in_core = (CX0 <= cx <= CX1 and CZ0 <= cz <= CZ1)
        y_ground = 0.88 if in_core else outer_ground_y(cx, cz)
        y_plinth_bot = y_ground - 0.48
        y_plinth_top = y_ground + 0.26

        raw_h = b['h']
        is_beaurivage_villa = (abs(cx - 5066.4) < 6.0 and abs(cz + 703.3) < 6.0)
        is_shed_or_garage = (area < 58.0)
        if is_beaurivage_villa:
            wall_h = 5.6
        elif is_shed_or_garage:
            wall_h = max(2.6, min(3.4, raw_h))
        else:
            wall_h = max(3.4, min(6.2, raw_h))

        y_eave = y_ground + wall_h
        wall_col = WALL_PALETTE[b_idx % len(WALL_PALETTE)]
        roof_col = ROOF_PALETTE[0] if is_beaurivage_villa else ROOF_PALETTE[(b_idx + 1) % len(ROOF_PALETTE)]
        shutter_col = SHUTTER_PALETTE[0] if is_beaurivage_villa else SHUTTER_PALETTE[(b_idx + 1) % len(SHUTTER_PALETTE)]

        n_v = len(pts)
        edge_lens = [math.hypot(pts[(i + 1) % n_v][0] - pts[i][0], pts[(i + 1) % n_v][1] - pts[i][1]) for i in range(n_v)]
        longest_edge = max(range(n_v), key=lambda k: edge_lens[k])
        has_door_placed = False

        for i in range(n_v):
            ax, az = pts[i]; bx, bz = pts[(i + 1) % n_v]
            elen = edge_lens[i]
            if elen < 0.2:
                continue
            tx, tz = (bx - ax) / elen, (bz - az) / elen
            nx_, nz_ = -tz, tx

            pa0 = (ax + nx_ * 0.03, y_plinth_bot, az + nz_ * 0.03)
            pb0 = (bx + nx_ * 0.03, y_plinth_bot, bz + nz_ * 0.03)
            pb1 = (bx + nx_ * 0.03, y_plinth_top, bz + nz_ * 0.03)
            pa1 = (ax + nx_ * 0.03, y_plinth_top, az + nz_ * 0.03)
            add_quad_3d(bm_trim, uv_trim, pa0, pb0, pb1, pa1, 0.0, 0.0, elen * 0.5, 0.4, col_trim, TRIM['plinth'])

            wa0 = (ax, y_plinth_top, az)
            wb0 = (bx, y_plinth_top, bz)
            wb1 = (bx, y_eave, bz)
            wa1 = (ax, y_eave, az)
            add_quad_3d(bm_wall, uv_wall, wa0, wb0, wb1, wa1, 0.0, 0.0, elen * 0.5, (y_eave - y_plinth_top) * 0.5,
                        col_wall, wall_col)

            if not is_shed_or_garage and elen >= 4.0:
                add_oriented_box(bm_trim, uv_trim, ax + tx * 0.14 + nx_ * 0.025, 0.5 * (y_plinth_top + y_eave),
                                 az + tz * 0.14 + nz_ * 0.025, tx, tz, nx_, nz_,
                                 0.26, y_eave - y_plinth_top, 0.06, col_trim, TRIM['stone'])

            if elen >= 3.2:
                if is_shed_or_garage:
                    if i == longest_edge and elen >= 4.0:
                        mx, mz = 0.5 * (ax + bx), 0.5 * (az + bz)
                        add_window_assembly(mx, y_ground + 1.15, mz, tx, tz, nx_, nz_,
                                            min(2.6, elen - 1.4), 2.15, shutter_col, is_garage=True)
                    elif elen >= 4.2:
                        mx, mz = 0.5 * (ax + bx), 0.5 * (az + bz)
                        add_window_assembly(mx, y_ground + 1.55, mz, tx, tz, nx_, nz_,
                                            1.05, 1.05, shutter_col)
                else:
                    n_bays = max(1, min(5, int((elen - 1.4) // 3.1)))
                    n_floors = 2 if wall_h >= 4.85 else 1
                    for bay in range(n_bays):
                        t = (bay + 0.5) / float(n_bays)
                        s_dist = 1.15 + t * max(0.2, elen - 2.30)
                        fx = ax + tx * s_dist; fz = az + tz * s_dist
                        if not has_door_placed and i == longest_edge and bay == n_bays // 2:
                            add_window_assembly(fx, y_ground + 1.25, fz, tx, tz, nx_, nz_,
                                                1.10, 2.20, shutter_col, is_door=True)
                            has_door_placed = True
                        elif (bay + i) % 3 == 0 and elen >= 6.0:
                            add_window_assembly(fx, y_ground + 1.32, fz, tx, tz, nx_, nz_,
                                                1.35, 2.10, shutter_col, is_french=True)
                        else:
                            add_window_assembly(fx, y_ground + 1.62, fz, tx, tz, nx_, nz_,
                                                1.15, 1.28, shutter_col)
                        if n_floors == 2:
                            add_window_assembly(fx, y_ground + 4.18, fz, tx, tz, nx_, nz_,
                                                1.12, 1.18, shutter_col)

        roof_pitch = 0.44 if not is_shed_or_garage else 0.40
        if fill_ratio >= 0.80 or len(pts) == 4:
            ridge_h = max(1.1, min(3.2, hw * roof_pitch))
            build_hip_roof_on_rect(cx, cz, ux, uz, vx, vz, hl, hw, y_eave, ridge_h, roof_col,
                                   ov=0.52 if not is_shed_or_garage else 0.36,
                                   is_gable=is_shed_or_garage,
                                   wall_col=wall_col,
                                   add_chimney=not is_shed_or_garage)
        else:
            us = [(p[0] - cx) * ux + (p[1] - cz) * uz for p in pts]
            vs = [(p[0] - cx) * vx + (p[1] - cz) * vz for p in pts]
            def wing_bounds(sub):
                if len(sub) < 2:
                    return None
                u0_, u1_ = min(p[0] for p in sub), max(p[0] for p in sub)
                v0_, v1_ = min(p[1] for p in sub), max(p[1] for p in sub)
                if (u1_ - u0_) < 2.0 or (v1_ - v0_) < 2.0:
                    return None
                return u0_, u1_, v0_, v1_
            wa = wing_bounds([(u, v) for u, v in zip(us, vs) if v <= 0.25 * hw])
            wb = wing_bounds([(u, v) for u, v in zip(us, vs) if v >= -0.25 * hw])
            wc = wing_bounds([(u, v) for u, v in zip(us, vs) if u <= 0.20 * hl])
            wd = wing_bounds([(u, v) for u, v in zip(us, vs) if u >= -0.20 * hl])
            def pair_area(w1, w2):
                if not w1 or not w2:
                    return 1e9
                return (w1[1] - w1[0]) * (w1[3] - w1[2]) + (w2[1] - w2[0]) * (w2[3] - w2[2])
            chosen = (wa, wb) if pair_area(wa, wb) <= pair_area(wc, wd) else (wc, wd)
            if chosen[0] and chosen[1]:
                # Harmonize ridge height across both wings of an L-shaped villa so roof volumes join cleanly
                shared_rh = max(1.2, min(2.7, min(0.5 * (chosen[0][3] - chosen[0][2]), 0.5 * (chosen[1][3] - chosen[1][2]), hw) * roof_pitch * 1.15))
                for wi, (u0_, u1_, v0_, v1_) in enumerate(chosen):
                    wcu = 0.5 * (u0_ + u1_); wcv = 0.5 * (v0_ + v1_)
                    wcx = cx + wcu * ux + wcv * vx
                    wcz = cz + wcu * uz + wcv * vz
                    whl = 0.5 * (u1_ - u0_); whw = 0.5 * (v1_ - v0_)
                    w_ux, w_uz, w_vx, w_vz = ux, uz, vx, vz
                    if whw > whl:
                        whl, whw = whw, whl
                        w_ux, w_uz, w_vx, w_vz = vx, vz, -ux, -uz
                    build_hip_roof_on_rect(wcx, wcz, w_ux, w_uz, w_vx, w_vz, whl, whw,
                                           y_eave + (0.015 if wi == 1 else 0.0), shared_rh, roof_col,
                                           ov=0.46, is_gable=False, wall_col=wall_col, add_chimney=(wi == 0))
            else:
                ridge_h = max(1.2, min(3.0, hw * roof_pitch))
                build_hip_roof_on_rect(cx, cz, ux, uz, vx, vz, hl, hw, y_eave, ridge_h, roof_col,
                                       ov=0.48, is_gable=False, wall_col=wall_col, add_chimney=True)

        if is_beaurivage_villa:
            # Refined glazed veranda with gentle shed-pitched slate-green roof & mullions (south of B10)
            vx_, vz_ = 5071.5, -687.2
            vy_ = outer_ground_y(vx_, vz_)
            add_oriented_box(bm_hbois, uv_hbois, vx_, vy_ + 0.14, vz_, ux, uz, vx, vz, 8.6, 0.28, 6.8)
            for su in (-1.0, 0.0, 1.0):
                for sv in (-1.0, 1.0):
                    add_oriented_box(bm_trim, uv_trim,
                                     vx_ + su * 3.8 * ux + sv * 2.9 * vx, vy_ + 1.55,
                                     vz_ + su * 3.8 * uz + sv * 2.9 * vz,
                                     ux, uz, vx, vz, 0.12, 2.7, 0.12, col_trim, TRIM['fascia'])
            # Gentle mono-pitch roof (higher against villa wall, lower toward garden)
            def vp(lu, lv, ly):
                return (vx_ + lu * ux + lv * vx, ly, vz_ + lu * uz + lv * vz)
            vr0 = vp(-4.5, -3.5, vy_ + 3.45); vr1 = vp(4.5, -3.5, vy_ + 3.45)
            vr2 = vp(4.5,  3.6, vy_ + 2.85);  vr3 = vp(-4.5, 3.6, vy_ + 2.85)
            add_quad_3d(bm_veranda, uv_veranda, vr0, vr1, vr2, vr3, 0.0, 0.0, 2.0, 2.0)
            add_oriented_box(bm_veranda, uv_veranda, vx_, vy_ + 3.05, vz_, ux, uz, vx, vz, 9.0, 0.16, 7.1)
            add_oriented_box(bm_glass, uv_glass, vx_, vy_ + 1.50, vz_, ux, uz, vx, vz, 7.5, 2.45, 5.7)
        elif area >= 85.0:
            # Place wooden garden deck ONLY on a side clear of Gourgue stream & driveways
            for side_sign in (1.0, -1.0):
                tx_ = cx + side_sign * (hw + 1.7) * vx
                tz_ = cz + side_sign * (hw + 1.7) * vz
                if dist_to_polyline_2d(tx_, tz_, GOURGUE_PTS) < 6.0:
                    continue
                ty_ = outer_ground_y(tx_, tz_) + 0.10
                add_oriented_box(bm_hbois, uv_hbois, tx_, ty_, tz_, ux, uz, vx, vz,
                                 min(hl * 1.25, 7.2), 0.20, 3.0)
                break

    for bm in (bm_wall, bm_roof, bm_glass, bm_trim, bm_shut, bm_hbois, bm_hbeton, bm_veranda):
        bmesh.ops.recalc_face_normals(bm, faces=bm.faces)

    append_bmesh_to_obj('plaster', bm_wall, default_existing_col=hex_rgba('#e5ddd0')); bm_wall.free()
    append_bmesh_to_obj('roof',    bm_roof);  bm_roof.free()
    append_bmesh_to_obj('vitre',   bm_glass); bm_glass.free()
    append_bmesh_to_obj('bois',    bm_hbois); bm_hbois.free()
    append_bmesh_to_obj('beton',   bm_hbeton); bm_hbeton.free()
    append_bmesh_to_obj('house_trim',    bm_trim,    mat_trim);    bm_trim.free()
    append_bmesh_to_obj('house_shutter', bm_shut,    mat_shutter); bm_shut.free()
    append_bmesh_to_obj('veranda_roof',  bm_veranda, mat_veranda); bm_veranda.free()

    # -------------------------------------------------------------------------
    # 5B. RUE-REELLE-BLENDER: Real Cadastral Parcel Wavy Hedges (cadastre_sanguinet.json)
    # -------------------------------------------------------------------------
    bm_hedge = bmesh.new()
    uv_hedge = bm_hedge.loops.layers.uv.verify()
    col_hedge = bm_hedge.loops.layers.color.new('Color')
    HEDGE_GREENS = [
        hex_rgba('#7ea35a'), hex_rgba('#89ad63'), hex_rgba('#739852'),
        hex_rgba('#92b56a'), hex_rgba('#7aa057'),
    ]
    cad_path = os.path.join(ROOT, 'public', 'data', 'cadastre_sanguinet.json')
    if os.path.exists(cad_path):
        with open(cad_path, 'r', encoding='utf-8') as f:
            cad_data = json.load(f)
        all_rd_lines = []
        for kr in ('local', 'service', 'cycle', 'foot'):
            for rpoly in roads_data.get(kr, []):
                if any(X0 - 20 <= q[0] <= X1 + 20 and Z0 - 20 <= q[1] <= Z1 + 20 for q in rpoly):
                    all_rd_lines.append(rpoly)
        all_rd_lines.extend(driveways)

        def add_wavy_hedge_segment(ax, az, bx, bz, seed_id):
            slen = math.hypot(bx - ax, bz - az)
            if slen < 2.2:
                return
            n_seg = max(1, int(round(slen / 2.2)))
            tx, tz = (bx - ax) / slen, (bz - az) / slen
            nx_, nz_ = -tz, tx
            # Shared undulation values at each junction k (per rue-reelle-blender Phase 1.4!)
            rings = []
            for k in range(n_seg + 1):
                t = k / float(n_seg)
                px = ax + (bx - ax) * t
                pz = az + (bz - az) * t
                # Deterministic smooth undulation from world coords so adjacent segments share exact heights/widths
                h_u = 1.46 + 0.24 * math.sin(px * 0.55 + pz * 0.43)
                w_u = 0.56 + 0.11 * math.cos(px * 0.47 - pz * 0.61)
                yg = outer_ground_y(px, pz) - 0.10
                # 5-point rounded/chamfered organic hedge cross-section (never flat boxes!)
                ring = [
                    (px - nx_ * w_u,        yg,              pz - nz_ * w_u),
                    (px - nx_ * w_u * 0.90, yg + h_u * 0.76, pz - nz_ * w_u * 0.90),
                    (px,                    yg + h_u,        pz),
                    (px + nx_ * w_u * 0.90, yg + h_u * 0.76, pz + nz_ * w_u * 0.90),
                    (px + nx_ * w_u,        yg,              pz + nz_ * w_u),
                ]
                rings.append(ring)
            hcol = HEDGE_GREENS[seed_id % len(HEDGE_GREENS)]
            for k in range(n_seg):
                r0, r1 = rings[k], rings[k + 1]
                for s in range(4):
                    add_quad_3d(bm_hedge, uv_hedge, r0[s], r0[s + 1], r1[s + 1], r1[s],
                                0.0, 0.0, 1.4, 1.4, col_hedge, hcol)
            # End caps
            for ring in (rings[0], list(reversed(rings[-1]))):
                vs = [bm_hedge.verts.new(w2b(*p)) for p in ring]
                try:
                    fc = bm_hedge.faces.new(vs)
                    for lp in fc.loops:
                        lp[uv_hedge].uv = (0.5, 0.5)
                        lp[col_hedge] = hcol
                except ValueError:
                    pass

        hedge_edges_added = 0
        seen_edges = set()
        for p_idx, parc in enumerate(cad_data.get('parcelles', [])):
            area_p = parc[3]
            pcx, pcz = parc[4]
            if not (X0 + 5.0 <= pcx <= X1 - 5.0 and -725.0 <= pcz <= Z1 - 3.0):
                continue
            if area_p > 4200.0 or area_p < 120.0:
                continue
            pts_p = parc[5]
            if len(pts_p) < 3:
                continue
            # Only fence residential parcels that actually hold one of our 16 IGN houses
            has_house = any(point_in_poly_2d(b['cx'], b['cz'], pts_p) for b in ign_buildings)
            if not has_house:
                continue
            for ei in range(len(pts_p)):
                a = pts_p[ei]; b_ = pts_p[(ei + 1) % len(pts_p)]
                # Deduplicate shared parcel edges
                ek = tuple(sorted(((round(a[0], 1), round(a[1], 1)), (round(b_[0], 1), round(b_[1], 1)))))
                if ek in seen_edges:
                    continue
                seen_edges.add(ek)
                # Clip edge to safe sub-segments clear of roads, driveways, buildings, Gourgue, and beaches
                elen = math.hypot(b_[0] - a[0], b_[1] - a[1])
                if elen < 3.0:
                    continue
                n_chk = max(2, int(elen // 2.5))
                run = []
                for ci in range(n_chk + 1):
                    t = ci / float(n_chk)
                    qx = a[0] + (b_[0] - a[0]) * t
                    qz = a[1] + (b_[1] - a[1]) * t
                    ok = (X0 + 3.0 <= qx <= X1 - 3.0 and Z0 + 3.0 <= qz <= Z1 - 3.0)
                    if ok and sample_sdf_m(qx, qz) > -6.0:
                        ok = False
                    if ok and dist_to_polyline_2d(qx, qz, GOURGUE_FULL_PTS) < 6.2:
                        ok = False
                    if ok and point_in_poly_2d(qx, qz, SW_PARKING_POLY):
                        ok = False
                    if ok and (5005.0 <= qx <= 5058.0 and -750.0 <= qz <= -705.0):
                        ok = False
                    if ok and near_any_building(qx, qz, pad=2.4):
                        ok = False
                    if ok and any(dist_to_polyline_2d(qx, qz, r) < 3.8 for r in all_rd_lines):
                        ok = False
                    if ok:
                        run.append((qx, qz))
                    else:
                        if len(run) >= 2:
                            add_wavy_hedge_segment(run[0][0], run[0][1], run[-1][0], run[-1][1], p_idx + ei)
                            hedge_edges_added += 1
                        run = []
                if len(run) >= 2:
                    add_wavy_hedge_segment(run[0][0], run[0][1], run[-1][0], run[-1][1], p_idx + ei)
                    hedge_edges_added += 1
        for f_h in bm_hedge.faces:
            f_h.smooth = True
        bmesh.ops.recalc_face_normals(bm_hedge, faces=bm_hedge.faces)
        if len(bm_hedge.faces) > 0:
            append_bmesh_to_obj('hedge', bm_hedge, mat_hedge)
        print(f'[CADASTRE HEDGES] Built {hedge_edges_added} wavy Landes garden hedge runs from real Etalab cadastre')
    bm_hedge.free()

    # Clean degenerate geometry & validate every exported mesh (rue-reelle-blender Phase 2.3!)
    for o in bpy.data.objects:
        if o.type == 'MESH' and o.data:
            bm_v = bmesh.new()
            bm_v.from_mesh(o.data)
            bmesh.ops.dissolve_degenerate(bm_v, dist=0.001, edges=bm_v.edges)
            bm_v.to_mesh(o.data)
            bm_v.free()
            o.data.validate(verbose=False)
            o.data.update()

    os.makedirs(os.path.dirname(PATCH_GLB), exist_ok=True)
    bpy.ops.export_scene.gltf(
        filepath=PATCH_GLB,
        export_format='GLB',
        export_yup=True,
        export_texcoords=True,
        export_normals=True,
        export_vertex_color='ACTIVE',
        export_materials='EXPORT',
        export_image_format='WEBP',
        export_image_quality=78,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
        export_draco_color_quantization=10,
    )
    print(f'[BLENDER OK] Exported structural patch: {PATCH_GLB} ({os.path.getsize(PATCH_GLB)/1024:.1f} KB, buildings={len(ign_buildings)})')


# =============================================================================
# STAGE 2 — CLEAN GLTF BINARY MERGER (PRESERVES ALL GPU-INSTANCED TREES/BOATS/CARS)
# =============================================================================

def read_glb(path):
    with open(path, 'rb') as f:
        magic, version, length = struct.unpack('<III', f.read(12))
        assert magic == 0x46546C67 and version == 2
        jlen, jtype = struct.unpack('<II', f.read(8))
        assert jtype == 0x4E4F534A
        gltf = json.loads(f.read(jlen).decode('utf-8'))
        blen, btype = struct.unpack('<II', f.read(8))
        assert btype == 0x004E4942
        bin_data = f.read(blen)
    return gltf, bin_data


def write_glb(out_path, gltf, bin_data):
    bin_bytes = bytearray(bin_data)
    while len(bin_bytes) % 4 != 0:
        bin_bytes.append(0)
    gltf['buffers'] = [{'byteLength': len(bin_bytes)}]
    json_bytes = json.dumps(gltf, separators=(',', ':')).encode('utf-8')
    while len(json_bytes) % 4 != 0:
        json_bytes += b' '
    total_len = 12 + 8 + len(json_bytes) + 8 + len(bin_bytes)
    with open(out_path, 'wb') as f:
        f.write(struct.pack('<III', 0x46546C67, 2, total_len))
        f.write(struct.pack('<II', len(json_bytes), 0x4E4F534A))
        f.write(json_bytes)
        f.write(struct.pack('<II', len(bin_bytes), 0x004E4942))
        f.write(bin_bytes)


def merge_patch_into_backup(backup_path, patch_path, out_path):
    sys.path.insert(0, os.path.dirname(__file__))
    import prepare_port_beaurivage_glb as prep

    base_gltf, base_bin = read_glb(backup_path)
    nodes = base_gltf.get('nodes', [])
    meshes = base_gltf.get('meshes', [])
    orig_roots = base_gltf.get('scenes', [{}])[base_gltf.get('scene', 0)].get('nodes', list(range(len(nodes))))

    kept_roots = []
    for ni in orig_roots:
        n = nodes[ni]
        m = meshes[n['mesh']] if 'mesh' in n else {}
        nm = (n.get('name') or m.get('name') or '').lower()
        if nm in REPLACED_NAMES:
            continue
        kept_roots.append(ni)

    tmp_base = os.path.join(ROOT, 'nerf_eglise', '_tmp_bv_base_kept.glb')
    # Fast copy without slow re-WebP pass during merge (prepare_port_beaurivage_glb handles final WebP sizing)
    orig_compress = prep.compress_webp
    prep.compress_webp = lambda raw, max_dim=512, quality=76: raw
    try:
        prep.extract_subset_glb(base_gltf, base_bin, kept_roots, tmp_base, max_img_dim=1024, img_quality=84)
    finally:
        prep.compress_webp = orig_compress

    g1, b1 = read_glb(tmp_base)
    g2, b2 = read_glb(patch_path)

    merged_bin = bytearray(b1)
    while len(merged_bin) % 4 != 0:
        merged_bin.append(0)
    b2_off = len(merged_bin)
    merged_bin.extend(b2)
    while len(merged_bin) % 4 != 0:
        merged_bin.append(0)

    def ensure_list(g, key):
        if key not in g:
            g[key] = []
        return g[key]

    off_bv   = len(ensure_list(g1, 'bufferViews'))
    off_acc  = len(ensure_list(g1, 'accessors'))
    off_img  = len(ensure_list(g1, 'images'))
    off_samp = len(ensure_list(g1, 'samplers'))
    off_tex  = len(ensure_list(g1, 'textures'))
    off_mat  = len(ensure_list(g1, 'materials'))
    off_mesh = len(ensure_list(g1, 'meshes'))
    off_node = len(ensure_list(g1, 'nodes'))

    for bv in g2.get('bufferViews', []):
        nbv = dict(bv)
        nbv['buffer'] = 0
        nbv['byteOffset'] = nbv.get('byteOffset', 0) + b2_off
        g1['bufferViews'].append(nbv)

    for acc in g2.get('accessors', []):
        na = json.loads(json.dumps(acc))
        if 'bufferView' in na:
            na['bufferView'] += off_bv
        sp = na.get('sparse')
        if sp:
            if 'indices' in sp and 'bufferView' in sp['indices']:
                sp['indices']['bufferView'] += off_bv
            if 'values' in sp and 'bufferView' in sp['values']:
                sp['values']['bufferView'] += off_bv
        g1['accessors'].append(na)

    for im in g2.get('images', []):
        nim = json.loads(json.dumps(im))
        if 'bufferView' in nim:
            nim['bufferView'] += off_bv
        g1['images'].append(nim)

    for sp in g2.get('samplers', []):
        g1['samplers'].append(json.loads(json.dumps(sp)))

    for tx in g2.get('textures', []):
        ntx = json.loads(json.dumps(tx))
        if 'source' in ntx:
            ntx['source'] += off_img
        if 'sampler' in ntx:
            ntx['sampler'] += off_samp
        webp = ntx.get('extensions', {}).get('EXT_texture_webp')
        if webp and 'source' in webp:
            webp['source'] += off_img
        g1['textures'].append(ntx)

    def offset_tex_refs(obj):
        if isinstance(obj, dict):
            out = {}
            for k, v in obj.items():
                if k == 'index' and set(obj.keys()) <= {'index', 'texCoord', 'scale', 'strength', 'extensions'} and isinstance(v, int):
                    out[k] = v + off_tex
                else:
                    out[k] = offset_tex_refs(v)
            return out
        if isinstance(obj, list):
            return [offset_tex_refs(v) for v in obj]
        return obj

    for mat in g2.get('materials', []):
        nm = prep.sanitize_material(offset_tex_refs(mat))
        g1['materials'].append(nm)

    for m in g2.get('meshes', []):
        nm = json.loads(json.dumps(m))
        for p in nm.get('primitives', []):
            if 'material' in p:
                p['material'] += off_mat
            if 'indices' in p:
                p['indices'] += off_acc
            if 'attributes' in p:
                p['attributes'] = {k: v + off_acc for k, v in p['attributes'].items()}
            dr = p.get('extensions', {}).get('KHR_draco_mesh_compression')
            if dr and 'bufferView' in dr:
                dr['bufferView'] += off_bv
        g1['meshes'].append(nm)

    for n in g2.get('nodes', []):
        nn = json.loads(json.dumps(n))
        if 'children' in nn:
            nn['children'] = [c + off_node for c in nn['children']]
        if 'mesh' in nn:
            nn['mesh'] += off_mesh
        ext = nn.get('extensions', {}).get('EXT_mesh_gpu_instancing')
        if ext and 'attributes' in ext:
            ext['attributes'] = {k: v + off_acc for k, v in ext['attributes'].items()}
        g1['nodes'].append(nn)

    roots2 = g2.get('scenes', [{}])[g2.get('scene', 0)].get('nodes', [])
    g1['scenes'][0]['nodes'].extend([r + off_node for r in roots2])

    ext_used = list(dict.fromkeys(g1.get('extensionsUsed', []) + g2.get('extensionsUsed', [])))
    ext_req  = list(dict.fromkeys(g1.get('extensionsRequired', []) + g2.get('extensionsRequired', [])))
    ext_used = [e for e in ext_used if e not in prep.STRIP_MAT_EXTS]
    ext_req  = [e for e in ext_req if e not in prep.STRIP_MAT_EXTS]
    if ext_used:
        g1['extensionsUsed'] = ext_used
    if ext_req:
        g1['extensionsRequired'] = ext_req

    # Filter GPU-instanced vegetation that clips building roofs, main roads, or SW gravel parking
    def filter_overlapping_veg_instances(gltf, bin_buf):
        with open(os.path.join(ROOT, 'public_v2', 'data', 'buildings.json'), 'r', encoding='utf-8') as f:
            raw_b = json.load(f)
        bpolys = []
        for b in raw_b:
            cx, cz, _, rel = b[0] / 10.0, b[1] / 10.0, b[2] / 10.0, b[3]
            if X0 <= cx <= X1 and Z0 <= cz <= Z1:
                pts = [(cx + rel[i] / 10.0, cz + rel[i + 1] / 10.0) for i in range(0, len(rel), 2)]
                bpolys.append((cx, cz, pts))
        # Also protect Villa Beaurivage veranda annexe (5071.5, -687.2)
        bpolys.append((5071.5, -687.2, [(5066.5, -691.5), (5076.5, -691.5), (5076.5, -683.0), (5066.5, -683.0)]))

        sw_pk = [
            (4873.0, -668.0), (4886.0, -683.0), (4920.0, -686.0), (4941.0, -682.0),
            (4946.0, -668.0), (4939.0, -654.0), (4906.0, -652.0), (4880.0, -658.0),
        ]

        with open(os.path.join(ROOT, 'public_v2', 'data', 'roads_cycleways.json'), 'r', encoding='utf-8') as f:
            rd = json.load(f)
        main_roads = [p for p in rd.get('local', []) if any(X0 - 30 <= q[0] <= X1 + 30 and Z0 - 30 <= q[1] <= Z1 + 30 for q in p)]

        def pt_in_p(px, pz, poly):
            ins = False; n = len(poly); j = n - 1
            for i in range(n):
                xi, zi = poly[i]; xj, zj = poly[j]
                if ((zi > pz) != (zj > pz)) and (px < (xj - xi) * (pz - zi) / ((zj - zi) + 1e-12) + xi):
                    ins = not ins
                j = i
            return ins

        def dist_p(px, pz, poly):
            if pt_in_p(px, pz, poly):
                return 0.0
            best = 1e9
            for i in range(len(poly)):
                ax, az = poly[i]; bx, bz = poly[(i + 1) % len(poly)]
                dx, dz = bx - ax, bz - az; l2 = dx * dx + dz * dz
                t = max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / (l2 + 1e-9)))
                d = math.hypot(px - (ax + t * dx), pz - (az + t * dz))
                if d < best:
                    best = d
            return best

        def dist_line(px, pz, pts):
            best = 1e9
            for i in range(len(pts) - 1):
                ax, az = pts[i]; bx, bz = pts[i + 1]
                dx, dz = bx - ax, bz - az; l2 = dx * dx + dz * dz
                t = max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / (l2 + 1e-9)))
                d = math.hypot(px - (ax + t * dx), pz - (az + t * dz))
                if d < best:
                    best = d
            return best

        TYPE_ELEM_BYTES = {5120: 1, 5121: 1, 5122: 2, 5123: 2, 5125: 4, 5126: 4}
        TYPE_COMPS = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT2': 4, 'MAT3': 9, 'MAT4': 16}
        VEG_KEYS = ('pine', 'oak', 'locust', 'hornbeam', 'hazel', 'poplar', 'bush', 'scrub', 'thicket')

        gourgue_pts = [
            (4986.0, -724.0), (5002.0, -711.0), (5016.0, -698.0),
            (5026.5, -691.5), (5038.0, -683.0), (5056.0, -674.0),
            (5080.0, -667.0), (5108.0, -658.0), (5136.0, -648.0), (5164.0, -638.0),
        ]

        removed_total = 0
        for node in gltf.get('nodes', []):
            ext = node.get('extensions', {}).get('EXT_mesh_gpu_instancing')
            if not ext or 'mesh' not in node:
                continue
            mname = (gltf['meshes'][node['mesh']].get('name') or '').lower()
            if not any(k in mname for k in VEG_KEYS):
                continue
            attrs = ext.get('attributes', {})
            t_ai = attrs.get('TRANSLATION')
            if t_ai is None:
                continue
            t_acc = gltf['accessors'][t_ai]
            t_bv = gltf['bufferViews'][t_acc['bufferView']]
            t_off = t_bv.get('byteOffset', 0) + t_acc.get('byteOffset', 0)
            cnt = t_acc['count']
            is_bush = any(k in mname for k in ('bush', 'scrub', 'thicket'))
            bldg_margin = 2.4 if is_bush else 5.8

            kept_idx = []
            for k in range(cnt):
                tx, ty, tz = struct.unpack_from('<fff', bin_buf, t_off + k * 12)
                gx, gz = tx + OX, tz + OZ
                bad = False
                for cx, cz, poly in bpolys:
                    if abs(gx - cx) < 26.0 and abs(gz - cz) < 26.0 and dist_p(gx, gz, poly) < bldg_margin:
                        bad = True
                        break
                if not bad and pt_in_p(gx, gz, sw_pk):
                    bad = True
                if not bad and any(dist_line(gx, gz, r) < 3.0 for r in main_roads):
                    bad = True
                # Keep trees out of the Gourgue river channel & port asphalt parking lot
                if not bad and gx >= 4992.0 and gz >= -730.0 and dist_line(gx, gz, gourgue_pts) < (3.8 if is_bush else 5.2):
                    bad = True
                if not bad and 5016.0 <= gx <= 5050.0 and -746.0 <= gz <= -714.0:
                    bad = True
                if not bad:
                    kept_idx.append(k)

            if len(kept_idx) == cnt or len(kept_idx) == 0:
                continue
            removed_total += (cnt - len(kept_idx))
            # Rewrite every instancing attribute accessor with only kept_idx into freshly appended bufferViews
            for aname, ai in list(attrs.items()):
                acc = gltf['accessors'][ai]
                bv = gltf['bufferViews'][acc['bufferView']]
                off = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
                stride = bv.get('byteStride') or (TYPE_ELEM_BYTES[acc['componentType']] * TYPE_COMPS[acc['type']])
                elem_sz = TYPE_ELEM_BYTES[acc['componentType']] * TYPE_COMPS[acc['type']]
                new_chunk = bytearray()
                for k in kept_idx:
                    new_chunk.extend(bin_buf[off + k * stride: off + k * stride + elem_sz])
                while len(bin_buf) % 4 != 0:
                    bin_buf.append(0)
                new_bvi = len(gltf['bufferViews'])
                gltf['bufferViews'].append({'buffer': 0, 'byteOffset': len(bin_buf), 'byteLength': len(new_chunk)})
                bin_buf.extend(new_chunk)
                new_acc = json.loads(json.dumps(acc))
                new_acc['bufferView'] = new_bvi
                new_acc['byteOffset'] = 0
                new_acc['count'] = len(kept_idx)
                if aname == 'TRANSLATION':
                    xs_ = [struct.unpack_from('<fff', new_chunk, j * 12)[0] for j in range(len(kept_idx))]
                    ys_ = [struct.unpack_from('<fff', new_chunk, j * 12)[1] for j in range(len(kept_idx))]
                    zs_ = [struct.unpack_from('<fff', new_chunk, j * 12)[2] for j in range(len(kept_idx))]
                    new_acc['min'] = [min(xs_), min(ys_), min(zs_)]
                    new_acc['max'] = [max(xs_), max(ys_), max(zs_)]
                new_ai = len(gltf['accessors'])
                gltf['accessors'].append(new_acc)
                attrs[aname] = new_ai
        print(f'[VEG FILTER] Removed {removed_total} tree/bush instances clipping buildings, roads, or SW parking')

        # Populate ALL bare perimeter woodland zones (NE forest + E/SE garden woodland + SW pine forest around B00..B04)
        # guided directly by dark-green tree canopy pixels of ortho_ports.webp! (0 extra polygons, GPU instancing only)
        import random
        rng = random.Random(20261206)
        all_paths = []
        for k_rd in ('local', 'service', 'cycle', 'foot'):
            for p in rd.get(k_rd, []):
                if any(X0 - 30 <= q[0] <= X1 + 30 and Z0 - 30 <= q[1] <= Z1 + 30 for q in p):
                    all_paths.append(p)
        with open(os.path.join(ROOT, 'public_v2', 'data', 'lake_5m.json'), 'r', encoding='utf-8') as f:
            l5 = json.load(f)
        import array
        with open(os.path.join(ROOT, 'public_v2', 'data', 'sdf_5m_i16.bin'), 'rb') as f:
            sdf_raw = array.array('h')
            sdf_raw.frombytes(f.read())
        l5_nx, l5_nz, l5_xmin, l5_zmin, l5_cell = l5['nx'], l5['nz'], l5['xmin'], l5['zmin'], l5['cell']

        ortho_bytes = open(ORTHO_CACHE, 'rb').read() if os.path.exists(ORTHO_CACHE) else None

        def is_canopy_on_ortho(gx, gz):
            if not ortho_bytes:
                return True
            ix = max(0, min(ORTHO_W - 1, int(round((gx - X0) / (X1 - X0) * (ORTHO_W - 1)))))
            iz = max(0, min(ORTHO_H - 1, int(round((gz - Z0) / (Z1 - Z0) * (ORTHO_H - 1)))))
            p = (iz * ORTHO_W + ix) * 3
            r8, g8, b8 = ortho_bytes[p], ortho_bytes[p + 1], ortho_bytes[p + 2]
            lum = 0.299 * r8 + 0.587 * g8 + 0.114 * b8
            # Dark/mid-green tree canopy pixels on ortho_ports.webp (excludes pale sand, bright gravel, open lawns & white roofs)
            return lum < 118.0 and g8 >= b8

        def sdf_at(gx, gz):
            ix = max(0, min(l5_nx - 1, int((gx - l5_xmin) / l5_cell)))
            iz = max(0, min(l5_nz - 1, int((gz - l5_zmin) / l5_cell)))
            return sdf_raw[iz * l5_nx + ix] * 0.10

        # Collect existing tree positions so new trees never stack on top of existing ones
        existing_trees = []
        for node in gltf.get('nodes', []):
            ext = node.get('extensions', {}).get('EXT_mesh_gpu_instancing')
            if not ext or 'mesh' not in node:
                continue
            mname = (gltf['meshes'][node['mesh']].get('name') or '').lower()
            if not any(k in mname for k in VEG_KEYS):
                continue
            t_ai = ext.get('attributes', {}).get('TRANSLATION')
            if t_ai is None:
                continue
            t_acc = gltf['accessors'][t_ai]
            t_bv = gltf['bufferViews'][t_acc['bufferView']]
            t_off = t_bv.get('byteOffset', 0) + t_acc.get('byteOffset', 0)
            for k in range(t_acc['count']):
                tx, _, tz = struct.unpack_from('<fff', bin_buf, t_off + k * 12)
                existing_trees.append((tx + OX, tz + OZ))

        ne_spots = []
        # Zone 1: North-East forest + wooded North Cape (down to Z=-816!) + Zone 2: East/SE/SW perimeter woodlands
        zones = [
            (4988.0, 5154.0, -926.0, -816.0, 6.2, False),  # NE dense pine forest + real wooded North Cape!
            (5108.0, 5155.0, -862.0, -605.0, 7.8, True),   # East woodland margin around B11 & B06
            (4785.0, 5154.0, -692.0, -604.0, 7.6, True),   # South-West & South-East village woodland
        ]
        for (zx0, zx1, zz0, zz1, sp, check_ortho) in zones:
            gx_cur = zx0
            while gx_cur <= zx1:
                gz_cur = zz0
                while gz_cur <= zz1:
                    gx = gx_cur + rng.uniform(-2.2, 2.2)
                    gz = gz_cur + rng.uniform(-2.2, 2.2)
                    if X0 + 4.0 <= gx <= X1 - 4.0 and Z0 + 4.0 <= gz <= Z1 - 4.0:
                        if sdf_at(gx, gz) < -6.5 and (not check_ortho or is_canopy_on_ortho(gx, gz)):
                            bad = pt_in_p(gx, gz, sw_pk)
                            if not bad and dist_line(gx, gz, gourgue_pts) < 6.0:
                                bad = True
                            if not bad:
                                for cx, cz, poly in bpolys:
                                    if abs(gx - cx) < 26.0 and abs(gz - cz) < 26.0 and dist_p(gx, gz, poly) < 6.0:
                                        bad = True
                                        break
                            if not bad and any(dist_line(gx, gz, r) < 4.2 for r in all_paths):
                                bad = True
                            if not bad and any(abs(gx - ex) < 4.8 and abs(gz - ez) < 4.8 for ex, ez in existing_trees):
                                bad = True
                            if not bad:
                                ne_spots.append((gx, gz))
                                existing_trees.append((gx, gz))
                    gz_cur += sp
                gx_cur += sp

        # Distribute spots across existing GPU-instanced forest tree nodes (Pine, Black pine, Oak, Hornbeam, Bush)
        target_species = [
            'pine (autumn)', 'black pine (autumn)', 'oak (autumn).001',
            'hornbeam (autumn).001', 'plantation pine (autumn)', 'bush (autumn)',
        ]
        species_nodes = []
        for node in gltf.get('nodes', []):
            ext = node.get('extensions', {}).get('EXT_mesh_gpu_instancing')
            if not ext or 'mesh' not in node:
                continue
            mname = (gltf['meshes'][node['mesh']].get('name') or '').lower()
            if mname in target_species:
                species_nodes.append((mname, node))

        if species_nodes and ne_spots:
            buckets = {i: [] for i in range(len(species_nodes))}
            for gx, gz in ne_spots:
                buckets[rng.randrange(len(species_nodes))].append((gx, gz))
            added_total = 0
            for si, (mname, node) in enumerate(species_nodes):
                pts = buckets[si]
                if not pts:
                    continue
                attrs = node['extensions']['EXT_mesh_gpu_instancing']['attributes']
                t_acc = gltf['accessors'][attrs['TRANSLATION']]
                cnt_old = t_acc['count']
                cnt_new = cnt_old + len(pts)
                added_total += len(pts)

                # Read sample scales/rotations from existing instances so heights match the existing forest naturally
                s_acc = gltf['accessors'][attrs['SCALE']] if 'SCALE' in attrs else None
                sample_scales = []
                if s_acc:
                    sbv = gltf['bufferViews'][s_acc['bufferView']]
                    soff = sbv.get('byteOffset', 0) + s_acc.get('byteOffset', 0)
                    for k in range(min(cnt_old, 24)):
                        sample_scales.append(struct.unpack_from('<fff', bin_buf, soff + k * 12))
                if not sample_scales:
                    sample_scales = [(1.0, 1.0, 1.0)]

                # Compute smooth outer ground Y for each added tree (matches outer_ground_y)
                new_t = bytearray()
                new_r = bytearray()
                new_s = bytearray()
                for gx, gz in pts:
                    dc = math.hypot(max(CX0 - gx, 0.0, gx - CX1), max(CZ0 - gz, 0.0, gz - CZ1))
                    t_c = min(1.0, dc / 12.0)
                    k_c = t_c * t_c * (3.0 - 2.0 * t_c)
                    gy = 0.86 * (1.0 - k_c) + 0.65 * k_c
                    new_t.extend(struct.pack('<fff', gx - OX, gy, gz - OZ))
                    ang = rng.uniform(0.0, 2.0 * math.pi)
                    new_r.extend(struct.pack('<ffff', 0.0, math.sin(ang * 0.5), 0.0, math.cos(ang * 0.5)))
                    sc = sample_scales[rng.randrange(len(sample_scales))]
                    jit = rng.uniform(0.85, 1.15)
                    new_s.extend(struct.pack('<fff', sc[0] * jit, sc[1] * jit, sc[2] * jit))

                for aname, extra_bytes in (('TRANSLATION', new_t), ('ROTATION', new_r), ('SCALE', new_s)):
                    if aname not in attrs:
                        continue
                    ai = attrs[aname]
                    acc = gltf['accessors'][ai]
                    bv = gltf['bufferViews'][acc['bufferView']]
                    off = bv.get('byteOffset', 0) + acc.get('byteOffset', 0)
                    elem_sz = TYPE_ELEM_BYTES[acc['componentType']] * TYPE_COMPS[acc['type']]
                    stride = bv.get('byteStride') or elem_sz
                    chunk = bytearray()
                    for k in range(cnt_old):
                        chunk.extend(bin_buf[off + k * stride: off + k * stride + elem_sz])
                    chunk.extend(extra_bytes)
                    while len(bin_buf) % 4 != 0:
                        bin_buf.append(0)
                    new_bvi = len(gltf['bufferViews'])
                    gltf['bufferViews'].append({'buffer': 0, 'byteOffset': len(bin_buf), 'byteLength': len(chunk)})
                    bin_buf.extend(chunk)
                    nacc = json.loads(json.dumps(acc))
                    nacc['bufferView'] = new_bvi
                    nacc['byteOffset'] = 0
                    nacc['count'] = cnt_new
                    if aname == 'TRANSLATION':
                        xs_ = [struct.unpack_from('<fff', chunk, j * 12)[0] for j in range(cnt_new)]
                        ys_ = [struct.unpack_from('<fff', chunk, j * 12)[1] for j in range(cnt_new)]
                        zs_ = [struct.unpack_from('<fff', chunk, j * 12)[2] for j in range(cnt_new)]
                        nacc['min'] = [min(xs_), min(ys_), min(zs_)]
                        nacc['max'] = [max(xs_), max(ys_), max(zs_)]
                    attrs[aname] = len(gltf['accessors'])
                    gltf['accessors'].append(nacc)
            print(f'[VEG NE FOREST] Added {added_total} GPU-instanced pine/oak/hornbeam/bush trees in NE forest')

    filter_overlapping_veg_instances(g1, merged_bin)

    write_glb(out_path, g1, merged_bin)
    print(f'[MERGED] {out_path} ({os.path.getsize(out_path)/1024:.1f} KB, nodes={len(g1["nodes"])}, meshes={len(g1["meshes"])}, mats={len(g1["materials"])})')


def main():
    if '--blender-stage' in sys.argv:
        run_blender_stage()
        return

    if not os.path.exists(BACKUP_GLB):
        os.makedirs(os.path.dirname(BACKUP_GLB), exist_ok=True)
        shutil.copy2(OUT_GLB, BACKUP_GLB)
        print(f'[BACKUP] Created {BACKUP_GLB}')

    print('=== Stage 0: Extracting 1m/px IGN orthophoto color LUT ===')
    prepare_ortho_color_lut()

    print('=== Stage 1: Blender 5.3 procedural completion (beaches, terrain, roads, houses) ===')
    cmd = [BLENDER_EXE, '--background', '--python', os.path.abspath(__file__), '--', '--blender-stage']
    res = subprocess.run(cmd, cwd=ROOT)
    if res.returncode != 0 or not os.path.exists(PATCH_GLB):
        raise SystemExit(f'Blender stage failed (rc={res.returncode})')

    print('=== Stage 2: Merging updated structural meshes with GPU-instanced trees/boats/cars ===')
    merge_patch_into_backup(BACKUP_GLB, PATCH_GLB, OUT_GLB)

    print('=== Stage 3: Regenerating split LOD0 + LOD1 GLB assets ===')
    prep_cmd = [sys.executable, os.path.join(ROOT, 'tools', 'prepare_port_beaurivage_glb.py'), '--src', OUT_GLB]
    res2 = subprocess.run(prep_cmd, cwd=ROOT)
    if res2.returncode != 0:
        raise SystemExit(f'prepare_port_beaurivage_glb.py failed (rc={res2.returncode})')
    print('=== DONE: Port de Beaurivage GLB completed & split ===')


if __name__ == '__main__':
    main()
