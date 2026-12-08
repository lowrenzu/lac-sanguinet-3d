"""Vues du lac depuis la rive et depuis le ciel, dans la scene relief + rue eglise-lac.
blender --background --factory-startup --python vues_lac.py"""
import bpy, math, os
from mathutils import Vector
from mathutils.bvhtree import BVHTree

V2 = r'C:\IA\3D\LAC_Sanguinet_V2'
OUTD = V2 + r'\rendus\relief_2026-12-04\tour'
OX, OZ = 4850.0, -280.0
bpy.ops.wm.open_mainfile(filepath=V2 + r'\blender\sanguinet_coeur_bourg_hd_relief_lac.blend')
sc = bpy.context.scene
g = bpy.data.objects['Sol_Relief_Ortho']
ge = g.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ge.to_mesh(); me.transform(g.matrix_world)
bvh = BVHTree.FromPolygons([v.co[:] for v in me.vertices], [p.vertices[:] for p in me.polygons]); ge.to_mesh_clear()
print('objets lac/eau :', [o.name for o in bpy.data.objects if any(k in o.name.lower() for k in ('lac', 'eau', 'water'))][:15])


def H(x, y):
    h = bvh.ray_cast(Vector((x, y, 300.0)), Vector((0, 0, -1)))
    return h[0].z if h[0] else 0.0


def look(name, eye, tgt, fov):
    o = bpy.data.objects.get(name) or bpy.data.objects.new(name, bpy.data.cameras.new(name))
    if name not in [x.name for x in sc.objects]:
        sc.collection.objects.link(o)
    e = Vector((eye[0] - OX, -(eye[1] - OZ), 0)); e.z = max(H(e.x, e.y), 0.0) + eye[2]
    t = Vector((tgt[0] - OX, -(tgt[1] - OZ), tgt[2]))
    o.location = e; o.data.angle = math.radians(fov); o.data.clip_end = 20000
    o.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler()
    return o


cams = [look('Cam_L1_Ponton_Lac', (4975, -760, 2.2), (4700, -900, 4), 80),
        look('Cam_L2_Ciel_Rive', (5100, -700, 90), (4930, -820, 0), 65),
        look('Cam_L3_Plage', (5015, -742, 1.8), (4890, -800, 2), 85)]
sc.render.resolution_x, sc.render.resolution_y = 1600, 900
sc.eevee.shadow_pool_size = '1024'
sc.render.image_settings.file_format = 'JPEG'
for c in cams:
    sc.camera = c
    sc.render.filepath = os.path.join(OUTD, 'lac_' + c.name + '.jpg')
    bpy.ops.render.render(write_still=True)
    print('[RENDER]', c.name)
