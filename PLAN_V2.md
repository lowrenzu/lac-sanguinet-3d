# Lac de Cazaux-Sanguinet 3D — Feuille de route V2

Architecture issue du cahier des charges utilisateur et de l’atelier de conception (`/grill-me`, 2026-11-28).

## Architecture globale
- **Portail d’accueil léger instantané** (`index.html`, `< 0,2 s`, 0 téléchargement WebGL/binaire) dessinant le rivage vectoriel du lac et orientant immédiatement vers **4 vraies interfaces dédiées**, reliées entre elles par un sélecteur discret (`src/hub/versionSwitcher.js`, `#btn-profile`) sans perte de session Supabase.
- **Socle partagé** : moteur 3D Three.js (`src/main.js` servi par `carte.html`, `visite.html`, `metiers.html`, `studio.html`), base territoriale Supabase (`lac-sanguinet-hub`, `eu-west-3`, Google OAuth PKCE + relais `auth-relay`), typographie `IBM Plex Sans` graisse `300`, mesures en `Geist Mono`, surfaces en verre sombre `--glass-bg` / `--glass-bg-strong`.

---

## Les 4 Versions dédiées

### 1. Visite réaliste de Sanguinet (`visite.html`)
- Immersion plein écran photoréaliste sans outils techniques (`#sonar-box`, `#btn-cut`, `#ui-a-cut`, `#btn-ps` masqués).
- **Jalon 1 (à venir)** :
  - Génération urbaine et végétale IGN v3 (`src/city/` par tuiles de 500 m en `BatchedMesh` + Web Worker).
  - 3 modes d’exploration intégrés : **Drone panoramique**, **Piéton à 1,72 m** dans le bourg de Sanguinet (`walkMode.js`), et **Visite guidée 7 chapitres**.
  - Portails 3D cliquables directement dans le décor vers le Musée 3D (`musee.html`), le jeu d’exploration (`jeu.html`) et les maquettes HD.

### 2. Acteurs, Domaines & Précision (`metiers.html`)
- Poste de travail 3D par domaine (*Mairie & Territoire*, *Commerces & Entreprises*, *Associations, Nautisme & Pêche*, *Patrimoine & CRESS*) avec mesures métriques (`WGS84`, `(x, z)`, profondeur, altitude IGN, cote NGF, coupe bathymétrique, export GeoJSON).
- **Jalon 2 (à venir)** :
  - Dessin multi-géométries sur la carte (points, tracés, polygones de surface mesurée) sauvegardés sur Supabase.
  - 3 niveaux de visibilité par projet/couche (`Privé`, `Lien partageable`, `Public validé` par Mairie/Admin).
  - **Mode Présentation 3D** plein écran avec séquences de caméra enregistrées et partageables par lien court.

### 3. Atelier, Code & Données libres (`studio.html`)
- Double studio réunissant **Constructeur Sans-Code** et **Atelier Développeur** (`window.SanguinetSDK`, télémétrie GPU en direct).
- **Jalon 3 (à venir)** :
  - Import multi-format **CSV, GeoJSON, GPX, KML** avec personnalisation du titre, de la palette, des champs affichés et export d’une version autonome clé-en-main.
  - Éditeur de plugin JS en direct exécuté sur `window.SanguinetSDK` + inspecteur 3D/shaders et accès aux scènes/labos.

### 4. Version Fun & Jeux 3D (`arcade.html` + `carte.html?v=fun`)
- Portail Arcade instantané (`< 0,2 s`) réunissant *GTA Sanguinet* (`jeu.html`), *Conduite libre sur le Lac* (`conduire.html`), *Route des Lacs* (`balade.html`) et *Chasse aux 5 Cités Englouties / Canyon ×8* (`carte.html?v=fun`).
- **Jalon 4 (à venir)** :
  - **Sandbox multi-véhicules** étendu sur le lac (voiture, bateau avec sillage, hélicoptère, vélo).
  - Table `public.arcade_scores` sur Supabase pour les meilleurs temps de circuit, scores de cascades et trophées en ligne.

---

## Journal des jalons
- [x] Socle Supabase Hub V2 + Google OAuth PKCE (`auth-relay`) + profil `admin` vérifié.
- [x] **Jalon 0** : Feuille de route `PLAN_V2.md`, Portail instantané `< 0,2 s` (`index.html`), sélecteur inter-versions et 4 interfaces dédiées séparées (`visite.html`, `metiers.html`, `studio.html`, `arcade.html`, `carte.html`).
- [x] **Jalon 1** : Version 1 immersive complète (`src/city/` tuiles 500 m + Web Worker + tests `node:test`, mode Piéton 1,72 m `walkMode.js`, 3 vues `#visite-panel` + boutons *À pied*, portails 3D dans le décor).
- [x] **Jalon 2** : Version 2 Poste Pro, mesures distance/surface, projets `Privé / Lien / Public` (`public.hub_dossiers` + RPC `get_shared_dossier`) et Mode Présentation 3D (`#metiers-pres-bar`).
- [x] **Jalon 3** : Version 3 Double Studio (CSV/GeoJSON/GPX/KML + export clé-en-main HTML/Pack JSON/URL + éditeur SDK JS live `window.SanguinetSDK` v2.1).
- [x] **Jalon 4** : Version 4 Sandbox multi-véhicules (`src/hub/multiVehicleSandbox.js` voiture/bateau/hélicoptère/vélo + Régate 5 bouées) & classements Supabase (`public.arcade_scores`).
