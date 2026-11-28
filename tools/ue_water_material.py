"""Règle le matériau d'eau importé (M_Lac_Eau) : translucide, deux faces, opacité 0,55, surface lisse.
Ré-exécutable : réutilise les nœuds Constant déjà présents et supprime ceux qui ne servent pas."""
import json, sys
sys.path.insert(0, 'tools')
import umcp
sys.stdout.reconfigure(encoding='utf-8')
umcp.connect()
MT = 'editor_toolset.toolsets.material.MaterialTools'
OT = 'editor_toolset.toolsets.object.ObjectTools'
W = {'refPath': '/Game/LacSanguinet/M_Lac_Eau.M_Lac_Eau'}

def call(ts, tool, args):
    r = umcp.call(ts, tool, args)
    print(tool, '->', r[:200])
    if r.startswith('ERREUR'):
        raise SystemExit(1)
    try:
        return json.loads(r).get('returnValue')
    except Exception:
        return r

def setp(obj, values):
    ok = call(OT, 'set_properties', {'instance': obj, 'values': json.dumps(values)})
    if ok is not True:
        raise SystemExit(f'échec set_properties {obj} {values}')

setp(W, {'BlendMode': 'BLEND_Translucent', 'TwoSided': True, 'TranslucencyLightingMode': 'TLM_SurfacePerPixelLighting'})
exprs = call(MT, 'get_expressions', {'material_or_function': W})
vec = next(e for e in exprs if 'VectorParameter' in e['refPath'])
consts = [e for e in exprs if 'MaterialExpressionConstant_' in e['refPath']]
setp(vec, {'DefaultValue': {'R': 0.02, 'G': 0.16, 'B': 0.26, 'A': 1.0}})
for i, (value, prop) in enumerate([(0.55, 'MP_Opacity'), (0.04, 'MP_Roughness'), (0.6, 'MP_Specular')]):
    if i < len(consts):
        e = consts[i]
    else:
        e = call(MT, 'add_expression', {'material_or_function': W,
                                         'expression_class': {'refPath': '/Script/Engine.MaterialExpressionConstant'},
                                         'x': -300, 'y': 200 + 100 * i})
    setp(e, {'R': value})
    call(MT, 'connect_to_output', {'expression': e, 'output_name': '', 'material_property': prop})
call(MT, 'delete_unused_expressions', {'material': W})
call(MT, 'layout_expressions', {'material_or_function': W})
call(MT, 'recompile', {'material_or_function': W})
call(OT, 'get_properties', {'instance': W, 'properties': ['BlendMode', 'TwoSided']})
call('editor_toolset.toolsets.asset.AssetTools', 'save_assets', {'asset_paths': ['/Game/LacSanguinet/M_Lac_Eau']})
