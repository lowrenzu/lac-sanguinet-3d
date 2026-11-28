"""
AnyMachine-style standalone Blender 5.3 hard-surface build script:
"Sanguinet Cabrio 40" — Cabriolet côtier landais HD (longueur 4.18 m, +Y avant en Blender -> +Z en glTF).
Construit pièce par pièce (châssis, carrosserie chanfreinée, ailes, capot, intérieur cockpit,
sièges baquets cuir, volant, pare-brise, arceau + planche de surf landaise, 4 roues alliage 5 branches
avec disques & étriers rouges, phares LED, feux arrière, plaque 40 SANGUINET, double échappement),
exporte en GLB compressé Draco dans public/models/car_sanguinet_cabrio.glb et génère un rendu 3/4 de contrôle.
"""
import os
import math
import bpy
import bmesh
from mathutils import Vector, Euler

OUT_GLB = r'c:\IA\3D\LAC_Sanguinet\public\models\car_sanguinet_cabrio.glb'
OUT_PNG = r'C:\Users\funky\.gemini\antigravity\brain\ce937fbd-12cb-4ea0-8884-b253bda685b9\scratch\cabrio_3q.png'
os.makedirs(os.path.dirname(OUT_GLB), exist_ok=True)
os.makedirs(os.path.dirname(OUT_PNG), exist_ok=True)


def clear_scene():
    bpy.ops.wm.read_factory_settings(use_empty=True)


def make_mat(name, base_color, metallic=0.0, roughness=0.45, clearcoat=0.0,
             transmission=0.0, alpha=1.0, emission=None, emission_strength=0.0):
    m = bpy.data.materials.new(name=name)
    m.use_nodes = True
    bsdf = m.node_tree.nodes.get('Principled BSDF')
    bsdf.inputs['Base Color'].default_value = (*base_color, 1.0)
    bsdf.inputs['Metallic'].default_value = metallic
    bsdf.inputs['Roughness'].default_value = roughness
    if 'Coat Weight' in bsdf.inputs:
        bsdf.inputs['Coat Weight'].default_value = clearcoat
    if 'Transmission Weight' in bsdf.inputs and transmission > 0:
        bsdf.inputs['Transmission Weight'].default_value = transmission
    if 'Alpha' in bsdf.inputs and alpha < 1.0:
        bsdf.inputs['Alpha'].default_value = alpha
        m.blend_method = 'BLEND' if hasattr(m, 'blend_method') else None
    if emission is not None and 'Emission Color' in bsdf.inputs:
        bsdf.inputs['Emission Color'].default_value = (*emission, 1.0)
        bsdf.inputs['Emission Strength'].default_value = emission_strength
    return m


def add_beveled_box(name, size, loc, rot=(0, 0, 0), mat=None, bevel=0.03, segs=2, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    for v in bm.verts:
        v.co.x *= size[0]
        v.co.y *= size[1]
        v.co.z *= size[2]
    if bevel > 0:
        bmesh.ops.bevel(bm, geom=list(bm.edges), offset=min(bevel, min(size) * 0.38),
                        segments=segs, affect='EDGES', clamp_overlap=True)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def add_cylinder(name, radius, depth, loc, rot=(0, 0, 0), segs=24, mat=None, bevel=0.0, parent=None):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, cap_tris=False, segments=segs,
                          radius1=radius, radius2=radius, depth=depth)
    if bevel > 0:
        cap_edges = [e for e in bm.edges if len(e.link_faces) == 2 and abs(e.verts[0].co.z - e.verts[1].co.z) < 1e-4]
        bmesh.ops.bevel(bm, geom=cap_edges, offset=bevel, segments=2, affect='EDGES', clamp_overlap=True)
    mesh = bpy.data.meshes.new(name)
    bm.to_mesh(mesh)
    bm.free()
    for p in mesh.polygons:
        p.use_smooth = True
    obj = bpy.data.objects.new(name, mesh)
    obj.location = loc
    obj.rotation_euler = rot
    if mat:
        obj.data.materials.append(mat)
    bpy.context.scene.collection.objects.link(obj)
    if parent:
        obj.parent = parent
    return obj


