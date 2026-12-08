#!/usr/bin/env python3
r"""
Importateur / optimiseur Blender headless des GLB générés par SUPRA-Tex pour Lac de Cazaux-Sanguinet V2.

Ce script transforme un GLB brut sorti de SUPRA-Tex (souvent 20-50 Mo, ~500k faces, atlas PNG 4K)
en un asset V2 conforme aux budgets :
  - Recalage métrique IGN BD TOPO (hauteur/emprise depuis lake_targets.json, pivot centré, base à y_min)
  - Décimation propre avec préservation des UV jusqu'à target_tris
  - Suppression de toute transmission 2-passes (0 KHR_materials_transmission -> perf:check OK)
  - Nettoyage géométrie dégénérée + validation des maillages
  - Export Draco + WebP avec ajustement automatique de résolution/qualité pour rester <= max_kb (<= 2048 Ko)
  - Génération optionnelle de <nom>_lod1.glb (30 % des triangles, WebP 512 px)

Usage :
  # Un seul fichier (ex. téléchargé depuis le Space Hugging Face ou sorti d'A100)
  python tools/supratex/import_supratex_glb.py --id villa_beaurivage --src C:\chemin\villa.glb

  # Un dossier entier rapatrié depuis le batch A100
  python tools/supratex/import_supratex_glb.py --batch-dir tools/supratex/staging/outputs
"""

import argparse
import json
import os
import shutil
import subprocess
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, '..', '..'))
TARGETS_JSON = os.path.join(SCRIPT_DIR, 'lake_targets.json')
DEFAULT_BLENDER = r'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe'


def find_blender_exe():
    env_b = os.environ.get('BLENDER_EXE')
    if env_b and os.path.isfile(env_b):
        return env_b
    if os.path.isfile(DEFAULT_BLENDER):
        return DEFAULT_BLENDER
    which_b = shutil.which('blender')
    if which_b:
        return which_b
    raise SystemExit(f'Blender introuvable (essayé : {DEFAULT_BLENDER} et PATH).')


