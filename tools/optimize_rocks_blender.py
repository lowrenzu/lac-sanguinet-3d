"""
Exporte les 3 rochers Poliigon 4K (C:\\IA\\3D\\ASSETS\\asset_Rock*) en GLB Draco + WebP 1024px
dans public/models/rocks/ pour instanciation GPU (InstancedMesh) sur les berges, plages et digues du lac.

Usage:
  & "C:\\Program Files\\Blender Foundation\\Blender 5.3\\blender.exe" --background --python tools/optimize_rocks_blender.py
"""
import os
import sys
import math
import bpy
from mathutils import Vector

ASSETS_ROOT = r'C:\IA\3D\ASSETS'
PROJECT_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
OUT_DIR = os.path.join(PROJECT_ROOT, 'public', 'models', 'rocks')
TEMP_TEX_DIR = os.path.join(PROJECT_ROOT, 'tools', '_tmp_rock_tex')
os.makedirs(OUT_DIR, exist_ok=True)
os.makedirs(TEMP_TEX_DIR, exist_ok=True)

ROCKS = [
    {
        'folder': 'asset_RockBeachLarge010',
        'blend': 'RockBeachLarge010_Blender_Cycles.blend',
        'col': 'RockBeachLarge010_COL_4K_METALNESS.jpg',
        'nrm': 'RockBeachLarge010_NRM_4K_METALNESS.jpg',
        'rough': 'RockBeachLarge010_ROUGHNESS_4K_METALNESS.jpg',
        'out': 'rock_beach_010.glb',
        'target_tris': 1500,
    },
    {
        'folder': 'asset_RockBoulderLarge049',
        'blend': 'RockBoulderLarge049_Blender_Cycles.blend',
        'col': 'RockBoulderLarge049_COL_4K_METALNESS.jpg',
        'nrm': 'RockBoulderLarge049_NRM_4K_METALNESS.jpg',
        'rough': 'RockBoulderLarge049_ROUGHNESS_4K_METALNESS.jpg',
        'out': 'rock_boulder_049.glb',
        'target_tris': 1500,
    },
    {
        'folder': 'asset_RockBoulderLarge054',
        'blend': 'RockBoulderLarge054_Blender_Cycles.blend',
        'col': 'RockBoulderLarge054_COL_4K_METALNESS.jpg',
        'nrm': 'RockBoulderLarge054_NRM_4K_METALNESS.jpg',
        'rough': 'RockBoulderLarge054_ROUGHNESS_4K_METALNESS.jpg',
        'out': 'rock_boulder_054.glb',
        'target_tris': 1500,
    },
]

def load_prepared_image(dst_name, colorspace='sRGB'):
    dst_path = os.path.join(TEMP_TEX_DIR, dst_name)
    img = bpy.data.images.load(dst_path, check_existing=False)
    img.colorspace_settings.name = colorspace
    return img

