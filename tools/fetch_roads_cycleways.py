import urllib.request
import urllib.parse
import json
import math
import gzip
import ssl

meta = json.load(open('C:/IA/3D/LAC_Sanguinet/public/data/lake.json', encoding='utf-8'))
lat0, lon0 = meta['lat0'], meta['lon0']
cos0 = math.cos(math.radians(lat0))

def ll2xz(lat, lon):
    return round((lon - lon0) * 111320 * cos0, 1), round(-(lat - lat0) * 111320, 1)

q = """[out:json][timeout:60];
(
  way["highway"~"^(primary|secondary|tertiary|primary_link|secondary_link|tertiary_link|unclassified|residential|living_street|service|pedestrian|footway|cycleway|path|track)$"](44.420,-1.205,44.545,-1.028);
  node["highway"~"^(crossing|mini_roundabout)$"](44.455,-1.135,44.525,-1.035);
  way["amenity"~"^(parking|marketplace)$"](44.420,-1.205,44.545,-1.028);
  way["landuse"~"^(cemetery|education|commercial|retail|village_green)$"](44.455,-1.135,44.525,-1.035);
  way["place"="square"](44.455,-1.135,44.525,-1.035);
  way["highway"="pedestrian"]["area"="yes"](44.455,-1.135,44.525,-1.035);
  way["barrier"~"^(hedge|wall|fence)$"](44.460,-1.115,44.510,-1.045);
);
out body;
>;
out skel qt;"""

ctx = ssl.create_default_context()
endpoints = [
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://overpass-api.de/api/interpreter',
]
data = None
for ep in endpoints:
    try:
        req = urllib.request.Request(
            ep,
            data=('data=' + urllib.parse.quote(q)).encode('utf-8'),
            headers={'User-Agent': 'LacSanguinet3D/1.0'},
        )
        with urllib.request.urlopen(req, timeout=65, context=ctx) as r:
            data = json.loads(r.read().decode('utf-8'))
            print('Fetched from', ep, 'elements:', len(data.get('elements', [])))
            break
    except Exception as e:
        print('Mirror failed:', ep, e)
if data is None:
    raise RuntimeError('All Overpass mirrors failed')

nodes = {e['id']: (e['lat'], e['lon']) for e in data['elements'] if e['type'] == 'node' and 'lat' in e}
ways = [e for e in data['elements'] if e['type'] == 'way']
tagged_nodes = [e for e in data['elements'] if e['type'] == 'node' and 'tags' in e]

def clip_pts(nids, x0=-5400, x1=7400, z0=-6000, z1=6000):
    pts = []
    for nid in nids:
        if nid in nodes:
            x, z = ll2xz(*nodes[nid])
            if x0 <= x <= x1 and z0 <= z <= z1:
                if not pts or math.hypot(x - pts[-1][0], z - pts[-1][1]) >= 0.4:
                    pts.append([x, z])
    return pts

def poly_area(pts):
    if len(pts) < 3:
        return 0.0
    a = 0.0
    for i in range(len(pts)):
        x1, z1 = pts[i]
        x2, z2 = pts[(i + 1) % len(pts)]
        a += x1 * z2 - x2 * z1
    return abs(a) * 0.5

out = {
    'main': [],
    'local': [],
    'service': [],
    'foot': [],
    'cycle': [],
    'roundabouts': [],
    'crosswalks': [],
    'parkings': [],
    'plazas': [],
    'cemeteries': [],
    'hedges': [],
}

# Keep main/local segments near Sanguinet & villages to orient crosswalk nodes accurately
road_segs = []