def build_wheel(name, x, y, z, mats, parent):
    """Roue détaillée : pneu sculpté, jante alliage 5 branches, moyeu, disque de frein & étrier rouge."""
    wg = bpy.data.objects.new(name, None)
    wg.location = (x, y, z)
    bpy.context.scene.collection.objects.link(wg)
    wg.parent = parent
    side = 1.0 if x > 0 else -1.0

    # Pneu principal (axe X)
    add_cylinder(f'{name}_Tire', 0.355, 0.24, (0, 0, 0), (0, math.pi * 0.5, 0),
                 segs=28, mat=mats['tire'], bevel=0.045, parent=wg)
    # Jante externe + rebord alliage
    add_cylinder(f'{name}_Rim', 0.235, 0.252, (side * 0.006, 0, 0), (0, math.pi * 0.5, 0),
                 segs=24, mat=mats['alloy'], bevel=0.012, parent=wg)
    # Fond sombre de jante
    add_cylinder(f'{name}_RimInner', 0.205, 0.256, (side * 0.008, 0, 0), (0, math.pi * 0.5, 0),
                 segs=20, mat=mats['dark_metal'], parent=wg)
    # 5 branches alliage en étoile
    for k in range(5):
        a = k * (2 * math.pi / 5.0)
        sy = math.cos(a) * 0.115
        sz = math.sin(a) * 0.115
        add_beveled_box(f'{name}_Spoke{k}', (0.028, 0.045, 0.19),
                        (side * 0.122, sy, sz), (a + math.pi * 0.5, 0, 0),
                        mat=mats['alloy'], bevel=0.006, segs=1, parent=wg)
    # Moyeu central + disque de frein + étrier rouge
    add_cylinder(f'{name}_Hub', 0.055, 0.04, (side * 0.128, 0, 0), (0, math.pi * 0.5, 0),
                 segs=16, mat=mats['chrome'], bevel=0.008, parent=wg)
    add_cylinder(f'{name}_Disc', 0.175, 0.025, (-side * 0.03, 0, 0), (0, math.pi * 0.5, 0),
                 segs=20, mat=mats['chrome'], parent=wg)
    add_beveled_box(f'{name}_Caliper', (0.055, 0.09, 0.12), (-side * 0.03, -0.12, 0.06),
                    mat=mats['caliper'], bevel=0.01, segs=1, parent=wg)
    return wg


