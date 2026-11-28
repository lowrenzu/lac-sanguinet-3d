# Ville générée depuis les données IGN — Plan d'implémentation (v3, optimisé)

> **Pour les agents qui exécutent :** SOUS-SKILL REQUIS : superpowers:subagent-driven-development (recommandé) ou superpowers:executing-plans, tâche par tâche. Les étapes utilisent des cases `- [ ]`.

**Objectif :** générer automatiquement, sur la zone utile du lac, les bâtiments typés, la voirie à la vraie largeur, les trottoirs, la végétation réelle, le mobilier et les parkings, à partir des données IGN et du kit GLB existant. Les assets uniques sont réservés aux lieux remarquables.

**Architecture :**
- **Sur le PC :** un lot de scripts récupère les attributs BD TOPO et le LiDAR HD, puis écrit des fichiers compacts dans `public/data/city/`.
- **Dans le navigateur :** des modules purs dans `src/city/` (règles testables sans WebGL) décident du style, de la largeur, de l'essence et de l'emplacement.
- **Branchement :** les couches existantes consomment ces décisions. Sans données de ville, leur rendu reste identique à aujourd'hui.
- **Rendu :** BatchedMesh par matériau (repli InstancedMesh), visibilité par tuile de 500 m, deux couronnes de détail, calculs dans un Web Worker (voir O1 à O13).

**Stack :** Three.js r187, Vite 8, JavaScript ES modules, Node 22 (`node:test`, déjà utilisé dans `Sanguinet_Explorer/tests`), Python 3 (numpy, Pillow, scipy, déjà utilisés par `tools/extract_caton_trees.py`), WFS/WMS `data.geopf.fr`.

