"""Copie de la scene Coeur de Bourg avec relief IGN reel, photo aerienne au sol et arbres reels.
Lit blender/sanguinet_coeur_bourg_hd.blend (jamais reecrit) et produit
blender/sanguinet_coeur_bourg_hd_relief.blend + rendus/relief_2026-12-04/.
Estime : relief lisse sur ~20 m (sinon le pavage ressort sous l'asphalte) ; essences d'arbres (code 1 = feuillu, sinon pin)."""
import bpy, bmesh, json, math, os, shutil, tempfile
import numpy as np
from mathutils import Vector, Matrix

ROOT = r'C:\IA\3D\LAC_Sanguinet_V2'
DATA = ROOT + r'\public_v2\data'
SRC = ROOT + r'\blender\sanguinet_coeur_bourg_hd.blend'
DST = ROOT + r'\blender\sanguinet_coeur_bourg_hd_relief.blend'
OUT = ROOT + r'\rendus\relief_2026-12-04'
OX, OZ = 4850.0, -280.0

def js_root(n):
    with open(os.path.join(ROOT, 'public', 'data', n), encoding='utf-8') as f:
        return json.load(f)

def js(n):
    with open(os.path.join(DATA, n), encoding='utf-8') as f:
        return json.load(f)

def smooth(a, n=3):
    for _ in range(n):
        p = np.pad(a, 1, mode='edge')
        a = (p[:-2, 1:-1] + p[2:, 1:-1] + p[1:-1, :-2] + p[1:-1, 2:] + 4 * a) / 8
    return a

def grid(meta, binname, n):
    m = js(meta)
    a = np.fromfile(os.path.join(DATA, binname), dtype='<u2')
    assert a.size == m['nx'] * m['nz'], binname
    return m, smooth(a.reshape(m['nz'], m['nx']).astype(np.float64) / 100.0, n)

ZM, ZA = grid('zone.json', 'zone_relief_u16.bin', 200)
LM, LA = grid('lake.json', 'relief_u16.bin', 16)

def sample(m, a, x, z):
    fx = np.clip((x - m['xmin']) / m['cell'], 0, m['nx'] - 1.001)
    fz = np.clip((z - m['zmin']) / m['cell'], 0, m['nz'] - 1.001)
    i, j = fx.astype(int), fz.astype(int)
    u, v = fx - i, fz - j
    return (a[j, i] * (1-u) + a[j, i+1] * u) * (1-v) + (a[j+1, i] * (1-u) + a[j+1, i+1] * u) * v

def H(x, z):
    x = np.asarray(x, float); z = np.asarray(z, float)
    zx1 = ZM['xmin'] + (ZM['nx']-1) * ZM['cell']; zz1 = ZM['zmin'] + (ZM['nz']-1) * ZM['cell']
    d = np.minimum.reduce([x - ZM['xmin'], zx1 - x, z - ZM['zmin'], zz1 - z])
    w = np.clip(d / 80.0, 0, 1)
    return sample(LM, LA, x, z) * (1 - w) + sample(ZM, ZA, x, z) * w

def h_at(wx, wy):
    return float(H(OX + wx, OZ - wy))

bpy.ops.wm.open_mainfile(filepath=SRC)
scene = bpy.context.scene

# ancien sol et ancienne foret : desactives, pas supprimes
old = bpy.data.objects['Sol_Landes_Infini']
old.hide_render = old.hide_viewport = True
old_for = bpy.data.collections['Foret_Landes_Instances']
for o in old_for.objects:
    o.hide_render = o.hide_viewport = True
col_env = bpy.data.collections['04_Sol_et_Foret_Landes']
bpy.context.view_layer.update()

# --- pose des modeles sur le relief
def densify(me, scale, maxlen=1.5):
    bm = bmesh.new(); bm.from_mesh(me)
    for _ in range(7):
        long_e = [e for e in bm.edges if e.calc_length() * scale > maxlen]
        if not long_e:
            break
        bmesh.ops.subdivide_edges(bm, edges=long_e, cuts=1)
    bm.to_mesh(me); bm.free(); me.update()

# abribus : vraie position relevee sur Street View (variantes/streetview_2026-11-29 du projet V1)
ab = bpy.data.objects['Abribus_Mairie']
ab.location = Vector((4843.5 - OX, -(-379.0 - OZ), 0.02))
ab.rotation_euler = (0.0, 0.0, 0.855)
cd = bpy.data.cameras.new('Cam_08_Abribus_Mairie'); cd.lens = 30
cam8 = bpy.data.objects.new('Cam_08_Abribus_Mairie', cd)
cam8.location = Vector((4853.1 - OX, -(-362.6 - OZ), 6.0))
cam8.rotation_euler = (Vector((4843.5 - OX, -(-379.0 - OZ), 1.4)) - cam8.location).to_track_quat('-Z', 'Y').to_euler()
bpy.data.collections['05_Ciel_Eclairage_Cameras'].objects.link(cam8)
bpy.context.view_layer.update()

rigid_tops = set()
for o in bpy.data.collections['01_Monuments_et_Commerces_HD'].objects:
    t = o
    while t.parent:
        t = t.parent
    rigid_tops.add(t)

todo = []
for cname in ('02_Rues_et_RondsPoints_HD', '03_Intermarche_SUPER'):
    todo += list(bpy.data.collections[cname].objects)
world = {o.name: o.matrix_world.copy() for o in todo}

drape, inst = [], []
for o in todo:
    if o.type != 'MESH':
        continue
    (inst if (o.name.startswith('m_') or o.data.users > 1) else drape).append(o)

for o in drape:
    M = world[o.name]
    densify(o.data, max(M.to_scale()))
    n = len(o.data.vertices)
    if not n:
        continue
    co = np.empty(n * 3, np.float32); o.data.vertices.foreach_get('co', co)
    co = co.reshape(n, 3).astype(float)
    R = np.array(M)
    w = co @ R[:3, :3].T + R[:3, 3]
    w[:, 2] += H(OX + w[:, 0], OZ - w[:, 1])
    Ri = np.array(M.inverted())
    co = w @ Ri[:3, :3].T + Ri[:3, 3]
    o.data.vertices.foreach_set('co', co.astype(np.float32).ravel()); o.data.update()

