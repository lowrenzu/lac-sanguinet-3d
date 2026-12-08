"""Assemble la scène maître Blender 5.3 du Cœur de Bourg HD de Sanguinet :
  C:\\IA\\3D\\LAC_Sanguinet_V2\\blender\\sanguinet_coeur_bourg_hd.blend

Regroupe en collections propres (zéro doublon, textures packées, ciel DaySkyHDRI071A,
soleil doré AgX, 7 caméras nommées) tous les modèles HD déjà produits :
  01_Monuments_et_Commerces_HD : Église Saint-Sauveur, Gisant, Mairie, Monument aux Morts,
      Abribus, Musée du Lac HD, Pharmacie, Crédit Agricole, Le Sherlock, Fontaine, Aire de jeux
  02_Rues_et_RondsPoints_HD    : Rue Café du Lac -> Église, Rond-point Mairie,
      Avenue des Grands Lacs, Rue Mairie -> Intermarché (v2 HD PBR)
  03_Intermarche_SUPER         : Intermarché SUPER authentique (vrai toit, station 24/24, parking, pins)
  04_Sol_et_Foret_Landes       : Sol landais multi-texture PBR + forêt de pins instanciée GPU
  05_Ciel_Eclairage_Cameras    : HDRI DaySkyHDRI071A, Soleil doré, 7 caméras prêtes à rendre
"""
import bpy, bmesh, math, os
import numpy as np
from mathutils import Vector, Matrix

V1_MOD = r'C:\IA\3D\LAC_Sanguinet\public\models'
V2_MOD = r'C:\IA\3D\LAC_Sanguinet_V2\public_v2\models'
INTERMARCHE_GLB = r'C:\IA\3D\IGN_Sanguinet\intermarche_sanguinet.glb'
TREES_GLB = r'C:\IA\3D\ASSETS\Voitures\gravel-rally-tree-pack-27-trees-3-seasons\source\gravel_rally_tree_pack.glb'
HDRI_SKY = r'C:\IA\3D\HDI\DaySkyHDRI071A_1K\DaySkyHDRI071A_1K_HDR.exr'
TEX_DIR = r'C:\IA\3D\LAC_Sanguinet\variantes\rue_mairie_intermarche_2026-12-03\textures'

SCRATCH_BLEND = os.environ.get(
    'OUT_BLEND_TMP',
    r'C:\Users\funky\.gemini\antigravity\brain\69a62d68-511c-42f8-a751-e3a272512220\scratch\sanguinet_coeur_bourg_hd.blend'
)

# Origine centrée au cœur de l'axe (Mairie / Grands Lacs) : X = Est, Y = Nord (-z), Z = Haut
OX, OZ = 4850.0, -280.0


def P(x, z, y=0.0):
    return Vector((x - OX, -(z - OZ), y))


def make_col(name, parent=None):
    col = bpy.data.collections.new(name)
    (parent or bpy.context.scene.collection).children.link(col)
    return col


def import_glb(col, path, wx, wz, yaw=0.0, y=0.0, tag='Asset',
               hide_prefixes=('socle',), scale=(1.0, 1.0, 1.0)):
    if not os.path.exists(path):
        print('[SKIP] Absent:', path)
        return []
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=path)
    new = [o for o in bpy.data.objects if o not in before]
    parent = bpy.data.objects.new(tag, None)
    parent.location = P(wx, wz, y)
    parent.rotation_euler = (0.0, 0.0, yaw)
    parent.scale = scale
    col.objects.link(parent)
    for o in new:
        for c in list(o.users_collection):
            c.objects.unlink(o)
        col.objects.link(o)
        if o.parent is None:
            o.parent = parent
        low = o.name.lower()
        if any(low.startswith(h) or h in low for h in hide_prefixes):
            o.hide_render = True
            o.hide_viewport = True
    print(f'[OK] {tag:28s} ({len(new):3d} objs) @ ({wx:.1f}, {wz:.1f}, y={y:.2f}, yaw={yaw:.2f})')
    return new


