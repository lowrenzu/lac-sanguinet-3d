"""Strip the flat demo road/sidewalk slab from credit-agricole-sanguinet.glb, re-ground & re-center
on the agency building itself, and re-export optimized WebP + Draco to public/models/credit_agricole_sanguinet.glb.
"""

import os
import math
import bpy
from mathutils import Vector

SRC = os.path.abspath(r"C:\IA\3D\ASSETS\Sanguinet\credit-agricole-sanguinet.glb")
OUT = os.path.abspath(r"C:\IA\3D\LAC_Sanguinet\public\models\credit_agricole_sanguinet.glb")
SCRATCH = os.path.abspath(r"C:\Users\funky\.gemini\antigravity\brain\ce937fbd-12cb-4ea0-8884-b253bda685b9\scratch\sanguinet_preview")


def obj_bbox(obj):
    mn = Vector((1e18, 1e18, 1e18))
    mx = Vector((-1e18, -1e18, -1e18))
    for c in obj.bound_box:
        w = obj.matrix_world @ Vector(c)
        mn.x = min(mn.x, w.x); mn.y = min(mn.y, w.y); mn.z = min(mn.z, w.z)
        mx.x = max(mx.x, w.x); mx.y = max(mx.y, w.y); mx.z = max(mx.z, w.z)
    return mn, mx


def main():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SRC)
    bpy.context.view_layer.update()

    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    to_remove = []
    for o in meshes:
        mn, mx = obj_bbox(o)
        sz = mx - mn
        # Only strip the flat demo road, sidewalk, curb, white road line, and baked ground AO shadow quads (z <= 0.08)
        is_demo_slab = mx.z <= 0.12 and mn.z <= 0.03 and (max(sz.x, sz.y) > 13.5 or (sz.z < 0.02 and max(sz.x, sz.y) > 1.5))
        is_road_line = mx.z <= 0.05 and mn.y < -9.2
        if is_demo_slab or is_road_line:
            print(f"  STRIP slab/road: {o.name} size=({sz.x:.2f},{sz.y:.2f},{sz.z:.2f}) z=[{mn.z:.2f},{mx.z:.2f}] y=[{mn.y:.2f},{mx.y:.2f}]")
            to_remove.append(o)

    for o in to_remove:
        bpy.data.objects.remove(o, do_unlink=True)

    bpy.context.view_layer.update()
    kept = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    mn = Vector((1e18, 1e18, 1e18))
    mx = Vector((-1e18, -1e18, -1e18))
    for o in kept:
        omn, omx = obj_bbox(o)
        for k in range(3):
            mn[k] = min(mn[k], omn[k])
            mx[k] = max(mx[k], omx[k])
    sz = mx - mn
    print(f"Kept {len(kept)} meshes, new bbox size (W_x={sz.x:.2f}m, D_y={sz.y:.2f}m, H_z={sz.z:.2f}m)")

    root = bpy.data.objects.new("CARoot", None)
    bpy.context.collection.objects.link(root)
    for o in [o for o in bpy.context.scene.objects if o.parent is None and o != root]:
        o.parent = root
    root.location = (-0.5 * (mn.x + mx.x), -0.5 * (mn.y + mx.y), -mn.z)
    bpy.context.view_layer.update()

    # Downscale images to max 1024px
    for img in list(bpy.data.images):
        try:
            w, h = img.size[0], img.size[1]
            if max(w, h) > 1024:
                sc = 1024.0 / max(w, h)
                img.scale(max(1, int(w * sc)), max(1, int(h * sc)))
                img.pack()
        except Exception:
            pass

    bpy.ops.export_scene.gltf(
        filepath=OUT,
        export_format="GLB",
        export_yup=True,
        export_apply=True,
        export_texcoords=True,
        export_normals=True,
        export_materials="EXPORT",
        export_image_format="WEBP",
        export_image_quality=82,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=6,
    )
    print(f"SAVED CLEAN CA: {OUT} ({os.path.getsize(OUT)/(1024*1024):.2f} MB)")


if __name__ == "__main__":
    main()
