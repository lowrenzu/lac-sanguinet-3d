#!/usr/bin/env python3
"""Precompute real cadastral property boundaries, driveways, garden shrubs, and
ortho-detected swimming pools for all of Sanguinet outside the 6 HD GLB quartiers.

Outputs:
  public_v2/data/sanguinet_plots.json

Tiled in 250 m x 250 m cells so src/sanguinetCadastrePlots.js renders them with
1 merged PBR mesh per material per tile + distance culling (60 FPS).
"""

import json
import math
import re
import struct
import zlib
from collections import defaultdict, deque
from pathlib import Path

import numpy as np
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
CADASTRE_PATH = ROOT / "public/data/cadastre_sanguinet.json"
BUILDINGS_PATH = ROOT / "public_v2/data/buildings.json"
ROADS_PATH = ROOT / "public_v2/data/roads_cycleways.json"
PARKS_PATH = ROOT / "public_v2/data/sanguinet_parks.json"
LAKE5_JSON = ROOT / "public_v2/data/lake_5m.json"
SDF5_BIN = ROOT / "public_v2/data/sdf_5m_i16.bin"
ORTHO_WEBP = ROOT / "public_v2/data/ortho_sanguinet.webp"
ORTHO_JSON = ROOT / "public_v2/data/ortho_sanguinet.json"
FILTERS_JS = ROOT / "src/buildingFilters.js"
OUT_JSON = ROOT / "public_v2/data/sanguinet_plots.json"

# Sanguinet urban bounds (covers full town + east/north outskirts)
BOUNDS = (2700.0, 5690.0, -1980.0, 1550.0)  # x0, x1, z0, z1
TILE_SIZE = 250.0


def load_hd_building_keys():
    """Extract all building keys covered by HD GLB quartiers or HD plazas."""
    txt = FILTERS_JS.read_text(encoding="utf-8")
    keys = set()
    for block_name in (
        "QUARTIERS_HD_KEYS",
        "PLACE_MAIRIE_KEYS",
        "CAFE_KEYS",
        "CENTER_KEYS",
        "EXTRA_CENTER_KEYS",
    ):
        m = re.search(rf"const\s+{block_name}\s*=\s*new Set\(\[(.*?)\]\)", txt, re.S)
        if not m:
            continue
        for km in re.finditer(r"'(-?\d+,-?\d+)'", m.group(1)):
            keys.add(km.group(1))
    return keys


def point_in_poly(px, pz, ring):
    inside = False
    n = len(ring)
    j = n - 1
    for i in range(n):
        xi, zi = ring[i][0], ring[i][1]
        xj, zj = ring[j][0], ring[j][1]
        if ((zi > pz) != (zj > pz)) and (px < (xj - xi) * (pz - zi) / (zj - zi + 1e-12) + xi):
            inside = not inside
        j = i
    return inside


def dist_point_seg_sq(px, pz, ax, az, bx, bz):
    vx, vz = bx - ax, bz - az
    l2 = vx * vx + vz * vz
    if l2 < 1e-9:
        dx, dz = px - ax, pz - az
        return dx * dx + dz * dz, ax, az
    t = max(0.0, min(1.0, ((px - ax) * vx + (pz - az) * vz) / l2))
    qx, qz = ax + vx * t, az + vz * t
    dx, dz = px - qx, pz - qz
    return dx * dx + dz * dz, qx, qz


def simplify_ring(ring, eps=0.45):
    """Lightweight closed ring simplification preserving corners."""
    if len(ring) < 4:
        return ring
    pts = list(ring)
    if math.hypot(pts[0][0] - pts[-1][0], pts[0][1] - pts[-1][1]) < 0.05:
        pts = pts[:-1]
    if len(pts) < 3:
        return pts

    # Drop near-collinear intermediate vertices iteratively
    changed = True
    while changed and len(pts) > 3:
        changed = False
        out = []
        n = len(pts)
        for i in range(n):
            prev_p = out[-1] if out else pts[(i - 1) % n]
            cur_p = pts[i]
            next_p = pts[(i + 1) % n]
            if math.hypot(cur_p[0] - prev_p[0], cur_p[1] - prev_p[1]) < 0.7:
                changed = True
                continue
            d2, _, _ = dist_point_seg_sq(cur_p[0], cur_p[1], prev_p[0], prev_p[1], next_p[0], next_p[1])
            if d2 < eps * eps:
                changed = True
                continue
            out.append(cur_p)
        if len(out) >= 3:
            pts = out
        else:
            break
    return pts


def poly_bbox(ring):
    xs = [p[0] for p in ring]
    zs = [p[1] for p in ring]
    return min(xs), max(xs), min(zs), max(zs)