def build_car():
    clear_scene()

    # Palette PBR (Blender Y+ = avant -> glTF Z+ après export Y-up)
    mats = {
        'body':       make_mat('CarPaint_Body', (0.14, 0.52, 0.64), metallic=0.62, roughness=0.22, clearcoat=0.95),
        'trim':       make_mat('Trim_Anthracite', (0.09, 0.10, 0.11), metallic=0.18, roughness=0.52),
        'chrome':     make_mat('Chrome_Polished', (0.88, 0.90, 0.92), metallic=0.96, roughness=0.12),
        'alloy':      make_mat('Alloy_Wheel', (0.76, 0.78, 0.80), metallic=0.88, roughness=0.22),
        'dark_metal': make_mat('Dark_Metal', (0.05, 0.05, 0.06), metallic=0.75, roughness=0.45),
        'tire':       make_mat('Rubber_Tire', (0.035, 0.038, 0.042), metallic=0.0, roughness=0.86),
        'caliper':    make_mat('Brake_Caliper', (0.76, 0.08, 0.08), metallic=0.35, roughness=0.32),
        'leather':    make_mat('Interior_Leather', (0.58, 0.34, 0.18), metallic=0.0, roughness=0.62),
        'dash':       make_mat('Interior_Dash', (0.12, 0.13, 0.14), metallic=0.08, roughness=0.58),
        'glass':      make_mat('Glass_Windshield', (0.14, 0.24, 0.30), metallic=0.1, roughness=0.06, transmission=0.65, alpha=0.42),
        'headlight':  make_mat('Headlight_LED', (1.0, 0.96, 0.86), metallic=0.1, roughness=0.08, emission=(1.0, 0.95, 0.82), emission_strength=3.2),
        'taillight':  make_mat('Taillight_LED', (0.85, 0.06, 0.05), metallic=0.1, roughness=0.12, emission=(0.95, 0.08, 0.05), emission_strength=2.4),
        'surf_deck':  make_mat('Surfboard_Cream', (0.94, 0.88, 0.72), metallic=0.0, roughness=0.24, clearcoat=0.85),
        'surf_stripe':make_mat('Surfboard_Teal', (0.08, 0.45, 0.56), metallic=0.0, roughness=0.26, clearcoat=0.85),
        'plate':      make_mat('License_Plate', (0.92, 0.93, 0.95), metallic=0.1, roughness=0.35),
    }

    root = bpy.data.objects.new('Sanguinet_Cabrio_40', None)
    bpy.context.scene.collection.objects.link(root)

    # 1. CHÂSSIS, PLANCHER & BAS DE CAISSE (longueur totale 4.18 m, largeur 1.84 m, garde au sol 0.24 m)
    add_beveled_box('Chassis_Floor', (1.58, 3.65, 0.14), (0, 0.0, 0.30), mat=mats['trim'], bevel=0.03, parent=root)
    for sx in (-0.82, 0.82):
        add_beveled_box(f'SideSkirt_{sx:+.0f}', (0.16, 2.25, 0.16), (sx, 0.0, 0.34), mat=mats['trim'], bevel=0.03, parent=root)

    # 2. CARROSSERIE PRINCIPALE (capot sculpté, flancs de portes, coffre arrière, passages de roues élargis)
    # Bloc avant (capot + museau)
    add_beveled_box('Body_Front', (1.68, 1.38, 0.56), (0, 1.24, 0.68), mat=mats['body'], bevel=0.08, segs=3, parent=root)
    add_beveled_box('Body_HoodTop', (1.36, 1.22, 0.12), (0, 1.20, 0.97), (0.04, 0, 0), mat=mats['body'], bevel=0.04, segs=2, parent=root)
    # Flancs latéraux gauche/droite (portes découpées façon cabriolet côtier)
    for sx in (-0.79, 0.79):
        add_beveled_box(f'Body_Door_{sx:+.0f}', (0.16, 1.48, 0.54), (sx, -0.02, 0.66), mat=mats['body'], bevel=0.04, segs=2, parent=root)
        # Poignée chrome
        add_beveled_box(f'DoorHandle_{sx:+.0f}', (0.05, 0.18, 0.04), (sx * 1.11, -0.35, 0.82), mat=mats['chrome'], bevel=0.01, parent=root)
        # Rétroviseur latéral
        add_beveled_box(f'MirrorArm_{sx:+.0f}', (0.12, 0.05, 0.04), (sx * 1.12, 0.56, 0.98), mat=mats['trim'], bevel=0.01, parent=root)
        add_beveled_box(f'MirrorCap_{sx:+.0f}', (0.16, 0.10, 0.11), (sx * 1.22, 0.54, 1.02), mat=mats['body'], bevel=0.03, parent=root)
    # Bloc arrière + pont de coffre
    add_beveled_box('Body_Rear', (1.70, 1.26, 0.62), (0, -1.26, 0.72), mat=mats['body'], bevel=0.08, segs=3, parent=root)
    add_beveled_box('Body_RearDeck', (1.46, 0.88, 0.09), (0, -1.36, 1.04), (-0.03, 0, 0), mat=mats['body'], bevel=0.03, parent=root)

    # 4 élargisseurs d'ailes (fender flares) en anthracite mat
    for fy in (1.30, -1.28):
        for sx in (-0.86, 0.86):
            add_beveled_box(f'FenderFlare_{sx:+.0f}_{fy:+.0f}', (0.14, 0.88, 0.22),
                            (sx, fy, 0.74), mat=mats['trim'], bevel=0.04, segs=2, parent=root)

    # 3. PARE-CHOCS AVANT/ARRIÈRE, CALANDRE, PHARES LED & FEUX ARRIÈRE
    add_beveled_box('Bumper_Front', (1.78, 0.24, 0.24), (0, 1.98, 0.44), mat=mats['trim'], bevel=0.05, parent=root)
    add_beveled_box('SkidPlate_Front', (1.02, 0.22, 0.14), (0, 1.96, 0.30), (0.35, 0, 0), mat=mats['alloy'], bevel=0.02, parent=root)
    add_beveled_box('Grille_Frame', (0.96, 0.08, 0.28), (0, 1.94, 0.72), mat=mats['trim'], bevel=0.02, parent=root)
    for gz in (0.64, 0.72, 0.80):
        add_beveled_box(f'Grille_Slat_{gz:.2f}', (0.88, 0.04, 0.025), (0, 1.98, gz), mat=mats['chrome'], bevel=0.005, parent=root)
    # Phares ronds LED + cerclage chrome
    for sx in (-0.64, 0.64):
        add_cylinder(f'Headlight_Ring_{sx:+.0f}', 0.135, 0.08, (sx, 1.93, 0.74), (math.pi * 0.5, 0, 0), segs=24, mat=mats['chrome'], bevel=0.01, parent=root)
        add_cylinder(f'Headlight_LED_{sx:+.0f}', 0.112, 0.06, (sx, 1.96, 0.74), (math.pi * 0.5, 0, 0), segs=24, mat=mats['headlight'], parent=root)

    # Pare-chocs arrière, feux LED, plaque 40 SANGUINET & double échappement chrome
    add_beveled_box('Bumper_Rear', (1.78, 0.24, 0.24), (0, -1.96, 0.44), mat=mats['trim'], bevel=0.05, parent=root)
    add_beveled_box('SkidPlate_Rear', (1.06, 0.18, 0.12), (0, -1.96, 0.31), mat=mats['alloy'], bevel=0.02, parent=root)
    for sx in (-0.66, 0.66):
        add_beveled_box(f'Taillight_{sx:+.0f}', (0.32, 0.07, 0.13), (sx, -1.92, 0.78), mat=mats['taillight'], bevel=0.02, parent=root)
        add_cylinder(f'Exhaust_{sx:+.0f}', 0.048, 0.22, (sx * 0.72, -1.98, 0.30), (math.pi * 0.5, 0, 0), segs=16, mat=mats['chrome'], parent=root)
    add_beveled_box('LicensePlate_Front', (0.48, 0.03, 0.11), (0, 2.10, 0.44), mat=mats['plate'], bevel=0.005, parent=root)
    add_beveled_box('LicensePlate_Rear',  (0.48, 0.03, 0.11), (0, -2.08, 0.52), mat=mats['plate'], bevel=0.005, parent=root)

    # 4. PARE-BRISE INCLINÉ VERS L'ARRIÈRE (+0.38 rad), ARCEAU DE SÉCURITÉ INOX & PLANCHE DE SURF LANDAISE
    ws_ang = 0.38
    ws_rot = (ws_ang, 0, 0)
    top_y = 0.64 - math.sin(ws_ang) * 0.30
    top_z = 1.24 + math.cos(ws_ang) * 0.30
    add_beveled_box('Windshield_Glass', (1.44, 0.03, 0.58), (0, 0.64, 1.24), ws_rot, mat=mats['glass'], bevel=0.005, parent=root)
    add_beveled_box('Windshield_TopBar', (1.58, 0.07, 0.065), (0, top_y, top_z), ws_rot, mat=mats['trim'], bevel=0.015, parent=root)
    for sx in (-0.75, 0.75):
        add_beveled_box(f'Windshield_Pillar_{sx:+.0f}', (0.07, 0.08, 0.64), (sx, 0.64, 1.24), ws_rot, mat=mats['trim'], bevel=0.015, parent=root)

    # Arceau de sécurité chromé arrière + jambes de force
    for sx in (-0.68, 0.68):
        add_cylinder(f'Rollbar_Post_{sx:+.0f}', 0.032, 0.68, (sx, -0.68, 1.32), (0, 0, 0), segs=16, mat=mats['chrome'], parent=root)
        add_cylinder(f'Rollbar_Brace_{sx:+.0f}', 0.026, 0.68, (sx, -0.96, 1.26), (-0.72, 0, 0), segs=14, mat=mats['chrome'], parent=root)
    add_cylinder('Rollbar_Top', 0.032, 1.38, (0, -0.68, 1.66), (0, math.pi * 0.5, 0), segs=16, mat=mats['chrome'], parent=root)

    # Planche de surf landaise (crème + bande centrale turquoise) sanglée sur l'arceau !
    add_beveled_box('Surfboard_Body', (0.50, 2.05, 0.055), (0.34, -0.18, 1.72), (0.06, 0, 0), mat=mats['surf_deck'], bevel=0.025, segs=2, parent=root)
    add_beveled_box('Surfboard_Stripe', (0.12, 1.98, 0.060), (0.34, -0.18, 1.72), (0.06, 0, 0), mat=mats['surf_stripe'], bevel=0.01, segs=1, parent=root)

    # 5. COCKPIT OUVERT : TABLEAU DE BORD, VOLANT, LEVIER & SIÈGES BAQUETS CUIR TAN
    add_beveled_box('Dashboard', (1.46, 0.44, 0.28), (0, 0.62, 0.86), mat=mats['dash'], bevel=0.04, parent=root)
    add_beveled_box('CenterConsole', (0.28, 1.15, 0.26), (0, 0.02, 0.52), mat=mats['dash'], bevel=0.03, parent=root)
    add_cylinder('Steering_Col', 0.035, 0.36, (-0.36, 0.44, 0.90), (1.15, 0, 0), segs=14, mat=mats['dark_metal'], parent=root)
    # Volant (jante torique approximée par cylindre fin + moyeu)
    add_cylinder('Steering_Wheel', 0.175, 0.032, (-0.36, 0.28, 0.97), (1.15, 0, 0), segs=24, mat=mats['trim'], bevel=0.012, parent=root)
    add_cylinder('Gear_Knob', 0.028, 0.16, (0, 0.22, 0.72), (-0.15, 0, 0), segs=12, mat=mats['chrome'], parent=root)

    # 2 sièges baquets avant cuir tan + appuie-têtes + banquette arrière
    for sx in (-0.38, 0.38):
        add_beveled_box(f'Seat_Base_{sx:+.0f}', (0.50, 0.50, 0.14), (sx, -0.06, 0.52), mat=mats['leather'], bevel=0.04, parent=root)
        add_beveled_box(f'Seat_Back_{sx:+.0f}', (0.48, 0.14, 0.58), (sx, -0.28, 0.84), (-0.20, 0, 0), mat=mats['leather'], bevel=0.04, parent=root)
        add_beveled_box(f'Seat_Head_{sx:+.0f}', (0.24, 0.11, 0.17), (sx, -0.35, 1.22), (-0.12, 0, 0), mat=mats['leather'], bevel=0.03, parent=root)
    add_beveled_box('Rear_BenchBase', (1.28, 0.44, 0.14), (0, -0.78, 0.54), mat=mats['leather'], bevel=0.04, parent=root)
    add_beveled_box('Rear_BenchBack', (1.28, 0.14, 0.46), (0, -0.98, 0.82), (-0.18, 0, 0), mat=mats['leather'], bevel=0.04, parent=root)

    # 6. 4 ROUES ARTICULÉES (empattement 2.58 m, voie 1.66 m, rayon 0.355 m -> posées pile sur z = 0)
    build_wheel('Wheel_FL', -0.83,  1.30, 0.355, mats, root)
    build_wheel('Wheel_FR',  0.83,  1.30, 0.355, mats, root)
    build_wheel('Wheel_RL', -0.83, -1.28, 0.355, mats, root)
    build_wheel('Wheel_RR',  0.83, -1.28, 0.355, mats, root)

    return root


