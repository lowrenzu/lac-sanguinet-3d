# Lac de Cazaux-Sanguinet 3D — V2 (Instructions Projet)

## Positionnement V2
- **Dossier V1 conservé intact** : `c:\IA\3D\LAC_Sanguinet` (ne jamais modifier ni supprimer depuis la V2).
- **Données & Modèles partagés en lecture** :
  - `..\LAC_Sanguinet\public\data` (IGN LiDAR HD, bathymétrie 5 m, ortho WebP, archéologie CRESS)
  - `..\LAC_Sanguinet_Assets` (assets 3D sources)

## Stack technique cible V2
- **Moteur 3D** : Three.js (`WebGPURenderer` avec repli automatique WebGL2 + matériaux nodaux **TSL**).
- **Frontend & Build** : Vite + Vanilla ES Modules (ou architecture modulaire découpée par domaine) avec budgets stricts.
- **Qualité & Vérification** :
  - Tests visuels et E2E automatisés via `playwright-cli`.
  - Design system « instrument » (`IBM Plex Sans` 300 + `Geist Mono` tabulaire), zéro emoji UI, `#src` toujours visible.

## Règles strictes
- **Ne jamais supprimer de fichiers sources** (`emptyOutDir: true` autorisé dans Vite pour nettoyer `dist/`).
- **Ne jamais déployer** sans confirmation explicite de l'utilisateur.
- Sous Windows PowerShell, préfixer les commandes réseau Node par `$env:NODE_OPTIONS="--use-system-ca"`.
- Vérifier `npm run build` après chaque évolution majeure.

## Portail d'accueil validé (29/11/2026)
- `index.html` (portail V2) et `src/portalWater.js` (lac qui se remplit en fond) sont la version validée par l'utilisateur : ne pas les refaire ni changer leur design. Modifications ciblées uniquement sur demande explicite (textes, liens).
- Thème « Portail » (30/11/2026) — référence graphique : la page d'accueil `index.html`. Verre sombre flouté, filets fins, libellés en petites capitales espacées, choix actif et bouton principal en blanc, accent discret par page, arrondis modérés (8 px contrôles, 10 px cartes, 12 px panneaux), AUCUNE police en gras.
  - Interface 3D (carte, visite, métiers, studio, conduire) : UN SEUL MENU `#pt-dock` à droite (`src/uiTest/portal.js` + `portal.css`, chargés après `uiTest/a.css` dans `src/uiTest.js`) qui regroupe titre, choix d'espace, outils et onglets Espace / Réglages. Ne pas recréer d'autres menus flottants.
  - Toutes les autres pages : section 11 de `src/buttonSystem.css` (jetons + boutons + panneaux) ; `arcade.html` a son propre style au même modèle.

## Jeu (jeu.html) — consignes 30/11/2026
- Relire `jeu.html` et `src/jeuSanguinet.js` avant toute modification (fichiers modifiés le 29/11 au soir).
- Garder les correctifs de l'herbe (`sanguinetGrass.js`) et des lampadaires : ils sont hors UI.
- Ne PAS charger `src/uiTest.js` sur `jeu.html` : son thème « a » repasse par-dessus le HUD du jeu (le sélecteur `:is(#race-hud)` gagne sur le style « borne kilométrique »).


## Navigation et harmonisation (30/11/2026)
- `src/siteNav.js` : bouton « Pages » + liste de TOUTES les pages (SITE_PAGES). Importé par chaque point d'entrée (main.js, jeuSanguinet.js, caton.js…). Toute nouvelle page doit y être ajoutée.
- Le bouton se range dans la barre de la page (SLOTS : #pt-dock, HUD du jeu, .tb-group, .vs-bar, .cluster, nav.dock, #lab-right, portail, .ap-head), sinon il flotte en bas à gauche.
- Maquettes (caton, gourgue, ports, sanguinet) : même menu unique #pt-dock que la carte, placé à GAUCHE (body.pt-maquette, portal.js `maquetteHeadbar`).
- jeu.html : habillage « Portail » dans son propre <style> (bloc « HABILLAGE PORTAIL »), toujours SANS uiTest.js.
- `donnees.html` est généré par `tools/make_donnees.mjs` et `assets.html` par `tools/assets/scan.mjs` : tous deux relancés à chaque `npm run release` / `npm run deploy`. Ne pas éditer ces deux HTML à la main (modifier les générateurs / tools/assets/page.html).
- Écran de chargement de la carte : buttonSystem.css §12 ; harmonisation des pastilles : §13.
- Végétation (30/11) : `src/foliageTreeUpgrade.js` remplace EN PLACE les arbres procéduraux ez-tree par ceux du pack `props_v2/sanguinet_foliage_v2.glb` (pins sylvestres F/B, chêne B, herbes A/C). Branché dans ezTreePrototypes.js (Caton, Beaurivage, ports, décor du lac), sanguinetForestLayer.js (carte, jeu), museeHistoire.js, ports.js, endlessRiding.js ; roselières via `upgradeReedSets` (catonProps, beaurivageProps, sanguinetPortsProps). Les textures du pack sont sombres : teintes linéaires > 1 dans copyMaterialInto. retroWorldPropsV2 n'extrait plus que les LOD0 (avant : chaque arbre apparaissait 3-4 fois).
