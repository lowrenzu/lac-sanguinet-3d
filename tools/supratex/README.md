# Kit Batch SUPRA-Tex sur GPU Cloud (A100 / L4) — Lac de Cazaux-Sanguinet V2

Ce kit organise la génération **PBR relightable** par lots des **24 bâtiments et repères majeurs** autour du lac de Cazaux-Sanguinet (Port de Beaurivage, Caton, Pavillon, Port de l'Estey, Bourg de Sanguinet, Navarrosse, Ispe, Cazaux), puis leur recalage métrique IGN BD TOPO et compression Draco/WebP pour la V2.

> **Rappel d'architecture** : le socle du lac (5 800 ha, LiDAR HD IGN, bathymétrie 5 m, plages, routes, cadastre, forêts instanciées) reste généré localement à partir des données IGN réelles. SUPRA-Tex ne s'applique qu'aux **bâtiments et monuments isolés** afin d'obtenir des textures PBR haute netteté sans jamais dégrader les reliefs ni dépasser le budget de 2 048 Ko par GLB.

## Fichiers du kit
- `lake_targets.json` — Catalogue des 24 cibles sur 7 zones du lac (coordonnées monde, cotes IGN, budgets triangles/poids, profils SUPRA-Tex).
- `prepare_batch.py` — Crée `staging/inputs/<id>/`, pré-remplit les photos déjà disponibles (ex. `eglise_saint_sauveur`), vérifie la couverture et génère `supratex_batch.tar.gz`.
- `run_batch_a100.sh` — Script Linux clé en main (A100 40/80 Go ou L4/RTX 24 Go) qui installe SUPRA-Tex, télécharge les poids, génère tous les GLB en lot (reprise automatique si relancé) et crée `outputs_supratex.tar.gz`.
- `import_supratex_glb.py` — Script Blender headless qui recale chaque GLB sur ses cotes IGN, décime avec préservation des UV, supprime tout `KHR_materials_transmission`, compresse en Draco/WebP `<= 2 048 Ko` et génère le `_lod1.glb` si demandé.

---

## Prérequis (une seule fois)
1. Un compte **Hugging Face** avec un token en lecture (`HF_TOKEN=hf_...`).
2. Demander l'accès aux deux dépôts protégés utilisés par SUPRA-Tex :
   - **Meta DINOv3** (obligatoire)
   - **RMBG-2** (obligatoire pour les photos opaques JPG/PNG sans fond transparent)

---

## Étape 1 — Préparer les photos en local (Windows)
1. Initialisez l'arborescence de dépôt :
   ```powershell
   python tools/supratex/prepare_batch.py
   ```
2. Déposez vos photos de façade (vue 3/4 dégagée, idéalement lumière diffuse, nommées `reference.png` ou `reference.jpg`) dans les dossiers :
   `tools/supratex/staging/inputs/<id>/reference.png`
3. Empaquetez les cibles prêtes en une archive unique :
   ```powershell
   python tools/supratex/prepare_batch.py --pack
   ```
   *(Vous pouvez filtrer par zone, ex. `--zone beaurivage --pack`, ou par priorité `--priority 1 --pack`.)*

---

## Étape 2 — Lancer le Batch sur GPU Cloud (A100 ou L4)

### Option 1 : Google Cloud (GCE)
- **A100 40 Go (`a2-highgpu-1g`)** : ~18–25 s par bâtiment en profil Sprint (~15–25 min pour 24 bâtiments, ~3–4 $/h).
- **L4 24 Go (`g2-standard-8`)** : ~1–2 min par bâtiment avec `--low-vram` auto (~0,80 $/h, souvent plus simple en quota).

```powershell
# 1. Créer la VM (remplacez PROJET_GCP et ZONE selon votre quota)
gcloud compute instances create supratex-a100 `
  --project=PROJET_GCP --zone=europe-west4-a `
  --machine-type=a2-highgpu-1g `
  --accelerator=type=nvidia-tesla-a100,count=1 `
  --maintenance-policy=TERMINATE `
  --image-family=pytorch-latest-gpu --image-project=deeplearning-platform-release `
  --boot-disk-size=150GB

# 2. Envoyer l'archive et lancer le batch
gcloud compute scp tools/supratex/supratex_batch.tar.gz supratex-a100:~/ --project=PROJET_GCP --zone=europe-west4-a
gcloud compute ssh supratex-a100 --project=PROJET_GCP --zone=europe-west4-a --command="export HF_TOKEN='hf_VOTRE_TOKEN'; tar -xzf supratex_batch.tar.gz && bash supratex_batch/run_batch_a100.sh"

# 3. Rapatrier les GLB générés
gcloud compute scp supratex-a100:~/supratex_batch/outputs_supratex.tar.gz tools/supratex/staging/ --project=PROJET_GCP --zone=europe-west4-a

# 4. SUPPRIMER LA VM DÈS LA FIN (important pour stopper la facturation !)
gcloud compute instances delete supratex-a100 --project=PROJET_GCP --zone=europe-west4-a
```

### Option 2 : RunPod / Vast.ai (image PyTorch CUDA 12.4)
```bash
export HF_TOKEN="hf_VOTRE_TOKEN"
tar -xzf supratex_batch.tar.gz
bash supratex_batch/run_batch_a100.sh
# Télécharger supratex_batch/outputs_supratex.tar.gz puis arrêter le pod.
```

---

## Étape 3 — Importer et optimiser dans la V2 (Windows)
1. Extrayez `outputs_supratex.tar.gz` dans `tools/supratex/staging/outputs/`.
2. Lancez l'importateur Blender (recalage IGN + décimation + WebP/Draco + LOD1) :
   ```powershell
   python tools/supratex/import_supratex_glb.py --batch-dir tools/supratex/staging/outputs
   ```
   *(Ou pour un seul GLB récupéré depuis le Space Hugging Face :*
   `python tools/supratex/import_supratex_glb.py --id villa_beaurivage --src chemin\vers\villa.glb`*)*
3. Vérifiez le build et tous les budgets V2 :
   ```powershell
   $env:NODE_OPTIONS="--use-system-ca"
   npm run build
   npm run perf:check
   ```
4. Contrôlez visuellement chaque nouveau bâtiment dans `apercu_sanguinet.html`.
