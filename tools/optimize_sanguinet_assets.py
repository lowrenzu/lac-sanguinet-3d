"""Inspect & render quick labeled axis previews of pharmacie-sanguinet.glb and credit-agricole-sanguinet.glb,
AND optimize pharmacie, credit-agricole, and all 15 kit_voirie_sanguinet_v2 props into public/models/ (WebP + Draco).
"""

import os
import math
import bpy
from mathutils import Vector

ASSETS = os.path.abspath(r"C:\IA\3D\ASSETS\Sanguinet")
OUT_MODELS = os.path.abspath(r"C:\IA\3D\LAC_Sanguinet\public\models")
OUT_VOIRIE = os.path.join(OUT_MODELS, "voirie_sanguinet")
SCRATCH = os.path.abspath(r"C:\Users\funky\.gemini\antigravity\brain\ce937fbd-12cb-4ea0-8884-b253bda685b9\scratch\sanguinet_preview")

os.makedirs(OUT_MODELS, exist_ok=True)
os.makedirs(OUT_VOIRIE, exist_ok=True)
os.makedirs(SCRATCH, exist_ok=True)


def world_bbox(meshes):
    mn = Vector((1e18, 1e18, 1e18))
    mx = Vector((-1e18, -1e18, -1e18))
    for obj in meshes:
        for c in obj.bound_box:
            w = obj.matrix_world @ Vector(c)
            mn.x = min(mn.x, w.x); mn.y = min(mn.y, w.y); mn.z = min(mn.z, w.z)
            mx.x = max(mx.x, w.x); mx.y = max(mx.y, w.y); mx.z = max(mx.z, w.z)
    return mn, mx


def render_preview(name, meshes):
    mn, mx = world_bbox(meshes)
    center = (mn + mx) * 0.5
    sz = mx - mn
    dist = max(sz.x, sz.y, sz.z) * 1.45

    # Lighting
    world = bpy.data.worlds.new("PreviewWorld")
    world.use_nodes = True
    bg = world.node_tree.nodes.get("Background")
    if bg:
        bg.inputs[0].default_value = (0.72, 0.80, 0.88, 1.0)
        bg.inputs[1].default_value = 1.1
    bpy.context.scene.world = world

    sun_data = bpy.data.lights.new("Sun", type="SUN")
    sun_data.energy = 3.2
    sun_obj = bpy.data.objects.new("Sun", sun_data)
    sun_obj.rotation_euler = (math.radians(48), math.radians(15), math.radians(-35))
    bpy.context.collection.objects.link(sun_obj)

    cam_data = bpy.data.cameras.new("Cam")
    cam_obj = bpy.data.objects.new("Cam", cam_data)
    bpy.context.collection.objects.link(cam_obj)
    bpy.context.scene.camera = cam_obj

    bpy.context.scene.render.engine = "BLENDER_EEVEE"
    bpy.context.scene.render.resolution_x = 640
    bpy.context.scene.render.resolution_y = 420
    bpy.context.scene.render.image_settings.file_format = "PNG"

    # Render from 2 opposite diagonals:
    # A: Blender (-Y, +X) => glTF (+Z, +X)
    # B: Blender (+Y, -X) => glTF (-Z, -X)
    views = [
        ("gltf_plusZ", Vector((center.x + dist * 0.55, center.y - dist * 0.95, center.z + dist * 0.42))),
        ("gltf_minusZ", Vector((center.x - dist * 0.55, center.y + dist * 0.95, center.z + dist * 0.42))),
    ]
    for tag, loc in views:
        cam_obj.location = loc
        direction = (center - loc).normalized()
        cam_obj.rotation_euler = direction.to_track_quat("-Z", "Y").to_euler()
        out_png = os.path.join(SCRATCH, f"{name}_{tag}.png")
        bpy.context.scene.render.filepath = out_png
        bpy.ops.render.render(write_still=True)

    # Clean up preview camera/light
    bpy.data.objects.remove(cam_obj, do_unlink=True)
    bpy.data.objects.remove(sun_obj, do_unlink=True)


def downscale_images(max_dim=1024):
    for img in list(bpy.data.images):
        try:
            w, h = img.size[0], img.size[1]
            if w <= 0 or h <= 0:
                continue
            if max(w, h) > max_dim:
                sc = max_dim / float(max(w, h))
                img.scale(max(1, int(w * sc)), max(1, int(h * sc)))
                img.pack()
        except Exception:
            pass


def optimize_building(src_name, out_name):
    src = os.path.join(ASSETS, src_name)
    out = os.path.join(OUT_MODELS, out_name)
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=src)

    meshes = [o for o in bpy.context.scene.objects if o.type == "MESH"]
    mn, mx = world_bbox(meshes)
    sz = mx - mn
    # Note: in glTF Y-up -> Blender Z-up: glTF X = Blender X, glTF Y = Blender Z, glTF Z = -Blender Y
    print(f"\n=== {src_name} ===")
    print(f"  Meshes: {len(meshes)}, Blender bbox min=({mn.x:.2f},{mn.y:.2f},{mn.z:.2f}) max=({mx.x:.2f},{mx.y:.2f},{mx.z:.2f})")
    print(f"  Size (W_x={sz.x:.2f}m, D_y={sz.y:.2f}m, H_z={sz.z:.2f}m)")

    # Ground at Z=0 in Blender (Y=0 in glTF) and center X/Y
    root = bpy.data.objects.new("BldgRoot", None)
    bpy.context.collection.objects.link(root)
    for o in [o for o in bpy.context.scene.objects if o.parent is None and o != root]:
        o.parent = root
    cx = 0.5 * (mn.x + mx.x)
    cy = 0.5 * (mn.y + mx.y)
    root.location = (-cx, -cy, -mn.z)
    bpy.context.view_layer.update()

    render_preview(out_name.replace(".glb", ""), meshes)
    downscale_images(1024)

    bpy.ops.export_scene.gltf(
        filepath=out,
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
    in_mb = os.path.getsize(src) / (1024 * 1024)
    out_mb = os.path.getsize(out) / (1024 * 1024)
    print(f"  SAVED: {out} ({in_mb:.2f} MB -> {out_mb:.2f} MB, -{100*(1-out_mb/in_mb):.1f}%)")


def optimize_voirie_kit():
    kit_dir = os.path.join(ASSETS, "kit_voirie_sanguinet_v2")
    total_in = 0
    total_out = 0
    for fn in sorted(os.listdir(kit_dir)):
        if not fn.lower().endswith(".glb"):
            continue
        src = os.path.join(kit_dir, fn)
        out = os.path.join(OUT_VOIRIE, fn)
        bpy.ops.wm.read_factory_settings(use_empty=True)
        bpy.ops.import_scene.gltf(filepath=src)
        downscale_images(1024)
        bpy.ops.export_scene.gltf(
            filepath=out,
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
        si = os.path.getsize(src)
        so = os.path.getsize(out)
        total_in += si
        total_out += so
        print(f"  voirie {fn:34s}: {si/1024:6.1f} KB -> {so/1024:6.1f} KB")
    print(f"  VOIRIE TOTAL: {total_in/1024:.1f} KB -> {total_out/1024:.1f} KB (-{100*(1-total_out/max(1,total_in)):.1f}%)")


def main():
    optimize_building("pharmacie-sanguinet.glb", "pharmacie_sanguinet.glb")
    optimize_building("credit-agricole-sanguinet.glb", "credit_agricole_sanguinet.glb")
    optimize_voirie_kit()


if __name__ == "__main__":
    main()