depth = lambda o: 0 if o.parent is None else 1 + depth(o.parent)
for o in sorted(inst, key=depth):
    M = world[o.name].copy()
    t = M.translation
    M.translation = Vector((t.x, t.y, t.z + h_at(t.x, t.y)))
    o.matrix_world = M
    bpy.context.view_layer.update()

for t in rigid_tops:
    t.location.z += h_at(t.location.x, t.location.y)
bpy.context.view_layer.update()
print('[OK] drapes', len(drape), 'instances', len(inst), 'monuments', len(rigid_tops))

# --- parking Intermarche : contour et rangees releves sur l'ortho IGN 20 cm (rendus/relief_2026-12-04/ref/ortho_intermarche.jpg)
# pixel (px, py) -> scene x = 4440 + px/5, z = -200 + py/5. Places 2,5 x 5 m, lignes 12 cm. Rangees deduites des voitures garees.
for nm in ('Enrobe', 'Marquages'):
    for o in bpy.data.collections['03_Intermarche_SUPER'].objects:
        if o.name.split('.')[0] == nm:
            o.hide_render = o.hide_viewport = True
PX = lambda px, py: (4440 + px / 5.0, -200 + py / 5.0)
POLY = [PX(*p) for p in [(235,495),(300,470),(395,445),(430,460),(540,620),(610,595),(700,530),(785,490),(850,470),(875,520),(875,620),(860,690),(840,760),(825,780),(760,795),(712,800),(690,812),(648,808),(600,782),(510,738),(440,700),(360,660),(250,650),(185,640),(200,580),(220,530)]]

def inside(x, z, poly=POLY):
    c = False
    for i in range(len(poly)):
        (x1, z1), (x2, z2) = poly[i], poly[i-1]
        if (z1 > z) != (z2 > z) and x < (x2 - x1) * (z - z1) / (z2 - z1) + x1:
            c = not c
    return c

def W(x, z, dy):
    return Vector((x - OX, -(z - OZ), float(H(x, z)) + dy))

xs_ = [p[0] for p in POLY]; zs_ = [p[1] for p in POLY]
bm = bmesh.new()
bmesh.ops.create_grid(bm, x_segments=int((max(xs_)-min(xs_))/1.5)+2, y_segments=int((max(zs_)-min(zs_))/1.5)+2, size=1.0)
sx, sz = (max(xs_)-min(xs_))/2 + 1, (max(zs_)-min(zs_))/2 + 1
cx, cz = (max(xs_)+min(xs_))/2, (max(zs_)+min(zs_))/2
for v in bm.verts:
    v.co = Vector((cx + v.co.x * sx - OX, -(cz + v.co.y * sz - OZ), 0))
for i in range(len(POLY)):
    (x1, z1), (x2, z2) = POLY[i-1], POLY[i]
    d = Vector((x2 - x1, -(z2 - z1), 0)).normalized()
    geom = bm.verts[:] + bm.edges[:] + bm.faces[:]
    bmesh.ops.bisect_plane(bm, geom=geom, plane_co=Vector((x1 - OX, -(z1 - OZ), 0)), plane_no=Vector((-d.y, d.x, 0)))
dels = [f for f in bm.faces if not inside(OX + f.calc_center_median().x, OZ - f.calc_center_median().y)]
bmesh.ops.delete(bm, geom=dels, context='FACES')
bmesh.ops.triangulate(bm, faces=bm.faces[:])
for v in bm.verts:
    v.co.z = float(H(OX + v.co.x, OZ - v.co.y)) + 0.05
me_p = bpy.data.meshes.new('Parking_Intermarche'); bm.to_mesh(me_p); bm.free()
asph_img = next((i for i in bpy.data.images if i.name.lower().startswith('asphalt_col')), None)
def mat_plain(name, col, rough, img=None, scale=0.25):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; bs = nt.nodes['Principled BSDF']
    bs.inputs['Base Color'].default_value = col; bs.inputs['Roughness'].default_value = rough
    if img:
        g = nt.nodes.new('ShaderNodeNewGeometry'); mp = nt.nodes.new('ShaderNodeMapping')
        mp.inputs['Scale'].default_value = (scale, scale, scale)
        t = nt.nodes.new('ShaderNodeTexImage'); t.image = img
        nt.links.new(g.outputs['Position'], mp.inputs['Vector']); nt.links.new(mp.outputs['Vector'], t.inputs['Vector'])
        nt.links.new(t.outputs['Color'], bs.inputs['Base Color'])
    return m
me_p.materials.append(mat_plain('Mat_Parking_Asphalte', (0.09, 0.09, 0.09, 1), 0.9, asph_img))
park = bpy.data.objects.new('Parking_Intermarche', me_p)
bpy.data.collections['03_Intermarche_SUPER'].objects.link(park)

ROWS = [  # (debut, fin, 'one'/'two', point vers l'allee)
    ((275,482),(192,632),'one',(300,560)),
    ((440,545),(505,675),'two',None),
    ((300,490),(400,458),'one',(360,530)),
    ((445,702),(600,782),'one',(560,700)),
    ((612,664),(725,604),'two',None),
    ((702,578),(795,548),'two',None),
    ((838,505),(868,600),'one',(800,560)),
]
lv, lf = [], []
def strip(a, b, w=0.12, dy=0.062):
    a = Vector(a); b = Vector(b); L = (b - a).length
    if L < 0.2: return
    t = (b - a) / L; n = Vector((-t.y, t.x)) * (w / 2)
    k = max(1, int(L / 1.2))
    base = len(lv)
    for i in range(k + 1):
        p = a + t * (L * i / k)
        for q in (p - n, p + n):
            lv.append(W(q.x, q.y, dy))
    for i in range(k):
        j = base + 2 * i
        lf.append((j, j + 2, j + 3, j + 1))