def clip_faces_in_world_box(objs, wx0, wx1, wz0, wz1, y_min=0.15):
    """Retire proprement les faces d'un bâtiment générique remplacé par un monument HD (ex: Musée du Lac)."""
    bpy.context.view_layer.update()
    removed_total = 0
    for o in objs:
        if o.type != 'MESH' or o.hide_render:
            continue
        M = o.matrix_world
        bm = bmesh.new()
        bm.from_mesh(o.data)
        dels = []
        for f in bm.faces:
            w = M @ f.calc_center_median()
            gx = OX + w.x
            gz = OZ - w.y
            if wx0 <= gx <= wx1 and wz0 <= gz <= wz1 and w.z >= y_min:
                dels.append(f)
        if dels:
            removed_total += len(dels)
            bmesh.ops.delete(bm, geom=dels, context='FACES')
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
            bm.to_mesh(o.data)
            o.data.update()
        bm.free()
    if removed_total:
        print(f'     -> {removed_total} faces génériques retirées sous le monument HD')


def clip_intermarche(objs):
    """Garde 100% du vrai Intermarché (toit lanterneaux, parking, marquages, station 24/24, pins maritimes)
    sans empiéter sur le rond-point."""
    for o in objs:
        if o.type != 'MESH':
            continue
        name = o.name
        if name.startswith(('Sol', 'Murs')):
            o.hide_render = True
            o.hide_viewport = True
            continue
        if name.startswith(('Bardage', 'Enduit', 'Vitres', 'Piliers', 'Beton', 'Divers', 'Toile', 'Metal')):
            continue
        bm = bmesh.new()
        bm.from_mesh(o.data)
        M = o.matrix_local
        dels = []
        for f in bm.faces:
            c = M @ f.calc_center_median()
            x, y = c.x, c.y
            if name.startswith('Toits'):
                keep = (-36.0 <= x <= 36.0 and -32.0 <= y <= 32.0)
            elif name.startswith(('Enrobe', 'Marquages')):
                keep = (-52.0 <= x <= 62.0 and -58.0 <= y <= 36.0)
            elif name.startswith(('Feuillage', 'Troncs')):
                keep = (y > -56.0 and x < 72.0)
            else:
                keep = True
            if not keep:
                dels.append(f)
        if dels:
            bmesh.ops.delete(bm, geom=dels, context='FACES')
            bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context='VERTS')
            bm.to_mesh(o.data)
            o.data.update()
        bm.free()
        if name.startswith('Enrobe'):
            o.location.z += 0.04
        elif name.startswith('Marquages'):
            o.location.z += 0.06


