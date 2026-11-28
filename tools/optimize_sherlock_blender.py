"""Optimize C:/IA/3D/ASSETS/Sanguinet/le_sherlock.glb for 60 FPS WebGL:
- Preserves 3D signage text, facade details, and exact 1:1 metric scale
- Selectively reduces redundant high-poly meshes (tiles/bricks) while keeping crisp silhouettes
- Converts embedded PNG textures to compact WebP (max 1024px)
- Exports with Draco mesh compression to public/models/le_sherlock.glb

Run via:
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background --python tools/optimize_sherlock_blender.py
"""

import os
import bpy
from mathutils import Vector

SRC = os.path.abspath(r"C:\IA\3D\ASSETS\Sanguinet\le_sherlock.glb")
OUT = os.path.abspath(r"C:\IA\3D\LAC_Sanguinet\public\models\le_sherlock.glb")
os.makedirs(os.path.dirname(OUT), exist_ok=True)


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SRC)

    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    init_polys = sum(len(o.data.polygons) for o in meshes)
    print(f"Imported {len(meshes)} meshes, {init_polys:,} polygons")

    # Inspect heaviest meshes and selectively decimate only dense decorative meshes (never signage text!)
    KEEP_EXACT = ("sherlock", "cafe", "laverie", "libre", "automatique", "lavage", "kg", "enseigne", "affiche", "vitrage", "menuiserie")
    bpy.ops.object.select_all(action="DESELECT")

    for obj in sorted(meshes, key=lambda o: len(o.data.polygons), reverse=True):
        pc = len(obj.data.polygons)
        lname = obj.name.lower()
        print(f"  mesh {obj.name:28s}: {pc:6,d} polys")
        if pc < 1200 or any(k in lname for k in KEEP_EXACT):
            continue
        # Gentle planar/collapse decimate on dense tiles/bricks/furniture
        ratio = 0.45 if pc > 6000 else 0.62
        mod = obj.modifiers.new(name="WebOpt", type="DECIMATE")
        mod.decimate_type = "COLLAPSE"
        mod.ratio = ratio
        bpy.context.view_layer.objects.active = obj
        try:
            bpy.ops.object.modifier_apply(modifier=mod.name)
        except Exception as e:
            print(f"  warn decimate {obj.name}: {e}")

    after_polys = sum(len(o.data.polygons) for o in meshes)
    print(f"After selective optimization: {after_polys:,} polygons ({100.0 * after_polys / max(1, init_polys):.1f}%)")

    # Downscale any oversized images (> 1024px)
    for img in list(bpy.data.images):
        try:
            w, h = img.size[0], img.size[1]
            if max(w, h) > 1024:
                sc = 1024.0 / max(w, h)
                img.scale(max(1, int(w * sc)), max(1, int(h * sc)))
                img.pack()
                print(f"  resized {img.name}: {w}x{h} -> {img.size[0]}x{img.size[1]}")
        except Exception:
            pass

    # Export with WebP textures + Draco compression
    bpy.ops.export_scene.gltf(
        filepath=OUT,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=84,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )

    in_mb = os.path.getsize(SRC) / (1024 * 1024)
    out_mb = os.path.getsize(OUT) / (1024 * 1024)
    print(f"DONE: {SRC} ({in_mb:.2f} MB) -> {OUT} ({out_mb:.2f} MB, -{100*(1 - out_mb/in_mb):.1f}%)")


if __name__ == "__main__":
    main()
