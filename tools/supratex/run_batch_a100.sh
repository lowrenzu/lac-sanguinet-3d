#!/usr/bin/env bash
# ==============================================================================
# Batch SUPRA-Tex sur GPU Cloud Linux (A100 40/80 Go, H100 ou L4/RTX 24 Go)
# Projet : Lac de Cazaux-Sanguinet 3D — V2
#
# Prérequis sur l'instance Linux NVIDIA (CUDA 12.4 + Conda + git) :
#   export HF_TOKEN="hf_xxxxxxxxxxxxxxxxxxxxxxxxx"   # compte approuvé DINOv3 + RMBG-2
#   tar -xzf supratex_batch.tar.gz
#   bash supratex_batch/run_batch_a100.sh
#
# Sortie : outputs_supratex.tar.gz (à rapatrier puis importer via import_supratex_glb.py)
# ==============================================================================
set -euo pipefail

BATCH_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
WORK_ROOT="${SUPRATEX_WORKDIR:-$HOME/supra-tex-work}"
REPO_DIR="$WORK_ROOT/SUPRA-Tex"
MANIFEST="$BATCH_DIR/manifest.json"
OUT_DIR="$BATCH_DIR/outputs"
OUT_ARCHIVE="$BATCH_DIR/outputs_supratex.tar.gz"
ENV_NAME="${SUPRATEX_CONDA_ENV:-supra-tex}"

mkdir -p "$WORK_ROOT" "$OUT_DIR"

echo "=== [1/5] Vérification GPU & HF_TOKEN ==="
if ! command -v nvidia-smi >/dev/null 2>&1; then
  echo "ERREUR: nvidia-smi introuvable. Lancez ce script sur une VM Linux avec GPU NVIDIA."
  exit 1
fi
GPU_NAME="$(nvidia-smi --query-gpu=name --format=csv,noheader | head -n1)"
GPU_VRAM_MIB="$(nvidia-smi --query-gpu=memory.total --format=csv,noheader,nounits | head -n1 | tr -d ' ')"
echo "GPU détecté : $GPU_NAME (${GPU_VRAM_MIB} MiB VRAM)"

if [[ "${GPU_VRAM_MIB:-0}" -ge 36000 ]]; then
  VRAM_FLAG="--no-low-vram"
else
  VRAM_FLAG="--low-vram"
fi
echo "Politique mémoire sélectionnée : $VRAM_FLAG"

if [[ -z "${HF_TOKEN:-}" ]]; then
  echo "ERREUR: export HF_TOKEN='hf_...' requis (accès approuvé Meta DINOv3 + RMBG-2 sur Hugging Face)."
  exit 1
fi

echo "=== [2/5] Installation / mise à jour SUPRA-Tex ==="
if [[ ! -d "$REPO_DIR/.git" ]]; then
  git clone https://github.com/Supra-3D/SUPRA-Tex.git "$REPO_DIR"
fi
cd "$REPO_DIR"

# Initialise Conda si disponible
if [[ -f "$HOME/miniconda3/etc/profile.d/conda.sh" ]]; then
  source "$HOME/miniconda3/etc/profile.d/conda.sh"
elif [[ -f "/opt/conda/etc/profile.d/conda.sh" ]]; then
  source "/opt/conda/etc/profile.d/conda.sh"
fi

if ! conda env list | awk '{print $1}' | grep -qx "$ENV_NAME"; then
  conda create -n "$ENV_NAME" python=3.10 -y
fi
conda activate "$ENV_NAME"

if [[ ! -f "$REPO_DIR/.runtime_ready" ]]; then
  python scripts/install_runtime.py --conda
  # FlashAttention-2 recommandé sur A100/L4/3090/4090 (repli auto SDPA si échec)
  pip install flash-attn==2.8.3 --no-build-isolation || echo "[INFO] FlashAttention ignoré -> repli PyTorch SDPA"
  touch "$REPO_DIR/.runtime_ready"
fi

echo "=== [3/5] Authentification Hugging Face & préparation des poids ==="
hf auth login --token "$HF_TOKEN" || huggingface-cli login --token "$HF_TOKEN"
if [[ ! -f "$REPO_DIR/.models_ready" ]]; then
  python scripts/prepare_models.py --with-rmbg || python scripts/prepare_models.py
  python scripts/download_sprint_student.py || echo "[INFO] Sprint student optionnel ignoré"
  python scripts/check_runtime.py
  touch "$REPO_DIR/.models_ready"