def deterministic_hash(s):
    h = 2166136261
    for ch in s:
        h ^= ord(ch)
        h = (h * 16777619) & 0xFFFFFFFF
    return h


def load_sdf():
    meta = json.loads(LAKE5_JSON.read_text(encoding="utf-8"))
    nx, nz = int(meta["nx"]), int(meta["nz"])
    raw = np.fromfile(SDF5_BIN, dtype=np.int16).reshape(nz, nx)
    x0, z0 = float(meta["xmin"]), float(meta["zmin"])
    step = float(meta["cell"])

    def sample(x, z):
        ix = int(round((x - x0) / step))
        iz = int(round((z - z0) / step))
        if ix < 0 or iz < 0 or ix >= nx or iz >= nz:
            return -50.0
        return float(raw[iz, ix]) * 0.1  # positive = water, negative = land (meters)

    return sample


def is_in_excluded_hd_zone(x, z):
    """Exact footprints of sculpted HD zones / special areas outside parcel matching."""
    # Port de Beaurivage HD GLB
    if 4778.0 <= x <= 5162.0 and -932.0 <= z <= -600.0:
        return True
    # Intermarché HD GLB
    if 4455.0 <= x <= 4652.0 and -215.0 <= z <= 6.0:
        return True
    # Place du Marché / L'Amassa / Halle / École 2026 HD
    if 4812.0 <= x <= 4968.0 and -242.0 <= z <= -68.0:
        return True
    # Place de la Mairie / Rond-point Mairie HD
    if 4865.0 <= x <= 5032.0 and -408.0 <= z <= -242.0:
        return True
    # Camping Les Oréades (already has its own detailed module)
    if 4615.0 <= x <= 5020.0 and -1880.0 <= z <= -1625.0:
        return True
    # Tight Rue de l'Église -> Café du Lac core corridor (rue_cafe_eglise.glb)
    # Only exclude narrow street strip; exact HD parcels are already caught by has_hd (QUARTIERS_HD_KEYS)!
    if 4945.0 <= x <= 5155.0 and -525.0 <= z <= -325.0:
        if abs((z + 355.0) - (-0.95 * (x - 4965.0))) < 20.0:
            return True
    # Tight Avenue des Grands Lacs core strip (rue_mairie_intermarche.glb)
    if 4645.0 <= x <= 4895.0 and -235.0 <= z <= 15.0:
        if abs((z + 230.0) - (-0.98 * (x - 4895.0))) < 20.0:
            return True
    # Tight Rue de l'Église -> Beaurivage core strip (rue_eglise_lac.glb)
    if 5090.0 <= x <= 5255.0 and -710.0 <= z <= -510.0:
        if abs((z + 520.0) - (-1.10 * (x - 5120.0))) < 24.0:
            return True
    return False


class SpatialSegments:
    """Fast 2D grid index for road segments with per-class clearance radii."""

    def __init__(self, cell=30.0):
        self.cell = cell
        self.grid = defaultdict(list)

    def add_polyline(self, pts, clear_r, is_street):
        for i in range(len(pts) - 1):
            ax, az = pts[i][0], pts[i][1]
            bx, bz = pts[i + 1][0], pts[i + 1][1]
            if max(ax, bx) < BOUNDS[0] - 40 or min(ax, bx) > BOUNDS[1] + 40:
                continue
            if max(az, bz) < BOUNDS[2] - 40 or min(az, bz) > BOUNDS[3] + 40:
                continue
            seg = (ax, az, bx, bz, clear_r, is_street)
            pad = clear_r + 14.0
            cx0 = int(math.floor((min(ax, bx) - pad) / self.cell))
            cx1 = int(math.floor((max(ax, bx) + pad) / self.cell))
            cz0 = int(math.floor((min(az, bz) - pad) / self.cell))
            cz1 = int(math.floor((max(az, bz) + pad) / self.cell))
            for cx in range(cx0, cx1 + 1):
                for cz in range(cz0, cz1 + 1):
                    self.grid[(cx, cz)].append(seg)

    def hits_road(self, x, z, extra_margin=0.0):
        key = (int(math.floor(x / self.cell)), int(math.floor(z / self.cell)))
        for ax, az, bx, bz, r, _ in self.grid.get(key, ()):
            lim = r + extra_margin
            d2, _, _ = dist_point_seg_sq(x, z, ax, az, bx, bz)
            if d2 < lim * lim:
                return True
        return False

    def nearest_street(self, x, z, max_d=36.0):
        key = (int(math.floor(x / self.cell)), int(math.floor(z / self.cell)))
        best_d2 = max_d * max_d
        best = None
        for ax, az, bx, bz, r, is_street in self.grid.get(key, ()):
            if not is_street:
                continue
            d2, qx, qz = dist_point_seg_sq(x, z, ax, az, bx, bz)
            if d2 < best_d2:
                best_d2 = d2
                best = (math.sqrt(d2), qx, qz, r)
        return best


