#!/usr/bin/env python3
"""
Prépare le dossier de staging et l'archive supratex_batch.tar.gz pour lancer
la génération PBR en lot (SUPRA-Tex) sur GPU cloud (A100 / L4).

Usage :
  python tools/supratex/prepare_batch.py            # initialise l'arborescence + rapport
  python tools/supratex/prepare_batch.py --pack     # crée supratex_batch.tar.gz avec toutes les cibles prêtes
  python tools/supratex/prepare_batch.py --zone beaurivage --pack
"""

import argparse
import json
import os
import shutil
import tarfile

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(SCRIPT_DIR, '..', '..'))
TARGETS_JSON = os.path.join(SCRIPT_DIR, 'lake_targets.json')
STAGING_DIR = os.path.join(SCRIPT_DIR, 'staging')
ARCHIVE_PATH = os.path.join(SCRIPT_DIR, 'supratex_batch.tar.gz')
IMG_EXTS = ('.png', '.jpg', '.jpeg', '.webp')


def find_reference_image(asset_dir):
    for name in ('reference.png', 'reference.jpg', 'reference.jpeg', 'reference.webp'):
        p = os.path.join(asset_dir, name)
        if os.path.isfile(p):
            return p
    if os.path.isdir(asset_dir):
        for fn in sorted(os.listdir(asset_dir)):
            if fn.lower().endswith(IMG_EXTS) and not fn.startswith('.'):
                return os.path.join(asset_dir, fn)
    return None


def main():
    parser = argparse.ArgumentParser(description='Prépare le lot SUPRA-Tex pour le lac de Cazaux-Sanguinet.')
    parser.add_argument('--zone', default='', help='Filtrer par zone (beaurivage, caton, estey, bourg, cazaux, navarrosse, ispe, pavillon)')
    parser.add_argument('--priority', type=int, default=3, help='Priorité max incluse (1 = critiques, 3 = toutes)')
    parser.add_argument('--pack', action='store_true', help='Créer tools/supratex/supratex_batch.tar.gz pour upload vers A100')
    args = parser.parse_args()

    with open(TARGETS_JSON, 'r', encoding='utf-8') as f:
        catalog = json.load(f)

    os.makedirs(os.path.join(STAGING_DIR, 'inputs'), exist_ok=True)
    os.makedirs(os.path.join(STAGING_DIR, 'outputs'), exist_ok=True)

    ready_entries = []
    missing_entries = []

    for t in catalog['targets']:
        if args.zone and t['zone'] != args.zone:
            continue
        if t.get('priority', 2) > args.priority:
            continue

        aid = t['id']
        adir = os.path.join(STAGING_DIR, 'inputs', aid)
        os.makedirs(adir, exist_ok=True)

        # Auto-seed from existing local photo if defined and target folder is still empty
        ref = find_reference_image(adir)
        if not ref and t.get('local_seed_image'):
            seed_src = os.path.join(ROOT, t['local_seed_image'])
            if os.path.isfile(seed_src):
                ext = os.path.splitext(seed_src)[1].lower()
                dst = os.path.join(adir, f'reference{ext}')
                shutil.copy2(seed_src, dst)
                ref = dst

        # Write short photo guidance inside each folder
        hint_file = os.path.join(adir, 'PHOTO_A_DEPOSER.txt')
        if not os.path.exists(hint_file):
            with open(hint_file, 'w', encoding='utf-8') as hf:
                hf.write(
                    f"Cible : {t['label']} ({aid})\n"
                    f"Zone  : {t['zone']} (X={t['world_xz'][0]}, Z={t['world_xz'][1]})\n"
                    f"Cotes : {t['dimensions_m'][0]} x {t['dimensions_m'][1]} x {t['dimensions_m'][2]} m\n"
                    f"Photo attendue : reference.png (ou .jpg), vue 3/4 dégagée, idéalement sans voitures/arbres devant.\n"
                    f"Conseil : {t.get('photo_hint', '')}\n"
                )

        if ref:
            rel_img = os.path.relpath(ref, STAGING_DIR).replace('\\', '/')
            entry = dict(t)
            entry['input_rel'] = rel_img
            ready_entries.append(entry)
        else:
            missing_entries.append(t)

    batch_manifest = {
        'project': catalog['project'],
        'pipeline': catalog['pipeline'],
        'total_catalog': len(catalog['targets']),
        'ready_count': len(ready_entries),
        'missing_count': len(missing_entries),
        'items': ready_entries,
    }
    manifest_path = os.path.join(STAGING_DIR, 'manifest.json')
    with open(manifest_path, 'w', encoding='utf-8') as f:
        json.dump(batch_manifest, f, ensure_ascii=False, indent=2)

    # Also copy run_batch_a100.sh into staging for single-archive deployment
    sh_src = os.path.join(SCRIPT_DIR, 'run_batch_a100.sh')
    if os.path.isfile(sh_src):
        shutil.copy2(sh_src, os.path.join(STAGING_DIR, 'run_batch_a100.sh'))

    print(f'=== SUPRA-Tex Batch Staging ({STAGING_DIR}) ===')
    print(f'  Prêtes avec photo : {len(ready_entries)}')
    for e in ready_entries:
        print(f"    [OK] {e['id']:30s} ({e['zone']:10s}) -> {e['input_rel']}")
    print(f'  En attente de photo : {len(missing_entries)}')
    for m in missing_entries:
        print(f"    [--] {m['id']:30s} ({m['zone']:10s}) -> déposer dans staging/inputs/{m['id']}/reference.png")

    if args.pack:
        if not ready_entries:
            print('\n[WARN] Aucune photo prête : déposez au moins une image reference.png avant --pack.')
            return
        with tarfile.open(ARCHIVE_PATH, 'w:gz') as tar:
            tar.add(manifest_path, arcname='supratex_batch/manifest.json')
            if os.path.isfile(os.path.join(STAGING_DIR, 'run_batch_a100.sh')):
                tar.add(os.path.join(STAGING_DIR, 'run_batch_a100.sh'), arcname='supratex_batch/run_batch_a100.sh')
            for e in ready_entries:
                abs_img = os.path.join(STAGING_DIR, e['input_rel'])
                tar.add(abs_img, arcname=f"supratex_batch/{e['input_rel']}")
        size_mb = os.path.getsize(ARCHIVE_PATH) / (1024 * 1024)
        print(f'\n[PACK OK] Archive prête pour A100 : {ARCHIVE_PATH} ({size_mb:.2f} Mo, {len(ready_entries)} cible(s))')


if __name__ == '__main__':
    main()
