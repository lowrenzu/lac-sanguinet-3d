import bpy
bpy.ops.wm.open_mainfile(filepath=r'C:\IA\3D\LAC_Sanguinet_V2\blender\sanguinet_coeur_bourg_hd_relief.blend')
OX, OZ = 4850.0, -280.0
dg = bpy.context.evaluated_depsgraph_get(); sc = bpy.context.scene
def who(cam, px, py):
    c = bpy.data.objects[cam]; fr = [c.matrix_world @ v for v in c.data.view_frame(scene=sc)]
    u, v = px / 1280, py / 720
    p = fr[3].lerp(fr[0], u).lerp(fr[2].lerp(fr[1], u), v)
    o = c.matrix_world.translation; d = (p - o).normalized()
    hit, loc, nor, fi, ob, M = sc.ray_cast(dg, o, d)
    if not hit: print('rien'); return
    ev = ob.evaluated_get(dg).data; mi = ev.polygons[fi].material_index
    sl = ob.material_slots[mi]
    top = ob
    while top.parent: top = top.parent
    print('HIT', (px, py), top.name, '/', ob.name, 'slot', mi, 'mat', sl.material.name if sl.material else None, 'link', sl.link, 'uv', [u.name for u in ob.data.uv_layers])
for p in ((700, 230), (300, 330), (1050, 360), (650, 380), (150, 600), (1100, 600)):
    who('Cam_09_Toits_Avenue', *p)
print('ROOFMATS', sorted({sl.material.name for o in bpy.data.objects if o.type == 'MESH' for sl in o.material_slots if sl.material and ('roof' in sl.material.name.lower() or 'toit' in sl.material.name.lower() or 'tuile' in sl.material.name.lower())}))