def build_ground_and_forest(col_env):
    # 1. Grand sol landais 2400 m multi-texture PBR (Grass005 + Ground037 + bruit macro anti-répétition)
    bm = bmesh.new()
    s = 1200.0
    vs = [bm.verts.new((-s, -s, -0.05)), bm.verts.new((s, -s, -0.05)),
          bm.verts.new((s, s, -0.05)), bm.verts.new((-s, s, -0.05))]
    f = bm.faces.new(vs)
    uvl = bm.loops.layers.uv.new('UVMap')
    rep = 2400.0 / 6.0
    for l, uv in zip(f.loops, ((0, 0), (rep, 0), (rep, rep), (0, rep))):
        l[uvl].uv = uv
    me = bpy.data.meshes.new('Sol_Landes_Infini')
    bm.to_mesh(me)
    bm.free()

    m = bpy.data.materials.new('Mat_Sol_Landes_PBR')
    m.use_nodes = True
    nt = m.node_tree
    nt.nodes.clear()
    out = nt.nodes.new('ShaderNodeOutputMaterial')
    bs = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bs.inputs['Roughness'].default_value = 0.92
    tc = nt.nodes.new('ShaderNodeTexCoord')

    t1 = nt.nodes.new('ShaderNodeTexImage')
    t1.image = bpy.data.images.load(TEX_DIR + r'\grass_col.jpg', check_existing=True)
    t2 = nt.nodes.new('ShaderNodeTexImage')
    t2.image = bpy.data.images.load(TEX_DIR + r'\ground_col.jpg', check_existing=True)
    mp2 = nt.nodes.new('ShaderNodeMapping')
    mp2.inputs['Scale'].default_value = (0.37, 0.37, 1.0)
    nt.links.new(tc.outputs['UV'], t1.inputs['Vector'])
    nt.links.new(tc.outputs['UV'], mp2.inputs['Vector'])
    nt.links.new(mp2.outputs['Vector'], t2.inputs['Vector'])

    noise = nt.nodes.new('ShaderNodeTexNoise')
    noise.inputs['Scale'].default_value = 0.015
    noise.inputs['Detail'].default_value = 5.0
    noise.inputs['Roughness'].default_value = 0.6
    nt.links.new(tc.outputs['Object'], noise.inputs['Vector'])
    ramp = nt.nodes.new('ShaderNodeValToRGB')
    ramp.color_ramp.elements[0].position = 0.35
    ramp.color_ramp.elements[0].color = (0.12, 0.12, 0.12, 1.0)
    ramp.color_ramp.elements[1].position = 0.72
    ramp.color_ramp.elements[1].color = (0.68, 0.68, 0.68, 1.0)
    nt.links.new(noise.outputs['Fac'], ramp.inputs['Fac'])

    mix = nt.nodes.new('ShaderNodeMix')
    mix.data_type = 'RGBA'
    nt.links.new(ramp.outputs['Color'], mix.inputs['Factor'])
    nt.links.new(t1.outputs['Color'], mix.inputs[6])
    nt.links.new(t2.outputs['Color'], mix.inputs[7])
    nt.links.new(mix.outputs[2], bs.inputs['Base Color'])

    tn = nt.nodes.new('ShaderNodeTexImage')
    tn.image = bpy.data.images.load(TEX_DIR + r'\grass_nrm.jpg', check_existing=True)
    tn.image.colorspace_settings.name = 'Non-Color'
    nm = nt.nodes.new('ShaderNodeNormalMap')
    nm.inputs['Strength'].default_value = 0.55
    nt.links.new(tc.outputs['UV'], tn.inputs['Vector'])
    nt.links.new(tn.outputs['Color'], nm.inputs['Color'])
    nt.links.new(nm.outputs['Normal'], bs.inputs['Normal'])
    nt.links.new(bs.outputs['BSDF'], out.inputs['Surface'])

    me.materials.append(m)
    ob = bpy.data.objects.new('Sol_Landes_Infini', me)
    col_env.objects.link(ob)

    # 2. Forêt des Landes périphérique en instances liées (sous-collection dédiée)
    col_for = make_col('Foret_Landes_Instances', col_env)
    if not os.path.exists(TREES_GLB):
        return
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=TREES_GLB)
    new = [o for o in bpy.data.objects if o not in before]
    lib = {}
    for want in ('Pine (summer)', 'Tall black pine (summer)', 'Hornbeam (summer)', 'Plane (summer)'):
        src = [o for o in new if o.name.startswith(want) and o.type == 'MESH']
        if src:
            me_t = src[0].data.copy()
            me_t.name = 'Foret_' + want.split(' (')[0].replace(' ', '_')
            co = np.array([v.co[:] for v in me_t.vertices])
            me_t.transform(Matrix.Translation(Vector((-(co[:, 0].min() + co[:, 0].max()) / 2,
                                                      -(co[:, 1].min() + co[:, 1].max()) / 2,
                                                      -co[:, 2].min()))))
            lib[want] = me_t
    for o in new:
        bpy.data.objects.remove(o)

    rnd = np.random.default_rng(404)
    pines = [k for k in lib if 'pine' in k.lower()] or list(lib.keys())
    decid = [k for k in lib if 'pine' not in k.lower()] or list(lib.keys())
    zones = [
        (4380, 4840, -540, -165, 420),
        (4880, 5340, -720, -505, 190),
        (4820, 5320, -240,  140, 170),
        (4320, 4530, -320,  160, 210),
        (4500, 4920,   80,  240, 110),
    ]
    cnt = 0
    for x0, x1, z0, z1, n in zones:
        for _ in range(n):
            tx = float(rnd.uniform(x0, x1))
            tz = float(rnd.uniform(z0, z1))
            z_ax = -0.82 * (tx - 4580.0) - 35.0
            if abs(tz - z_ax) < 108.0 and 4520 <= tx <= 5190:
                continue
            if 4495 <= tx <= 4645 and -165 <= tz <= 30:
                continue
            if math.hypot(tx - 4925.0, tz + 278.0) < 130.0:
                continue
            if math.hypot(tx - 5129.5, tz + 486.7) < 88.0:
                continue
            if math.hypot(tx - 4973.3, tz + 212.8) < 35.0:
                continue
            k = (pines[int(rnd.integers(0, len(pines)))] if rnd.random() < 0.72
                 else decid[int(rnd.integers(0, len(decid)))])
            sc = float(rnd.uniform(1.05, 1.65))
            o_t = bpy.data.objects.new(f'Arbre_Landes_{cnt:03d}', lib[k])
            o_t.matrix_world = (Matrix.Translation(P(tx, tz, -0.04))
                                @ Matrix.Rotation(float(rnd.uniform(0, 6.28)), 4, 'Z')
                                @ Matrix.Diagonal((sc, sc, sc, 1.0)))
            col_for.objects.link(o_t)
            cnt += 1
    print(f'[OK] Forêt des Landes : {cnt} arbres instanciés')