**Spec :** discussion du 2026-11-28 (« procédural guidé par les données + kit d'assets + assets uniques pour les lieux remarquables »), `PLAN_structures_3D.md`, `design.md`.

**Périmètre :** l'app web (`index.html`, `jeu.html`). Le projet Unreal est hors périmètre. `public/data/city/` pourra lui être exporté plus tard via `tools/export_unreal.py`.

## Ce qui a changé depuis la v1 (vérifié le 2026-11-28)

| Point | v1 | v2 (vérifié) |
| --- | --- | --- |
| `largeur_de_chaussee` | supposée en dm | **en mètres** : valeurs relevées 4 et 5,5, et parfois 0 sur 34 tronçons du bourg |
| Matériaux | libellés | **codes à 2 chiffres** (« 40 », « 10 », « 00 », « 06 », « 60 », « 14 »), souvent nuls quand l'usage est Indifférencié |
| Pente du toit (altitudes) | fiable | **peu fiable** : écart ridge − égout de 5,1 m pour une hauteur de 2,9 m → utilisée seulement comme indice |
| Nature végétation | supposée | **7 valeurs sur le secteur** : Haie (200), Bois (178), Forêt fermée de conifères (54), mixte (29), feuillus (25), Lande ligneuse (24), Forêt ouverte (15). Pas de Peupleraie |
| Usages bâti | supposés | **Résidentiel, Indifférencié, Annexe, Religieux** dominent. `construction_legere` vaut vrai pour environ 1 bâtiment sur 4 |
| MNH LiDAR | couche WMS supposée | **abandonné** : on garde MNS − MNT, déjà éprouvé par `extract_caton_trees.py` |
| Volume d'arbres | « ≤ 400 000 » | **mesuré** sur `sdf_i16.bin` : terre à moins de 300 m de la rive = 1 118 ha, à moins de 800 m = 2 421 ha. Densité pleine jusqu'à 300 m, éclaircie au-delà, plafond 300 000 |
| Format des arbres | JSON | **binaire par tuile** (9 octets par arbre) |
| Niveau de qualité | `tier` high/medium/low supposé | **n'existe pas** : `quality.state` expose `integrated` et `downgraded`. Le niveau est dérivé de ces champs |
| Styles de bâti | 4 styles inventés | **5 codes déjà dans le shader** (0 maison landaise … 4 église, `sceneObjects.js:581-588`). On les alimente et on en ajoute 2 |
| `compress_data.mjs` | « étendre si besoin » | **liste blanche et dossier racine seulement** : il faut l'étendre (tâche 2) |
| Terrains de sport | prévus | **retirés** : ils sont déjà rendus depuis OSM (`sanguinetForestLayer.js`) |
| Mesure | à la fin | **état de référence mesuré dès la tâche 1** |

## Optimisations intégrées (v3)

État du code relevé le 2026-11-28 : `BatchedMesh`, Web Worker, KTX2, meshopt et `addUpdateRange` ne sont utilisés nulle part dans `src/`. `cullByDistance`, `staticMerge.js`, `setTerrainDetail`, `shadowMap.autoUpdate` et `requestIdleCallback` sont déjà en place et doivent être réutilisés, pas dupliqués (`design.md` § Performance).

Toute nouvelle couche respecte ces règles. Chacune est vérifiée par la mesure de la tâche 12.

| # | Règle | Où | Gain visé |
| --- | --- | --- | --- |
| O1 | **Tous les arbres et le mobilier en `BatchedMesh`**, un par matériau (écorce, feuillage, mobilier). `sortObjects = false` (opaque). `perObjectFrustumCulled = false` : la visibilité est gérée **par tuile** avec `setVisibleAt`, recalculée à 4 Hz contre le frustum. Si `renderer.extensions.has('WEBGL_multi_draw')` vaut faux, repli sur une InstancedMesh par (modèle × LOD × tuile). | T6, T11 | 3 à 4 appels de dessin pour toute la végétation, au lieu d'un par modèle et par LOD |
| O2 | **Atlas unique pour le kit végétal** : écorce et feuillage de `pin_maritime_*`, `chene`, `ajonc_bruyere`, `fougere_aigle` réunis dans 2 textures 2048 (écorce, feuillage avec alpha), UV recalculées hors ligne par `tools/build_vegetation_atlas.mjs` (@gltf-transform, déjà utilisé par `optimize_glb.mjs`). Condition nécessaire de O1 (un matériau par lot). | T6 | 1 matériau par lot, moins de textures en mémoire |
| O3 | **Web Worker** `src/city/cityWorker.js` : décodage des tuiles binaires, échantillonnage du sol (copie de la grille de relief transférée une fois), calcul des matrices. Retour en `Float32Array` **transférable**. Le fil principal ne fait que `setMatrixAt` par tranches de 4 ms max (`requestIdleCallback`, repli `setTimeout`). | T6, T11 | aucune trame > 16 ms pendant le chargement des tuiles |
| O4 | **Hystérésis et cache** : une tuile entre dans une couronne à `seuil`, en sort à `seuil × 1,15`. Cache LRU de 24 tuiles décodées. Préchargement de la tuile suivante dans la direction de déplacement de la caméra. | T3, T6 | pas de rechargement en boucle à la frontière d'une couronne |
| O5 | **Ombres** : seuls les arbres de la couronne `full` projettent une ombre, via leur géométrie LOD1 (lot d'ombre séparé). Mise à jour de la carte d'ombre seulement quand l'ensemble des tuiles change, en s'appuyant sur le mécanisme `shadowMap.autoUpdate` déjà présent dans `main.js`. | T6 | passes d'ombre bornées |
| O6 | **Vent dans le shader** (`onBeforeCompile`, balancement du feuillage selon la hauteur du sommet). Aucune animation par le CPU. Comme les sommets bougent hors CPU, les sphères englobantes sont élargies de 1 m. | T6 | 0 ms CPU pour l'animation |
| O7 | **Compilation anticipée** : `await renderer.compileAsync(scene, camera)` une fois les couches de ville créées, pendant l'écran de chargement (`loadingUi.js`). | T6, T8 | pas de saccade au premier affichage |
| O8 | **Allocation zéro dans la boucle** : vecteurs, matrices et frustum alloués une fois dans `cityLayers.js`. | T6, T11 | pas de pics du ramasse-miettes |
| O9 | **GLB du kit compressés** : `node tools/optimize_glb.mjs` sur les nouveaux modèles et l'atlas (quantification et meshopt si disponible dans le pipeline, sinon Draco déjà servi par `public/draco/`). | T6, T11 | poids réseau |
| O10 | **Non sélectionnables** : les couches générées sont exclues des raycasts (calque dédié, `raycaster.layers`). | T6, T11 | coût du survol inchangé |
| O11 | **Bâtiments découpés par tuile de 500 m** (une géométrie fusionnée par tuile au lieu d'une seule pour la commune), pour que le frustum culling fonctionne. **Gardé seulement si la mesure le montre** : moins de triangles visibles sans plus de 10 appels de dessin supplémentaires. | T13 | triangles en vue rapprochée |
| O12 | **Couronne lointaine en imposteurs** : 2 quads croisés par arbre entre la limite `lod1` et 4 km, à partir d'un atlas d'imposteurs pré-rendu. **Gardé seulement si la mesure le montre**. | T13 | forêt visible au loin pour environ 2 triangles par arbre |
| O13 | **Textures du kit en KTX2** (ETC1S pour le feuillage, UASTC pour l'écorce), avec `KTX2Loader` et le transcodeur Basis copié dans `public/basis/`. **Gardé seulement si la mesure le montre** : mémoire GPU en baisse et chargement non dégradé. | T13 | mémoire GPU |

## Contraintes globales

- Ne jamais supprimer de fichier (GEMINI.md). On ajoute, on désactive par drapeau.
- Ne jamais déployer sans accord explicite.
- Aucun élément HD existant n'est modifié, remplacé ou déplacé : modules `caton.js`, `beaurivageProps.js`, `sanguinetVilleHD.js`, `campingOreades.js`, `sanguinetPortsProps.js`, `cafeDuLac.js`, `museeDuLacBuilding.js`, `leSherlockBuilding.js`, `placeMairieHD.js`, `rueEgliseSanguinet.js`, `rueGrandsLacs.js`, ainsi que les remplacements de `buildingFilters.js`. En cas de chevauchement, c'est `isInHdZone` qu'on corrige.
- `public/data/buildings.json` n'est **pas** régénéré. Les clés `cxDm,czDm` de `src/buildingFilters.js` doivent rester valides.
- Repère : `lat0/lon0` de `public/data/lake.json`, 1 unité = 1 m, entiers en décimètres. BBOX WFS dans l'ordre **lon,lat** (comme `ign_3d.py`). L'ordre lat,lon renvoie 0 objet.
- Le sandbox n'atteint pas `data.geopf.fr`. Tout ce qui passe par le réseau est regroupé dans `tools/run_city_data.cmd`, lancé une seule fois sur le PC.
- UI : `var(--glass-bg)` ou `var(--glass-bg-strong)`, 11 px pour les petits éléments du HUD, pas de néon. Relire `design.md` avant toute modification visible. Ne pas trancher les points de § « Non tranché ».
- Données de ville chargées en différé (`fetchT` des `.gz`), jamais par import statique. Les budgets JS par page de `check_perf_budget.mjs` sont inchangés.
- Après chaque tâche : `npm run test:city`, `npm run build`, `npm run perf:check`.
- « Commit » = `npm run sauvegarde -- "<message>"` (le `.git` local est cassé, cf. `tools/sauvegarde.mjs`).

### Schémas IGN vérifiés (DescribeFeatureType)

- `batiment` : `nature`, `usage_1`, `usage_2`, `construction_legere`, `nombre_d_etages`, `materiaux_des_murs`, `materiaux_de_la_toiture`, `hauteur`, `altitude_minimale_toit`, `altitude_maximale_toit`.
- `troncon_de_route` : `nature`, `importance`, `nombre_de_voies`, `largeur_de_chaussee`, `position_par_rapport_au_sol`, `urbain`, `fictif`.
- `zone_de_vegetation` : `nature`.
- `equipement_de_transport` : `nature`, `nature_detaillee`.
- Reste à confirmer à la tâche 2 : le libellé exact de `nature` pour les parkings, et la correspondance des chiffres des codes matériaux (affichage de l'histogramme, confrontation au descriptif `DC_BDTOPO_3-5.pdf`).

## Points de vigilance

1. **Clés de bâtiments.** Jointure par point-dans-polygone du centroïde existant, jamais par clé recalculée. Sinon l'église, la mairie et le Sherlock HD réapparaissent en double. Test : tâche 2.
2. **Attributs vides ou incohérents.** Largeur 0, étages 0, matériaux nuls, pente de toit supérieure à la hauteur. Attendu : valeur par défaut déterministe, jamais de `NaN`, et pour un bâtiment sans attribut le style actuel. Tests : tâches 5 et 8.
3. **BA 120 de Cazaux (ZICAD).** MNS et MNT en nodata. Attendu : aucun arbre tiré du nodata, semis de repli par nature de végétation. Test : tâche 4.
4. **Doublons avec les quartiers HD.** Caton, Beaurivage, ville HD, Oréades et ports. Un seul masque `isInHdZone`. Test : tâche 3.
5. **GPU intégré et mobile.** Plafond d'instances visibles par niveau, chargement tuile par tuile, cadence de mise à jour limitée. Mesuré : tâches 1 et 12.

---

## Structure des fichiers

| Fichier | Rôle |
| --- | --- |
| `tools/geo_frame.py` (nouveau) | `to_x(lon)`, `to_z(lat)`, `BBOX_LONLAT`, `load_grid(name)` : extraits de `ign_3d.py`, une seule source du repère. |
| `tools/ign_city.py` (nouveau) | WFS bâti, tronçons, végétation, parkings → `public/data/city/*.json`. |
| `tools/lidar_trees.py` (nouveau) | MNS − MNT tuilé sur la zone utile → `public/data/city/trees/<tx>_<tz>.bin` et `trees_index.json`. |
| `tools/run_city_data.cmd` (nouveau) | Une seule commande PC : `ign_city.py`, puis `lidar_trees.py`, puis `node tools/check_city_data.mjs`. |
| `tools/check_city_data.mjs` (nouveau) | Schémas, bornes, couverture, comptes. |
| `tools/compress_data.mjs` (modifié) | Gzip de `public/data/city/**` (`.json` et `.bin`). |
| `tools/measure_scene.mjs` (nouveau) | Instructions et format du relevé de perf (draw calls, triangles, FPS, Mo GPU) aux 3 points de vue. |
| `src/city/tiles.js` | Tuiles, couronnes LOD, niveau de qualité, masque HD. |
| `src/city/buildingStyles.js` | Attributs → code de style existant (0 à 4) ou nouveau (5, 6), forme du toit, étages. |
| `src/city/roadProfile.js` | Tronçon → largeur, trottoir, classe. |
| `src/city/vegetationRules.js` | Nature → essences, densité, sous-bois. |
| `src/city/furnitureRules.js` | Placement le long des voies et en bord de parc. |
| `src/city/treeTiles.js` | Décodage d'une tuile binaire d'arbres (pur). |
| `src/city/cityLayers.js` | Chargement, instanciation, LOD et mise à jour de la végétation et du mobilier. |
| `src/sceneObjects.js`, `src/roadsLayer.js`, `src/townSidewalks.js`, `src/main.js`, `src/jeuSanguinet.js` | Modifiés (détail par tâche). |
| `tests/city/*.test.mjs` | Tests `node:test`. `package.json` : `"test:city": "node --test tests/city/"`. |

---

## Tâche 1 : État de référence (avant toute modification)

**Fichiers :** créer `tools/measure_scene.mjs` et `docs/perf/2026-11-28-reference.md`.

**Interfaces :**
- Produit le relevé de référence auquel la tâche 12 se compare : par point de vue, `{ calls, triangles, geometries, textures, fpsMedian, fpsP5 }`. Les quatre premiers viennent de `renderer.info`, les FPS sont mesurés sur 10 s, caméra immobile puis en orbite.
- Trois points de vue fixes : Port de l'Estey, parvis de l'église (`RUE_EGLISE_CENTER`), plage de Caton. Mesures sur `index.html` et `jeu.html`.

- [ ] **Étape 1 :** `npm run build`, puis `npx vite preview --port 5175 --host 127.0.0.1`.
- [ ] **Étape 2 :** dans le navigateur intégré, aller aux 3 points de vue. Lire `renderer.info` par la console : exposer `window.__lac = { renderer, camera }` derrière `?debug=1`, dans `main.js` et `jeuSanguinet.js`. Prendre une capture par point de vue (`captures/ref_*.png`).
- [ ] **Étape 3 :** consigner les chiffres dans `docs/perf/2026-11-28-reference.md`.
- [ ] **Étape 4 :** `npm run sauvegarde -- "perf: état de référence avant ville générée"`

## Tâche 2 : Extraction BD TOPO

**Fichiers :** créer `tools/geo_frame.py`, `tools/ign_city.py`, `tools/check_city_data.mjs`, `tools/run_city_data.cmd`. Modifier `tools/compress_data.mjs`.

**Interfaces :**
- `city/buildings_attrs.json` : `{ "<cxDm>,<czDm>": [usage, natureBati, etages, murs, toit, riseDm, leger01] }`. Index dans `codes.json`, `-1` si nul. `riseDm` = (max − min toit) × 10, ou `-1`.
- `city/roads_bdtopo.json` : `[[natureIdx, importance, voies(-1 si nul), largeurDm(-1 si 0 ou nul), urbain01, [x0,z0,x1,z1…]dm], …]`. Exclus : `fictif` vrai, `position_par_rapport_au_sol` < 0.
- `city/vegetation_zones.json` : `[[natureIdx, [anneau dm…]], …]`. `city/parkings.json` : `[[anneau dm…], …]`.
- `city/codes.json` : `{ usage, nature_bati, murs, toit, nature_route, nature_veg, nature_equipement }`, valeurs brutes IGN.
- Taille estimée : `buildings_attrs` ≈ 270 Ko brut pour 7 739 entrées, ≈ 60 Ko gzip.

- [ ] **Étape 1 : validateur qui échoue.** `check_city_data.mjs` vérifie :
  - chaque clé de `buildings_attrs` existe dans `buildings.json`, et la couverture est ≥ 90 % ;
  - `largeurDm` est dans [-1, 300] ;
  - aucun `null` dans les tableaux ;
  - au moins 5 valeurs `nature_veg` distinctes ;
  - au moins un parking.

  `node tools/check_city_data.mjs` → ÉCHEC « public/data/city absent ».
- [ ] **Étape 2 : `ign_city.py`.**
  - Pagination de `ign_3d.py` (COUNT/STARTINDEX, 3 essais), BBOX en lon,lat.
  - Jointure des bâtiments : polygone WFS qui contient le centroïde existant, sinon le plus proche à moins de 3 m, sinon aucune entrée.
  - Afficher les histogrammes de `usage_1`, `nature`, `materiaux_des_murs`, `materiaux_de_la_toiture`, de `nature` (routes, végétation, équipements), et le taux de `riseDm` > `hauteur`.
- [ ] **Étape 3 : `compress_data.mjs`.** Parcourir `public/data/city/` récursivement et gzipper tout `.json` ou `.bin` modifié, en plus de la liste blanche actuelle (inchangée).
- [ ] **Étape 4 : `run_city_data.cmd`.** Enchaîne `python tools\ign_city.py`, `python tools\lidar_trees.py` (tâche 4 ; ignoré si absent), puis `node tools\check_city_data.mjs`. S'arrête à la première erreur.
- [ ] **Étape 5 : sur le PC.** Lancer `tools\run_city_data.cmd` → « OK », histogrammes affichés. Recopier les histogrammes dans le haut de `ign_city.py` (commentaire). Ils fixent les correspondances des tâches 5 et 7.
- [ ] **Étape 6 :** `npm run sauvegarde -- "data: attributs BD TOPO ville"`

## Tâche 3 : Tuiles, couronnes, niveau, masque HD

**Fichiers :** créer `src/city/tiles.js` et `tests/city/tiles.test.mjs`. Modifier `package.json`.

**Interfaces :**
- `TILE_M = 500` ; `tileKey(x, z) -> "tx_tz"` (floor).
- `cityTier({ integrated, downgraded }, isMobile) -> 'high' | 'medium' | 'low'` : `isMobile || integrated` → `low` ; `downgraded` → `medium` ; sinon `high`. Les entrées viennent de `quality.state` et du même `matchMedia` que `quality.js:30`.
- `ringFor(distM, tier) -> 'full' | 'lod1' | 'off'` : high 700 / 2 200 m ; medium 500 / 1 600 ; low 350 / 1 100.
- `MAX_VISIBLE_INSTANCES = { high: 60000, medium: 35000, low: 15000 }`.
- `isInHdZone(x, z) -> boolean` : union des emprises déjà couvertes par les modules HD. Rayons relevés dans les `clipFilter` de `caton.js`, `beaurivageProps.js`, `campingOreades.js`, `sanguinetVilleHD.js`, `sanguinetPortsProps.js`.

- [ ] **Étape 1 : tests.**
  - `tileKey(-1, 0) === "-1_0"`.
  - `cityTier({ integrated: true, downgraded: false }, false) === 'low'`.
  - `ringFor(699, 'high') === 'full'`, `ringFor(2200, 'high') === 'off'`, `ringFor(400, 'low') === 'lod1'`.
  - `isInHdZone(RUE_EGLISE_CENTER.x, RUE_EGLISE_CENTER.z) === true`, `isInHdZone(9000, 9000) === false`.
- [ ] **Étape 2 :** `npm run test:city` → ÉCHEC.
- [ ] **Étape 3 :** implémenter (pur, sans three).
- [ ] **Étape 4 :** `npm run test:city` → SUCCÈS.
- [ ] **Étape 5 :** `npm run sauvegarde -- "city: tuiles, couronnes, niveau, masque HD"`

## Tâche 4 : Arbres LiDAR tuilés (binaire)

**Fichiers :** créer `tools/lidar_trees.py`, `src/city/treeTiles.js`, `tests/city/treeTiles.test.mjs`.

**Interfaces :**
- **Zone utile :**
  - terre avec −300 m ≤ sdf < −1,5 m : densité pleine ;
  - terre avec −800 m ≤ sdf < −300 m : on garde les 40 % les plus hauts par cellule de 25 m ;
  - plus les bbox des bourgs de Sanguinet et Navarrosse, en densité pleine ;
  - `sdf_i16.bin` est stocké en dm.
- **Format `trees/<tx>_<tz>.bin` :** en-tête `'TRE1'` (4 octets) + `count` (uint32 LE), puis par arbre 9 octets :
  - `dx`, `dz` en uint16 (dm depuis le coin de la tuile, 0 à 5 000) ;
  - `h` en uint16 (cm) ;
  - `r` en uint8 (dm) ;
  - `nature` en uint8 (index `nature_veg`, 255 si inconnu) ;
  - `flags` en uint8 (bit 0 = issu du semis de repli).
- `trees_index.json` : `{ "<tx>_<tz>": count }`.
- `decodeTreeTile(arrayBuffer, tx, tz) -> { count, x: Float32Array, z, h, r, nature: Uint8Array, flags }`.
- Plafond : 300 000 arbres au total, ce qui fait environ 2,7 Mo brut répartis sur les tuiles.

- [ ] **Étape 1 : test du décodeur** sur un buffer construit dans le test (2 arbres) : coordonnées monde = `tx × 500 + dx / 10`, hauteur en mètres. En-tête invalide → exception `"TRE1 attendu"`.
- [ ] **Étape 2 :** `npm run test:city` → ÉCHEC, puis implémenter `treeTiles.js`, puis SUCCÈS.
- [ ] **Étape 3 : `lidar_trees.py`.**
  - Algorithme de `extract_caton_trees.py` : MNS − MNT au pas de 1 m par requêtes WMS de 500 × 500 px, maxima locaux.
  - Exclusions : emprises bâties, eau, chaussées (largeur/2 + 1 m, depuis `roads_bdtopo.json`).
  - Nature attribuée par point-dans-polygone de `vegetation_zones.json`.
  - Nodata : une cellule nodata ne donne aucun maximum. Une tuile nodata à plus de 50 % reçoit un semis de Poisson aux densités de la tâche 5 (recopiées dans le script), graine `hash(tileKey)`, `flags` = 1.
- [ ] **Étape 4 :** étendre `check_city_data.mjs` :
  - `h` dans [2, 45] m ;
  - aucun arbre dans une emprise bâtie (échantillon de 2 000) ;
  - total ≤ 300 000 ;
  - chaque tuile de l'index existe.
- [ ] **Étape 5 :** sur le PC, `tools\run_city_data.cmd` → OK. Noter le total et le temps d'exécution.
- [ ] **Étape 6 :** `npm run sauvegarde -- "data: arbres LiDAR tuilés binaires"`

## Tâche 5 : Règles de végétation

**Fichiers :** créer `src/city/vegetationRules.js` et `tests/city/vegetationRules.test.mjs`.

**Interfaces** (valeurs relevées sur le secteur, à confirmer par l'histogramme de la tâche 2) :
- `speciesFor(natureVeg, rand01) -> { model, lod1Model, scale: [min, max] } | null` :

  | Nature | Essence |
  | --- | --- |
  | Forêt fermée de conifères, Forêt ouverte | `pin_maritime_{a,b,c}` (tiers de `rand01`) |
  | Forêt fermée de feuillus | `chene` |
  | Forêt fermée mixte, Bois | 65 % pin, 35 % chêne |
  | Haie | `chene`, échelle 0,45 à 0,7 |
  | Lande ligneuse | `null` (sous-bois seul) |
  | inconnue | pin |

  Les modèles sont les fichiers existants `public/models/<nom>_lod0.glb` et `_lod1.glb`.
- `understoryFor(natureVeg) -> [{ model, perHa }]` : Lande ligneuse → `ajonc_bruyere` 400, `fougere_aigle` 250 ; forêts et Bois → `fougere_aigle` 150 ; Haie → `ajonc_bruyere` 900 ; sinon `[]`.
- `fallbackDensityPerHa(natureVeg)` : conifères 320, Forêt ouverte 120, feuillus 200, mixte et Bois 260, Haie 0, Lande ligneuse 0.

- [ ] **Étape 1 : tests.**
  - `speciesFor('Forêt fermée de conifères', 0.1).model === 'pin_maritime_a_lod0'`.
  - `speciesFor('Bois', 0.9).model === 'chene_lod0'`.
  - `speciesFor('Haie', 0.5).scale[1] === 0.7`.
  - `speciesFor('Lande ligneuse', 0.5) === null`.
  - `speciesFor('xyz', 0.5).model` commence par `pin_maritime_`.
  - `fallbackDensityPerHa('Haie') === 0`.
- [ ] **Étape 2 :** ÉCHEC, puis implémenter, puis SUCCÈS.
- [ ] **Étape 3 :** `npm run sauvegarde -- "city: règles de végétation"`

## Tâche 6 : Couche de végétation instanciée (premier rendu visible)

**Fichiers :** créer `src/city/cityLayers.js`. Modifier `src/decorAssets.js` (ajout des modèles à `USED_DECOR_MODELS`), `src/main.js` (près de la ligne 762) et `src/jeuSanguinet.js` (près de la ligne 1214).

**Interfaces :**
- Consomme les tâches 3, 4 et 5, ainsi que `loadDecorModels()`, qui renvoie `{ nom: BufferGeometry }` mis en cache.
- `createCityLayers(scene, { sampleGroundYAt, getQualityState, isMobile, fetcher = fetchT, models }) -> { update(camera), setVisible(bool), dispose(), stats() }`. `stats()` renvoie `{ tilesLoaded, instancesVisible, drawCalls }`.
- Rendu selon O1 à O10 : `BatchedMesh` par matériau (écorce, feuillage, ombre), capacité = `MAX_VISIBLE_INSTANCES[tier]`, visibilité par tuile. Calculs dans `cityWorker.js` (O3). `update` limité à 4 Hz. Au plus 2 tuiles chargées en parallèle, annulation si la tuile sort de la couronne.
- Le worker reçoit `{ type: 'tile', key, buffer }` et répond `{ type: 'tile', key, matrices: Float32Array, modelIds: Uint16Array, lods: Uint8Array }`, en transférables.
- Préalable de la tâche : `tools/build_vegetation_atlas.mjs` (O2) produit `public/models/city/veg_bark.glb`, `veg_leaf.glb` et leurs atlas. Les GLB d'origine restent intacts.
- Arbres en zone HD ignorés. `sanguinet_forest_trees.json` (18 500 arbres tirés au hasard dans les polygones OSM) reste affiché seulement hors de la zone couverte par `trees_index.json`.

- [ ] **Étape 1 :** brancher derrière `const CITY_GEN = true`. Rien n'est chargé si `trees_index.json` est absent (404 → couche vide, pas d'erreur).
- [ ] **Étape 2 :** contrôle visuel aux 3 points de vue de la tâche 1. Attendu : aucun arbre en double en zone HD, ni sur une chaussée, un toit ou dans l'eau. La BA 120 est boisée.
- [ ] **Étape 3 :** relevé `renderer.info` et FPS, comparé à la référence. Arrêt et correction si l'un des seuils est dépassé :
  - plus de **6** appels de dessin ajoutés (ombres comprises) ;
  - plus de 8 % de FPS en moins en `high` ;
  - une trame de plus de 33 ms pendant un survol continu de 30 s (onglet Performance de Chrome) ;
  - plus de 2 ms de CPU par trame dans `cityLayers.update`.
- [ ] **Étape 4 :** `npm run build`, `npm run perf:check`.
- [ ] **Étape 5 :** `npm run sauvegarde -- "city: végétation LiDAR instanciée"`

## Tâche 7 : Règles de style du bâti

**Fichiers :** créer `src/city/buildingStyles.js` et `tests/city/buildingStyles.test.mjs`.

**Interfaces :**
- `styleFor(row | undefined, codes, { h, polyArea, hEave, hip }) -> { styleCode: 0..6, roof: 'hip' | 'terrasse' | 'appentis', floors }`.
- Sans `row`, l'heuristique actuelle est recopiée à l'identique depuis `sceneObjects.js:584-588` : 3 si toit plat et surface ≥ 450, 2 si égout ≥ 6,4 ou h ≥ 8, 1 si surface ≥ 360, sinon 0. Toit : `hip` si `hip` vaut vrai, sinon `terrasse`.
- Avec `row`, dans l'ordre :
  1. `nature_bati` ∈ {Eglise, Chapelle} → 4.
  2. `leger01` = 1, ou `usage` = Annexe et h < 3,5 → **6** (annexe bois), toit `appentis`.
  3. `usage` ∈ {Industriel, Agricole} → **5** (bardage métallique), toit `appentis` si surface < 300, sinon `terrasse`.
  4. `usage` = Commercial et services → 3 si surface ≥ 200, sinon 1.
  5. `usage` = Sportif → 3.
  6. Sinon, l'heuristique sans `row`.
- **Toit plat forcé** seulement si `0 ≤ riseDm < 6` **et** usage ≠ Résidentiel (la pente IGN n'est qu'un indice).
- `floors` = `nombre_d_etages` s'il est > 0, sinon `max(1, round(h / 3))`.

- [ ] **Étape 1 : tests.** Un cas par règle, plus :
  - sans `row`, résultat identique à l'heuristique pour 5 jeux de données représentatifs ;
  - Résidentiel avec `riseDm = 2` → toit `hip` ;
  - `etages = 0` et h = 7 → `floors === 2`.
- [ ] **Étape 2 :** ÉCHEC, puis implémenter, puis SUCCÈS.
- [ ] **Étape 3 :** `npm run sauvegarde -- "city: règles de style du bâti"`

## Tâche 8 : `createIGNBuildings` piloté par les attributs

**Fichiers :** modifier `src/sceneObjects.js` (signature ligne 367, calcul `styleCode` lignes 581 à 589, shader de façade vers la ligne 793), `src/main.js:636`, `src/caton.js:590`, `src/gourgue.js:608`.

**Interfaces :**
- `createIGNBuildings(scene, { …existant, attrs = null, codes = null })`.
- `styleCode` vient de `styleFor`. Le shader de façade reçoit 2 nouveaux styles : 5 (bardage acier gris clair à nervures verticales, sans volets) et 6 (planches de pin grisé verticales). Teintes sobres, cohérentes avec `building_tints.json`. Les teintes relevées par bâtiment restent prioritaires.
- `appentis` : nouvelle fonction `pushShedRoof(rc, yEave, rise, overhang, relM, edgeBlend, cx, cz)`, avec le même repère `rc` que `pushHipRoof`, une seule pente vers le côté long, et le code `-2`.

- [ ] **Étape 1 : instantané.** Test : `attrs = null` sur les 300 premiers bâtiments → nombre de sommets et somme des positions identiques à `tests/city/fixtures/buildings_baseline.json` (généré avant modification). Il faut extraire la construction de géométrie dans `buildIGNBuildingsGeometry(...)`, exportée et sans dépendance au DOM, pour la tester sous node.
- [ ] **Étape 2 :** test avec `attrs` : même nombre de bâtiments, aucun `NaN`, au moins un `styleCode` 5 ou 6 produit.
- [ ] **Étape 3 :** implémenter.
- [ ] **Étape 4 :** contrôle visuel. Zone d'activité : bardage et toits plats ou en appentis. Bourg : tuiles canal. Église HD toujours seule. Capture de comparaison avec la référence.
- [ ] **Étape 5 :** build, `perf:check`, puis `npm run sauvegarde -- "city: bâtiments typés"`

## Tâche 9 : Largeur réelle des voies

**Fichiers :** créer `src/city/roadProfile.js` et `tests/city/roadProfile.test.mjs`. Modifier `src/roadsLayer.js:685` (`buildRibbonLayer`) et `:1229` (`createRoadsAndCycleways`).

**Interfaces :**
- `profileFor(row, codes) -> { widthM, sidewalk, cls }`.
- `widthM` = `largeurDm / 10` si `largeurDm > 0`. Sinon, table par nature :
  - Route à 2 chaussées : 7,0 ;
  - Route à 1 chaussée : 3,0 × max(1, voies) ;
  - Bretelle : 4,0 ;
  - Route empierrée : 3,0 ;
  - Chemin : 2,5 ;
  - Sentier : 1,2 ;
  - Piste cyclable : 2,0 ;
  - autre : 4,0.

  Bornes [1, 20].
- `sidewalk` = `urbain01` et nature ∈ {Route à 1 chaussée, Route à 2 chaussées}.
- `buildRibbonLayer` accepte `width` sous forme de nombre ou de fonction `(i) => number`. Les appels existants ne changent pas.
- `createRoadsAndCycleways(…, { data, bdtopo = null, codes = null })` : chaque polyligne OSM `main`, `local` ou `service` prend la largeur du tronçon BD TOPO le plus proche (distance moyenne < 4 m, index par cellules de 100 m). Sinon, la largeur de classe actuelle s'applique.

- [ ] **Étape 1 : tests.**
  - `largeurDm` 55 → 5,5 m.
  - `largeurDm` −1, Route à 1 chaussée, voies 2 → 6,0.
  - voies −1 → 3,0.
  - nature inconnue → 4,0.
  - `largeurDm` 300 → 20.
  - `urbain01` 0 → `sidewalk === false`.
- [ ] **Étape 2 :** ÉCHEC, puis implémenter, puis SUCCÈS.
- [ ] **Étape 3 :** contrôle visuel. La D652 est plus large que les rues résidentielles. Aucun trou aux jonctions (`detectRoadJunctions`).
- [ ] **Étape 4 :** build, puis `npm run sauvegarde -- "city: largeurs de voies BD TOPO"`

## Tâche 10 : Trottoirs sur les voies urbaines

**Fichiers :** modifier `src/townSidewalks.js:160`.

**Interfaces :** `createTownSidewalks(…, { roadsData, buildingsData, bdtopo = null, codes = null })`. Si `bdtopo` est fourni, un trottoir de 1,6 m est posé de part et d'autre de chaque tronçon `sidewalk`, décalé de `widthM / 2`, et interrompu dans les emprises bâties (`pointInPoly` existant) et en zone HD.

- [ ] **Étape 1 : tests.** Tronçon synthétique de 100 m : 2 bandes. Avec un bâtiment à gauche : bande gauche interrompue. Avec `bdtopo = null` : sortie identique à l'actuelle.
- [ ] **Étape 2 :** implémenter.
- [ ] **Étape 3 :** contrôle visuel à Navarrosse.
- [ ] **Étape 4 :** `npm run sauvegarde -- "city: trottoirs voies urbaines"`

## Tâche 11 : Mobilier, parkings, interrupteur

**Fichiers :** créer `src/city/furnitureRules.js` et `tests/city/furnitureRules.test.mjs`. Modifier `src/city/cityLayers.js` et le panneau de contrôle de `index.html` / `src/main.js`.

**Interfaces :**
- `placeAlong(polyline, { spacingM, offsetM, side, seed }) -> [{ x, z, yaw }]`. Déterministe, pas de point à moins de 4 m d'une jonction.
- Règles :
  - `lampadaire` tous les 28 m, des deux côtés, sur voie `sidewalk` ;
  - `poubelle` tous les 120 m, côté droit ;
  - `banc` tous les 40 m en bord de `sanguinet_parks.json` ;
  - rien en zone HD ni dans une emprise bâtie.
- Parkings :
  - surfaces BD TOPO (`parkings.json`), sans celles qui recouvrent à plus de 50 % un parking OSM déjà rendu ;
  - drapées via `buildDrapedPolygons`, avec la texture parking existante ;
  - voitures `sanguinet_cars_lod1.glb` sur 35 % des places (2,5 × 5 m dans l'axe de `dominantPolyFrame`), couronne `full` seulement.
- Interrupteur « Ville générée » dans le panneau existant, construit comme les interrupteurs voisins (`src/buttonSystem.css`, `var(--glass-bg)`, 11 px).

- [ ] **Étape 1 : tests.**
  - Ligne droite de 100 m, espacement 28 m → 4 points par côté.
  - yaw parallèles à la voie.
  - Même graine → même sortie.
  - Polyligne de 3 m → `[]`.
- [ ] **Étape 2 :** ÉCHEC, puis implémenter, puis SUCCÈS.
- [ ] **Étape 3 :** relire `design.md` § Arrondis et boutons, puis ajouter l'interrupteur.
- [ ] **Étape 4 :** contrôle visuel : aucun lampadaire sur une chaussée ni dans un bâtiment.
- [ ] **Étape 5 :** build, `perf:check`, puis `npm run sauvegarde -- "city: mobilier, parkings, interrupteur"`

## Tâche 12 : Assets uniques, budget données, mesure finale

**Fichiers :** créer `src/city/heroAssets.js`. Modifier `tools/check_perf_budget.mjs`. Créer `docs/perf/<date>-ville-generee.md`.

**Interfaces :**
- `HERO_ASSETS = [{ key: 'cxDm,czDm', glb, lods: [], label }]`, `isHeroBuilding(b) -> boolean`. Le registre sert **aux nouveaux** lieux issus de la photogrammétrie : les remplacements actuels de `buildingFilters.js` restent où ils sont.
- `BUDGETS.maxCityDataGzKB = 600` pour la somme gzip de `public/data/city/*.gz` hors `trees/`. `BUDGETS.maxTreeTileGzKB = 120` par tuile.

- [ ] **Étape 1 :** test : `isHeroBuilding` est vrai pour une clé du registre, faux sinon.
- [ ] **Étape 2 :** ajouter les budgets, puis `npm run build` et `npm run perf:check` → OK.
- [ ] **Étape 3 : mesure finale** avec le protocole de la tâche 1, ville générée activée puis désactivée, en `high` et en `low` (forcer `cityTier` par `?tier=low`). Critères de réussite, comparés à la référence :
  - `high` : au plus **15** appels de dessin ajoutés et au plus 10 % de FPS en moins ;
  - `low` : FPS médian ≥ 30 ;
  - aucune trame > 33 ms pendant 30 s de survol ;
  - aucune page ne dépasse son budget JS ;
  - `renderer.info.memory.textures` : au plus 6 textures ajoutées.
- [ ] **Étape 4 :** consigner dans `docs/perf/`, puis `npm run sauvegarde -- "city: assets uniques, budgets, mesure finale"`

## Tâche 13 : Optimisations validées par la mesure (O11, O12, O13)

**Fichiers :** modifier `src/sceneObjects.js` (découpage par tuile dans `buildIGNBuildingsGeometry`). Créer `tools/bake_impostors.html` (page locale de pré-rendu, 4 essences × 8 angles → `public/models/city/impostors.webp`) et `src/city/impostors.js`. Ajouter `public/basis/` (transcodeur fourni par `three/examples/jsm/libs/basis/`).

**Interfaces :**
- `buildIGNBuildingsGeometry(..., { chunkM = 0 })` : `0` = comportement actuel (une géométrie). `500` = une géométrie par tuile, même matériau. Chaque morceau a sa propre sphère englobante.
- `createImpostorLayer({ atlas, tier }) -> { setTiles(keys), dispose() }` : un `InstancedMesh` de quads croisés, couronne `lod1 × 1,15` à 4 000 m (`off` en `low`).

- [ ] **Étape 1 :** pour chacune des optimisations O11, O12 et O13, prise séparément : implémenter derrière un drapeau, mesurer avec le protocole de la tâche 1, et consigner « avant / après » dans `docs/perf/`.
- [ ] **Étape 2 :** garder le drapeau à `true` seulement si le critère de la ligne O11, O12 ou O13 est atteint. Sinon, le laisser à `false`, noter la raison, et ne rien supprimer.
- [ ] **Étape 3 :** test de O11 : avec `chunkM = 500`, la somme des sommets de tous les morceaux est égale à celle de l'instantané de la tâche 8.
- [ ] **Étape 4 :** build, `perf:check`, puis `npm run sauvegarde -- "city: optimisations validées par mesure"`

## Tâche 14 : Textures photo réelles sur les bâtiments générés

**Constat (relevé le 2026-11-28) :** les packs de `C:\IA\3D\Textures` sont déjà convertis en WebP 1024 dans `public/textures/pbr/` par `tools/import_poliigon_textures.py` (`stucco`, `steel_galva`, `brick_light`, `concrete_wall`, `stone`, `zinc`, `wood_shingle`…). Mais seuls les modules HD les utilisent via `applyPoliigonPbr` (`src/pbrTextures.js`). `createIGNBuildings` n'en utilise aucun : ses façades sont 100 % procédurales. Les packs d'usure `DirtWindowStains005`, `SmudgesLarge001` et `ScratchesLight001` ne sont pas encore importés.

**Fichiers :** modifier `tools/import_poliigon_textures.py` (ajout de l'atlas et des salissures, sans toucher aux entrées existantes) et le shader de façade et de toit de `src/sceneObjects.js`. Créer `src/city/facadeAtlas.js`, `tests/city/facadeAtlas.test.mjs` et `C:\IA\3D\Textures\CREDITS_CC0.md`.

**Étape préalable : compléter le dossier de textures (2 manques).** Le dossier ne contient ni tuile canal, ni bardage en planches de bois. Télécharger dans `C:\IA\3D\Textures\`, au format PBR 2K (couleur, normale, rugosité) :
- une texture de **tuiles canal en terre cuite** (tuile romaine ou « canal », teinte orangée patinée, typique des Landes) ;
- une texture de **bardage vertical en planches de bois** grisé.

Sources autorisées, dans l'ordre : Poly Haven, ambientCG, ShareTextures. **Licence CC0 uniquement**, vérifiée sur la page de la texture. Noter pour chacune le nom, l'URL et la licence dans `CREDITS_CC0.md`. Si aucune texture CC0 qui convient n'est trouvée, garder les toits procéduraux et `wood_shingle`, et le noter.

**Interfaces :**
- Nouvelles sorties de l'import, à partir des WebP déjà produits et des 2 nouveaux packs :
  - `public/textures/pbr/facade_atlas_albedo.webp`, `facade_atlas_normal.webp`, `facade_atlas_rough.webp` : 3072 × 2048, grille de 3 × 2 cases de 1024 ;
  - **les salissures** (`DirtWindowStains005` + `SmudgesLarge001`, en niveaux de gris) sont rangées dans le **canal alpha** de `facade_atlas_rough.webp`, ce qui évite une texture de plus.
- Correspondance exportée par `src/city/facadeAtlas.js` :
  - `FACADE_TILE = { 0: 0, 1: 0, 2: 0, 3: 3, 4: null, 5: 1, 6: 2 }` ;
  - `ROOF_TILE = 4`.

  `null` = rendu actuel inchangé (l'église a son propre GLB HD).

  | Case | Texture | Usage |
  | --- | --- | --- |
  | 0 | `stucco` | styles 0, 1, 2 : crépi landais |
  | 1 | `steel_galva` | style 5 : bardage |
  | 2 | bardage planches CC0 (sinon `wood_shingle`) | style 6 : annexe bois |
  | 3 | `concrete_wall` | style 3 : halle commerciale |
  | 4 | tuile canal CC0 | toits à 4 pans et appentis (code `-2`) |
  | 5 | `zinc` | toits-terrasses (code `-1`) : rives et acrotères |
- **Toits :** UV = (abscisse le long de l'égout, distance le long de la pente), déduites de la position monde et de la normale du pan. Une répétition tous les 1,5 m. La teinte de toit actuelle et `building_tints.json` multiplient la texture.
- **Dans le shader** (`onBeforeCompile` existant) :
  - UV monde : façades en (u = abscisse le long du mur, v = y), 1 répétition tous les 3 m, lues dans la case de l'atlas avec 8 px de marge contre les fuites au mipmap ;
  - albédo de la texture **multiplié** par la teinte actuelle : `building_tints.json` reste prioritaire et les volets ou ouvertures procéduraux restent dessinés par-dessus ;
  - normal et rugosité de la case appliquées ;
  - salissures (alpha de l'atlas de rugosité) appliquées en bas de mur (0 à 0,8 m) et sous l'égout, intensité 0,25 ;
  - variation par bâtiment : décalage d'UV et teinte légèrement variée à partir du `seed` existant, pour que deux maisons voisines ne soient jamais identiques.
- Une seule matière, 3 textures ajoutées (les 3 atlas), comptées dans le plafond de 6 de la tâche 12 avec l'atlas végétal (2).
- Fondu vers le rendu procédural au-delà de 600 m (`smoothstep` sur la distance caméra), pour éviter le moiré au loin et économiser du remplissage.
- En `low`, normal et rugosité désactivés par un `#define` : seul l'albédo est conservé.

- [ ] **Étape 1 : test.** `FACADE_TILE[5] === 1`, `FACADE_TILE[4] === null`, `ROOF_TILE === 4`. Chaque valeur non nulle est dans [0, 5]. Les 3 fichiers de l'atlas existent après import et mesurent 3072 × 2048 (lecture de l'en-tête WebP).
- [ ] **Étape 2 :** télécharger les 2 textures CC0 (étape préalable), étendre l'import, lancer `python tools/import_poliigon_textures.py`, puis vérifier les 3 nouveaux fichiers.
- [ ] **Étape 3 :** implémenter le shader. L'instantané de géométrie de la tâche 8 ne doit pas changer : on ne touche qu'aux fragments.
- [ ] **Étape 4 :** contrôle visuel aux 3 points de vue, plus la zone d'activité :
  - crépi visible de près ;
  - aucune couture visible entre les cases ;
  - teintes cohérentes avec avant ;
  - pas de scintillement au loin.

  Capture avant / après.
- [ ] **Étape 5 :** mesure avec le protocole de la tâche 1. Au plus 5 % de FPS en moins en `high`, et `low` reste ≥ 30 FPS. Sinon, réduire l'atlas à 1536 × 1024 (cases de 512) et mesurer à nouveau. Si c'est encore trop, garder seulement l'albédo.
- [ ] **Étape 6 :** refaire la mesure finale de la tâche 12, avec tout activé, et mettre à jour le rapport final.
- [ ] **Étape 7 :** build, `perf:check`, puis `npm run sauvegarde -- "city: textures photo sur façades et toits"`

## Tâche 15 : Passe de réalisme et de cohérence (direction artistique)

**But :** un rendu superbe, aussi réaliste que possible, sans aucune rupture entre ce qui est généré, les décors HD, le terrain, l'ortho et la lumière.

**Constat (relevé le 2026-11-28) :**
- `building_tints.json` ne contient que **209** couleurs relevées, pour 7 739 bâtiments : 97 % des toits n'ont pas leur vraie couleur.
- Les orthophotos de l'app couvrent déjà la zone : `ortho_sanguinet` (3,7 km), `ortho_north`, `ortho_south`, `ortho_ports`, et `ortho_wide` (21 km).
- Photos de référence disponibles : `Photosdulac/beau_rivage` (16), `plage_caton` (20), `camping_oreades` (4).
- L'éclairage est centralisé dans `src/environment.js` : préréglages d'heure, soleil `DirectionalLight`, `HemisphereLight`, environnement PMREM, brouillard, exposition.

**Fichiers :** créer `tools/extract_roof_colors.py`, `public/data/city/roof_colors.json`, `src/city/realism.js`, `tests/city/realism.test.mjs` et `docs/perf/realisme-checklist.md`. Modifier `src/sceneObjects.js` (lecture des couleurs) et `src/city/cityLayers.js` (variations de végétation).

**Interfaces et règles :**

1. **Vraie couleur de chaque toit, prise sur l'ortho.**
   - `extract_roof_colors.py` : pour chaque bâtiment de `buildings.json`, prendre la **médiane** des pixels de l'ortho la plus détaillée qui le couvre, à l'intérieur de l'emprise réduite de 1 m. On exclut ainsi les bords, les ombres portées et les arbres qui surplombent : on ignore les pixels de luminance < 18 % et les pixels « vert végétal ».
   - Sortie : `{ "<cxDm>_<czDm>": "#rrggbb" }`, avec les mêmes clés que `building_tints.json`.
   - `building_tints.json` reste **prioritaire** (relevés manuels).
   - Correction de l'ortho vers l'albédo : on retire l'ombre et l'atmosphère avec un gain de luminance borné à ×1,35, et on limite la saturation à 0,55 pour éviter les toits fluo.
   - Pas de réseau nécessaire : les orthos sont déjà dans `public/data/`.
2. **Façades crédibles pour les Landes.** `facadePalette(seed, styleCode) -> '#rrggbb'`, tirage pondéré dans une palette réaliste :

   | Teinte | Proportion |
   | --- | --- |
   | blanc cassé | 45 % |
   | crème | 25 % |
   | sable clair | 15 % |
   | gris perle | 10 % |
   | ocre très pâle | 5 % |

   Le style 5 est en gris acier, le style 6 en bois grisé. Volets : rouge basque, vert pin, bleu-gris, bois, comme le style 0 existant. Jamais de couleur saturée au-delà de 0,45.
3. **Ancrage au sol (rien ne flotte, rien ne s'enfonce).**
   - Chaque bâtiment reçoit un **soubassement** descendu jusqu'au point le plus bas du terrain sous son emprise, avec une teinte de soubassement plus sombre.
   - **Ombre de contact** (occlusion) au pied des murs, des arbres et du mobilier : dégradé de 0,6 m dans le shader de façade, et un disque d'ombre douce sous chaque arbre, instancié dans le même lot.
   - **Tolérance :** aucun objet à plus de 5 cm au-dessus ni à plus de 10 cm sous le sol, vérifié sur 500 échantillons.
4. **Cohérence de lumière.**
   - Aucun nouvel éclairage. Tous les nouveaux matériaux sont des `MeshStandardMaterial` (ou dérivés par `onBeforeCompile`), qui reçoivent le soleil, l'hémisphère, l'environnement PMREM, le brouillard et les ombres de `environment.js`.
   - Ils réagissent aux préréglages d'heure (matin, après-midi, coucher), comme les décors HD.
   - Les fenêtres reflètent l'environnement (rugosité 0,08, métal 0) et s'allument légèrement au coucher, au même rythme que les décors HD s'ils le font déjà.
5. **Cohérence d'échelle.** Hauteur sous plafond de 2,8 m par étage, portes de 2,1 m, voitures de 4,2 à 4,6 m, lampadaires de 6 à 8 m, et hauteur des arbres = hauteur LiDAR. Le test vérifie la hauteur de la boîte englobante de chaque modèle du kit, mis à l'échelle.
6. **Végétation naturelle.**
   - Rotation aléatoire, échelle ±15 %, inclinaison ≤ 4°, et variation de teinte ±4 %, avec la même graine par arbre.
   - **Teinte moyenne des cimes calée sur l'ortho de chaque tuile** : on mesure la couleur moyenne de la canopée sur l'ortho, et on décale la teinte du feuillage de la tuile vers celle-ci, sans dépasser ±10 %.
   - Sous les pins, le sol prend une teinte « aiguilles » brun-roux, dans un rayon égal au rayon de cime.
7. **Transition HD / généré invisible.** Le long de la frontière `isInHdZone`, on utilise les **mêmes jeux de textures** que les modules HD (`stucco`, `wood_shingle`, `zinc`…), une palette compatible, et la même densité d'arbres de part et d'autre (±20 %).
8. **Saison cohérente** avec l'ortho (feuillage d'été) : chênes verts, aucun arbre nu, sauf choix déjà fait par les décors HD (`peuplier_hiver_*` existe : ne pas le mélanger avec `_ete` dans une même zone).

- [ ] **Étape 1 : tests.**
  - `facadePalette` : déterministe ; saturation ≤ 0,45 sur 10 000 tirages ; proportions à ±3 %.
  - La correction de couleur d'ortho borne la saturation à 0,55.
  - L'échelle de chaque modèle du kit est dans les plages du point 5.
  - L'ancrage au sol respecte les tolérances sur 500 échantillons (fonction pure `groundError(objects, sampleGround)`).
- [ ] **Étape 2 :** lancer `python tools/extract_roof_colors.py`. Couverture ≥ 95 % des bâtiments (les autres gardent la teinte actuelle). Compresser via `compress_data.mjs`.
- [ ] **Étape 3 :** implémenter les points 1 à 8.
- [ ] **Étape 4 : comparaison aux photos réelles.** Pour Beau Rivage, la plage de Caton et le camping des Oréades :
  - placer la caméra au plus près de l'angle de 3 photos de `Photosdulac/` ;
  - mettre côte à côte (`captures/compare_<lieu>_<n>.png`) ;
  - remplir `docs/perf/realisme-checklist.md`, en notant de 1 à 5 : couleurs, échelle, densité de végétation, ancrage au sol, lumière, transition HD/généré.
- [ ] **Étape 5 : itérer** jusqu'à 3 passes. Toute note < 4 doit être corrigée avant de terminer, sans dépasser les budgets de performance de la tâche 12.
- [ ] **Étape 6 :** vue aérienne du lac entier, comparée à l'ortho. Les couleurs de toits et de forêts doivent se confondre avec l'ortho quand on dézoome (pas de « patchwork »).
- [ ] **Étape 7 :** refaire la mesure finale de la tâche 12, mettre à jour le rapport final (avec les comparaisons photo), puis build, `perf:check` et `npm run sauvegarde -- "city: passe de réalisme et cohérence"`

---

## Tests supplémentaires liés aux optimisations

À ajouter dans les tâches qui possèdent le code concerné :

- **T3 (O4) :**
  - `ringFor(720, 'high', 'full') === 'full'` : la tuile reste dans sa couronne grâce à l'hystérésis ;
  - `ringFor(810, 'high', 'full') === 'lod1'`.

  `ringFor` prend un 3ᵉ argument optionnel, la couronne précédente.
- **T3 (O4) :** `createLru(24)` : après 25 insertions, la première clé est évincée, et un accès récent la protège.
- **T6 (O3) :** le worker, appelé dans le test via sa fonction pure exportée `buildTileMatrices(decoded, sampleGround)`, renvoie `16 × count` flottants, sans `NaN`.
- **T6 (O1) :** sans `WEBGL_multi_draw` (extension simulée absente), `createCityLayers` choisit le repli InstancedMesh (`stats().mode === 'instanced'`).

---

## Ordre et parallélisme

1 → 2 → 3 → 4 → 5 → 6 (premier rendu visible : la végétation) → 7 → 8 → 9 → 10 → 11 → 12 → 13 → 14 → 15.

- Les tâches 3, 5, 7 et la partie décodeur de 4 sont des modules purs sans dépendance entre eux. Elles peuvent être faites en parallèle pendant que l'extraction tourne sur le PC.
- Une seule séance sur le PC est nécessaire (`run_city_data.cmd`, après les tâches 2 et 4), sauf si l'histogramme de la tâche 2 révèle une correspondance à corriger.
- Point d'arrêt prévu après la tâche 6 : si la végétation coûte trop cher, on réduit les couronnes avant d'empiler les bâtiments et la voirie.