def process_rock(spec):
    folder = os.path.join(ASSETS_ROOT, spec['folder'])
    blend_path = os.path.join(folder, spec['blend'])
    print(f"\n=== Processing {spec['out']} from {blend_path} ===")
    bpy.ops.wm.open_mainfile(filepath=blend_path)

    # Collect mesh objects (ignore cameras, lights, backdrops/planes)
    meshes = [o for o in bpy.context.scene.objects if o.type == 'MESH']
    if not meshes:
        raise RuntimeError(f"No mesh found in {blend_path}")

    # Pick the largest/highest-detail rock mesh (prefer LOD0 or highest vertex count)
    meshes.sort(key=lambda o: len(o.data.polygons), reverse=True)
    rock = meshes[0]
    print(f"  Selected mesh: {rock.name} ({len(rock.data.polygons)} polys)")

    # Remove every other object in the scene
    for o in list(bpy.context.scene.objects):
        if o != rock:
            bpy.data.objects.remove(o, do_unlink=True)

    # Ensure visible and selected
    rock.hide_set(False)
    rock.hide_viewport = False
    rock.hide_render = False
    bpy.context.view_layer.objects.active = rock
    rock.select_set(True)

    # Clear modifiers (e.g. heavy Cycles Subsurf/Displacement) and apply transforms
    rock.modifiers.clear()
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)

    # Normalize dimensions: horizontal span = 2.4 m, centered in X/Y, buried 12% below Z=0 (Blender Z-up)
    verts_world = [rock.matrix_world @ v.co for v in rock.data.vertices]
    xs = [v.x for v in verts_world]
    ys = [v.y for v in verts_world]
    zs = [v.z for v in verts_world]
    cx = (min(xs) + max(xs)) * 0.5
    cy = (min(ys) + max(ys)) * 0.5
    min_z = min(zs)
    span_xy = max(max(xs) - min(xs), max(ys) - min(ys), 1e-4)
    scale_f = 2.4 / span_xy
    z_height = (max(zs) - min_z) * scale_f
    for v in rock.data.vertices:
        v.co.x = (v.co.x - cx) * scale_f
        v.co.y = (v.co.y - cy) * scale_f
        v.co.z = (v.co.z - min_z) * scale_f - z_height * 0.10
    rock.data.update()

    # Decimate smoothly to target triangle count for 60 FPS instancing
    cur_tris = sum(max(1, len(p.vertices) - 2) for p in rock.data.polygons)
    if cur_tris > spec['target_tris']:
        ratio = max(0.02, min(1.0, spec['target_tris'] / float(cur_tris)))
        mod = rock.modifiers.new('Decimate', 'DECIMATE')
        mod.ratio = ratio
        bpy.ops.object.modifier_apply(modifier=mod.name)
    final_tris = sum(max(1, len(p.vertices) - 2) for p in rock.data.polygons)
    print(f"  Geometry: {cur_tris} -> {final_tris} tris (span=2.4m, h={z_height:.2f}m)")

    # Smooth shading
    for p in rock.data.polygons:
        p.use_smooth = True

    # Build clean PBR material with 1024px maps
    mat = bpy.data.materials.new(name=f"Mat_{spec['out']}")
    mat.use_nodes = True
    nt = mat.node_tree
    nt.nodes.clear()
    out_n = nt.nodes.new('ShaderNodeOutputMaterial')
    bsdf = nt.nodes.new('ShaderNodeBsdfPrincipled')
    bsdf.inputs['Metallic'].default_value = 0.0
    nt.links.new(bsdf.outputs['BSDF'], out_n.inputs['Surface'])

    col_img = load_prepared_image(f"{spec['out']}_col.png", 'sRGB')
    nrm_img = load_prepared_image(f"{spec['out']}_nrm.png", 'Non-Color')
    rgh_img = load_prepared_image(f"{spec['out']}_rgh.png", 'Non-Color')

    tex_col = nt.nodes.new('ShaderNodeTexImage'); tex_col.image = col_img
    nt.links.new(tex_col.outputs['Color'], bsdf.inputs['Base Color'])

    tex_rgh = nt.nodes.new('ShaderNodeTexImage'); tex_rgh.image = rgh_img
    nt.links.new(tex_rgh.outputs['Color'], bsdf.inputs['Roughness'])

    tex_nrm = nt.nodes.new('ShaderNodeTexImage'); tex_nrm.image = nrm_img
    nrm_map = nt.nodes.new('ShaderNodeNormalMap')
    nrm_map.inputs['Strength'].default_value = 0.9
    nt.links.new(tex_nrm.outputs['Color'], nrm_map.inputs['Color'])
    nt.links.new(nrm_map.outputs['Normal'], bsdf.inputs['Normal'])

    rock.data.materials.clear()
    rock.data.materials.append(mat)

    out_path = os.path.join(OUT_DIR, spec['out'])
    bpy.ops.export_scene.gltf(
        filepath=out_path,
        export_format='GLB',
        use_selection=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_tangents=False,
        export_materials='EXPORT',
        export_image_format='WEBP',
        export_image_quality=80,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
        export_draco_position_quantization=12,
        export_draco_normal_quantization=8,
        export_draco_texcoord_quantization=10,
    )
    kb = os.path.getsize(out_path) / 1024.0
    print(f"  Exported -> {out_path} ({kb:.1f} KB)")

def main():
    for spec in ROCKS:
        process_rock(spec)
    print("\nALL 3 ROCKS OPTIMIZED SUCCESSFULLY!")

if __name__ == '__main__':
    main()
