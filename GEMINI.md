# Lac de Cazaux-Sanguinet 3D — Instructions Gemini CLI

## Stack & Architecture
- **Frontend 3D** : Vanilla JavaScript (ES Modules) + **Three.js** + **Vite** (`npm run build` -> `dist/`).
- **Pages principales** :
  - `index.html` (`src/main.js`) : carte 3D complète du lac de Cazaux-Sanguinet (IGN LiDAR HD, BD ORTHO, OpenStreetMap, bathymétrie).
  - `jeu.html` (`src/jeuSanguinet.js`) : mode conduite/exploration à Sanguinet (circuit Tour Mairie, Grand Tour, circulation, audio Web Audio).
  - Pages dédiées : `sanguinet.html`, `ports.html`, `gourgue.html`, `caton.html`, `musee.html`.
- **Textures PBR** : packs Poliigon optimisés en WebP dans `public/textures/pbr/` via `tools/import_poliigon_textures.py` et chargés via `src/pbrTextures.js` (`applyPoliigonPbr`).
- **Quartiers HD** : `src/sanguinetCenter.js`, `src/sanguinetAssetsHD.js`, `src/rueEgliseSanguinet.js`, `src/cafeDuLac.js`, `src/museeDuLacBuilding.js`, `src/campingOreades.js`, `src/beaurivageProps.js`, `src/townSidewalks.js`, `src/roadsLayer.js`.

## Commandes courantes
- Build production : `npm run build`
- Aperçu local : `npx vite preview --port 5175 --host 127.0.0.1`
- Régénérer les textures PBR WebP : `python tools/import_poliigon_textures.py`

## Règles strictes
- **Ne jamais supprimer de fichiers** (`emptyOutDir: false` dans `vite.config.js`).
- **Ne jamais déployer sur Vercel ou Netlify** sans confirmation explicite de l'utilisateur.
- Sous Windows, préfixer les commandes réseau Node/CLI (Vercel, Netlify, npm) avec `$env:NODE_OPTIONS="--use-system-ca"` si nécessaire.
- Vérifier systématiquement `npm run build` après toute modification de code.
