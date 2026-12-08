#!/usr/bin/env python3
"""Script compagnon Blender 5.x : exporte les collections/objets d'un fichier .blend
de Sanguinet en fichiers GLB strictement séparés par strate (01_sol .. 10_vie)
pour l'application Strates 3D (public_v2/models/strates/).

Usage :
  "C:/Program Files/Blender Foundation/Blender 5.3/blender.exe" --background ^
      blender/sanguinet_coeur_bourg_hd_relief_lac.blend ^
      --python tools/export_strates_layers.py -- --out public_v2/models/strates
"""
from __future__ import annotations

import json
import os
import re
import sys
from pathlib import Path

import bpy

LAYER_RULES = [
    ("10_vie", re.compile(r"(car_|voiture|vehicle|boat|bateau|pedalo|pirogue|cyclist|pedestrian|bike)", re.I)),
    ("08_mobilier", re.compile(r"(lamp|lampadaire|bench|banc|bin|poubelle|bollard|borne|barrier|barriere|sign|panneau|abribus|jardiniere|fence|cloture|fontaine|monument)", re.I)),
    ("06_arbres", re.compile(r"(pine|pin_maritime|scoth_pine|oak|chene|peuplier|poplar|tree|arbre|foret|forest|canopy|trunk)", re.I)),
    ("05_plantes", re.compile(r"(bush|buisson|hedge|haie|fern|fougere|cattail|roseau|reed|ajonc|bruyere|massif|plant)", re.I)),
    ("04_herbe", re.compile(r"(grass|herbe|pelouse|meadow|lawn|prairie|oyat)", re.I)),
    ("07_details", re.compile(r"(rock|rocher|boulder|souche|ponton|pier|quai|buoy|bouee|parasol|transat|ganivelle|digue)", re.I)),
    ("03_voirie", re.compile(r"(asphalt|enrobe|road|route|rue|pavers|pave|trottoir|sidewalk|bordure|parking|rond_point|marquage|voirie)", re.I)),
    ("02_eau", re.compile(r"(water|eau|lac|lake_surface)", re.I)),
    ("01_sol", re.compile(r"(terrain|relief|sol_landes|ground|bathym|mnt|socle)", re.I)),
    ("09_batiments", re.compile(r"(wall|mur|roof|toit|house|maison|villa|eglise|mairie|musee|pharmacie|sherlock|intermarche|commerce|batiment|building|quartier)", re.I)),
]


def parse_args() -> Path:
    argv = sys.argv[sys.argv.index("--") + 1 :] if "--" in sys.argv else []
    out_dir = Path("public_v2/models/strates")
    for i, tok in enumerate(argv):
        if tok == "--out" and i + 1 < len(argv):
            out_dir = Path(argv[i + 1])
    return out_dir


def classify_object(obj) -> str:
    col_names = " ".join(c.name for c in obj.users_collection)
    mat_names = " ".join(
        m.name for m in (getattr(obj.data, "materials", []) or []) if m is not None
    )
    tag = f"{col_names} {obj.name} {mat_names}"
    for layer_key, pattern in LAYER_RULES:
        if pattern.search(tag):
            if layer_key == "06_arbres" and re.search(r"(humus|sol|ground)", tag, re.I):
                continue
            return layer_key
    return "09_batiments"


def main() -> None:
    out_dir = parse_args().resolve()
    out_dir.mkdir(parents=True, exist_ok=True)

    buckets: dict[str, list] = {}
    for obj in bpy.context.scene.objects:
        if obj.type != "MESH" or obj.hide_render:
            continue
        key = classify_object(obj)
        buckets.setdefault(key, []).append(obj)

    manifest = {"sourceBlend": bpy.data.filepath, "layers": {}}

    for layer_key in sorted(buckets.keys()):
        objs = buckets[layer_key]
        bpy.ops.object.select_all(action="DESELECT")
        for o in objs:
            o.select_set(True)
        bpy.context.view_layer.objects.active = objs[0]

        out_glb = out_dir / f"{layer_key}.glb"
        bpy.ops.export_scene.gltf(
            filepath=str(out_glb),
            use_selection=True,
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
        size_kb = round(out_glb.stat().st_size / 1024, 1)
        manifest["layers"][layer_key] = {
            "file": out_glb.name,
            "objects": len(objs),
            "sizeKB": size_kb,
        }
        print(f"[STRATES] {layer_key:14s} -> {out_glb.name} ({len(objs)} meshes, {size_kb} KB)")

    manifest_path = out_dir / "manifest.json"
    manifest_path.write_text(json.dumps(manifest, indent=2, ensure_ascii=False), encoding="utf-8")
    print(f"[STRATES] Manifest écrit : {manifest_path}")


if __name__ == "__main__":
    main()
