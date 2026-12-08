import bpy
R = r'C:\IA\3D\ASSETS\decors\3D_Retro_World 0.01\3D_Retro_World 0.01\GLTF\Vegetation\Trees'
bpy.ops.wm.read_factory_settings(use_empty=True)
for p in (R + r'\Oak_A.glb', R + r'\Scoth Pine\Scoth_Pine_A.glb'):
    bpy.ops.import_scene.gltf(filepath=p)
for m in bpy.data.materials:
    if not m.use_nodes: continue
    print('MAT', m.name, 'blend', getattr(m, 'surface_render_method', ''))
    for n in m.node_tree.nodes:
        extra = ''
        if n.type == 'BSDF_PRINCIPLED':
            extra = 'base=%s alpha=%.2f rough=%.2f metal=%.2f' % (tuple(round(c, 2) for c in n.inputs['Base Color'].default_value), n.inputs['Alpha'].default_value, n.inputs['Roughness'].default_value, n.inputs['Metallic'].default_value)
        if n.type == 'TEX_IMAGE' and n.image:
            extra = n.image.name + ' ' + n.image.colorspace_settings.name
        print('   ', n.type, n.name, extra)
    for l in m.node_tree.links:
        print('     link', l.from_node.name, l.from_socket.name, '->', l.to_node.name, l.to_socket.name)
for me in bpy.data.meshes:
    print('MESH', me.name, 'attrs', [a.name for a in me.color_attributes], 'uv', [u.name for u in me.uv_layers])