nstalls = 0
for (p0, p1, mode, aisle) in ROWS:
    a = Vector(PX(*p0)); b = Vector(PX(*p1)); L = (b - a).length; t = (b - a) / L
    nrm = Vector((-t.y, t.x))
    if mode == 'one':
        ap = Vector(PX(*aisle))
        if (ap - a).dot(nrm) < 0: nrm = -nrm
        spans = [(0.0, 5.0)]
    else:
        spans = [(-5.0, 5.0)]
        strip(a, b)
    n = int(L / 2.5)
    for i in range(n + 1):
        p = a + t * (i * 2.5 + (L - n * 2.5) / 2)
        for (s0, s1) in spans:
            q0, q1 = p + nrm * s0, p + nrm * s1
            m = (q0 + q1) / 2
            if inside(m.x, m.y):
                strip(q0, q1); nstalls += 1
me_l = bpy.data.meshes.new('Parking_Lignes')
me_l.from_pydata([tuple(v) for v in lv], [], lf)
me_l.materials.append(mat_plain('Mat_Peinture_Blanche', (0.82, 0.82, 0.80, 1), 0.6))
lines = bpy.data.objects.new('Parking_Lignes', me_l)
bpy.data.collections['03_Intermarche_SUPER'].objects.link(lines)
todo += [park, lines]
bpy.context.view_layer.update()
print('[OK] parking Intermarche', len(me_p.polygons), 'faces,', nstalls, 'separations de places')

# --- rues OSM sans modele 3D (prolonge les branches coupees, ex. a cote du Musee du Lac)
CORE = (4400.0, 5250.0, -620.0, 120.0)   # x0, x1, z0, z1 : zone ortho 25 cm
RD = js_root('roads_cycleways.json')
from mathutils.bvhtree import BVHTree as _BVH
SOFT = ('grass', 'socle', 'hedge', 'leaves', 'needles', 'bark', 'pelouse')
hv, hf = [], []
for o in todo + list(bpy.data.collections['01_Monuments_et_Commerces_HD'].objects):
    if o.type != 'MESH' or o.hide_render or o.name.startswith('m_') or o.name.split('.')[0] in ('Feuillage', 'Troncs', 'Parking_Lignes'):
        continue
    M = o.matrix_world
    o.data.calc_loop_triangles()
    W_ = [M @ v.co for v in o.data.vertices]
    mats = [ (s_.material.name.lower() if s_.material else '') for s_ in o.material_slots ]
    for t in o.data.loop_triangles:
        mn = mats[t.material_index] if t.material_index < len(mats) else ''
        if any(k in mn for k in SOFT):
            continue
        n0 = len(hv); hv.extend(W_[i] for i in t.vertices); hf.append((n0, n0+1, n0+2))
HARD = _BVH.FromPolygons(hv, hf)
def hard_at(x, z):
    w = Vector((x - OX, -(z - OZ), float(H(x, z)) + 40.0))
    loc = HARD.ray_cast(w, Vector((0, 0, -1)), 60.0)[0]
    return loc is not None and loc.z > float(H(x, z)) - 1.5
WID = {'main': 6.4, 'local': 5.0, 'service': 3.5}
rv, rf = [], []
for kind, wdt in WID.items():
    for line in RD.get(kind, []):
        pts = [Vector(p) for p in line]
        dense = [pts[0]]
        for a, b in zip(pts, pts[1:]):
            k = max(1, int((b - a).length / 1.5))
            dense += [a.lerp(b, i / k) for i in range(1, k + 1)]
        for i in range(len(dense) - 1):
            a, b = dense[i], dense[i+1]
            if (b - a).length < 0.05:
                continue
            ta = (dense[min(i+1, len(dense)-1)] - dense[max(i-1, 0)]).normalized()
            tb = (dense[min(i+2, len(dense)-1)] - dense[i]).normalized()
            na, nb = Vector((-ta.y, ta.x)) * wdt / 2, Vector((-tb.y, tb.x)) * wdt / 2
            quad = [a - na, a + na, b + nb, b - nb]
            c = (a + b) / 2
            if not (CORE[0] < c.x < CORE[1] and CORE[2] < c.y < CORE[3]):
                continue
            probes = [c] + [c.lerp(q, 0.6) for q in quad]
            if any(hard_at(q.x, q.y) for q in probes):
                continue
            n0 = len(rv)
            rv.extend(W(q.x, q.y, 0.05) for q in quad)
            rf.append((n0, n0+1, n0+2, n0+3))
me_r = bpy.data.meshes.new('Rues_OSM_Complement')
me_r.from_pydata([tuple(v) for v in rv], [], rf)
me_r.materials.append(bpy.data.materials['Mat_Parking_Asphalte'])
rues = bpy.data.objects.new('Rues_OSM_Complement', me_r)
bpy.data.collections['02_Rues_et_RondsPoints_HD'].objects.link(rues)
todo += [rues]
bpy.context.view_layer.update()
print('[OK] rues OSM ajoutees', len(rf), 'troncons')

# --- sol continu : 3 m au centre, de plus en plus large jusqu'a l'horizon
def axis(c):
    inner = np.arange(-1200, 1200.1, 3.0)
    outer, s, p = [], 6.0, 1200.0
    while p < 9500:
        s *= 1.18; p += s; outer.append(p)
    outer = np.array(outer)
    return np.concatenate([-outer[::-1], inner, outer]) + c
xs, zs = axis(OX), axis(OZ)
X, Z = np.meshgrid(xs, zs[::-1])
HH = H(X, Z) - 0.12
nx, ny = len(xs), len(zs)
verts = np.stack([X - OX, -(Z - OZ), HH], axis=-1).reshape(-1, 3)
idx = np.arange(nx * ny).reshape(ny, nx)
faces = np.stack([idx[:-1, :-1], idx[:-1, 1:], idx[1:, 1:], idx[1:, :-1]], axis=-1).reshape(-1, 4)
# ordre : normale vers le haut
if np.cross(verts[faces[0][1]] - verts[faces[0][0]], verts[faces[0][2]] - verts[faces[0][0]])[2] < 0:
    faces = faces[:, ::-1]