def run_blender_stage():
    import bpy
    import bmesh
    from mathutils import Vector

    argv = sys.argv[sys.argv.index('--') + 1:]
    p = argparse.ArgumentParser()
    p.add_argument('--src', required=True)
    p.add_argument('--out', required=True)
    p.add_argument('--dims', required=True, help='W,H,D en mètres')
    p.add_argument('--y-min', type=float, default=-0.25)
    p.add_argument('--target-tris', type=int, default=15000)
    p.add_argument('--max-tex-px', type=int, default=2048)
    p.add_argument('--max-kb', type=int, default=1600)
    p.add_argument('--lod1', action='store_true')
    p.add_argument('--fit-box', action='store_true', help='Ajustement non-uniforme exact sur la boîte W,H,D')
    args = p.parse_args(argv)

    tgt_w, tgt_h, tgt_d = [float(x) for x in args.dims.split(',')]

    bpy.ops.wm.read_factory_settings(use_empty=True)
    bpy.ops.import_scene.gltf(filepath=args.src)

    mesh_objs = [o for o in bpy.data.objects if o.type == 'MESH' and len(o.data.vertices) > 0]
    if not mesh_objs:
        raise SystemExit(f'[ERR] Aucun maillage dans {args.src}')

    # Appliquer les transformations héritées et joindre en un seul maillage propre si plusieurs morceaux
    bpy.ops.object.select_all(action='DESELECT')
    for o in mesh_objs:
        o.select_set(True)
    bpy.context.view_layer.objects.active = mesh_objs[0]
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    if len(mesh_objs) > 1:
        bpy.ops.object.join()
    obj = bpy.context.view_layer.objects.active
    obj.name = os.path.splitext(os.path.basename(args.out))[0]

    # Supprimer les empties parents restants
    for o in list(bpy.data.objects):
        if o != obj:
            bpy.data.objects.remove(o, do_unlink=True)

    # Recalage métrique IGN (Blender Z = hauteur Three.js Y, Blender X/Y = horizontal)
    coords = [v.co.copy() for v in obj.data.vertices]
    min_x = min(c.x for c in coords); max_x = max(c.x for c in coords)
    min_y = min(c.y for c in coords); max_y = max(c.y for c in coords)
    min_z = min(c.z for c in coords); max_z = max(c.z for c in coords)
    cur_w = max(max_x - min_x, 1e-4)
    cur_d = max(max_y - min_y, 1e-4)
    cur_h = max(max_z - min_z, 1e-4)

    cx = 0.5 * (min_x + max_x)
    cy = 0.5 * (min_y + max_y)
    if args.fit_box:
        sx, sy, sz = tgt_w / cur_w, tgt_d / cur_d, tgt_h / cur_h
    else:
        # Échelle uniforme calibrée sur la hauteur IGN (conserve les proportions exactes de la façade)
        s = tgt_h / cur_h
        sx = sy = sz = s

    for v in obj.data.vertices:
        v.co.x = (v.co.x - cx) * sx
        v.co.y = (v.co.y - cy) * sy
        v.co.z = (v.co.z - min_z) * sz + args.y_min
    obj.data.update()

    # Supprimer toute transmission 2-passes (zéro KHR_materials_transmission pour perf:check!)
    for mat in bpy.data.materials:
        if not mat.use_nodes or not mat.node_tree:
            continue
        for node in mat.node_tree.nodes:
            if node.type == 'BSDF_PRINCIPLED':
                for sock_name in ('Transmission Weight', 'Transmission'):
                    sock = node.inputs.get(sock_name)
                    if sock is not None:
                        for lk in list(sock.links):
                            mat.node_tree.links.remove(lk)
                        sock.default_value = 0.0

    def count_tris(me):
        return sum(max(1, len(p.vertices) - 2) for p in me.polygons)

    def decimate_to(target_obj, max_tris):
        cur_tris = count_tris(target_obj.data)
        if cur_tris <= max_tris:
            return cur_tris
        ratio = max(0.02, min(0.98, max_tris / float(cur_tris)))
        mod = target_obj.modifiers.new(name='DecimateV2', type='DECIMATE')
        mod.decimate_type = 'COLLAPSE'
        mod.ratio = ratio
        mod.use_collapse_triangulate = True
        bpy.context.view_layer.objects.active = target_obj
        bpy.ops.object.modifier_apply(modifier=mod.name)
        bm = bmesh.new()
        bm.from_mesh(target_obj.data)
        bmesh.ops.dissolve_degenerate(bm, dist=0.001, edges=bm.edges)
        bm.to_mesh(target_obj.data)
        bm.free()
        target_obj.data.validate(verbose=False)
        target_obj.data.update()
        return count_tris(target_obj.data)

    def clamp_images(max_dim):
        for img in bpy.data.images:
            if img.size[0] <= 0 or img.size[1] <= 0:
                continue
            w, h = img.size[0], img.size[1]
            m = max(w, h)
            if m > max_dim:
                scale = max_dim / float(m)
                nw = max(64, int(round(w * scale)))
                nh = max(64, int(round(h * scale)))
                img.scale(nw, nh)
                img.pack()

    def export_draco_webp(filepath, quality):
        os.makedirs(os.path.dirname(os.path.abspath(filepath)), exist_ok=True)
        bpy.ops.export_scene.gltf(
            filepath=filepath,
            export_format='GLB',
            export_yup=True,
            export_texcoords=True,
            export_normals=True,
            export_materials='EXPORT',
            export_image_format='WEBP',
            export_image_quality=quality,
            export_draco_mesh_compression_enable=True,
            export_draco_mesh_compression_level=6,
            export_draco_position_quantization=14,
            export_draco_normal_quantization=10,
            export_draco_texcoord_quantization=12,
        )
        return os.path.getsize(filepath) / 1024.0

    # LOD0 : décimation + export avec paliers automatiques sous max_kb (<= 2048 Ko)
    tris0 = decimate_to(obj, args.target_tris)
    budget_kb = min(args.max_kb, 2040)
    tiers = [
        (args.max_tex_px, 80),
        (min(args.max_tex_px, 1536), 76),
        (min(args.max_tex_px, 1024), 74),
        (768, 68),
        (512, 64),
    ]
    size_kb = 0.0
    used_tier = tiers[0]
    for max_px, qual in tiers:
        clamp_images(max_px)
        size_kb = export_draco_webp(args.out, qual)
        used_tier = (max_px, qual)
        if size_kb <= budget_kb:
            break

    print(
        f'[IMPORT LOD0] {args.out} -> {size_kb:.1f} Ko '
        f'(budget <= {budget_kb} Ko, tris={tris0}, tex<={used_tier[0]}px, q={used_tier[1]})'
    )

    # LOD1 optionnel (30 % triangles, 512 px WebP)
    if args.lod1:
        stem, ext = os.path.splitext(args.out)
        lod1_path = f'{stem}_lod1{ext}'
        tris1 = decimate_to(obj, max(2000, int(args.target_tris * 0.30)))
        clamp_images(512)
        kb1 = export_draco_webp(lod1_path, 68)
        print(f'[IMPORT LOD1] {lod1_path} -> {kb1:.1f} Ko (tris={tris1}, tex<=512px)')


