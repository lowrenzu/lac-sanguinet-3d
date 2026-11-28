"""Importe la version relief ×5 (SM_LacSanguinet_x5), lui donne les matériaux existants
et la met sur l'acteur Lac_Sanguinet de la scène (la version ×1 reste dans le projet)."""
import json, sys
sys.path.insert(0, 'tools')
import umcp
sys.stdout.reconfigure(encoding='utf-8')
umcp.connect()
SM = 'editor_toolset.toolsets.static_mesh.StaticMeshTools'
OT = 'editor_toolset.toolsets.object.ObjectTools'
AS = 'editor_toolset.toolsets.asset.AssetTools'

def call(ts, tool, args):
    r = umcp.call(ts, tool, args)
    print(tool, '->', r[:200])
    if r.startswith('ERREUR'):
        raise SystemExit(1)
    return json.loads(r).get('returnValue')

mesh_path = '/Game/LacSanguinet/SM_LacSanguinet_x5.SM_LacSanguinet_x5'
if not call(AS, 'exists', {'path': '/Game/LacSanguinet/SM_LacSanguinet_x5'}):
    call(SM, 'import_file', {'folder_path': '/Game/LacSanguinet', 'asset_name': 'SM_LacSanguinet_x5',
                             'source_file': 'C:/IA/3D/LAC_Sanguinet/unreal_export/obj/lac_sanguinet_x5.obj',
                             'import_materials': False, 'import_textures': False, 'combine_meshes': True})
mesh = {'refPath': mesh_path}
slots = call(SM, 'get_material_slots', {'mesh': mesh})
for s in slots:
    m = 'M_Lac_Eau' if 'Eau' in s else 'M_Lac_Terrain'
    call(SM, 'set_material', {'mesh': mesh, 'slot_name': s, 'material': {'refPath': f'/Game/LacSanguinet/{m}.{m}'}})
call(SM, 'get_bounds', {'mesh': mesh})
comp = {'refPath': '/Game/Main.Main:PersistentLevel.StaticMeshActor_0.StaticMeshComponent0'}
ok = call(OT, 'set_properties', {'instance': comp, 'values': json.dumps({'StaticMesh': {'refPath': mesh_path}})})
call(AS, 'save_assets', {'asset_paths': ['/Game/LacSanguinet/SM_LacSanguinet_x5', '/Game/Main']})
