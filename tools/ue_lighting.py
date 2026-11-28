"""Règle la lumière de la scène Main pour un lac de 11 km : brume légère, soleil de fin d'après-midi
à la position réelle de Sanguinet, sol du gabarit masqué."""
import json, sys
sys.path.insert(0, 'tools')
import umcp
sys.stdout.reconfigure(encoding='utf-8')
umcp.connect()
OT = 'editor_toolset.toolsets.object.ObjectTools'
L = '/Game/Main.Main:PersistentLevel.'

def setp(path, values):
    r = umcp.call(OT, 'set_properties', {'instance': {'refPath': L + path}, 'values': json.dumps(values)})
    print(path, values, '->', r[:120])

def getp(path, props):
    r = umcp.call(OT, 'get_properties', {'instance': {'refPath': L + path}, 'properties': props})
    print(path, '=', r[:400])

# Brume : la valeur du gabarit (0,02) voile tout au-delà de quelques centaines de mètres
setp('ExponentialHeightFog_2.HeightFogComponent0', {'FogDensity': 0.0012, 'FogHeightFalloff': 0.05, 'StartDistance': 80000.0})
# Perspective aérienne de l'atmosphère, adoucie pour garder les couleurs du lac à 10 km
setp('SunSky_C_1.SkyAtmosphere', {'AerialPespectiveViewDistanceScale': 0.35})
# Soleil réel : Sanguinet, 17 h, fin juin
setp('SunSky_C_1', {'Latitude': 44.48, 'Longitude': -1.14, 'TimeZone': 1.0, 'SolarTime': 17.0, 'Month': 6, 'Day': 21})
# Sol de 10 m du gabarit au centre du lac
setp('Floor', {'bHidden': True, 'bHiddenEd': True})
getp('SunSky_C_1', ['Latitude', 'Longitude', 'SolarTime', 'NorthOffset'])
getp('ExponentialHeightFog_2.HeightFogComponent0', ['FogDensity', 'FogHeightFalloff', 'StartDistance'])
