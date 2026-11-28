"""Couleurs toit/façade des bâtiments du centre (livrées dans LAC_Sanguinet_Assets/quartier_mairie) -> public/data/building_tints.json
Clé « cxDm_czDm » (identique à buildings.json), valeur [façade, toit] en #rrggbb ou null."""
import json, sys, pathlib
src = pathlib.Path(sys.argv[1] if len(sys.argv) > 1 else r'C:\IA\3D\LAC_Sanguinet_Assets\quartier_mairie\antigravity_materials.json')
d = json.loads(src.read_text(encoding='utf8'))
out = {}
for b in d['buildings'] + d['centre_extension']['buildings']:
    f, r = b.get('facade_srgb'), b.get('roof_srgb')
    if f or r:
        out[f"{b['cxDm']}_{b['czDm']}"] = [f, r]
dst = pathlib.Path(__file__).resolve().parent.parent / 'public' / 'data' / 'building_tints.json'
dst.write_text(json.dumps(out, separators=(',', ':')), encoding='utf8')
print(len(out), 'bâtiments ->', dst, dst.stat().st_size, 'octets')
