"""Pontons, cales, digues et balisage du lac depuis OpenStreetMap (Overpass), en coordonnées locales du lac.

    python tools/fetch_marine.py   ->  public/data/marine.json

Données OSM (ODbL, « © OpenStreetMap » déjà cité dans le pied de page du site). Même repère que lake.json
(lat0/lon0, 1 unité = 1 m, x vers l'est, z vers le sud), même méthode que fetch_roads_cycleways.py.
"""
import json
import math
import urllib.parse
import urllib.request

ROOT = 'C:/IA/3D/LAC_Sanguinet'
meta = json.load(open(f'{ROOT}/public/data/lake.json', encoding='utf-8'))
lat0, lon0 = meta['lat0'], meta['lon0']
R = 6378137.0
BBOX = '44.420,-1.205,44.545,-1.028'

q = f"""[out:json][timeout:60];
(
  way["man_made"~"^(pier|breakwater|groyne|quay)$"]({BBOX});
  way["leisure"="slipway"]({BBOX});
  node["leisure"="slipway"]({BBOX});
  node["seamark:type"]({BBOX});
  way["seamark:type"]({BBOX});
  node["man_made"="mooring"]({BBOX});
);
out body;
>;
out skel qt;"""

endpoints = [
    'https://overpass.private.coffee/api/interpreter',
    'https://lz4.overpass-api.de/api/interpreter',
    'https://z.overpass-api.de/api/interpreter',
    'https://overpass.kumi.systems/api/interpreter',
    'https://maps.mail.ru/osm/tools/overpass/api/interpreter',
    'https://overpass-api.de/api/interpreter',
]
data = None
for ep in endpoints:
    try:
        req = urllib.request.Request(ep, data=('data=' + urllib.parse.quote(q)).encode('utf-8'),
                                     headers={'User-Agent': 'LacSanguinet3D/1.0'})
        with urllib.request.urlopen(req, timeout=70) as r:
            data = json.loads(r.read().decode('utf-8'))
            print('Source :', ep)
            break
    except Exception as e:
        print('Miroir en échec :', ep, e)
if data is None:
    raise RuntimeError('Tous les miroirs Overpass ont échoué')


def xz(lat, lon):
    x = (lon - lon0) * math.pi / 180 * R * math.cos(math.radians(lat0))
    z = -(lat - lat0) * math.pi / 180 * R
    return [round(x, 1), round(z, 1)]


KEEP = ('man_made', 'leisure', 'floating', 'width', 'name', 'seamark:type', 'mooring', 'access')
nodes = {e['id']: e for e in data['elements'] if e['type'] == 'node'}
out = {'lines': [], 'points': [], 'source': 'OpenStreetMap (ODbL)'}
for e in data['elements']:
    tags = e.get('tags') or {}
    if not tags:
        continue
    keep = {k: v for k, v in tags.items() if k in KEEP or k.startswith('seamark:')}
    if e['type'] == 'way':
        pts = [xz(nodes[n]['lat'], nodes[n]['lon']) for n in e.get('nodes', []) if n in nodes]
        if len(pts) >= 2:
            out['lines'].append({'id': e['id'], 'tags': keep, 'pts': pts})
    elif e['type'] == 'node':
        out['points'].append({'id': e['id'], 'tags': keep, 'pt': xz(e['lat'], e['lon'])})

json.dump(out, open(f'{ROOT}/public/data/marine.json', 'w', encoding='utf-8'), ensure_ascii=False, separators=(',', ':'))
kinds = {}
for l in out['lines']:
    k = l['tags'].get('man_made') or l['tags'].get('leisure') or l['tags'].get('seamark:type')
    kinds[f'ligne:{k}'] = kinds.get(f'ligne:{k}', 0) + 1
for p in out['points']:
    k = p['tags'].get('seamark:type') or p['tags'].get('leisure') or p['tags'].get('man_made')
    kinds[f'point:{k}'] = kinds.get(f'point:{k}', 0) + 1
print(json.dumps(kinds, ensure_ascii=False, indent=1))
