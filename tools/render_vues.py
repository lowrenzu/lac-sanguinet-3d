"""Rendus de controle de la scene relief. Usage : blender -b -P render_vues.py -- Cam_a Cam_b ..."""
import bpy, os, sys
cams = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
bpy.ops.wm.open_mainfile(filepath=r'C:\IA\3D\LAC_Sanguinet_V2\blender\sanguinet_coeur_bourg_hd_relief.blend')
sc = bpy.context.scene
OUT = r'C:\IA\3D\LAC_Sanguinet_V2\rendus\relief_2026-12-04\tour'
os.makedirs(OUT, exist_ok=True)
sc.render.resolution_x, sc.render.resolution_y = 1600, 900
if hasattr(sc.eevee, 'shadow_pool_size'):
    sc.eevee.shadow_pool_size = '1024'
sc.render.image_settings.file_format = 'JPEG'
for c in cams:
    sc.camera = bpy.data.objects[c]
    sc.render.filepath = os.path.join(OUT, c + '.jpg')
    bpy.ops.render.render(write_still=True)
    print('[RENDER]', c)
