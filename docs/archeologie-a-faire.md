# Sites archéologiques — reste à faire

Note du 23/11/2026. Code concerné : `src/archaeology.js` (fiches `ARCHEO_SITES` + blocs 3D par site).
Copie des fichiers d'avant la refonte : `tools/_patch/*.bak`.

## Déjà fait

- Étiquettes **Attesté / Restitution / Hypothèse** dans la fiche de chaque site (`evidence` dans `ARCHEO_SITES`, rendu dans `main.js`, style dans `index.html`).
- **L'Estey du Large** refait d'après les sources : ellipse 80 × 65 m, double palissade (2,75 m), pieux extérieurs plus gros, nord moins conservé, planches de chant, pieux inclinés à 45°, assise de troncs en deux couches plus dense côté rivière, intérieur sans bâtiment, foyers simples, dalle de forge ~3 m², pièce ouest ~25 m² entre les rangées, tessons, témoin stratigraphique. Bas-fourneau et cabanes intérieures supprimés.
- Point à garder en tête : la bathymétrie (grille 5 m) donne ~3 % de pente à l'Estey, le texte dit ~10 %. Le site suit le vrai fond.

- **Pirogues (Lot D)** : `makePirogue()` gère désormais les fonds plats (Bronze/Fer) et arrondis (gallo-romain), les renforts transversaux, les chevilles, la rainure de poupe (`n°20`) et les languettes de réparation (`n°22`) ; `n°7` corrigée en pin (`pirogue_n7_pin`) ; `upgradePirogues()` exploite `modelHint` et couvre les 30 pirogues (dont `domaineRoot`). Datation `n°20` ≈ 1684 av. J.-C. vérifiée dans les fiches (`ARCHEO_SITES`).
- **Losa (Lot D)** : voie principale calibrée à exactement `161` pieux en bande ≤ 4 m (`25` + `10` + `63` + `20` + `43`) ; voie secondaire déplacée à ~`498 m` (`≈ 500 m`) en amont dans le chenal noyé avec remblai ~`2 m` et travée de `14 m` sur `27` pieux en bois plus tardif + dépôt monétaire IIIᵉ s. ; `8` souches et les `3` pirogues déplacées en mode Domaine (`Hypothèse [H]`).
- **Put Blanc (Lot D)** : `3` habitats attestés (`Put Blanc I, II, III`), zone carrée de protection `50 × 50 m` autour de Put Blanc III, `23` pirogues en pin à fond plat (dont `14` rangées dans le « parc à pirogues » années 1990) ; cabane `4,60 × 3,30 m` et élévations des 3 habitats placées en mode Domaine (`Hypothèse [H]`).
- **La Forêt & Matocq (Lot D)** : seuls les espaces d'habitat et halos restent en mode `Vestiges [A]` ; souches, pieux, plateformes et pirogues non confirmées placés en mode `Domaine [H]`.

## À faire

Tout le programme archéologique documenté ci-dessous a été intégré et vérifié en **Lot D** ; seules les données sources initiales restent listées pour référence :

### 1. Pirogues (toutes les scènes qui en contiennent)
- Corriger les essences : **chêne** seulement pour les n°9, 20, 22 (âge du Bronze) et n°1 (médiévale) ; les 26 autres en **pin**. Aujourd'hui la n°7 est en chêne à Matocq → à passer en pin.
- Dimensions : complètes de 3,9 m (n°10) à 9,3 m (n°24). Largeurs max : n°22 ≈ 1,16 m, n°20 ≈ 1,15 m, n°7 ≈ 0,97 m. n°5 (pin, âge du Fer) : 8,00 × 0,77 m. n°22 : 9,08 m.
- Formes : fond **plat** pour Bronze et Fer, **arrondi** pour le gallo-romain. 28/30 avec renforts transversaux taillés dans la masse. 23 avec trous dans le fond, souvent bouchés par des chevilles.
- Détails : n°20 rainure à la poupe (planche amovible) ; n°22 réparation par languettes de bois.
- Datation : n°20 ≈ **1684 av. J.-C.** (dendrochronologie) — l'ancienne valeur 1689 est à corriger partout.
- Effectifs : Dubos étudie 30 pirogues monoxyles (Bronze → moderne) ; le musée en compte 39, dont 37 encore immergées.
- Adapter `makePirogue()` pour accepter : fond plat/arrondi, nombre de renforts, trous chevillés, rainure de poupe, réparation.

### 2. Losa
- Voie principale : axe ~30° E, profil 156 m, franchissement sur pieux jusqu'à ~80 m, emprise ~15 m, **bande de pieux ≤ 4 m**. 161 pieux : 25 sur 0–12 m, 63 entre 20–41 m, 43 entre 62–80 m (déjà en place, à vérifier).
- Pieux de chêne datés ~−36 / −35 av. J.-C.
- Voie secondaire à 500 m en amont : remblai 7–8 m de large × ~2 m de haut, travée de 14 m sur 27 pieux ; 48 monnaies dont ~94 % d'antoniniens du IIIᵉ s. → montrer qu'elle est **plus tardive** que la voie principale.
- Fanum à ~20 m **à l'est** de la voie principale (contrôler la distance actuelle) ; soubassements en blocs de fer des marais.
- Souches au milieu des ruines → village détruit avant immersion (~Vᵉ s.) : ajouter quelques souches, étiquetées hypothèse.
- Les 3 pirogues près du Long Pont ne sont pas dans les sources lues : retirer ou laisser en hypothèse.

### 3. Put Blanc
- 3 habitats du 1ᵉʳ âge du Fer (750–400 av. J.-C.) à 12–13 m de fond (aujourd'hui une seule cabane modélisée).
- 23 pirogues dans le secteur → hypothèse d'un premier port à la pointe orientale du lac primitif.
- Zone de protection **carrée de 50 m** autour de Put Blanc III ; « parc à pirogues » de stockage aménagé dans les années 1990.
- Cabane 4,60 × 3,30 m : dimensions absentes des sources → garder seulement en hypothèse.

### 4. Matocq et La Forêt
- Sources : profondeur, datation et espaces d'habitat seulement. La Forêt = zone des 1ᵉʳ et 2ᵉ âges du Fer.
- Pas de plan ni de dimensions trouvés. Pieux, pointe de lance en bronze, souches, pirogues : **non confirmés** → n'afficher qu'en mode hypothèse, ou alléger.

### 5. Vérification finale
- Captures avant/après de chaque site dans les trois modes (Vestiges / Élévations / Domaine).
- Relire chaque fiche : tout fait doit avoir la bonne étiquette.

## Sources citées par le texte fourni
Université Bordeaux-Montaigne, tourismelandes, vvanat, openedition, monumentum.
