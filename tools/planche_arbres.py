"""Planche comparative des arbres disponibles (rendu EEVEE, meme lumiere)."""
import bpy, os, math
from mathutils import Vector
bpy.ops.wm.read_factory_settings(use_empty=True)
R = r'C:\IA\3D\ASSETS\decors\3D_Retro_World 0.01\3D_Retro_World 0.01\GLTF\Vegetation'
L = [R + r'\Trees\Oak_A.glb', R + r'\Trees\Oak_B.glb', R + r'\Trees\Birch_A.glb',
     R + r'\Trees\Scoth Pine\Scoth_Pine_A.glb', R + r'\Trees\Scoth Pine\Scoth_Pine_B.glb', R + r'\Trees\Scoth Pine\Scoth_Pine_D.glb',
     R + r'\Trees\Douglas Fir\Douglas_Fir_A.glb', R + r'\Vegetation\Bush_A\Bush_A.glb', R + r'\Vegetation\Grass_A\Grass_A.glb',
     r'C:\IA\3D\ASSETS\Voitures\gravel-rally-tree-pack-27-trees-3-seasons\source\gravel_rally_tree_pack.glb']
x = 0.0
for p in L:
    before = set(bpy.data.objects)
    bpy.ops.import_scene.gltf(filepath=p)
    new = [o for o in bpy.data.objects if o not in before]
    if p.endswith('tree_pack.glb'):
        keep = [o for o in new if o.type == 'MESH' and o.name.startswith(('Pine (summer)', 'Plane (summer)'))][:2]
        for o in new:
            if o not in keep and o.type == 'MESH': bpy.data.objects.remove(o)
        new = keep
    meshes = [o for o in new if o.type == 'MESH']
    bpy.context.view_layer.update()
    tris = sum(sum(len(pg.vertices) - 2 for pg in o.data.polygons) for o in meshes)
    pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    lo = Vector((min(q.x for q in pts), min(q.y for q in pts), min(q.z for q in pts)))
    hi = Vector((max(q.x for q in pts), max(q.y for q in pts), max(q.z for q in pts)))
    tops = [o for o in new if o.parent is None]
    off = Vector((x - (lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z))
    for o in tops: o.location = Vector((0, 0, 0))
    bpy.context.view_layer.update()
    pts = [o.matrix_world @ Vector(c) for o in meshes for c in o.bound_box]
    lo = Vector((min(q.x for q in pts), min(q.y for q in pts), min(q.z for q in pts)))
    hi = Vector((max(q.x for q in pts), max(q.y for q in pts), max(q.z for q in pts)))
    off = Vector((x - (lo.x + hi.x) / 2, -(lo.y + hi.y) / 2, -lo.z))
    for o in tops: o.location += off
    print('ARBRE', os.path.basename(p), 'triangles', tris, 'hauteur %.1f m' % (hi.z - lo.z), 'materiaux', len({s.material for o in meshes for s in o.material_slots}))
    for o in meshes:
        for sl in o.material_slots:
            m = sl.material
            if m and m.use_nodes:
                for n in m.node_tree.nodes:
                    if n.type == 'TEX_IMAGE':
                        im = n.image
                        print('   tex', m.name, im.name if im else None, 'manquante' if (im is None or (im.size[0] == 0)) else im.size[:], im.colorspace_settings.name if im else '')
    x += 16.0
sc = bpy.context.scene
sc.render.engine = 'BLENDER_EEVEE'; sc.view_settings.view_transform = 'AgX'
sun = bpy.data.objects.new('sun', bpy.data.lights.new('sun', 'SUN')); sun.data.energy = 4; sun.rotation_euler = (math.radians(50), 0, math.radians(30)); sc.collection.objects.link(sun)
w = bpy.data.worlds.new('w'); sc.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (0.6, 0.7, 0.85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = 1.2
bpy.ops.mesh.primitive_plane_add(size=400, location=(x / 2, 0, 0))
cam = bpy.data.objects.new('cam', bpy.data.cameras.new('cam')); sc.collection.objects.link(cam)
cam.data.lens = 50; cam.location = (x / 2, -x * 1.3, 12); cam.rotation_euler = (Vector((x / 2, 0, 7)) - cam.location).to_track_quat('-Z', 'Y').to_euler()
sc.camera = cam; sc.render.resolution_x, sc.render.resolution_y = 2000, 700
sc.render.filepath = r'C:\IA\3D\LAC_Sanguinet_V2\rendus\relief_2026-12-04\ref\planche_arbres.jpg'; sc.render.image_settings.file_format = 'JPEG'
bpy.ops.render.render(write_still=True); print('[RENDER] planche')