for w in ways:
    t = w.get('tags', {})
    nids = w.get('nodes', [])
    if len(nids) < 2:
        continue
    is_closed = (nids[0] == nids[-1]) and len(nids) >= 4
    pts = clip_pts(nids[:-1] if is_closed else nids)
    if len(pts) < 2:
        continue

    # 1. Polygons: parkings, cemeteries, plazas/schoolyards/marketplaces
    am = t.get('amenity', '')
    lu = t.get('landuse', '')
    hw = t.get('highway', '')
    pl = t.get('place', '')
    bar = t.get('barrier', '')

    if is_closed and len(pts) >= 3:
        area = poly_area(pts)
        if am == 'parking' and 45 <= area <= 28000:
            surf = t.get('surface', 'asphalt')
            out['parkings'].append({'pts': pts, 's': 1 if surf in ('gravel', 'compacted', 'sand', 'unpaved', 'fine_gravel') else 0})
            continue
        if lu == 'cemetery' and area >= 150:
            out['cemeteries'].append({'pts': pts})
            continue
        if (am == 'marketplace' or pl == 'square' or (hw == 'pedestrian' and t.get('area') == 'yes') or lu in ('education', 'retail', 'commercial')) and 60 <= area <= 18000:
            kind = 'school' if lu == 'education' else ('market' if am == 'marketplace' or pl == 'square' or hw == 'pedestrian' else 'forecourt')
            out['plazas'].append({'pts': pts, 'k': kind})
            continue

    # 2. Barriers: hedges, fences, walls
    if bar in ('hedge', 'wall', 'fence'):
        if is_closed:
            pts = pts + [pts[0]]
        btype = 0 if bar == 'hedge' else (1 if bar == 'wall' else 2)
        out['hedges'].append({'pts': pts, 't': btype})
        continue

    # 3. Roundabouts (closed circular highway loops)
    junc = t.get('junction', '')
    if junc == 'roundabout' and is_closed and len(pts) >= 6:
        cx = sum(p[0] for p in pts) / len(pts)
        cz = sum(p[1] for p in pts) / len(pts)
        avg_r = sum(math.hypot(p[0] - cx, p[1] - cz) for p in pts) / len(pts)
        if 3.8 <= avg_r <= 34.0:
            out['roundabouts'].append([round(cx, 1), round(cz, 1), round(avg_r, 1)])
        # Close loop for asphalt ring
        pts_loop = pts + [pts[0]]
        if hw in ('primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'tertiary_link'):
            out['main'].append(pts_loop)
        else:
            out['local'].append(pts_loop)
        continue

    # 4. Highway polylines
    if not hw:
        continue
    if is_closed and t.get('area') != 'yes':
        pts = pts + [pts[0]]

    bic = t.get('bicycle', '')
    cw = t.get('cycleway', '')
    name = t.get('name', '').lower()
    surf = t.get('surface', '')

    if (
        hw == 'cycleway'
        or (hw in ('path', 'track') and (
            bic in ('designated', 'yes', 'official')
            or 'vélodyssée' in name or 'velodyssee' in name or 'piste' in name or 'cycl' in name
        ))
    ):
        out['cycle'].append(pts)
    elif hw in ('primary', 'secondary', 'tertiary', 'primary_link', 'secondary_link', 'tertiary_link'):
        out['main'].append(pts)
        for i in range(len(pts) - 1):
            road_segs.append((pts[i][0], pts[i][1], pts[i+1][0], pts[i+1][1], 6.8))
        if cw in ('track', 'lane', 'shared_lane'):
            out['cycle'].append(pts)
    elif hw in ('unclassified', 'residential', 'living_street'):
        out['local'].append(pts)
        for i in range(len(pts) - 1):
            road_segs.append((pts[i][0], pts[i][1], pts[i+1][0], pts[i+1][1], 5.4))
    elif hw == 'service':
        out['service'].append(pts)
    elif hw in ('footway', 'pedestrian') or (hw == 'path' and surf in ('asphalt', 'paved', 'compacted', 'fine_gravel', 'paving_stones')):
        out['foot'].append(pts)

# Crosswalks from OSM highway=crossing & mini-roundabouts
seen_cw = []
def add_cw(x, z, ang, w):
    for ox, oz in seen_cw:
        if math.hypot(x - ox, z - oz) < 7.5:
            return
    seen_cw.append((x, z))
    out['crosswalks'].append([round(x, 1), round(z, 1), round(ang, 3), round(w, 1)])

for nd in tagged_nodes:
    tg = nd.get('tags', {})
    x, z = ll2xz(nd['lat'], nd['lon'])
    if not (-5400 <= x <= 7400 and -6000 <= z <= 6000):
        continue
    if tg.get('highway') == 'mini_roundabout':
        out['roundabouts'].append([round(x, 1), round(z, 1), 4.2])
    elif tg.get('highway') == 'crossing' and tg.get('crossing') != 'no':
        # Find nearest road segment to align zebra stripes with road direction
        best_d = 18.0
        best_ang = 0.0
        best_w = 5.6
        for ax, az, bx, bz, rw in road_segs:
            dx, dz = bx - ax, bz - az
            l2 = dx * dx + dz * dz
            if l2 < 0.5:
                continue
            t_p = max(0.0, min(1.0, ((x - ax) * dx + (z - az) * dz) / l2))
            px, pz = ax + t_p * dx, az + t_p * dz
            d = math.hypot(x - px, z - pz)
            if d < best_d:
                best_d = d
                best_ang = math.atan2(dz, dx)
                best_w = rw
        if best_d < 12.0:
            add_cw(x, z, best_ang, best_w)

# Also place crosswalks on road approaches just outside each roundabout (standard French urban roundabout layout!)
for rx, rz, rr in out['roundabouts']:
    reach = rr + 6.5
    for ax, az, bx, bz, rw in road_segs:
        mx, mz = 0.5 * (ax + bx), 0.5 * (az + bz)
        dm = math.hypot(mx - rx, mz - rz)
        if rr + 3.2 <= dm <= rr + 12.5:
            ang = math.atan2(bz - az, bx - ax)
            # Ensure road is radially approaching roundabout (not part of the ring itself)
            rad_ang = math.atan2(mz - rz, mx - rx)
            align = abs(math.cos(ang - rad_ang))
            if align > 0.72:
                cx = rx + math.cos(rad_ang) * reach
                cz = rz + math.sin(rad_ang) * reach
                add_cw(cx, cz, ang, rw)

path = 'C:/IA/3D/LAC_Sanguinet/public/data/roads_cycleways.json'
raw = json.dumps(out, separators=(',', ':')).encode('utf-8')
open(path, 'wb').write(raw)
gzip.open(path + '.gz', 'wb').write(raw)
print('Saved:', {k: len(v) for k, v in out.items()}, 'json KB:', len(raw)//1024, 'gz KB:', len(open(path + '.gz', 'rb').read())//1024)