def main():
    if '--blender-stage' in sys.argv:
        run_blender_stage()
        return

    parser = argparse.ArgumentParser(description='Importe et optimise des GLB SUPRA-Tex vers Lac de Cazaux-Sanguinet V2.')
    parser.add_argument('--id', default='', help='ID d\'une cible dans lake_targets.json')
    parser.add_argument('--src', default='', help='Chemin du GLB brut SUPRA-Tex (mode fichier unique)')
    parser.add_argument('--batch-dir', default='', help='Dossier contenant les <id>.glb sortis du batch A100')
    parser.add_argument('--fit-box', action='store_true', help='Ajuster exactement sur W,H,D au lieu de garder le ratio uniforme')
    args = parser.parse_args()

    with open(TARGETS_JSON, 'r', encoding='utf-8') as f:
        catalog = json.load(f)
    by_id = {t['id']: t for t in catalog['targets']}

    jobs = []
    if args.batch_dir:
        for fn in sorted(os.listdir(args.batch_dir)):
            if not fn.lower().endswith('.glb'):
                continue
            aid = os.path.splitext(fn)[0]
            if aid in by_id:
                jobs.append((by_id[aid], os.path.join(args.batch_dir, fn)))
            else:
                print(f'[SKIP] {fn} absent de lake_targets.json')
    elif args.id and args.src:
        if args.id not in by_id:
            raise SystemExit(f'ID inconnu dans lake_targets.json : {args.id}')
        jobs.append((by_id[args.id], os.path.abspath(args.src)))
    else:
        parser.print_help()
        raise SystemExit(1)

    if not jobs:
        print('[INFO] Aucun GLB à importer.')
        return

    blender = find_blender_exe()
    print(f'=== Import V2 de {len(jobs)} asset(s) SUPRA-Tex via {blender} ===')
    for target, src_glb in jobs:
        out_glb = os.path.join(ROOT, target['output_glb'])
        dims_str = ','.join(str(x) for x in target['dimensions_m'])
        cmd = [
            blender, '--background', '--python', os.path.abspath(__file__), '--', '--blender-stage',
            '--src', src_glb,
            '--out', out_glb,
            '--dims', dims_str,
            '--y-min', str(target.get('y_min', -0.25)),
            '--target-tris', str(target.get('target_tris', 15000)),
            '--max-tex-px', str(target.get('max_tex_px', 2048)),
            '--max-kb', str(target.get('max_kb', 1600)),
        ]
        if target.get('generate_lod1'):
            cmd.append('--lod1')
        if args.fit_box:
            cmd.append('--fit-box')
        print(f"\n--> {target['id']} ({target['label']})")
        res = subprocess.run(cmd, cwd=ROOT)
        if res.returncode != 0:
            raise SystemExit(f"Échec import Blender pour {target['id']} (rc={res.returncode})")

    print('\n=== Import terminé. Lancez ensuite : npm run build && npm run perf:check ===')


if __name__ == '__main__':
    main()
