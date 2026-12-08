"""Prépare public_v2/models/intermarche_sanguinet.glb (et _lod1) pour WebGL (< 2048 Ko) :
- Importe C:\\IA\\3D\\IGN_Sanguinet\\intermarche_sanguinet.glb
- Applique le découpage exact de build_sanguinet_coeur_bourg_blend.py (retire Sol/Murs et les débordements hors parking)
- Décime le feuillage ultra-dense (150k -> ~15k faces) et nettoie les sommets
- Exporte en GLB Draco + textures WebP 512px.
"""
import bpy
import bmesh
import os

SRC = r"C:\IA\3D\IGN_Sanguinet\intermarche_sanguinet.glb"
OUT = r"C:\IA\3D\LAC_Sanguinet_V2\public_v2\models\intermarche_sanguinet.glb"
OUT_LOD1 = r"C:\IA\3D\LAC_Sanguinet_V2\public_v2\models\intermarche_sanguinet_lod1.glb"


def clip_and_clean():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=SRC)

    to_delete = []
    for o in list(bpy.data.objects):
        if o.type != "MESH":
            continue
        name = o.name
        if name.startswith(("Sol", "Murs")):
            to_delete.append(o)
            continue
        if not name.startswith(("Bardage", "Enduit", "Vitres", "Piliers", "Beton", "Divers", "Toile", "Metal")):
            bm = bmesh.new()
            bm.from_mesh(o.data)
            M = o.matrix_local
            dels = []
            for f in bm.faces:
                c = M @ f.calc_center_median()
                x, y = c.x, c.y
                if name.startswith("Toits"):
                    keep = -36.0 <= x <= 36.0 and -32.0 <= y <= 32.0
                elif name.startswith(("Enrobe", "Marquages")):
                    keep = -52.0 <= x <= 62.0 and -58.0 <= y <= 36.0
                elif name.startswith(("Feuillage", "Troncs")):
                    keep = y > -56.0 and x < 72.0
                else:
                    keep = True
                if not keep:
                    dels.append(f)
            if dels:
                bmesh.ops.delete(bm, geom=dels, context="FACES")
                bmesh.ops.delete(bm, geom=[v for v in bm.verts if not v.link_faces], context="VERTS")
                bm.to_mesh(o.data)
                o.data.update()
            bm.free()
            if name.startswith("Enrobe"):
                o.location.z += 0.04
            elif name.startswith("Marquages"):
                o.location.z += 0.06

        # Decimate ultra-heavy foliage for WebGL performance
        if name.startswith("Feuillage") and len(o.data.polygons) > 15000:
            ratio = 14000.0 / len(o.data.polygons)
            mod = o.modifiers.new("Decim", "DECIMATE")
            mod.ratio = max(0.08, min(0.25, ratio))
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=mod.name)
            print(f"  [DECIM] {name}: -> {len(o.data.polygons)} polys")
        elif name.startswith("Troncs") and len(o.data.polygons) > 5000:
            mod = o.modifiers.new("Decim", "DECIMATE")
            mod.ratio = 0.45
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=mod.name)
            print(f"  [DECIM] {name}: -> {len(o.data.polygons)} polys")

    for o in to_delete:
        bpy.data.objects.remove(o, do_unlink=True)

    # Double-sided foliage materials
    for m in bpy.data.materials:
        low = m.name.lower()
        if any(k in low for k in ("feuill", "leaf", "leaves", "needle")):
            m.use_backface_culling = False

    # Resize large packed textures to <= 512px before export
    for im in bpy.data.images:
        w, h = im.size
        if max(w, h) > 512:
            scale = 512.0 / max(w, h)
            im.scale(max(16, int(round(w * scale))), max(16, int(round(h * scale))))

    total_polys = sum(len(o.data.polygons) for o in bpy.data.objects if o.type == "MESH")
    print(f"[LOD0] {len([o for o in bpy.data.objects if o.type=='MESH'])} meshes, {total_polys} polys")

    bpy.ops.export_scene.gltf(
        filepath=OUT,
        export_format="GLB",
        export_image_format="WEBP",
        export_image_quality=76,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=7,
        export_draco_position_quantization=14,
        export_draco_normal_quantization=10,
        export_draco_texcoord_quantization=12,
        export_apply=True,
    )
    print(f"[OK] Exported {OUT} ({os.path.getsize(OUT)/1024:.1f} KB)")

    # Build lightweight LOD1 (drop Feuillage/Troncs fine detail + decimate)
    for o in list(bpy.data.objects):
        if o.type != "MESH":
            continue
        if o.name.startswith(("Feuillage", "Troncs")):
            mod = o.modifiers.new("DecimL1", "DECIMATE")
            mod.ratio = 0.25
            bpy.context.view_layer.objects.active = o
            bpy.ops.object.modifier_apply(modifier=mod.name)

    for im in bpy.data.images:
        w, h = im.size
        if max(w, h) > 256:
            scale = 256.0 / max(w, h)
            im.scale(max(16, int(round(w * scale))), max(16, int(round(h * scale))))

    bpy.ops.export_scene.gltf(
        filepath=OUT_LOD1,
        export_format="GLB",
        export_image_format="WEBP",
        export_image_quality=68,
        export_draco_mesh_compression_enable=True,
        export_draco_mesh_compression_level=7,
        export_draco_position_quantization=12,
        export_draco_normal_quantization=8,
        export_draco_texcoord_quantization=10,
        export_apply=True,
    )
    print(f"[OK] Exported {OUT_LOD1} ({os.path.getsize(OUT_LOD1)/1024:.1f} KB)")


if __name__ == "__main__":
    clip_and_clean()