fi

echo "=== [4/5] Inférence en lot SUPRA-Tex depuis $MANIFEST ==="
python - "$MANIFEST" "$BATCH_DIR" "$OUT_DIR" "$REPO_DIR" "$VRAM_FLAG" <<'PYEOF'
import json, os, subprocess, sys, time

manifest_path, batch_dir, out_dir, repo_dir, vram_flag = sys.argv[1:6]
with open(manifest_path, 'r', encoding='utf-8') as f:
    manifest = json.load(f)

items = manifest.get('items', [])
report = {'gpu_flag': vram_flag, 'started_at': time.strftime('%Y-%m-%d %H:%M:%S'), 'results': []}

for idx, item in enumerate(items, 1):
    aid = item['id']
    inp = os.path.join(batch_dir, item['input_rel'])
    out_glb = os.path.join(out_dir, f'{aid}.glb')
    work_dir = os.path.join(out_dir, f'{aid}_work')

    if os.path.isfile(out_glb) and os.path.getsize(out_glb) > 10000:
        print(f'[{idx}/{len(items)}] SKIP {aid} (déjà généré: {os.path.getsize(out_glb)/1024:.1f} Ko)')
        report['results'].append({'id': aid, 'status': 'skipped', 'glb': out_glb})
        continue

    if not os.path.isfile(inp):
        print(f'[{idx}/{len(items)}] MANQUANT {aid}: {inp}')
        report['results'].append({'id': aid, 'status': 'missing_input'})
        continue

    cfg_name = item.get('profile', 'sprint_g512_m1024.yml')
    cfg_path = os.path.join(repo_dir, 'configs', 'inference', cfg_name)
    use_refine = bool(item.get('refine', False))

    cmd = [
        sys.executable, 'infer.py',
        '--pipeline', 'supra3d/supra-tex',
        '--input', inp,
        '--output', out_glb,
        '--work-dir', work_dir,
        '--attention', 'auto',
        vram_flag,
        '--gutter',
    ]

    if use_refine:
        # --refine requiert l'atlas 4096 PNG par défaut (optimisé ensuite en WebP+Draco à l'import V2)
        cmd.extend(['--refine', '--decimation-target', str(max(40000, item.get('target_tris', 15000) * 3))])
    else:
        if os.path.isfile(cfg_path):
            cmd.extend(['--cfg', cfg_path])
        cmd.extend([
            '--texture-size', str(max(2048, item.get('max_tex_px', 2048))),
            '--texture-format', 'webp',
            '--decimation-target', str(max(25000, item.get('target_tris', 15000) * 2)),
        ])

    print(f'\n[{idx}/{len(items)}] RUN {aid} (refine={use_refine})')
    print('  CMD:', ' '.join(cmd))
    t0 = time.time()
    res = subprocess.run(cmd, cwd=repo_dir)
    dt = round(time.time() - t0, 1)

    ok = (res.returncode == 0 and os.path.isfile(out_glb))
    size_kb = round(os.path.getsize(out_glb) / 1024, 1) if ok else 0.0
    print(f'  -> {"OK" if ok else "FAIL"} ({dt}s, {size_kb} Ko)')
    report['results'].append({
        'id': aid,
        'status': 'ok' if ok else f'failed_rc_{res.returncode}',
        'seconds': dt,
        'raw_kb': size_kb,
    })

report['finished_at'] = time.strftime('%Y-%m-%d %H:%M:%S')
with open(os.path.join(out_dir, 'batch_report.json'), 'w', encoding='utf-8') as rf:
    json.dump(report, rf, ensure_ascii=False, indent=2)
PYEOF

echo "=== [5/5] Empaquetage des GLB générés ==="
tar -czf "$OUT_ARCHIVE" -C "$OUT_DIR" .
echo "Terminé : $OUT_ARCHIVE ($(du -h "$OUT_ARCHIVE" | cut -f1))"
echo "Rapatriez cette archive sous Windows puis lancez :"
echo "  python tools/supratex/import_supratex_glb.py --batch-dir tools/supratex/staging/outputs"