me = bpy.data.meshes.new('Sol_Relief_Ortho')
me.from_pydata(verts.tolist(), [], faces.tolist())

OS, OW = js('ortho_sanguinet.json'), js('ortho_wide.json')
fx = X.ravel()[faces].mean(axis=1); fz = Z.ravel()[faces].mean(axis=1)
inS = (fx > OS['x0']) & (fx < OS['x0']+OS['W']) & (fz > OS['z0']) & (fz < OS['z0']+OS['D'])
uvl = me.uv_layers.new(name='UVMap')
loop_v = faces.ravel()
lx = X.ravel()[loop_v]; lz = Z.ravel()[loop_v]
li = np.repeat(inS, 4)
u = np.where(li, (lx - OS['x0'])/OS['W'], (lx - OW['x0'])/OW['W'])
v = 1 - np.where(li, (lz - OS['z0'])/OS['D'], (lz - OW['z0'])/OW['D'])
uvl.data.foreach_set('uv', np.stack([u, v], axis=-1).astype(np.float32).ravel())

grass = next((i for i in bpy.data.images if i.name.lower().startswith('grass_col')), None)

dirt = next((i for i in bpy.data.images if i.name.lower().startswith('ground_col')), None)

def mat(name, path, world=None, near=0.2, tint=None, edge=None):
    m = bpy.data.materials.new(name); m.use_nodes = True
    nt = m.node_tree; nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bs = nt.nodes.new('ShaderNodeBsdfPrincipled'); bs.inputs['Roughness'].default_value = 0.95
    t = nt.nodes.new('ShaderNodeTexImage'); t.image = bpy.data.images.load(path, check_existing=True)
    t.extension = 'EXTEND'
    if world:
        x0, z0, Wd, Dd = world
        gp = nt.nodes.new('ShaderNodeNewGeometry'); wm = nt.nodes.new('ShaderNodeMapping')
        wm.inputs['Scale'].default_value = (1 / Wd, 1 / Dd, 0)
        wm.inputs['Location'].default_value = ((OX - x0) / Wd, 1 - (OZ - z0) / Dd, 0)
        nt.links.new(gp.outputs['Position'], wm.inputs['Vector']); nt.links.new(wm.outputs['Vector'], t.inputs['Vector'])
    tsrc = t.outputs['Color']
    if world and tint:
        tt = nt.nodes.new('ShaderNodeTexImage'); tt.image = bpy.data.images.load(tint, check_existing=True); tt.extension = 'EXTEND'
        nt.links.new(wm.outputs['Vector'], tt.inputs['Vector']); tsrc = tt.outputs['Color']
    N = nt.nodes.new
    L = nt.links.new
    dim = N('ShaderNodeHueSaturation'); dim.inputs['Saturation'].default_value = 1.2; dim.inputs['Value'].default_value = 0.72
    L(t.outputs['Color'], dim.inputs['Color'])
    col = dim.outputs['Color']
    TXD = r'C:\IA\3D\Textures'
    def T(path, scale, noncolor=False):
        tn = N('ShaderNodeTexImage'); tn.image = bpy.data.images.load(path, check_existing=True)
        if noncolor:
            tn.image.colorspace_settings.name = 'Non-Color'
        g = N('ShaderNodeNewGeometry'); m_ = N('ShaderNodeMapping'); m_.inputs['Scale'].default_value = (scale, scale, scale)
        L(g.outputs['Position'], m_.inputs['Vector']); L(m_.outputs['Vector'], tn.inputs['Vector'])
        return tn
    def MR(sock, a, b, lo=0.0, hi=1.0):
        r = N('ShaderNodeMapRange'); r.inputs['From Min'].default_value = a; r.inputs['From Max'].default_value = b
        r.inputs['To Min'].default_value = lo; r.inputs['To Max'].default_value = hi
        L(sock, r.inputs['Value']); return r.outputs['Result']
    def MIX(f, A, B):
        x = N('ShaderNodeMix'); x.data_type = 'RGBA'
        if isinstance(f, float):
            x.inputs['Factor'].default_value = f
        else:
            L(f, x.inputs['Factor'])
        L(A, x.inputs[6]); L(B, x.inputs[7]); return x.outputs[2]
    gG = T(TXD + r'\grass_medium_01_4k.blend\textures\grass_medium_01_diff_4k.jpg', 0.45)
    gD = T(TXD + r'\grass_medium_01_4k.blend\textures\grass_medium_01_dry_diff_4k.png', 0.45)
    pP = T(TXD + r'\Poliigon_GrassPatchyGround_4585\2K\Poliigon_GrassPatchyGround_4585_BaseColor.jpg', 0.22)
    sS = T(TXD + r'\GroundSand005\GroundSand005_COL_2K.jpg', 0.3)
    nN = T(TXD + r'\Poliigon_GrassPatchyGround_4585\2K\Poliigon_GrassPatchyGround_4585_Normal.png', 0.22, True)
    sep = N('ShaderNodeSeparateColor'); L(tsrc, sep.inputs['Color'])
    d2 = N('ShaderNodeHueSaturation'); d2.inputs['Saturation'].default_value = 1.15; d2.inputs['Value'].default_value = 0.8; L(tsrc, d2.inputs['Color'])
    gmr = N('ShaderNodeMath'); gmr.operation = 'SUBTRACT'; L(sep.outputs['Green'], gmr.inputs[0]); L(sep.outputs['Red'], gmr.inputs[1])
    green = MR(gmr.outputs[0], -0.015, 0.03)
    bw = N('ShaderNodeRGBToBW'); L(tsrc, bw.inputs['Color'])
    pale = MR(bw.outputs['Val'], 0.30, 0.55)
    herbe = MIX(green, gD.outputs['Color'], gG.outputs['Color'])
    sol = MIX(green, pP.outputs['Color'], herbe)
    nv = N('ShaderNodeMath'); nv.operation = 'SUBTRACT'; nv.inputs[0].default_value = 1.0; L(green, nv.inputs[1])
    pm = N('ShaderNodeMath'); pm.operation = 'MULTIPLY'; L(pale, pm.inputs[0]); L(nv.outputs[0], pm.inputs[1])
    sol = MIX(pm.outputs[0], sol, sS.outputs['Color'])
    tm = N('ShaderNodeVectorMath'); tm.operation = 'MULTIPLY'; L(sol, tm.inputs[0]); L(d2.outputs['Color'], tm.inputs[1])
    ts = N('ShaderNodeVectorMath'); ts.operation = 'SCALE'; ts.inputs['Scale'].default_value = 2.4; L(tm.outputs['Vector'], ts.inputs[0])
    det = MIX(0.8, sol, ts.outputs['Vector'])
    cam = N('ShaderNodeCameraData')
    far = MR(cam.outputs['View Distance'], 90.0, 420.0, near, 1.0)
    col = MIX(far, det, col)
    if edge:
        ex0, ex1, ez0, ez1, ew, opath, (ox0, oz0, oW, oD) = edge
        sxyz = N('ShaderNodeSeparateXYZ'); gq = N('ShaderNodeNewGeometry'); L(gq.outputs['Position'], sxyz.inputs['Vector'])
        def Mt(op, a, b):
            m2 = N('ShaderNodeMath'); m2.operation = op
            for i_, v_ in enumerate((a, b)):
                if isinstance(v_, (int, float)):
                    m2.inputs[i_].default_value = v_
                else:
                    L(v_, m2.inputs[i_])
            return m2.outputs[0]
        X_ = Mt('ADD', sxyz.outputs['X'], OX)
        Z_ = Mt('SUBTRACT', OZ, sxyz.outputs['Y'])
        dmin = Mt('MINIMUM', Mt('MINIMUM', Mt('SUBTRACT', X_, ex0), Mt('SUBTRACT', ex1, X_)),
                  Mt('MINIMUM', Mt('SUBTRACT', Z_, ez0), Mt('SUBTRACT', ez1, Z_)))
        wedge = MR(dmin, 0.0, ew)
        ot = N('ShaderNodeTexImage'); ot.image = bpy.data.images.load(opath, check_existing=True); ot.extension = 'EXTEND'
        om = N('ShaderNodeMapping'); om.inputs['Scale'].default_value = (1 / oW, 1 / oD, 0)
        om.inputs['Location'].default_value = ((OX - ox0) / oW, 1 - (OZ - oz0) / oD, 0)
        gq2 = N('ShaderNodeNewGeometry'); L(gq2.outputs['Position'], om.inputs['Vector']); L(om.outputs['Vector'], ot.inputs['Vector'])
        od = N('ShaderNodeHueSaturation'); od.inputs['Saturation'].default_value = 1.2; od.inputs['Value'].default_value = 0.72
        L(ot.outputs['Color'], od.inputs['Color'])
        col = MIX(wedge, od.outputs['Color'], col)
    nm = N('ShaderNodeNormalMap'); nm.inputs['Strength'].default_value = 0.6
    L(nN.outputs['Color'], nm.inputs['Color']); L(nm.outputs['Normal'], bs.inputs['Normal'])
    nt.links.new(col, bs.inputs['Base Color'])
    nt.links.new(bs.outputs['BSDF'], out.inputs['Surface'])
    return m

