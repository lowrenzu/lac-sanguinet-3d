"""Survol de Sanguinet : du ciel au-dessus du bourg, descente a l'eglise, avenue de la Cote d'Argent, allee du Lac, rive.
Scene : blender\\sanguinet_coeur_bourg_hd_relief_lac.blend (relief IGN, ortho 25 cm, arbres, rue eglise-lac).
blender --background --factory-startup --python film_sanguinet_rue_lac.py -- <debut> <fin> [pas]
Rend les images PNG dans rendus\\film_2026-12-05\\f_0001.png ... (reprise possible : les images deja rendues sont sautees).
Puis : blender --background --factory-startup --python film_sanguinet_rue_lac.py -- montage"""
import bpy, math, os, sys
from mathutils import Vector
from mathutils.bvhtree import BVHTree

V2 = r'C:\IA\3D\LAC_Sanguinet_V2'
SRC = V2 + r'\blender\sanguinet_coeur_bourg_hd_relief_lac.blend'
FD = V2 + r'\rendus\film_2026-12-05'
OUTMP4 = FD + r'\Sanguinet_survol_rue_lac.mp4'
FPS, N = 24, 360
OX, OZ = 4850.0, -280.0
argv = sys.argv[sys.argv.index('--') + 1:]
os.makedirs(FD, exist_ok=True)

A = [[5136.7, -469.4], [5142.0, -471.7], [5150.1, -476.9], [5158.3, -482.8], [5165.1, -489.1], [5177.4, -504.0], [5182.5, -511.5],
     [5188.2, -520.4], [5193.2, -530.2], [5198.0, -540.5], [5206.4, -562.1], [5216.1, -589.4], [5226.9, -618.8], [5238.7, -651.3], [5245.4, -670.2]]
B = [[5242.7, -671.1], [5199.2, -685.7], [5063.9, -731.1], [5053.7, -734.6]]
# (x, z, hauteur au-dessus du sol) ; la camera regarde 0,6 s plus loin sur le trajet
KEYS = [(4930, -250, 120), (5010, -350, 75), (5090, -430, 32), (5128, -458, 9)] + [(x, z, 5.5) for x, z in A[::2]] + \
       [(x, z, 4.0) for x, z in B] + [(5040, -742, 3.0), (5022, -752, 3.0)]
POS = [Vector((k[0], k[1], k[2])) for k in KEYS]


def cr(p0, p1, p2, p3, t):
    return 0.5 * ((2 * p1) + (-p0 + p2) * t + (2 * p0 - 5 * p1 + 4 * p2 - p3) * t * t + (-p0 + 3 * p1 - 3 * p2 + p3) * t ** 3)


# longueur d'arc approchee -> vitesse reguliere avec ralenti au debut et a la fin
samples = []
for i in range(len(POS) - 1):
    p0, p1, p2, p3 = POS[max(i - 1, 0)], POS[i], POS[i + 1], POS[min(i + 2, len(POS) - 1)]
    for j in range(40):
        samples.append(cr(p0, p1, p2, p3, j / 40))
samples.append(POS[-1])
cum = [0.0]
for a, b in zip(samples, samples[1:]):
    cum.append(cum[-1] + (b - a).length)
TOT = cum[-1]


def at_s(d):
    d = max(0.0, min(TOT, d))
    lo, hi = 0, len(cum) - 1
    while hi - lo > 1:
        m = (lo + hi) // 2
        if cum[m] <= d:
            lo = m
        else:
            hi = m
    f = (d - cum[lo]) / max(cum[hi] - cum[lo], 1e-9)
    return samples[lo].lerp(samples[hi], f)


def ease(u):
    return u * u * (3 - 2 * u)


def cam_at(fr):
    u = (fr - 1) / (N - 1)
    d = TOT * (0.12 * u + 0.88 * ease(u))                  # depart plus vif que l'arrivee
    p, q = at_s(d), at_s(d + 16.0)
    return p, q


if argv and argv[0] == 'montage':
    sc = bpy.context.scene
    bpy.ops.wm.read_factory_settings(use_empty=True)
    sc = bpy.context.scene
    sc.render.fps = FPS; sc.frame_start, sc.frame_end = 1, N
    sc.render.resolution_x, sc.render.resolution_y = 1280, 720
    sc.sequence_editor_create()
    st = sc.sequence_editor.strips
    files = [{'name': 'f_%04d.png' % i} for i in range(1, N + 1) if os.path.exists(os.path.join(FD, 'f_%04d.png' % i))]
    st.new_image('film', os.path.join(FD, files[0]['name']), 1, 1)
    s = st[0]
    for f in files[1:]:
        s.elements.append(f['name'])
    s.frame_final_end = N + 1 if False else s.frame_final_end
    sc.frame_end = len(files)
    sc.render.image_settings.media_type = 'VIDEO'
    sc.render.image_settings.file_format = 'FFMPEG'
    sc.render.ffmpeg.format = 'MPEG4'; sc.render.ffmpeg.codec = 'H264'; sc.render.ffmpeg.constant_rate_factor = 'HIGH'
    sc.render.filepath = OUTMP4
    bpy.ops.render.render(animation=True)
    print('[VIDEO]', OUTMP4, len(files), 'images')
    sys.exit(0)

f0, f1 = int(argv[0]), int(argv[1]); step = int(argv[2]) if len(argv) > 2 else 1
bpy.ops.wm.open_mainfile(filepath=SRC)
sc = bpy.context.scene
ground = bpy.data.objects['Sol_Relief_Ortho']
ge = ground.evaluated_get(bpy.context.evaluated_depsgraph_get()); me = ge.to_mesh(); me.transform(ground.matrix_world)
bvh = BVHTree.FromPolygons([v.co[:] for v in me.vertices], [p.vertices[:] for p in me.polygons])
ge.to_mesh_clear()


def H(x, y):
    h = bvh.ray_cast(Vector((x, y, 300.0)), Vector((0, 0, -1)))
    return h[0].z if h[0] else 0.0


cam = bpy.data.objects.new('Cam_Film', bpy.data.cameras.new('Cam_Film')); sc.collection.objects.link(cam)
cam.data.angle = math.radians(72); cam.data.clip_end = 3000; sc.camera = cam
sc.render.resolution_x, sc.render.resolution_y = 1280, 720
sc.render.image_settings.file_format = 'PNG'
sc.eevee.shadow_pool_size = '1024'
try:
    sc.eevee.taa_render_samples = 24
except Exception:
    pass
for fr in range(f0, f1 + 1, step):
    out = os.path.join(FD, 'f_%04d.png' % fr)
    if os.path.exists(out):
        continue
    p, q = cam_at(fr)
    e = Vector((p.x - OX, -(p.y - OZ), 0)); e.z = H(e.x, e.y) + p.z
    t = Vector((q.x - OX, -(q.y - OZ), 0)); t.z = H(t.x, t.y) + max(q.z * 0.5, 1.5)
    cam.location = e
    cam.rotation_euler = (t - e).to_track_quat('-Z', 'Y').to_euler()
    sc.render.filepath = out
    bpy.ops.render.render(write_still=True)
    print('[F]', fr, flush=True)