class SpatialPolys:
    """Fast 2D grid index for building / exclusion polygons."""

    def __init__(self, cell=25.0):
        self.cell = cell
        self.grid = defaultdict(list)

    def add_poly(self, ring, meta=None):
        x0, x1, z0, z1 = poly_bbox(ring)
        item = (x0, x1, z0, z1, ring, meta)
        cx0 = int(math.floor((x0 - 4.0) / self.cell))
        cx1 = int(math.floor((x1 + 4.0) / self.cell))
        cz0 = int(math.floor((z0 - 4.0) / self.cell))
        cz1 = int(math.floor((z1 + 4.0) / self.cell))
        for cx in range(cx0, cx1 + 1):
            for cz in range(cz0, cz1 + 1):
                self.grid[(cx, cz)].append(item)

    def hits_margin(self, x, z, margin=1.4):
        key = (int(math.floor(x / self.cell)), int(math.floor(z / self.cell)))
        m2 = margin * margin
        for x0, x1, z0, z1, ring, _ in self.grid.get(key, ()):
            if x < x0 - margin or x > x1 + margin or z < z0 - margin or z > z1 + margin:
                continue
            if point_in_poly(x, z, ring):
                return True
            n = len(ring)
            for i in range(n):
                ax, az = ring[i]
                bx, bz = ring[(i + 1) % n]
                d2, _, _ = dist_point_seg_sq(x, z, ax, az, bx, bz)
                if d2 < m2:
                    return True
        return False


def detect_real_pools(parcels_by_cell, cell_size, bldg_index, road_index, sample_sdf):
    """Detect real swimming pools from ortho_sanguinet.webp inside residential parcels."""
    if not ORTHO_WEBP.exists() or not ORTHO_JSON.exists():
        print("WARN: ortho_sanguinet.webp not found, skipping pool detection")
        return []

    meta = json.loads(ORTHO_JSON.read_text(encoding="utf-8"))
    ox0, oz0, ow, od = float(meta["x0"]), float(meta["z0"]), float(meta["W"]), float(meta["D"])

    img = Image.open(ORTHO_WEBP).convert("RGB")
    arr = np.asarray(img, dtype=np.int16)
    H, W, _ = arr.shape
    px_w = ow / W
    px_d = od / H
    px_area = px_w * px_d

    # Crop to Sanguinet urban bounds
    c0 = max(0, int((BOUNDS[0] - ox0) / px_w))
    c1 = min(W, int((BOUNDS[1] - ox0) / px_w) + 1)
    r0 = max(0, int((BOUNDS[2] - oz0) / px_d))
    r1 = min(H, int((BOUNDS[3] - oz0) / px_d) + 1)

    sub = arr[r0:r1, c0:c1]
    R = sub[:, :, 0]
    G = sub[:, :, 1]
    B = sub[:, :, 2]

    # Turquoise / cobalt pool water signature in IGN BD ORTHO (calibrated on Sanguinet ortho)
    mask = (
        (B >= 106)
        & (G >= 96)
        & ((B - R) >= 22)
        & ((G - R) >= 10)
        & (R <= 172)
        & ((B - G) >= -16)
    )

    ys, xs = np.nonzero(mask)
    cand_set = set(zip(ys.tolist(), xs.tolist()))
    visited = set()
    pools = []

    for start in list(cand_set):
        if start in visited:
            continue
        q = deque([start])
        visited.add(start)
        comp = []
        while q:
            cy, cx = q.popleft()
            comp.append((cy, cx))
            for dy in (-1, 0, 1):
                for dx in (-1, 0, 1):
                    if dy == 0 and dx == 0:
                        continue
                    nb = (cy + dy, cx + dx)
                    if nb in cand_set and nb not in visited:
                        visited.add(nb)
                        q.append(nb)
        area_m2 = len(comp) * px_area
        if area_m2 < 10.5 or area_m2 > 95.0:
            continue

        # Convert pixels to world meters
        pts_x = np.array([ox0 + (c0 + p[1] + 0.5) * px_w for p in comp], dtype=np.float64)
        pts_z = np.array([oz0 + (r0 + p[0] + 0.5) * px_d for p in comp], dtype=np.float64)
        mx = float(pts_x.mean())
        mz = float(pts_z.mean())

        # Quick rejections: water, HD zone, roads, buildings
        if sample_sdf(mx, mz) > -6.0:
            continue
        if is_in_excluded_hd_zone(mx, mz):
            continue
        if road_index.hits_road(mx, mz, extra_margin=3.5):
            continue
        if bldg_index.hits_margin(mx, mz, margin=1.2):
            continue

        # Must sit inside one of our active non-HD inhabited residential parcels
        pkey = (int(math.floor(mx / cell_size)), int(math.floor(mz / cell_size)))
        owner_parcel = None
        for p in parcels_by_cell.get(pkey, ()):
            if p["x0"] <= mx <= p["x1"] and p["z0"] <= mz <= p["z1"]:
                if point_in_poly(mx, mz, p["ring"]):
                    owner_parcel = p
                    break
        if owner_parcel is None:
            continue

        # Oriented bounding box via PCA
        dx = pts_x - mx
        dz = pts_z - mz
        cov = np.array([[np.mean(dx * dx), np.mean(dx * dz)], [np.mean(dx * dz), np.mean(dz * dz)]])
        eigvals, eigvecs = np.linalg.eigh(cov)
        # Principal axis = eigenvector for largest eigenvalue (index 1)
        ux, uz = float(eigvecs[0, 1]), float(eigvecs[1, 1])
        vx, vz = -uz, ux
        proj_u = dx * ux + dz * uz
        proj_v = dx * vx + dz * vz
        length = float(proj_u.max() - proj_u.min()) + px_w * 0.75
        width = float(proj_v.max() - proj_v.min()) + px_w * 0.75
        if length < width:
            length, width = width, length
            ux, uz = vx, vz

        if width < 2.4 or width > 7.8 or length < 3.8 or length > 14.0:
            continue
        fill = area_m2 / max(length * width, 1e-6)
        if fill < 0.44:
            continue

        # Slightly clamp to clean standard residential proportions
        length = min(12.5, max(4.2, length * 0.96))
        width = min(6.2, max(2.6, width * 0.94))
        yaw = math.atan2(ux, uz)

        # Ensure pool corners don't clip a building
        if bldg_index.hits_margin(mx, mz, margin=max(width * 0.45, 1.5)):
            continue

        pool_rec = (round(mx, 1), round(mz, 1), round(length, 1), round(width, 1), round(yaw, 2))
        pools.append(pool_rec)
        owner_parcel["pools"].append(pool_rec)

    return pools


