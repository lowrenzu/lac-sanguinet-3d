import json, sys
sys.path.insert(0, 'tools')
import umcp
sys.stdout.reconfigure(encoding='utf-8')
umcp.connect()
AT = 'editor_toolset.toolsets.actor.ActorTools'
OT = 'editor_toolset.toolsets.object.ObjectTools'
L = '/Game/Main.Main:PersistentLevel.'
def rv(ts, tool, args):
    r = umcp.call(ts, tool, args)
    try: return json.loads(r)['returnValue']
    except Exception: return r
for name in ['ExponentialHeightFog_2', 'Floor', 'SunSky_C_1', 'PostProcessVolume_1']:
    a = {'refPath': L + name}
    print('==', name, rv(AT, 'get_actor_bounds', {'actor': a}))
    for c in rv(AT, 'get_components', {'actor': a, 'component_type': None}) or []:
        print('  comp', c['refPath'].split('.')[-1])
fog = {'refPath': L + 'ExponentialHeightFog_2.HeightFogComponent0'}
print(rv(OT, 'get_properties', {'instance': fog, 'properties': ['FogDensity', 'FogHeightFalloff', 'StartDistance', 'bEnableVolumetricFog', 'FogMaxOpacity']}))
