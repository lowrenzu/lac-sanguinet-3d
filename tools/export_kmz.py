import json
import math
import zipfile
import xml.etree.ElementTree as ET
import numpy as np

DATA_DIR = 'C:/IA/3D/LAC_Sanguinet/public/data'
meta = json.load(open(f'{DATA_DIR}/lake.json'))
lat0, lon0 = meta['lat0'], meta['lon0']
cos0 = math.cos(math.radians(lat0))
nx, nz, cell, xmin, zmin, scale = meta['nx'], meta['nz'], meta['cell'], meta['xmin'], meta['zmin'], meta['scale']

def xz2ll(x, z):
    lon = lon0 + x / (111320.0 * cos0)
    lat = lat0 - z / 111320.0
    return lon, lat

depth = np.fromfile(f'{DATA_DIR}/depth_u16.bin', dtype=np.uint16).reshape(nz, nx) / float(scale)

# Pure-NumPy marching-squares contour extractor for clean bathymetric isobaths
def extract_contours(grid, level, step=2):
    sub = grid[::step, ::step]
    h, w = sub.shape
    segs = []
    # Vectorized edge crossing check
    v00 = sub[:-1, :-1]; v10 = sub[:-1, 1:]
    v11 = sub[1:, 1:];   v01 = sub[1:, :-1]
    c00 = v00 >= level;  c10 = v10 >= level
    c11 = v11 >= level;  c01 = v01 >= level
    mask = (c00.astype(np.uint8) | (c10.astype(np.uint8) << 1) |
            (c11.astype(np.uint8) << 2) | (c01.astype(np.uint8) << 3))
    ys, xs = np.where((mask != 0) & (mask != 15))
    edge_table = {
        1: [(3, 0)], 2: [(0, 1)], 3: [(3, 1)], 4: [(1, 2)],
        5: [(3, 0), (1, 2)], 6: [(0, 2)], 7: [(3, 2)],
        8: [(2, 3)], 9: [(0, 2)], 10: [(0, 1), (2, 3)], 11: [(1, 2)],
        12: [(1, 3)], 13: [(0, 1)], 14: [(0, 3)],
    }
    def interp(j, i, e):
        a, b = (v00[j, i], v10[j, i]) if e == 0 else (
               (v10[j, i], v11[j, i]) if e == 1 else (
               (v01[j, i], v11[j, i]) if e == 2 else (v00[j, i], v01[j, i])))
        t = (level - a) / (b - a + 1e-9)
        t = max(0.0, min(1.0, float(t)))
        if e == 0:   px, pz = i + t, j
        elif e == 1: px, pz = i + 1, j + t
        elif e == 2: px, pz = i + t, j + 1
        else:        px, pz = i, j + t
        return (xmin + px * step * cell, zmin + pz * step * cell)

    for j, i in zip(ys, xs):
        for e0, e1 in edge_table.get(int(mask[j, i]), []):
            segs.append((interp(j, i, e0), interp(j, i, e1)))

    # Stitch segments into polylines
    key = lambda p: (round(p[0], 1), round(p[1], 1))
    adj = {}
    for idx, (a, b) in enumerate(segs):
        adj.setdefault(key(a), []).append((idx, b))
        adj.setdefault(key(b), []).append((idx, a))
    used = [False] * len(segs)
    lines = []
    for idx, (a, b) in enumerate(segs):
        if used[idx]:
            continue
        used[idx] = True
        chain = [a, b]
        # Extend forward
        while True:
            cur = key(chain[-1])
            nxt = None
            for ni, np_ in adj.get(cur, []):
                if not used[ni]:
                    used[ni] = True
                    nxt = np_
                    break
            if nxt is None:
                break
            chain.append(nxt)
        # Extend backward
        while True:
            cur = key(chain[0])
            prv = None
            for ni, np_ in adj.get(cur, []):
                if not used[ni]:
                    used[ni] = True
                    prv = np_
                    break
            if prv is None:
                break
            chain.insert(0, prv)
        if len(chain) >= 6:
            # Thin vertices slightly for compact KML
            lines.append(chain[::2] + ([chain[-1]] if len(chain) % 2 == 0 else []))
    return lines

