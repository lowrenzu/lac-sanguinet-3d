"""Pose la rue eglise -> lac (GLB LOD0) sur le relief du coeur de bourg, drapee sur le sol IGN, puis rend 3 vues.
blender --background --python pose_rue_lac_sur_relief.py
Ecrit blender\\sanguinet_coeur_bourg_hd_relief_lac.blend (la scene d'origine n'est pas modifiee)."""
import bpy, math, os
from mathutils import Vector
from mathutils.bvhtree import BVHTree

V2 = r'C:\IA\3D\LAC_Sanguinet_V2'
SRC = V2 + r'\blender\sanguinet_coeur_bourg_hd_relief.blend'
OUT = V2 + r'\blender\sanguinet_coeur_bourg_hd_relief_lac.blend'
GLB = r'C:\IA\3D\LAC_Sanguinet\variantes\rue_eglise_lac_2026-12-04\rue_eglise_lac_brut.glb'
RDIR = V2 + r'\rendus\relief_2026-12-04\tour'
OX, OZ = 4850.0, -280.0
ORG = (5136.7, -469.4)
dx, dy = ORG[0] - OX, -(ORG[1] - OZ)

bpy.ops.wm.open_mainfile(filepath=SRC)
sc = bpy.context.scene
ground = bpy.data.objects['Sol_Relief_Ortho']
dg = bpy.context.evaluated_depsgraph_get()
ge = ground.evaluated_get(dg); me = ge.to_mesh()
me.transform(ground.matrix_world)
bvh = BVHTree.FromPolygons([v.co[:] for v in me.vertices], [p.vertices[:] for p in me.polygons])
ge.to_mesh_clear()


def H(x, y):
    h = bvh.ray_cast(Vector((x, y, 60.0)), Vector((0, 0, -1)))
    return h[0].z if h[0] else None


before = set(bpy.data.objects)
bpy.ops.import_scene.gltf(filepath=GLB)
new = [o for o in bpy.data.objects if o not in before]
col = bpy.data.collections.new('Rue_Eglise_Lac'); sc.collection.children.link(col)
mesh_users = {}
for o in new:
    if o.type == 'MESH':
        mesh_users.setdefault(o.data, []).append(o)
n_v = 0
for o in new:
    for c in o.users_collection:
        c.objects.unlink(o)
    col.objects.link(o)
for m, users in mesh_users.items():
    if len(users) == 1 and not users[0].name.startswith('i_') and len(m.vertices) > 8 and users[0].parent is None and users[0].matrix_world.is_identity:
        o = users[0]
        for v in m.vertices:
            x, y = v.co.x + dx, v.co.y + dy
            h = H(x, y)
            v.co.x, v.co.y, v.co.z = x, y, v.co.z + (h if h is not None else 0.0) + 0.05
            n_v += 1
        m.update()
    else:
        for o in users:                                  # instances : posees au sol
            p = o.matrix_world.translation
            h = H(p.x + dx, p.y + dy) or 0.0
            o.location = (o.location.x + dx, o.location.y + dy, o.location.z + h)
print('sommets drapes :', n_v, ' objets poses :', len(new))

# lac en dessous du niveau 0 : le sol IGN deja en place est conserve ; le ponton et les bateaux suivent H (>= 0)
cam = bpy.data.objects.get('Cam_10_Rue_Lac') or bpy.data.objects.new('Cam_10_Rue_Lac', bpy.data.cameras.new('Cam_10_Rue_Lac'))
if cam.name not in sc.collection.objects:
    sc.collection.objects.link(cam)


def P(x, z, y):
    return Vector((x - OX, -(z - OZ), y))


def look(name, eye, tgt, fov=70):
    o = bpy.data.objects.get(name) or bpy.data.objects.new(name, bpy.data.cameras.new(name))
    if o.name not in sc.collection.objects and o.name not in [x.name for x in sc.objects]:
        sc.collection.objects.link(o)
    e = P(*eye[:2], 0); e.z = (H(e.x, e.y) or 0) + eye[2]
    t = P(*tgt[:2], 0); t.z = (H(t.x, t.y) or 0) + tgt[2]
    o.location = e; o.data.angle = math.radians(fov)
    o.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler()
    return o


cams = [look('Cam_10_Eglise_Avenue', (5138, -472, 2.4), (5195, -570, 1.8), 80),
        look('Cam_11_Allee_Lac', (5215, -684, 2.4), (5080, -736, 1.5), 80),
        look('Cam_12_Rive_Lac', (5090, -722, 2.4), (5010, -755, 1.0), 85),
        look('Cam_13_Vue_Aerienne', (5110, -480, 110.0), (5110, -700, 0.0), 60)]
os.makedirs(RDIR, exist_ok=True)
sc.render.resolution_x, sc.render.resolution_y = 1600, 900
sc.eevee.shadow_pool_size = '1024'
sc.render.image_settings.file_format = 'JPEG'
for c in cams:
    sc.camera = c
    sc.render.filepath = os.path.join(RDIR, 'rue_lac_' + c.name + '.jpg')
    bpy.ops.render.render(write_still=True)
    print('[RENDER]', c.name)
bpy.ops.file.pack_all()
tmp = os.path.join(os.environ['TEMP'], 'relief_lac.blend')
bpy.ops.wm.save_as_mainfile(filepath=tmp, copy=True)
import shutil
shutil.copyfile(tmp, OUT)
print('[SAUVE]', OUT)