me.materials.append(mat('Mat_Sol_Ortho_Bourg', DATA + r'\ortho_sanguinet.webp'))
me.materials.append(mat('Mat_Sol_Ortho_Large', DATA + r'\ortho_wide.webp'))
HR = ROOT + r'\rendus\relief_2026-12-04\ref\ortho_coeur_25cm.jpg'
coeur = mat('Mat_Sol_Ortho_Coeur_25cm', HR, world=(4400.0, -620.0, 850.0, 740.0), near=0.0, tint=ROOT + r'\rendus\relief_2026-12-04\ref\ortho_coeur_teinte_1m.jpg',
            edge=(4400.0, 5250.0, -620.0, 120.0, 160.0, DATA + r'\ortho_sanguinet.webp', (OS['x0'], OS['z0'], OS['W'], OS['D'])))
me.materials.append(coeur)
inC = (fx > 4400) & (fx < 5250) & (fz > -620) & (fz < 120)
me.polygons.foreach_set('material_index', np.where(inC, 2, np.where(inS, 0, 1)).astype(np.int32))
me.update()
from mathutils.bvhtree import BVHTree
bpy.context.view_layer.update()
bv, bf = [], []
for o in todo + list(bpy.data.collections['01_Monuments_et_Commerces_HD'].objects):
    if o.type != 'MESH' or o.hide_render or o.name.startswith('m_'):
        continue
    M = o.matrix_world
    o.data.calc_loop_triangles()
    W = [M @ v.co for v in o.data.vertices]
    for t in o.data.loop_triangles:
        p0, p1, p2 = (W[i] for i in t.vertices)
        nr = (p1 - p0).cross(p2 - p0)
        c = (p0 + p1 + p2) / 3
        if nr.length < 1e-6 or abs(nr.normalized().z) < 0.8 or c.z > h_at(c.x, c.y) + 0.8:
            continue
        n0 = len(bv); bv.extend((p0, p1, p2)); bf.append((n0, n0+1, n0+2))
tree = BVHTree.FromPolygons(bv, bf)
co = np.array(verts, float)
near = np.where((np.abs(co[:, 0]) < 420) & (np.abs(co[:, 1]) < 420))[0]
lowered = 0
for k in near:
    x, y, z = co[k]
    best = z
    for dx in (-2.2, 0.0, 2.2):
        for dy in (-2.2, 0.0, 2.2):
            loc, nor, fi, dist = tree.ray_cast(Vector((x+dx, y+dy, z + 1.2)), Vector((0, 0, -1)), 2.4)
            if loc is not None:
                best = min(best, loc.z - 0.14)
    if best < z:
        me.vertices[int(k)].co.z = best
        lowered += 1