def fix_materials():
    for m in bpy.data.materials:
        if not m.use_nodes:
            continue
        low = m.name.lower()
        bs = next((n for n in m.node_tree.nodes if n.type == 'BSDF_PRINCIPLED'), None)
        if not bs:
            continue
        if any(k in low for k in ('leaves', 'needles', 'feuill')):
            m.use_backface_culling = False
        if 'glass' in low or 'vitr' in low:
            bs.inputs['Roughness'].default_value = 0.07
            if 'Coat Weight' in bs.inputs:
                bs.inputs['Coat Weight'].default_value = 0.35


def setup_world_lights_cameras(col_cam):
    sc = bpy.context.scene
    sc.render.engine = 'BLENDER_EEVEE'
    sc.view_settings.view_transform = 'AgX'
    sc.view_settings.look = 'AgX - Punchy'
    sc.view_settings.exposure = 0.08
    sc.view_settings.gamma = 1.0
    sc.render.resolution_x = 1920
    sc.render.resolution_y = 1080
    if hasattr(sc.eevee, 'taa_render_samples'):
        sc.eevee.taa_render_samples = 48
    if hasattr(sc.eevee, 'use_raytracing'):
        sc.eevee.use_raytracing = True
    if hasattr(sc.eevee, 'use_shadows'):
        sc.eevee.use_shadows = True

    w = bpy.data.worlds.new('World_Sanguinet_HD')
    sc.world = w
    w.use_nodes = True
    nt = w.node_tree
    nt.nodes.clear()
    out_w = nt.nodes.new('ShaderNodeOutputWorld')
    tc = nt.nodes.new('ShaderNodeTexCoord')
    mp = nt.nodes.new('ShaderNodeMapping')
    mp.inputs['Rotation'].default_value = (0.0, 0.0, math.radians(175))
    env = nt.nodes.new('ShaderNodeTexEnvironment')
    env.image = bpy.data.images.load(HDRI_SKY, check_existing=True)
    hsv = nt.nodes.new('ShaderNodeHueSaturation')
    hsv.inputs['Saturation'].default_value = 1.25
    hsv.inputs['Value'].default_value = 1.08
    bg_cam = nt.nodes.new('ShaderNodeBackground')
    bg_cam.inputs['Strength'].default_value = 1.35
    bg_gi = nt.nodes.new('ShaderNodeBackground')
    bg_gi.inputs['Strength'].default_value = 1.06
    lp = nt.nodes.new('ShaderNodeLightPath')
    mx = nt.nodes.new('ShaderNodeMixShader')
    nt.links.new(tc.outputs['Generated'], mp.inputs['Vector'])
    nt.links.new(mp.outputs['Vector'], env.inputs['Vector'])
    nt.links.new(env.outputs['Color'], hsv.inputs['Color'])
    nt.links.new(hsv.outputs['Color'], bg_cam.inputs['Color'])
    nt.links.new(env.outputs['Color'], bg_gi.inputs['Color'])
    nt.links.new(lp.outputs['Is Camera Ray'], mx.inputs['Fac'])
    nt.links.new(bg_gi.outputs['Background'], mx.inputs[1])
    nt.links.new(bg_cam.outputs['Background'], mx.inputs[2])
    nt.links.new(mx.outputs['Shader'], out_w.inputs['Surface'])

    sun_d = bpy.data.lights.new('Sun_Sanguinet', 'SUN')
    sun_d.energy = 4.2
    sun_d.color = (1.0, 0.94, 0.84)
    sun_d.angle = math.radians(1.5)
    sun = bpy.data.objects.new('Sun_Sanguinet', sun_d)
    sun.rotation_euler = (math.radians(52), 0.0, math.radians(220))
    col_cam.objects.link(sun)

    # 7 caméras nommées prêtes à rendre dans Blender
    cams = [
        ('Cam_01_Vue_Generale_Bourg',   (5080.0,  -45.0, 145.0), (4845.0, -255.0,  0.0), 28.0),
        ('Cam_02_Eglise_Saint_Sauveur', (5192.0, -535.0,  34.0), (5125.0, -482.0,  9.0), 28.0),
        ('Cam_03_RondPoint_Mairie',     (4985.0, -242.0,  26.0), (4918.0, -315.0,  5.5), 28.0),
        ('Cam_04_Musee_du_Lac',         (4952.0, -184.0,   9.5), (4973.3, -212.8,  4.2), 32.0),
        ('Cam_05_Avenue_Grands_Lacs',   (4845.0, -172.0,  17.5), (4735.0,  -62.0,  4.5), 28.0),
        ('Cam_06_Le_Sherlock',          (4828.0, -148.0,   7.5), (4807.4, -122.8,  3.5), 32.0),
        ('Cam_07_Intermarche_SUPER',    (4632.0,   18.0,  38.0), (4570.0,  -95.0,  5.0), 28.0),
    ]
    for i, (cname, pos, tgt, lens) in enumerate(cams):
        cd = bpy.data.cameras.new(cname)
        cd.lens_unit = 'MILLIMETERS'
        cd.lens = lens
        cd.clip_start = 0.3
        cd.clip_end = 3000.0
        co = bpy.data.objects.new(cname, cd)
        co.location = P(*pos)
        co.rotation_euler = (P(*tgt) - co.location).to_track_quat('-Z', 'Y').to_euler()
        col_cam.objects.link(co)
        if i == 0:
            sc.camera = co


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    col_mon = make_col('01_Monuments_et_Commerces_HD')
    col_rue = make_col('02_Rues_et_RondsPoints_HD')
    col_im  = make_col('03_Intermarche_SUPER')
    col_env = make_col('04_Sol_et_Foret_Landes')
    col_cam = make_col('05_Ciel_Eclairage_Cameras')

    # 1. Monuments & Commerces HD
    import_glb(col_mon, V2_MOD + r'\eglise_saint_sauveur.glb',                 5129.5,  -486.7,  yaw=0.467,   y=0.00, tag='Eglise_Saint_Sauveur')
    import_glb(col_mon, V1_MOD + r'\sanguinet\gisant_poilu_eglise.glb',        5114.0,  -474.0,  yaw=0.35,    y=0.02, tag='Gisant_Poilu_Eglise')
    import_glb(col_mon, V1_MOD + r'\mairie_sanguinet.glb',                     4905.4,  -328.2,  yaw=0.0,     y=0.02, tag='Mairie_Sanguinet')
    import_glb(col_mon, V1_MOD + r'\sanguinet\monument_aux_morts.glb',         4943.5,  -269.5,  yaw=-1.22,   y=0.02, tag='Monument_aux_Morts')
    import_glb(col_mon, V1_MOD + r'\abribus_mairie_sanguinet.glb',             4843.5,  -379.0,  yaw=0.855,    y=0.02, tag='Abribus_Mairie')
    import_glb(col_mon, V1_MOD + r'\musee_du_lac_sanguinet.glb',               4973.3,  -212.8,  yaw=0.5493,  y=0.02, tag='Musee_du_Lac_HD')
    import_glb(col_mon, V1_MOD + r'\pharmacie_sanguinet.glb',                  4944.0,  -344.3,  yaw=-1.039,  y=0.02, tag='Pharmacie_Sanguinet')
    import_glb(col_mon, V1_MOD + r'\credit_agricole_sanguinet.glb',            4935.92, -356.95, yaw=-1.039,  y=0.02, tag='Credit_Agricole', scale=(0.92, 1.0, 1.0))
    import_glb(col_mon, V1_MOD + r'\le_sherlock.glb',                          4807.40, -122.76, yaw=-2.3043, y=0.02, tag='Le_Sherlock')
    import_glb(col_mon, V1_MOD + r'\sanguinet\fontaine_saint_basile.glb',      4912.0,  -280.0,  yaw=0.45,    y=0.08, tag='Fontaine_Saint_Basile')
    import_glb(col_mon, V1_MOD + r'\sanguinet\aire_jeux_balancoire.glb',       4935.0,  -264.0,  yaw=-0.65,   y=0.08, tag='Aire_Jeux_Balancoire')
    import_glb(col_mon, V1_MOD + r'\sanguinet\aire_jeux_toboggan.glb',         4942.0,  -258.0,  yaw=-0.85,   y=0.08, tag='Aire_Jeux_Toboggan')

    # 2. Rues & Ronds-points HD (GLB V2 optimisés avec passages piétons corrigés, sans doublons Sherlock / Musée)
    import_glb(col_rue, V2_MOD + r'\rue_cafe_eglise.glb',                      4960.0,  -301.0,  yaw=0.0,     y=0.02, tag='Rue_Cafe_Eglise')
    rpm_objs = import_glb(col_rue, V2_MOD + r'\rond_point_mairie.glb',         4925.0,  -278.0,  yaw=0.0,     y=0.01, tag='RondPoint_Mairie')
    # Retire le volume générique [49733,-2128] de rond_point_mairie pour laisser la place nette au vrai Musée du Lac HD !
    clip_faces_in_world_box(rpm_objs, 4961.0, 4986.0, -225.0, -200.0, y_min=0.15)

    # Rue des Grands Lacs (masque b3903 et mtb remplacés par Le Sherlock HD !)
    import_glb(col_rue, V1_MOD + r'\rue_grands_lacs.glb',                      4800.0,  -135.0,  yaw=0.0,     y=0.03, tag='Rue_Grands_Lacs',
               hide_prefixes=('socle', 'b3903', 'mtb'))
    import_glb(col_rue, V2_MOD + r'\rue_mairie_intermarche.glb',               4740.0,  -100.0,  yaw=0.0,     y=0.00, tag='Rue_Mairie_Intermarche')

    # 3. Intermarché SUPER authentique (vrai toit, station-service 24/24, parking, pins)
    im_objs = import_glb(col_im, INTERMARCHE_GLB,                              4559.8,  -103.6,  yaw=0.0,     y=0.32, tag='Intermarche_SUPER')
    clip_intermarche(im_objs)

    # 4. Sol landais & forêt de pins instanciée GPU
    build_ground_and_forest(col_env)
    fix_materials()

    # 5. Ciel HDRI, soleil doré & 7 caméras
    setup_world_lights_cameras(col_cam)

    # Packe TOUTES les images & l'HDRI dans le .blend pour une ouverture 100% autonome !
    bpy.ops.file.pack_all()
    os.makedirs(os.path.dirname(SCRATCH_BLEND), exist_ok=True)
    bpy.ops.wm.save_as_mainfile(filepath=SCRATCH_BLEND, compress=True)
    print(f'[SAVED] {SCRATCH_BLEND} ({os.path.getsize(SCRATCH_BLEND)/1024/1024:.2f} Mo)')


if __name__ == '__main__':
    main()