def main():
    print("Loading datasets...")
    hd_keys = load_hd_building_keys()
    sample_sdf = load_sdf()

    cadastre = json.loads(CADASTRE_PATH.read_text(encoding="utf-8"))
    buildings_raw = json.loads(BUILDINGS_PATH.read_text(encoding="utf-8"))
    roads_data = json.loads(ROADS_PATH.read_text(encoding="utf-8"))
    parks_data = json.loads(PARKS_PATH.read_text(encoding="utf-8")) if PARKS_PATH.exists() else {}

    # 1. Index roads & exclusion polygons (cemeteries, parkings, plazas, sports pitches)
    road_index = SpatialSegments(cell=30.0)
    for key, clear_r, is_street in (
        ("main", 4.6, True),
        ("local", 3.5, True),
        ("service", 2.5, True),
        ("cycle", 1.8, False),
        ("foot", 1.2, False),
    ):
        for line in roads_data.get(key, []):
            if len(line) >= 2:
                road_index.add_polyline(line, clear_r, is_street)

    for rb in roads_data.get("roundabouts", []):
        if isinstance(rb, list) and len(rb) >= 3 and isinstance(rb[0], (int, float)):
            rcx, rcz, rrad = float(rb[0]), float(rb[1]), float(rb[2])
            ring = [
                [rcx + math.cos(a) * (rrad + 4.0), rcz + math.sin(a) * (rrad + 4.0)]
                for a in (k * math.pi / 8.0 for k in range(16))
            ]
            road_index.add_polyline(ring + [ring[0]], 4.5, True)

    excl_polys = SpatialPolys(cell=40.0)
    for key in ("cemeteries", "plazas", "parkings"):
        for item in roads_data.get(key, []):
            poly = item.get("pts") if isinstance(item, dict) else item
            if isinstance(poly, list) and len(poly) >= 3:
                excl_polys.add_poly(poly)
    park_items = parks_data if isinstance(parks_data, list) else []
    for item in park_items:
        ring = item.get("pts") if isinstance(item, dict) else item
        if isinstance(ring, list) and len(ring) >= 3:
            excl_polys.add_poly(ring)

    # 2. Index buildings (all + HD set)
    bldg_index = SpatialPolys(cell=25.0)
    bldg_list = []
    bldg_grid = defaultdict(list)
    for b in buildings_raw:
        bx, bz = b[0] * 0.1, b[1] * 0.1
        if not (BOUNDS[0] - 40 <= bx <= BOUNDS[1] + 40 and BOUNDS[2] - 40 <= bz <= BOUNDS[3] + 40):
            continue
        rel = b[3]
        if not rel or len(rel) < 6:
            continue
        ring = [(bx + rel[i] * 0.1, bz + rel[i + 1] * 0.1) for i in range(0, len(rel), 2)]
        bkey = f"{b[0]},{b[1]}"
        is_hd = bkey in hd_keys
        x0, x1, z0, z1 = poly_bbox(ring)
        area = max(4.0, (x1 - x0) * (z1 - z0) * 0.72)
        rec = {
            "x": bx,
            "z": bz,
            "h": b[2] * 0.1,
            "ring": ring,
            "is_hd": is_hd,
            "area": area,
            "x0": x0,
            "x1": x1,
            "z0": z0,
            "z1": z1,
        }
        bldg_list.append(rec)
        bldg_index.add_poly(ring, rec)
        bldg_grid[(int(math.floor(bx / 35.0)), int(math.floor(bz / 35.0)))].append(rec)

    print(f"Indexed {len(bldg_list)} Sanguinet buildings ({sum(1 for b in bldg_list if b['is_hd'])} HD).")

    # 3. Filter inhabited parcels & mark HD-owned parcels (so shared boundary edges with HD GLB are skipped!)
    active_parcels = []
    hd_parcel_edges = set()
    parcels_by_cell = defaultdict(list)
    PCELL = 40.0

    def edge_key(ax, az, bx, bz):
        qa = (int(round(ax / 0.65)), int(round(az / 0.65)))
        qb = (int(round(bx / 0.65)), int(round(bz / 0.65)))
        return (qa, qb) if qa <= qb else (qb, qa)

    for raw_p in cadastre.get("parcelles", []):
        pid, sec, num, area, center, ring = raw_p[0], raw_p[1], raw_p[2], raw_p[3], raw_p[4], raw_p[5]
        cx, cz = float(center[0]), float(center[1])
        if not (BOUNDS[0] <= cx <= BOUNDS[1] and BOUNDS[2] <= cz <= BOUNDS[3]):
            continue
        if area < 120 or area > 8500:
            continue
        if sample_sdf(cx, cz) > -4.5:
            continue
        if len(ring) < 3:
            continue

        sring = simplify_ring(ring, eps=0.45)
        if len(sring) < 3:
            continue
        x0, x1, z0, z1 = poly_bbox(sring)

        # Find all buildings inside this parcel
        inside_bldgs = []
        has_hd = False
        gx0, gx1 = int(math.floor(x0 / 35.0)), int(math.floor(x1 / 35.0))
        gz0, gz1 = int(math.floor(z0 / 35.0)), int(math.floor(z1 / 35.0))
        for gx in range(gx0, gx1 + 1):
            for gz in range(gz0, gz1 + 1):
                for b in bldg_grid.get((gx, gz), ()):
                    if x0 <= b["x"] <= x1 and z0 <= b["z"] <= z1:
                        if point_in_poly(b["x"], b["z"], sring):
                            inside_bldgs.append(b)
                            if b["is_hd"]:
                                has_hd = True

        # Check if parcel belongs to an HD GLB quartier -> record its edges as already drawn in GLB!
        if has_hd or is_in_excluded_hd_zone(cx, cz):
            n = len(sring)
            for i in range(n):
                a = sring[i]
                b = sring[(i + 1) % n]
                hd_parcel_edges.add(edge_key(a[0], a[1], b[0], b[1]))
            continue

        # Must be an inhabited parcel (at least 1 real building inside)
        if not inside_bldgs:
            continue

        # Skip cemeteries, plazas, parking lots, sports pitches
        if excl_polys.hits_margin(cx, cz, margin=0.0):
            continue

        # Pick main house (largest building in parcel)
        main_b = max(inside_bldgs, key=lambda b: b["area"])

        prec = {
            "id": pid,
            "area": area,
            "cx": cx,
            "cz": cz,
            "ring": sring,
            "x0": x0,
            "x1": x1,
            "z0": z0,
            "z1": z1,
            "main_b": main_b,
            "bldgs": inside_bldgs,
            "pools": [],
            "hash": deterministic_hash(pid),
        }
        active_parcels.append(prec)
        cx0 = int(math.floor(x0 / PCELL))
        cx1 = int(math.floor(x1 / PCELL))
        cz0 = int(math.floor(z0 / PCELL))
        cz1 = int(math.floor(z1 / PCELL))
        for gx in range(cx0, cx1 + 1):
            for gz in range(cz0, cz1 + 1):
                parcels_by_cell[(gx, gz)].append(prec)

    print(f"Selected {len(active_parcels)} inhabited Sanguinet parcels (excluded {len(hd_parcel_edges)} HD GLB boundary edges).")

    # 4. Detect REAL swimming pools from ortho_sanguinet.webp
    pools = detect_real_pools(parcels_by_cell, PCELL, bldg_index, road_index, sample_sdf)
    print(f"Detected {len(pools)} real swimming pools from ortho_sanguinet.webp!")

    # 5. Compute gate openings & driveways per parcel
    parcel_gates = {}
    driveways = []

    for p in active_parcels:
        mb = p["main_b"]
        st = road_index.nearest_street(mb["x"], mb["z"], max_d=34.0)
        if not st:
            continue
        dist_st, rx, rz, road_r = st
        if dist_st < 5.5 or dist_st > 30.0:
            continue

        # Find best street-facing parcel edge intersection with ray from house -> road point
        ring = p["ring"]
        n = len(ring)
        best_gate = None
        best_score = 1e18
        for i in range(n):
            ax, az = ring[i]
            bx, bz = ring[(i + 1) % n]
            elen = math.hypot(bx - ax, bz - az)
            if elen < 4.4:
                continue
            # Closest point on this edge to the midpoint between house and road
            tx = mb["x"] * 0.35 + rx * 0.65
            tz = mb["z"] * 0.35 + rz * 0.65
            d2, gx, gz = dist_point_seg_sq(tx, tz, ax, az, bx, bz)
            # Ensure gate point isn't right at a sharp corner
            t_along = math.hypot(gx - ax, gz - az) / elen
            if t_along < 0.16 or t_along > 0.84:
                t_along = max(0.22, min(0.78, t_along))
                gx = ax + (bx - ax) * t_along
                gz = az + (bz - az) * t_along
            # Must face the street closely
            gst = road_index.nearest_street(gx, gz, max_d=12.5)
            if not gst:
                continue
            score = math.hypot(gx - mb["x"], gz - mb["z"]) + gst[0] * 1.4
            if score < best_score:
                best_score = score
                best_gate = (i, gx, gz, gst[1], gst[2], gst[3])

        if best_gate is None:
            continue

        ei, gx, gz, srx, srz, srr = best_gate
        parcel_gates[p["id"]] = (ei, gx, gz)

        # Build clean driveway from house front wall through gate to road edge
        vx, vz = srx - mb["x"], srz - mb["z"]
        vlen = math.hypot(vx, vz)
        if vlen < 4.5:
            continue
        ux, uz = vx / vlen, vz / vlen

        # March from house center toward gate until outside building + 0.45 m
        start_d = 2.0
        for step_d in np.arange(1.5, min(vlen - 1.5, 16.0), 0.75):
            tx = mb["x"] + ux * step_d
            tz = mb["z"] + uz * step_d
            if not bldg_index.hits_margin(tx, tz, margin=0.35):
                start_d = float(step_d)
                break
        # Stop cleanly at the asphalt edge (road_r - 0.55 m from road centerline)
        end_d = vlen - max(1.6, srr - 0.55)
        dlen = end_d - start_d
        if dlen < 2.8 or dlen > 22.0:
            continue

        sx = mb["x"] + ux * start_d
        sz = mb["z"] + uz * start_d
        ex = mb["x"] + ux * end_d
        ez = mb["z"] + uz * end_d

        # Reject driveway if its midpoint hits another building, pool, or HD zone
        mx, mz = (sx + ex) * 0.5, (sz + ez) * 0.5
        if is_in_excluded_hd_zone(mx, mz) or sample_sdf(mx, mz) > -4.5:
            continue
        hits_pool = False
        for pl in p["pools"]:
            if math.hypot(mx - pl[0], mz - pl[1]) < max(pl[2], pl[3]) * 0.6 + 1.8:
                hits_pool = True
                break
        if hits_pool:
            continue
        if bldg_index.hits_margin(mx, mz, margin=0.9):
            continue

        dw_width = 2.9 if (p["hash"] & 1) == 0 else 3.3
        dw_style = 0 if (p["hash"] % 10) < 7 else 1  # 0 = pale gravel, 1 = dark grey asphalt
        driveways.append((round(sx, 1), round(sz, 1), round(ex, 1), round(ez, 1), round(dw_width, 1), dw_style))

    # 6. Collect deduplicated parcel boundary edges (hedges, low walls, timber fences)
    seen_edges = set()
    hedges = []   # [x0, z0, x1, z1, h, tone]
    walls = []    # [x0, z0, x1, z1, h]
    fences = []   # [x0, z0, x1, z1, h]

    def emit_clipped_segments(ax, az, bx, bz, gate_pt, style, h, tone):
        elen = math.hypot(bx - ax, bz - az)
        if elen < 2.0:
            return
        ux, uz = (bx - ax) / elen, (bz - az) / elen
        step = 1.4
        n_steps = max(2, int(math.ceil(elen / step)))
        dt = elen / n_steps

        valid_run = None

        def flush(run):
            if run is None:
                return
            t0, t1 = run
            if t1 - t0 < 2.0:
                return
            x0, z0 = ax + ux * t0, az + uz * t0
            x1, z1 = ax + ux * t1, az + uz * t1
            rec_base = (round(x0, 1), round(z0, 1), round(x1, 1), round(z1, 1), round(h, 2))
            if style == 0:
                hedges.append((*rec_base, tone))
            elif style == 1:
                walls.append(rec_base)
            else:
                fences.append(rec_base)

        for k in range(n_steps):
            tm = (k + 0.5) * dt
            px = ax + ux * tm
            pz = az + uz * tm

            blocked = False
            if gate_pt is not None:
                if math.hypot(px - gate_pt[0], pz - gate_pt[1]) < 2.05:  # 4.1 m driveway gate opening!
                    blocked = True
            if not blocked and is_in_excluded_hd_zone(px, pz):
                blocked = True
            if not blocked and sample_sdf(px, pz) > -3.8:
                blocked = True
            if not blocked and road_index.hits_road(px, pz, extra_margin=0.25):
                blocked = True
            if not blocked and bldg_index.hits_margin(px, pz, margin=1.25):
                blocked = True
            if not blocked and excl_polys.hits_margin(px, pz, margin=0.4):
                blocked = True

            if not blocked:
                if valid_run is None:
                    valid_run = [k * dt, (k + 1) * dt]
                else:
                    valid_run[1] = (k + 1) * dt
            else:
                flush(valid_run)
                valid_run = None

        flush(valid_run)

    for p in active_parcels:
        ring = p["ring"]
        n = len(ring)
        gate_info = parcel_gates.get(p["id"])
        ph = p["hash"]
        street_roll = ph % 100
        # Street frontage style distribution matching Sanguinet character:
        # 46% wavy evergreen hedge, 32% cream rendered low wall, 22% low wall + pine fence
        if street_roll < 46:
            street_style = 0
        elif street_roll < 78:
            street_style = 1
        else:
            street_style = 2

        for i in range(n):
            ax, az = ring[i]
            bx, bz = ring[(i + 1) % n]
            elen = math.hypot(bx - ax, bz - az)
            if elen < 2.0 or elen > 95.0:
                continue

            ek = edge_key(ax, az, bx, bz)
            if ek in hd_parcel_edges or ek in seen_edges:
                continue
            seen_edges.add(ek)

            mx, mz = (ax + bx) * 0.5, (az + bz) * 0.5
            st = road_index.nearest_street(mx, mz, max_d=11.0)
            is_front = st is not None

            gate_pt = (gate_info[1], gate_info[2]) if (gate_info and gate_info[0] == i) else None
            # Also check if a gate from a neighbor or same parcel falls near this edge
            if gate_pt is None and gate_info is not None:
                d2, _, _ = dist_point_seg_sq(gate_info[1], gate_info[2], ax, az, bx, bz)
                if d2 < 2.5 * 2.5:
                    gate_pt = (gate_info[1], gate_info[2])

            eh = (ph + i * 2654435761) & 0xFFFFFFFF
            if is_front:
                style = street_style
                if style == 0:
                    h = 1.25 + ((eh % 9) * 0.05)  # 1.25..1.65 m
                elif style == 1:
                    h = 0.95 + ((eh % 5) * 0.05)  # 0.95..1.15 m
                else:
                    h = 1.30 + ((eh % 4) * 0.05)  # 1.30..1.45 m
            else:
                # Neighbor / rear boundary: 88% organic wavy evergreen hedge, 12% timber fence
                style = 0 if (eh % 100) < 88 else 2
                h = (1.35 + ((eh % 10) * 0.05)) if style == 0 else 1.35

            tone = eh % 5  # 0..4 Landes foliage tone index
            emit_clipped_segments(ax, az, bx, bz, gate_pt, style, h, tone)

    # 7. Deterministic garden shrubs/bushes inside parcels (matching rue_cafe_eglise yards!)
    bushes = []  # [x, z, r, h, tone]
    for p in active_parcels:
        if p["area"] < 260:
            continue
        target_n = 1 if p["area"] < 550 else (2 if p["area"] < 1200 else 3)
        hval = p["hash"]
        placed = []
        for attempt in range(target_n * 5):
            if len(placed) >= target_n:
                break
            hval = (hval * 1664525 + 1013904223) & 0xFFFFFFFF
            rx = (hval & 0xFFFF) / 65535.0
            rz = ((hval >> 16) & 0xFFFF) / 65535.0
            bx = p["x0"] + 2.2 + rx * max(0.1, (p["x1"] - p["x0"] - 4.4))
            bz = p["z0"] + 2.2 + rz * max(0.1, (p["z1"] - p["z0"] - 4.4))
            if not point_in_poly(bx, bz, p["ring"]):
                continue
            if is_in_excluded_hd_zone(bx, bz) or sample_sdf(bx, bz) > -5.0:
                continue
            if road_index.hits_road(bx, bz, extra_margin=2.2):
                continue
            if bldg_index.hits_margin(bx, bz, margin=2.3):
                continue
            # Clear of pools & other bushes
            bad = False
            for pl in p["pools"]:
                if math.hypot(bx - pl[0], bz - pl[1]) < max(pl[2], pl[3]) * 0.55 + 2.0:
                    bad = True
                    break
            if bad:
                continue
            for ox, oz in placed:
                if math.hypot(bx - ox, bz - oz) < 3.4:
                    bad = True
                    break
            if bad:
                continue
            placed.append((bx, bz))
            rad = round(0.75 + ((hval % 7) * 0.11), 2)
            bh = round(0.8 + (((hval >> 4) % 7) * 0.11), 2)
            bushes.append((round(bx, 1), round(bz, 1), rad, bh, (hval >> 8) % 5))

    # 8. Partition everything into 250 m x 250 m spatial tiles
    tiles_map = {}

    def get_tile(x, z):
        tx = int(math.floor(x / TILE_SIZE))
        tz = int(math.floor(z / TILE_SIZE))
        key = (tx, tz)
        t = tiles_map.get(key)
        if t is None:
            t = {
                "tx": tx,
                "tz": tz,
                "cx": round((tx + 0.5) * TILE_SIZE, 1),
                "cz": round((tz + 0.5) * TILE_SIZE, 1),
                "h": [],  # hedges: [x0, z0, x1, z1, h, tone]
                "w": [],  # walls:  [x0, z0, x1, z1, h]
                "f": [],  # fences: [x0, z0, x1, z1, h]
                "d": [],  # driveways: [x0, z0, x1, z1, w, style]
                "p": [],  # pools: [cx, cz, l, w, yaw]
                "b": [],  # bushes: [x, z, r, h, tone]
            }
            tiles_map[key] = t
        return t

    for rec in hedges:
        get_tile((rec[0] + rec[2]) * 0.5, (rec[1] + rec[3]) * 0.5)["h"].append(list(rec))
    for rec in walls:
        get_tile((rec[0] + rec[2]) * 0.5, (rec[1] + rec[3]) * 0.5)["w"].append(list(rec))
    for rec in fences:
        get_tile((rec[0] + rec[2]) * 0.5, (rec[1] + rec[3]) * 0.5)["f"].append(list(rec))
    for rec in driveways:
        get_tile((rec[0] + rec[2]) * 0.5, (rec[1] + rec[3]) * 0.5)["d"].append(list(rec))
    for rec in pools:
        get_tile(rec[0], rec[1])["p"].append(list(rec))
    for rec in bushes:
        get_tile(rec[0], rec[1])["b"].append(list(rec))

    tiles = sorted(tiles_map.values(), key=lambda t: (t["tx"], t["tz"]))
    out = {
        "v": 1,
        "tileSize": TILE_SIZE,
        "stats": {
            "parcels": len(active_parcels),
            "hedges": len(hedges),
            "walls": len(walls),
            "fences": len(fences),
            "driveways": len(driveways),
            "pools": len(pools),
            "bushes": len(bushes),
            "tiles": len(tiles),
        },
        "tiles": tiles,
    }

    raw_bytes = json.dumps(out, separators=(",", ":")).encode("utf-8")
    OUT_JSON.write_bytes(raw_bytes)
    gz_bytes = zlib.compress(raw_bytes, level=9)
    print(f"Wrote {OUT_JSON.relative_to(ROOT)}:")
    print(f"  Stats: {out['stats']}")
    print(f"  Raw size: {len(raw_bytes)/1e3:.1f} KB | Gzip approx: {len(gz_bytes)/1e3:.1f} KB")


if __name__ == "__main__":
    main()