kml = ET.Element('kml', xmlns='http://www.opengis.net/kml/2.2')
doc = ET.SubElement(kml, 'Document')
ET.SubElement(doc, 'name').text = 'Lac de Cazaux-Sanguinet 3D — Bathymétrie, Archéologie, Ports & Pistes'
ET.SubElement(doc, 'description').text = (
    'Données bathymétriques (IGN LiDAR HD + sondages i-Boating), 5 sites archéologiques '
    'submergés de la Vallée de la Gourgue (CRESS Sanguinet), 6 ports, Plage de Caton et pistes cyclables.'
)

def add_style(sid, line_color=None, line_width=2.0, icon_color=None):
    st = ET.SubElement(doc, 'Style', id=sid)
    if line_color:
        ls = ET.SubElement(st, 'LineStyle')
        ET.SubElement(ls, 'color').text = line_color # AABBGGRR
        ET.SubElement(ls, 'width').text = str(line_width)
    if icon_color:
        ic = ET.SubElement(st, 'IconStyle')
        ET.SubElement(ic, 'color').text = icon_color
        ET.SubElement(ic, 'scale').text = '1.1'

# KML colors are AABBGGRR
ISOBATH_SPECS = [
    (1.0,  'iso1',  'ffb2e0ed', 1.6),
    (2.0,  'iso2',  'ffcbc758', 1.8),
    (5.0,  'iso5',  'ffa86d12', 2.2),
    (10.0, 'iso10', 'ff86480a', 2.4),
    (15.0, 'iso15', 'ff5f2b06', 2.6),
    (20.0, 'iso20', 'ff3c1a04', 2.8),
]
for _, sid, col, w in ISOBATH_SPECS:
    add_style(sid, line_color=col, line_width=w)
add_style('cycle', line_color='ee529d2e', line_width=3.0)
add_style('river', line_color='ffddb448', line_width=3.5)
add_style('port', icon_color='fff8bd38')
add_style('archeo', icon_color='ff66d1ff')

def add_linestring(folder, name, style_id, pts_xz):
    pm = ET.SubElement(folder, 'Placemark')
    ET.SubElement(pm, 'name').text = name
    ET.SubElement(pm, 'styleUrl').text = f'#{style_id}'
    ls = ET.SubElement(pm, 'LineString')
    ET.SubElement(ls, 'tessellate').text = '1'
    coords = []
    for x, z in pts_xz:
        lon, lat = xz2ll(x, z)
        coords.append(f'{lon:.6f},{lat:.6f},0')
    ET.SubElement(ls, 'coordinates').text = ' '.join(coords)

def add_point(folder, name, desc, style_id, lat, lon):
    pm = ET.SubElement(folder, 'Placemark')
    ET.SubElement(pm, 'name').text = name
    ET.SubElement(pm, 'description').text = desc
    ET.SubElement(pm, 'styleUrl').text = f'#{style_id}'
    pt = ET.SubElement(pm, 'Point')
    ET.SubElement(pt, 'coordinates').text = f'{lon:.6f},{lat:.6f},0'

# 1. Bathymetric Isobaths Folder
f_iso = ET.SubElement(doc, 'Folder')
ET.SubElement(f_iso, 'name').text = 'Bathymétrie — Isobathes (1 m à 20 m)'
total_iso = 0
for lvl, sid, _, _ in ISOBATH_SPECS:
    lines = extract_contours(depth, lvl, step=2)
    for ln in lines:
        add_linestring(f_iso, f'Isobathe -{int(lvl)} m', sid, ln)
    total_iso += len(lines)