me.update()
print('[OK] sol abaisse sous les modeles', lowered)
ground = bpy.data.objects.new('Sol_Relief_Ortho', me)
col_env.objects.link(ground)
bpy.context.view_layer.update()

# --- arbres aux positions reelles, jamais sur un batiment, une route ou un arbre deja pose
lib = {}
for me_t in bpy.data.meshes:
    if me_t.name.startswith('Foret_'):
        zz = [v.co.z for v in me_t.vertices]
        lib[me_t.name] = (me_t, max(zz) - min(zz))
pines = [k for k in lib if 'pine' in k.lower()]
decid = [k for k in lib if k not in pines] or pines
# nouvelle bibliotheque (ASSETS\decors, 3D Retro World) : seule la version detaillee LOD0 de chaque arbre est gardee
TRD = r'C:\IA\3D\ASSETS\decors\3D_Retro_World 0.01\3D_Retro_World 0.01\GLTF\Vegetation\Trees'
NEW = {'chene': [TRD + r'\Oak_A.glb', TRD + r'\Oak_B.glb', TRD + r'\Oak_C.glb'],
       'pin': [TRD + r'\Scoth Pine\Scoth_Pine_' + c + '.glb' for c in 'ABCDFG'],
       'jeune_pin': [TRD + r'\Scoth Pine\Scoth_Pine_E.glb']}
newlib = {}
for kind, paths in NEW.items():
    for pth in paths:
        if not os.path.exists(pth):
            continue
        before = set(bpy.data.objects)
        bpy.ops.import_scene.gltf(filepath=pth)
        new = [o for o in bpy.data.objects if o not in before]
        lod0 = [o for o in new if o.type == 'MESH' and o.name.endswith('_LOD0')]
        for o in lod0:
            me_t = o.data.copy(); me_t.name = 'Arbre_' + kind + '_' + os.path.basename(pth)[:-4]
            zz = [v.co.z for v in me_t.vertices]
            me_t.transform(Matrix.Translation((0, 0, -min(zz))))
            newlib.setdefault(kind, []).append((me_t, max(zz) - min(zz)))
        for o in new:
            bpy.data.objects.remove(o)
print('[OK] bibliotheque arbres', {k: len(v) for k, v in newlib.items()})
# ces materiaux de jeu melangent la texture aux couleurs de sommets (poids de vent) : texture seule, feuilles en decoupe nette
for m_ in bpy.data.materials:
    if not (m_.use_nodes and any(k in m_.name for k in ('OakTree_Branch', 'OakTree_Bark', 'Scots_Pine_Branch', 'Scots_Pine_Bark'))):
        continue
    nt_ = m_.node_tree
    tex = next((n for n in nt_.nodes if n.type == 'TEX_IMAGE'), None)
    bs_ = next((n for n in nt_.nodes if n.type == 'BSDF_PRINCIPLED'), None)
    if not (tex and bs_):
        continue
    for l in list(nt_.links):
        if l.to_node == bs_ and l.to_socket.name in ('Base Color', 'Alpha'):
            nt_.links.remove(l)
    hs_ = nt_.nodes.new('ShaderNodeHueSaturation')
    hs_.inputs['Value'].default_value = 1.45 if 'Branch' in m_.name else 1.2
    hs_.inputs['Saturation'].default_value = 1.08
    nt_.links.new(tex.outputs['Color'], hs_.inputs['Color'])
    nt_.links.new(hs_.outputs['Color'], bs_.inputs['Base Color'])
    if 'Branch' in m_.name:
        nt_.links.new(tex.outputs['Alpha'], bs_.inputs['Alpha'])
        if 'Transmission Weight' in bs_.inputs:
            bs_.inputs['Transmission Weight'].default_value = 0.0
        if 'Subsurface Weight' in bs_.inputs:
            bs_.inputs['Subsurface Weight'].default_value = 0.25
    else:
        bs_.inputs['Alpha'].default_value = 1.0
    bs_.inputs['Roughness'].default_value = 0.85
    m_.surface_render_method = 'DITHERED'
    m_.use_backface_culling = False
dg = bpy.context.evaluated_depsgraph_get()

def free(wx, wy):
    for dx, dy in ((0, 0), (3.5, 0), (-3.5, 0), (0, 3.5), (0, -3.5)):
        hit, loc, nor, fi, ob, M = scene.ray_cast(dg, Vector((wx+dx, wy+dy, 200.0)), Vector((0, 0, -1)))
        if not hit or ob.name.startswith('Sol_Relief'):
            continue
        mats = ob.data.materials
        name = ''
        if len(mats):
            ev = ob.evaluated_get(dg).data
            k = ev.polygons[fi].material_index if fi < len(ev.polygons) else 0
            name = (mats[min(k, len(mats)-1)].name or '').lower()
        if not ('grass' in name or 'ground' in name or 'pelouse' in name):
            return False
    return True

rnd = np.random.default_rng(404)
spots = []
inCore = lambda x, z: 4400 < x < 5250 and -620 < z < 120
glb_trees = []
for o in bpy.data.objects:
    if o.type == 'MESH' and o.name.startswith('m_') and any(k in o.name for k in ('pine', 'plane', 'hazel', 'hornbeam', 'bush', 'beech', 'fruit', 'mimosa', 'tree')):
        w = o.matrix_world.translation; glb_trees.append((OX + w.x, OZ - w.y))
for o in bpy.data.objects:
    if o.type == 'MESH' and o.name.split('.')[0] == 'Troncs':
        M = o.matrix_world
        for v in o.data.vertices:
            w = M @ v.co
            if w.z < float(H(OX + w.x, OZ - w.y)) + 0.6:
                glb_trees.append((OX + w.x, OZ - w.y))