def render_preview():
    scene = bpy.context.scene
    scene.render.engine = 'BLENDER_EEVEE'
    scene.render.resolution_x = 960
    scene.render.resolution_y = 600
    scene.render.filepath = OUT_PNG
    world = bpy.data.worlds.new('Studio')
    scene.world = world
    world.use_nodes = True
    bg = world.node_tree.nodes.get('Background')
    bg.inputs['Color'].default_value = (0.72, 0.80, 0.88, 1.0)
    bg.inputs['Strength'].default_value = 0.9

    # Lumière soleil + fill
    sun_d = bpy.data.lights.new('Sun', type='SUN')
    sun_d.energy = 3.5
    sun = bpy.data.objects.new('Sun', sun_d)
    sun.rotation_euler = (0.72, 0.15, 0.85)
    scene.collection.objects.link(sun)

    # Caméra 3/4 avant-droit
    cam_d = bpy.data.cameras.new('Cam')
    cam_d.lens = 42
    cam = bpy.data.objects.new('Cam', cam_d)
    cam.location = (3.8, 4.4, 2.2)
    direction = Vector((0.0, 0.0, 0.75)) - cam.location
    cam.rotation_euler = direction.to_track_quat('-Z', 'Y').to_euler()
    scene.collection.objects.link(cam)
    scene.camera = cam

    bpy.ops.render.render(write_still=True)
    # Supprime caméra & lumière avant export GLB
    bpy.data.objects.remove(cam, do_unlink=True)
    bpy.data.objects.remove(sun, do_unlink=True)


def main():
    build_car()
    render_preview()
    bpy.ops.export_scene.gltf(
        filepath=OUT_GLB,
        export_format='GLB',
        export_yup=True,
        export_apply=True,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    kb = os.path.getsize(OUT_GLB) / 1024.0
    print(f'EXPORTED GLB OK: {OUT_GLB} ({kb:.1f} KB)')
    print(f'RENDER PREVIEW OK: {OUT_PNG}')


if __name__ == '__main__':
    main()