# 2. Submerged Archaeological Sites Folder
f_arch = ET.SubElement(doc, 'Folder')
ET.SubElement(f_arch, 'name').text = 'Archéologie subaquatique — Vallée de la Gourgue'
ARCHEO_SITES = [
    ('Matocq (-13 m)', 44.4918, -1.1060, 'Habitat du Premier Âge du Fer / Bronze final submergé à -13 m (CRESS Sanguinet).'),
    ('Put Blanc (-12 m)', 44.4895, -1.0985, 'Village submergé de l\'Âge du Fer (-12 m), pirogues monoxyles découvertes par le CRESS.'),
    ('La Forêt (-10 m)', 44.4875, -1.0920, 'Site subaquatique protohistorique (-10 m) sur le rebord de l\'ancien lit de la Gourgue.'),
    ("L'Estey du Large (-7 m)", 44.4858, -1.0870, 'Habitat gallo-romain & protohistorique submergé à -7 m.'),
    ('Losa (-4 m)', 44.4848, -1.0805, 'Sanctuaire & bourg gallo-romain de Losa submergé à -4 m (voie romaine littorale).'),
]
for name, lat, lon, desc in ARCHEO_SITES:
    add_point(f_arch, name, desc, 'archeo', lat, lon)

# 3. Ports & Plage de Caton Folder
f_ports = ET.SubElement(doc, 'Folder')
ET.SubElement(f_ports, 'name').text = 'Ports & Plages du Lac'
PORTS = [
    ('Port de Beaurivage', 44.4876, -1.0748, 'Port de Beaurivage, Plage de Beau-Rivage et embouchure de La Gourgue (Sanguinet).'),
    ('Halte du Pavillon', 44.4859, -1.0842, 'Halte du Pavillon, digue courbe et jetée bois (Sanguinet).'),
    ("Port de l'Estey", 44.4808, -1.0998, "Port de l'Estey — 5 pontons, passe et digue courbe (Sanguinet)."),
    ('Plage de Caton', 44.4937, -1.0766, 'Plage de Caton — croissant de sable fin, pinède et roselières (Sanguinet).'),
    ('Port de Navarrosse', 44.4330, -1.1792, 'Port de Navarrosse (Biscarrosse).'),
    ("Port d'Ispe", 44.4486, -1.1522, "Port d'Ispe (Biscarrosse)."),
    ('Port de Cazaux', 44.5271, -1.1573, 'Port de Cazaux (La Teste-de-Buch).'),
]
for name, lat, lon, desc in PORTS:
    add_point(f_ports, name, desc, 'port', lat, lon)

# 4. La Gourgue River Folder
f_riv = ET.SubElement(doc, 'Folder')
ET.SubElement(f_riv, 'name').text = 'Rivière La Gourgue'
gourgue_pts = [
    (4972, -730), (4992, -718), (5015, -703), (5052, -678),
    (5076, -663), (5102, -658), (5156, -638), (5228, -616),
]
add_linestring(f_riv, 'La Gourgue (embouchure Beaurivage -> Sanguinet)', 'river', gourgue_pts)

# 5. Green Cycleways (Vélodyssée / Pistes cyclables) Folder
f_cyc = ET.SubElement(doc, 'Folder')
ET.SubElement(f_cyc, 'name').text = 'Pistes cyclables & Vélodyssée'
roads = json.load(open(f'{DATA_DIR}/roads_cycleways.json'))
for idx, pts in enumerate(roads.get('cycle', [])):
    if len(pts) >= 2:
        add_linestring(f_cyc, f'Piste cyclable #{idx + 1}', 'cycle', pts)

xml_bytes = ET.tostring(kml, encoding='utf-8', xml_declaration=True)
# Verify XML parses cleanly
ET.fromstring(xml_bytes)

kmz_path = f'{DATA_DIR}/lac_sanguinet.kmz'
with zipfile.ZipFile(kmz_path, 'w', compression=zipfile.ZIP_DEFLATED, compresslevel=9) as zf:
    zf.writestr('doc.kml', xml_bytes)

# Verify ZIP integrity
with zipfile.ZipFile(kmz_path, 'r') as zf:
    bad = zf.testzip()
    assert bad is None, f'Corrupt KMZ entry: {bad}'

print(f'Generated {kmz_path}: {len(xml_bytes)//1024} KB KML -> {len(open(kmz_path, "rb").read())//1024} KB KMZ ({total_iso} isobaths, {len(roads.get("cycle", []))} cycleways)')