cell = {}
for (x, z) in glb_trees:
    cell.setdefault((int(x // 4), int(z // 4)), []).append((x, z))
def near_glb_tree(x, z, r=4.0):
    for i in (-1, 0, 1):
        for j in (-1, 0, 1):
            for (a, b) in cell.get((int(x // 4) + i, int(z // 4) + j), ()):
                if (a - x) ** 2 + (b - z) ** 2 < r * r:
                    return True
    return False
cands = [t for t in js('sanguinet_forest_trees.json') if not inCore(t[0], t[1])]
with open(ROOT + r'\tools\arbres_ortho_coeur.json', encoding='utf-8') as f:
    cands += json.load(f)
for t in cands:
    x, z, h = t[0], t[1], t[2]
    if abs(x - OX) < 1200 and abs(z - OZ) < 1200 and not near_glb_tree(x, z) and free(x - OX, -(z - OZ)):
        spots.append((x, z, h, t[4] if len(t) > 4 else (t[3] if len(t) == 4 else 2)))
lows = []
for c_ in bpy.data.objects:
    if c_.type == 'CAMERA' and c_.name == 'Cam_08_Abribus_Mairie':
        f_ = c_.matrix_world.to_quaternion() @ Vector((0, 0, -1))
        f2 = Vector((f_.x, f_.y)).normalized()
        lows.append((Vector((c_.location.x, c_.location.y)), f2))
def in_view(wx, wy):
    p_ = Vector((wx, wy))
    for (o_, f2) in lows:
        t_ = (p_ - o_).dot(f2)
        if -4 < t_ < 30 and (p_ - (o_ + f2 * t_)).length < 7.5:
            return True
    return False
spots = [sp for sp in spots if not in_view(sp[0] - OX, -(sp[1] - OZ))]
col_new = bpy.data.collections.new('Foret_Reelle'); col_env.children.link(col_new)
for n, (x, z, h, code) in enumerate(spots):
    if newlib.get('chene') and newlib.get('pin'):
        if code == 1:
            me_t, hh = newlib['chene'][int(rnd.integers(0, len(newlib['chene'])))]; ht = min(14.0, max(7.0, h * 0.85))
        elif newlib.get('jeune_pin') and rnd.random() < 0.12:
            me_t, hh = newlib['jeune_pin'][0]; ht = float(rnd.uniform(3.0, 6.0))
        else:
            me_t, hh = newlib['pin'][int(rnd.integers(0, len(newlib['pin'])))]; ht = min(20.0, max(11.0, h * 1.25))
        s = ht / hh
    else:
        keys = decid if code == 1 else pines
        me_t, hh = lib[keys[int(rnd.integers(0, len(keys)))]]
        s = h / hh
    o = bpy.data.objects.new(f'Arbre_Reel_{n:05d}', me_t)
    o.matrix_world = (Matrix.Translation((x - OX, -(z - OZ), float(H(x, z)) - 0.15))
                      @ Matrix.Rotation(float(rnd.uniform(0, 6.28)), 4, 'Z') @ Matrix.Diagonal((s, s, s, 1)))
    col_new.objects.link(o)
print('[OK] arbres reels', len(spots))

n_pel = 0
for o in bpy.data.objects:
    if o.type != 'MESH':
        continue
    for sl in o.material_slots:
        if sl.material and sl.material.name.lower().startswith('glb_grass'):
            sl.link = 'OBJECT'; sl.material = coeur; n_pel += 1
print('[OK] pelouses colorees par la photo', n_pel)

# --- toits des rues : vraies tuiles (Poly Haven CC0) au lieu des anciennes textures plates
PH = r'C:\IA\3D\Textures\polyhaven_toits'
def tex_node(nt_, path, noncolor=False):
    t_ = nt_.nodes.new('ShaderNodeTexImage'); t_.image = bpy.data.images.load(path, check_existing=True)
    if noncolor:
        t_.image.colorspace_settings.name = 'Non-Color'
    return t_
mt = bpy.data.materials.new('Mat_Toit_Tuiles'); mt.use_nodes = True
nt = mt.node_tree; bs = nt.nodes['Principled BSDF']; N = nt.nodes.new; L = nt.links.new
uvn = N('ShaderNodeUVMap'); uvn.uv_map = 'UV_Toit'
A = {k: tex_node(nt, PH + r'\clay_roof_tiles\clay_roof_tiles_%s_2k.jpg' % k, k != 'diff') for k in ('diff', 'nor_gl', 'rough')}
B = {k: tex_node(nt, PH + r'\clay_roof_tiles_03\clay_roof_tiles_03_%s_2k.jpg' % k, k != 'diff') for k in ('diff', 'nor_gl', 'rough')}
for t_ in list(A.values()) + list(B.values()):
    L(uvn.outputs['UV'], t_.inputs['Vector'])
att = N('ShaderNodeAttribute'); att.attribute_type = 'GEOMETRY'; att.attribute_name = 'Seed_Toit'
sep = N('ShaderNodeSeparateXYZ'); L(att.outputs['Vector'], sep.inputs['Vector'])
gt = N('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = 0.75; L(sep.outputs['X'], gt.inputs[0])
def mixc(f, a, b):
    x = N('ShaderNodeMix'); x.data_type = 'RGBA'; L(f, x.inputs['Factor']); L(a, x.inputs[6]); L(b, x.inputs[7]); return x.outputs[2]
col = mixc(gt.outputs[0], A['diff'].outputs['Color'], B['diff'].outputs['Color'])
hs = N('ShaderNodeHueSaturation'); L(col, hs.inputs['Color'])
vr = N('ShaderNodeMapRange'); vr.inputs['To Min'].default_value = 0.8; vr.inputs['To Max'].default_value = 1.05; L(sep.outputs['Y'], vr.inputs['Value'])
gpo = N('ShaderNodeNewGeometry'); nz = N('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 0.35; nz.inputs['Detail'].default_value = 6.0
L(gpo.outputs['Position'], nz.inputs['Vector'])
nzr = N('ShaderNodeMapRange'); nzr.inputs['From Min'].default_value = 0.3; nzr.inputs['From Max'].default_value = 0.7
nzr.inputs['To Min'].default_value = 0.72; nzr.inputs['To Max'].default_value = 1.08; L(nz.outputs['Fac'], nzr.inputs['Value'])
vm = N('ShaderNodeMath'); vm.operation = 'MULTIPLY'; L(vr.outputs['Result'], vm.inputs[0]); L(nzr.outputs['Result'], vm.inputs[1])
L(vm.outputs[0], hs.inputs['Value'])
hr = N('ShaderNodeMapRange'); hr.inputs['To Min'].default_value = 0.485; hr.inputs['To Max'].default_value = 0.515; L(sep.outputs['Z'], hr.inputs['Value'])
L(hr.outputs['Result'], hs.inputs['Hue'])
L(hs.outputs['Color'], bs.inputs['Base Color'])
rg = mixc(gt.outputs[0], A['rough'].outputs['Color'], B['rough'].outputs['Color'])
L(rg, bs.inputs['Roughness'])
nm = N('ShaderNodeNormalMap'); nm.uv_map = 'UV_Toit'; nm.inputs['Strength'].default_value = 1.4
L(mixc(gt.outputs[0], A['nor_gl'].outputs['Color'], B['nor_gl'].outputs['Color']), nm.inputs['Color'])
L(nm.outputs['Normal'], bs.inputs['Normal'])

TILE = 2.6   # metres couverts par une repetition de texture
n_toit = 0
for o in bpy.data.collections['02_Rues_et_RondsPoints_HD'].objects:
    if o.type != 'MESH' or o.hide_render or not o.material_slots:
        continue
    if o.name.split('.')[0].endswith('_roof'):
        idx = list(range(len(o.material_slots)))     # anciens toits de rue_grands_lacs (objet = un toit)
    else:
        idx = [i for i, sl in enumerate(o.material_slots) if sl.material and sl.material.name.lower().startswith('glb_roof')]
    if not idx:
        continue
    me_ = o.data
    if 'UV_Toit' not in me_.uv_layers:
        me_.uv_layers.new(name='UV_Toit')
    uvl = me_.uv_layers['UV_Toit'].data
    M = o.matrix_world; R3 = M.to_3x3()
    sa = me_.attributes.get('Seed_Toit') or me_.attributes.new('Seed_Toit', 'FLOAT_VECTOR', 'FACE')
    # graine par toit : ilots connexes de faces
    bm_ = bmesh.new(); bm_.from_mesh(me_); bm_.faces.ensure_lookup_table()
    isl = [-1] * len(bm_.faces); k_ = 0
    for f in bm_.faces:
        if isl[f.index] >= 0 or f.material_index not in idx:
            continue
        stack = [f]; isl[f.index] = k_
        while stack:
            g = stack.pop()
            for e in g.edges:
                for h in e.link_faces:
                    if isl[h.index] < 0 and h.material_index in idx:
                        isl[h.index] = k_; stack.append(h)
        k_ += 1
    bm_.free()
    rr = np.random.default_rng(91)
    seeds = rr.random((max(k_, 1), 3))
    for pg in me_.polygons:
        if pg.material_index not in idx:
            continue
        sa.data[pg.index].vector = seeds[isl[pg.index]] if isl[pg.index] >= 0 else (0.5, 0.5, 0.5)
        n = (R3 @ pg.normal).normalized()
        if abs(n.z) > 0.97:
            hvec, dvec = Vector((1, 0, 0)), Vector((0, 1, 0))
        else:
            dvec = (Vector((0, 0, -1)) - n * (-n.z)).normalized()   # ligne de plus grande pente
            hvec = n.cross(dvec).normalized()
        for li in pg.loop_indices:
            w = M @ me_.vertices[me_.loops[li].vertex_index].co
            uvl[li].uv = (w.dot(hvec) / TILE, -w.dot(dvec) / TILE)
    for i in idx:
        o.material_slots[i].link = 'OBJECT'; o.material_slots[i].material = mt
    n_toit += 1
print('[OK] toits retextures (tuile canal / mecanique)', n_toit, 'maillages')

cd9 = bpy.data.cameras.new('Cam_09_Toits_Avenue'); cd9.lens = 32
c9 = bpy.data.objects.new('Cam_09_Toits_Avenue', cd9)
c9.location = Vector((4765.0 - OX, -(-15.0 - OZ), 24.0))
c9.rotation_euler = (Vector((4705.0 - OX, -(-75.0 - OZ), 3.0)) - c9.location).to_track_quat('-Z', 'Y').to_euler()
bpy.data.collections['05_Ciel_Eclairage_Cameras'].objects.link(c9)

for o in scene.objects:
    if o.type == 'CAMERA':
        o.location.z += h_at(o.location.x, o.location.y)
        o.data.clip_end = 30000.0

os.makedirs(OUT, exist_ok=True)
tmp = os.path.join(tempfile.gettempdir(), 'sanguinet_relief.blend')
bpy.ops.file.pack_all()
bpy.ops.wm.save_as_mainfile(filepath=tmp, compress=True, copy=True)
shutil.copyfile(tmp, DST)
print('[SAVED]', DST)
scene.render.resolution_x, scene.render.resolution_y = 1280, 720
if hasattr(scene.eevee, 'shadow_pool_size'):
    scene.eevee.shadow_pool_size = '1024'
scene.render.image_settings.file_format = 'JPEG'
for cam in ('Cam_09_Toits_Avenue', 'Cam_05_Avenue_Grands_Lacs', 'Cam_01_Vue_Generale_Bourg'):
    scene.camera = bpy.data.objects[cam]
    scene.render.filepath = os.path.join(OUT, cam + '.jpg')
    bpy.ops.render.render(write_still=True)
    print('[RENDER]', cam)
