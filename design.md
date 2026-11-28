# Langage visuel — Lac de Cazaux-Sanguinet 3D

Référence des décisions de design de l'interface. Établi le 2026-11-23 à partir
de l'audit `.design-steward/2026-11-23-canon-audit/canon-report.md` et des
arbitrages de l'utilisateur. Seules les règles décidées figurent ici ; le reste
est listé dans « Non tranché ».

## Profondeur (référence : le terrain)

Une seule palette de profondeur : la rampe du terrain, définie dans
`DEPTH_STOPS` (`src/main.js`), avec `DMAX = 22 m`.

| Profondeur | Couleur |
| --- | --- |
| 0 m | `#ede0b2` |
| 0,7 m | `#b5e3cc` |
| 1,6 m | `#58c7cb` |
| 3 m | `#229ac2` |
| 5,5 m | `#126da8` |
| 9 m | `#0a4886` |
| 14 m | `#062b5f` |
| 22 m | `#03122c` |

- La légende (`#legend-bar`, `#legend-ticks`) et la pastille de survol
  (`#probe-dot`) sont **générées depuis `DEPTH_STOPS`**. Elles n'ont pas de
  palette propre. Pour changer les couleurs de profondeur, ne modifier que
  `DEPTH_STOPS`.
- Les repères de la légende sont placés à leur position réelle (d / 22 m).
- Les seuils sont resserrés dans les faibles profondeurs, car c'est là que
  se lit le relief utile (plages, chenaux, gourgue).
- Les couleurs profondes étant très sombres, la pastille de survol porte un
  liseré clair (`rgba(224,242,254,.55)`) pour rester visible sur le fond verre.

## Surfaces verre

Couleur de base unique : `rgba(10, 17, 27, α)`. Deux niveaux, déclarés dans le
`:root` de `index.html` :

| Variable | Valeur | Usage |
| --- | --- | --- |
| `--glass-bg` | `rgba(10,17,27,.70)` | Petits éléments : panneau de contrôle, HUD (légende, lecture, sources), POI, boussole, bouton Coupe |
| `--glass-bg-strong` | `rgba(10,17,27,.80)` | Surfaces qui portent du texte : fiche archéologique, tiroir de coupe, sonar, info-bulle de profondeur |

Les états de survol (`.poi:hover`, `--glass-bg-hover`) restent à part. Pas de
nouveau fond verre écrit en dur : il faut utiliser l'une des deux variables.

**Pourquoi ces opacités** (révisées le 2026-11-23, audit UX n° 12 ; avant :
.56 / .76) : les panneaux sont translucides, donc leur contraste dépend de la
carte derrière. Le pire cas est le sable clair `#ede0b2`. Avec `--glass-bg`
.70 et `--muted` à .85, le texte secondaire atteint 4,75:1 sur ce fond
(WCAG 1.4.3 demande 4,5:1). À .56 / .62, il tombait à 2,42:1. Valeurs
calculées par composition alpha, sans le flou.

## Texte

- Police **IBM Plex Sans** (variable, axes graisse et largeur), embarquée localement via
  `@fontsource-variable/ibm-plex-sans` et déclarée dans `src/uiFont.css` (importé en tête de chaque page) :
  aucune requête vers un service tiers. Pile : `--font-ui` = `"IBM Plex Sans Variable", "IBM Plex Sans",
  -apple-system, "Segoe UI", system-ui`. Choisie le 2026-11-28 (plus droite et plus actuelle qu'Inter,
  qui l'a remplacée ; `src/interFrench.css` n'est plus importé).
- **Chiffres et valeurs mesurées** (niveaux NGF, jalons historiques, compteurs, console) : **Geist Mono**
  (`--font-num`), à chasse fixe, pour que les valeurs ne bougent pas en changeant.
- **Aucune police grasse** (demande répétée du propriétaire, 2026-11-24, confirmée le 2026-11-28) : tout le texte
  (courant, titres, boutons, repères et valeurs) strictement en **300** (`font-synthesis-weight: none`). Jamais 400 ni
  plus. Imposé en fin de `src/buttonSystem.css` (passe devant les 400–800 des pages).
- **Interface modernisée** (même date, `src/uiRefresh.css`, chargé par `src/main.js` et `src/ports.js`) : titres
  de section en minuscules (plus de petites capitales espacées), commutateurs et puces à fond plein discret sans
  bordure ni lueur (sélection : blanc 14 % ou `--accent-soft`), point des puces supprimé, curseurs à pastille
  blanche 14 px, boutons du haut tous identiques (34 px, verre `--glass-bg`), ombres plus larges et plus douces.
- **Menu** (même date) : curseurs à piste fine de 4 px remplie en `--accent` jusqu'à la valeur (`--fill`,
  `src/rangeFill.js`), pastille blanche 14 px centrée, fond de l'élément transparent (un fond gris de 24 px faisait des
  barres épaisses) ; sections séparées d'un filet, libellé à gauche et valeur à droite en chiffres tabulaires ;
  barre de défilement du panneau fine (6 px) et discrète.
- `--text` `#eef5fc` pour le texte principal.
- `--muted` `rgba(203,219,236,.85)` pour le texte secondaire, y compris les
  sources `#src`. Ne pas descendre sous .85 sur `--glass-bg`.

## Nombres et profondeurs

- **Format français** : tout nombre affiché passe par
  `nf(v, décimales)` (`src/main.js`, `toLocaleString('fr-FR')`). Cela donne
  `6,2 m` et `20,70 m NGF`, cohérents avec les fiches archéologiques
  (`11,70 × 9,45 m`). Espace entre le nombre et l'unité : `21 m`, pas `21m`.
- **Profondeur positive** : une profondeur s'écrit sans signe moins, par
  exemple « Profondeur ≈ 6,2 m », l'info-bulle « 6,2 m », le sondeur, la
  coupe et les repères « Losa (4 m) ». Elle est mesurée vers le bas depuis
  la surface, comme dans la légende. Le signe ne sert que pour les écarts de
  niveau NGF (`+0,10 m` / `−0,10 m`).
- Le niveau de référence s'appelle **« réel »** partout (bouton « Réel ·
  20,70 m » et écart « réel »).

## Interaction et accessibilité

- Les flèches du clavier déplacent la carte seulement quand la vue 3D a le
  focus. Les curseurs du panneau gardent leurs flèches.
- Focus clavier visible : contour 2 px `--accent` (curseurs, pastilles,
  vue 3D).
- Cibles d'au moins 24 × 24 px (WCAG 2.5.8). Les boutons isolés ont une zone de clic agrandie sans changer leur
  taille visible (`::after`, `src/uiRefresh.css`) : replier / fermer ≈ 44 px, boussole et boutons du haut ≈ 41 px
  (en hauteur seulement pour les boutons du haut ; 1 px de moins sur téléphone, où ils passent sur plusieurs
  rangées à 8 px d'écart). Deux zones de clic ne se chevauchent jamais. Les puces et commutateurs, serrés, restent
  à leur taille (≥ 28 px).
- **Surfaces** (2026-11-24) : panneaux, boutons du haut, boussole, HUD, boutons de fermeture et repères n'ont plus
  de bordure pleine mais un anneau d'ombre blanc de 1 px (`--ring` 8 %, survol 13 % ou `--accent-border`) ; les
  séparateurs restent des bordures. Boutons à icône à gauche (Visite guidée, Coupe) : 12 px côté icône, 14 px côté
  texte (alignement optique).
- Sur écran tactile, un toucher affiche la profondeur. Le texte d'invite
  devient « Touchez le lac ».
- `prefers-reduced-motion` : transitions coupées et vols de caméra
  instantanés.
- Sous 640 px, le panneau démarre replié.
- L'attribution des sources (`#src`) reste **toujours visible** (licences IGN
  et OpenStreetMap). Sous 640 px, elle passe en forme courte « © IGN ·
  OpenStreetMap · i-Boating ». Seul le sonar est masqué. Décidé le 2026-11-23.

## Arrondis et boutons (système « instrument », 2026-11-28)

Défini dans `src/buttonSystem.css`, chargé **en dernier** sur chaque page (vue du lac, maquettes, musée, guide,
balade). Il remplace les pilules à 999 px et les rayons disparates (7 à 22 px). Retirer son import suffit à
revenir à l'ancien rendu.

| Jeton | Valeur | Éléments |
| --- | --- | --- |
| `--r-ctl` | 3 px | boutons, puces, onglets, segments, repères de carte (`.poi`, `.pin`) |
| `--r-ctl-sm` | 2 px | glissière des segments, boutons de fermeture, bouton Réglages |
| `--r-panel` | 6 px | `#ui`, `#archeo-card`, `#spec-drawer`, `#profile-box`, cartes d'accueil, vitrine |
| `--bevel` | 6 px | coin supérieur droit biseauté |
| Rond | 50 % | uniquement les formes fonctionnelles : boussole, poignées des curseurs, points de légende |

- **Matière** : filet de 1 px (`rgba(255,255,255,.11)`), reflet supérieur `inset 0 1px 0` à 9 %, léger dégradé
  vertical, ombre courte et nette.
- **États** : survol = filet à la couleur d'accent du profil ; appui = `scale: 0.97` (jamais `transform`, qui porte
  le positionnement des repères) ; actif = teinte d'accent + **rail de 2 px en bas** ; focus clavier = contour
  blanc 2 px décalé de 2 px.
- **Couches** : témoin lumineux en forme d'interrupteur à gauche de chaque puce.
- **Jalons du niveau du lac** : règle graduée, boutons accolés en Geist Mono, triangle ambre (ou vert pour
  « Réel ») au-dessus du jalon choisi.
- **Bouton principal** (« Entrer dans le lac », lecture du musée, boutons du guide) : repères d'angle façon carte au
  survol.
- **Biseau** : `corner-shape: bevel` sur le coin supérieur droit des boutons et des panneaux, seulement si le
  navigateur le gère (`@supports`) ; ailleurs, le coin reste arrondi à 3 px.
- Le jeu (`jeu.html`) garde son identité visuelle propre ; seule sa police change.

## Couleurs de rôle (observées, cohérentes)

- Accent interactif : `--accent` `#38bdf8` (et `--accent-border`).
- Archéologie : ambre `#fbbf24`, dans la CSS comme sur la balise 3D.
- Outil de coupe et mesure : jaune `#ffd166`.
- Niveau NGF de référence (« réel ») : vert `#34d399` / `rgba(110,231,183,…)`.

## Performance (audit du 2026-11-24)

- **Décors masqués au loin** (`src/main.js`, `cullByDistance`) : ports de l'Estey et du Pavillon (3,8 km), Beaurivage
  et Caton (2,6 km), forêt et parcs du bourg (5 km), tribune (1,8 km), mesuré à la caméra ; leurs animations sont
  suspendues quand ils sont masqués. Vue du lac entier : 1 671 → 13 appels de dessin, 4,5 → 2,6 millions de
  triangles. Le réglage de visibilité de chaque couche reste indépendant (groupe parent).
- **Barre du haut sur téléphone** (≤ 640 px) : les 4 maquettes passent dans un menu « Maquettes » (`#btn-maq`,
  `#maq-list`) ; la barre tient sur une ligne (elle en prenait trois).
- **Version en ligne** : aucune requête `.gz` (réponse 404 immédiate dans le script de la copie publiée).
- **Objets fixes des ports fusionnés** (`src/staticMerge.js`) : maillages fixes de même matériau réunis en un seul,
  refait après chaque recalage ; bateaux (instanciés), embarcations qui tanguent, rivière animée et matériaux
  transparents restent à part. Vue de la baie : 544 → 187 appels ; Beaurivage de près : 290 → 173.
- **Terrain allégé** (`src/main.js`, `setTerrainDetail`) : un sommet sur deux (4 fois moins de triangles) sur
  téléphone et quand la caméra est au-dessus de 2 500 m. Vue du lac entier : 2,65 → 1,15 million de triangles.
- **Repères sans chevauchement** : une étiquette qui en recouvre une autre est masquée jusqu'à ce qu'il y ait la
  place ; archéologie prioritaire quand la couche est affichée.

## Repères de lieux

Refaits le 2026-11-24 (`src/poiLabel.js`, style injecté une fois pour la vue du lac et les maquettes ; l'ancien
style `.poi` des pages HTML est retiré). Pastille en verre `--glass-bg` (flou 14 px, saturation 160 %), rayon
999 px, texte Inter 12 px demi-gras ; icône ronde de 20 px à gauche, teintée selon le type de lieu ; fine tige de
14 px sous la pastille et point lumineux de 6 px posé sur le lieu exact. Survol / focus : la pastille monte de 3 px,
bordure à la couleur du type, contour 2 px `--accent` au clavier.

| Type | Couleur | Icône |
| --- | --- | --- |
| port | `#38bdf8` (accent) | ancre |
| plage | `#f5b971` | parasol |
| ville | `#e2e8f0` | maison |
| fond du lac | `#818cf8` | vague et flèche vers le bas |
| rivière | `#5eead4` | vagues |
| pont | `#c4a484` | arche |
| archéologie | `#fbbf24` (ambre de rôle) | temple |

La vue du lac donne le type de chaque repère ; les maquettes le déduisent du nom (`poiKind`).

## Animation d'ouverture

Refaite le 2026-11-26 (`src/introSequence.js`). Un seul plan-séquence de
**7 s**, joué à chaque entrée dans le lac, qui prend le relais du dessin de
l'écran de chargement : la caméra 3D démarre à la verticale, nord en haut,
cadrée exactement sur ce dessin (`getCameraState()` dans
`src/introMotionDesign.js`), et le titre ne bouge pas.

1. **Acte I, mise en place (0 → 2,1 s)** : la caméra descend de la verticale
   en arc par le sud-est pendant que l'onde transforme la maquette bleue en
   relief réel. Le lac est **vide** (eau à −21,8 m, sous le point le plus
   profond) et le relief se creuse jusqu'à ×32 (sable clair des hauts-fonds,
   prairie olive des pentes, tourbe sombre du talweg et de la fosse).
2. **Acte II, la crue (2,0 → 4,8 s)** : l'eau monte depuis la fosse et le
   talweg de la Gourgue jusqu'à la cote du curseur, avec un liseré d'écume sur
   le front ; la caméra passe en rase-mottes cap à l'ouest, l'Atlantique au
   fond, et la focale s'élargit.
3. **Acte III, le décor (4,5 → 7 s)** : bâtiments, routes et décors s'élèvent
   **à la fin** du remplissage, et non avec l'eau (confirmé par le propriétaire
   le 2026-11-26, remplace le choix du 25/11) ; le relief revient à
   l'exagération du curseur et la
   caméra recule jusqu'à la vue d'accueil `HOME`, atterrissage ralenti. Le ciel
   et la brume s'ouvrent à partir de 3,6 s.
4. **Lumière** : le soleil glisse de l'aube (7 h 12, lumière rasante qui
   sculpte la cuvette) jusqu'à l'heure du curseur. La carte d'environnement et
   les ombres ne sont recalculées qu'à la fin. Toucher au curseur Heure ou à
   un préréglage de lumière arrête ce glissement.
5. **Titre** : surtitre, « Lac de Cazaux-Sanguinet » et sous-titre, à la même
   place que sur l'écran de chargement, pendant les 3,6 premières secondes. Les
   textes sont ceux de `#intro-title` (`index.html`), repris par l'écran.
6. **Interface** : masquée pendant le vol, puis elle apparaît en cascade
   (panneau, outils, repères, HUD, sondeur, de 0,04 à 0,50 s de décalage).

Technique : l'exagération animée passe par le GPU (`uExagBoost`, pente
`aYSlope` du terrain) et la teinte du fond découvert par `uIntroDry`. Les deux
valent 0 hors de l'intro : « Sans eau », les ères et le curseur NGF gardent
leur rendu. Pour régler la séquence, `window.__introFreeze = 0..1` la fige à
une fraction donnée.

Règles :
- Tout geste (clic, molette, touche) interrompt la caméra et fait apparaître
  l'interface tout de suite ; la lumière finit son trajet seule.
- La progression suit le temps des images (pas de saut après un à-coup,
  plafonné à 50 ms par image).
- Les fondus et le dessin d'ouverture passent par la bibliothèque `motion` ou
  l'API Web Animations, que la règle CSS `prefers-reduced-motion` ne touche
  pas : **la séquence ignore volontairement ce réglage système** (demande du
  propriétaire, 2026-11-23). Seul `?reduced=1` fige le dessin. Le reste de
  l'interface (transitions, vols de caméra des boutons) le respecte toujours.
- Sur écran en portrait, `HOME` est la vue plongeante depuis l'est (voir
  `main.js`).

## Écran de chargement par parties

Décidé le 2026-11-24 (`src/dataLoader.js`, `src/loadingUi.js`, `index.html` § `#load-box`). Le site ne télécharge
plus tout (≈ 44 Mo) avant de s'afficher : la **base** (≈ 12 Mo : relief 10 m, photo large, vallée de la Gourgue)
suffit à entrer dans le lac. Les autres parties arrivent ensuite et améliorent la scène sans la bloquer :
Sanguinet et ports, profondeurs détaillées 5 m, photo haute définition du lac, Nord, Sud.

- **Fond** (2026-11-26, `src/introMotionDesign.js`) : rivage réel et isobathes 2, 5, 10, 15 et 19 m dessinés en SVG
  (`src/introVectorData.js`, régénéré par `node tools/gen_intro_svg.mjs`), sans WebGL ni requête réseau. Une seule
  couleur de trait (accent clair), seule l'opacité varie. Trois repères (fosse, vallée de la Gourgue, baie), masqués
  sur écran de moins de 480 px de haut. Le dessin tient entre le titre et la carte.
- L'écran affiche chaque partie avec sa taille, une case à cocher et son pourcentage réel. La base est
  obligatoire. Les parties cochées chargent dans cet ordre, après la base.
- **Choix par défaut** : toutes les parties ; sur petit écran (≤ 640 px), connexion lente (2G/3G) ou économie de
  données, seulement Sanguinet et ports (vue d'accueil).
- **Entrée** : le bouton « Entrer dans le lac » s'active dès que la base est prête ; l'entrée est ensuite
  automatique (au moins 1,2 s après, et pas avant la fin du tracé, 2,4 s), sauf si « Personnaliser les couches HD »
  est ouvert. Le reste continue de charger en arrière-plan. L'écran s'efface en 0,56 s sur la vue 3D alignée.
- Après l'entrée, la section **« Données »** du panneau reprend la même liste (cases, pourcentages) pour ajouter
  une partie plus tard ; son résumé affiche le pourcentage global tant que quelque chose charge.
- Tant qu'une photo haute définition manque, la scène utilise la photo large ; tant que la grille de 5 m manque,
  la grille de 10 m. Les tailles de `PARTS` (en Mo) servent de dénominateur au pourcentage : à ajuster si les
  fichiers de `public/data` changent beaucoup.
- Styles : carte `--glass-bg-strong`, rayon 16 px ; bouton en pastille (999 px) ; barres 3 px `--accent`, vert
  `#34d399` une fois chargé (même vert que « réel »).

## Visite guidée « Remonter le temps »

Décidée le 2026-11-24 (`src/tour.js`, bouton `#btn-tour`, carte `#tour-card`). Dix étapes, du plus profond au plus
proche de la surface : le lac vu de dessus, la fosse (21 m), la vallée de la Gourgue (14 m), puis Matocq (13 m, âge du
Bronze), Put Blanc (12 m), La Forêt (10 m), l'Estey du Large (7 m), Losa (4 m, gallo-romain), la baie aujourd'hui, et
« À vous d'explorer ». Fil rouge : plus un site est profond, plus il est ancien.

- **Rigueur** : chaque étape de site reprend, telles quelles, un fait « Attesté » et, s'il existe, une « Hypothèse »
  de sa fiche (`ARCHEO_SITES`), avec les mêmes pastilles que la fiche. Aucun texte de la visite ne doit affirmer
  quelque chose qui ne soit pas dans les fiches ou les données du lac.
- **Mise en scène** : le panneau, les repères, le sondeur et la barre du bas s'effacent ; les sources `#src` restent
  visibles. La carte est en bas (verre `--glass-bg-strong`, rayon 16 px) ; boutons Précédent / Suivant en pastille,
  44 px sur téléphone. Les étapes de site activent « Archéo 3D » ; la visite rend la couche, le panneau et la caméra
  libres à la fin.
- **Commandes** : flèches ← → et Échap au clavier ; Échap ou ✕ quitte à tout moment.

## Décors 3D

Décidé le 2026-11-24 (`src/lakeDecor.js`, `src/decorAssets.js`, modèles dans `public/models/`, case « Décors 3D »
dans Couches, partie « Décors 3D » du chargement, ≈ 2 Mo). Modèles low-poly à couleurs par sommet, ombrage facetté,
teintes sobres. Placement déterministe calculé sur les données du lac (distance au rivage, profondeur, routes).

- **Plages** (Caton, Pavillon, Beau-Rivage, Cazaux, Navarrosse) : grappes parasol + transats + serviettes sur le sable
  sec, tournées vers l'eau ; un poste de secours, une douche, un drapeau et un filet par plage ; tables, bancs et
  poubelles en haut de plage.
- **Pirogues** des sites : les coques simplifiées sont remplacées par les modèles détaillés aux mêmes dimensions ;
  essence d'après les fiches (n°7 en pin).
- **Vie du lac** : isoétides 0,35–1,8 m, joncs 0,2–1 m, characées 1,4–4,2 m, lagarosiphon 2–5,5 m, roseaux en rive
  hors plages ; construits par carrés de 160 m autour de la caméra, masqués au-dessus de 320 m d'altitude.
- **Promenade de l'avenue de Losa** (Street View, mars 2025) : peupliers et lisse côté lac, bornes et lampadaires côté
  terre ; peupliers détaillés à moins de 260 m.
- **Façades des bâtiments IGN** (`src/sceneObjects.js`, dessinées dans le shader, sans texture) : crépi clair, étages
  de 2,8 m, fenêtres encadrées tous les ≈ 3,2 m avec volets, une porte au rez-de-chaussée sur environ un mur long sur
  deux. Couleur des volets propre à chaque maison : rouge landais, vert, bleu-gris, bois ou blanc. Le motif s'efface
  en vue lointaine (retour au crépi uni) pour éviter le moirage. Fenêtres tous les ≈ 4,6 m sur les maisons basses
  (moins de 7,5 m), tous les ≈ 3,2 m sur les immeubles. Crépi propre à chaque maison : blanc, crème ou sable clair.
- **Toits à quatre pans** (même fichier) sur les emprises presque rectangulaires (≈ 89 % des bâtiments du bourg) :
  pente ≈ 32 % (4,2 m au plus), débord de 0,35 m, faîtage sur le grand côté, tuiles canal. La photo n'est plus
  plaquée pixel par pixel (taches d'ombres et d'arbres) : une seule couleur moyenne par toit, prise floue au centre
  du bâtiment et ramenée vers la terre cuite, patine variable selon la maison, rangs et nuances de tuiles dessinés.
  Dans les maquettes, plus éclairées, les bâtiments sont atténués (`uBldgGain` 0,66). Les emprises en L, en U ou en bande, à murs perpendiculaires
  (± 12°), sont découpées en rectangles (12 au plus), un toit chacun : leurs rencontres forment les noues. Seules les
  emprises irrégulières ou très hautes (plus de 25 m) gardent un toit plat.
- **Lames des pontons** (`src/deckTexture.js`, ports de l'Estey, du Pavillon et de Beaurivage) : texture à l'échelle
  réelle, 7 lames par mètre posées en travers du sens de marche, joints sombres, veinage, vis. La couleur de chaque
  matériau (ponton clair, passerelle bois) est gardée.

## Terrains de sport du bourg

Refaits le 2026-11-24 d'après la vue satellite (`src/sanguinetForestLayer.js`). Le stade de Sanguinet a des
**terrains de rugby** en herbe naturelle (taches, usure au centre et devant les poteaux, pas de bandes de tonte) :
lignes de ballon mort, d'essai, des 22 m, médiane, des 10 m et des 5 m en tirets, tirets à 5 et 15 m des touches,
poteaux en H (11 m, barre à 3 m, protections bleues). Les autres terrains : herbe et contour seul (sport inconnu).
Tennis en terre battue rouge brique : court à ses vraies dimensions (23,77 × 10,97 m, simple 8,23 m, service à
6,40 m du filet) centré dans sa surface, dégagement en terre battue, filet sombre, grillage vert en bordure. Toutes les textures sont calées sur le rectangle d'aire minimale de chaque
terrain, aux vraies dimensions : les lignes suivent les bords même quand le terrain est en biais.
La **tribune** (`src/stadiumStand.js`) remplace le bâtiment IGN de même emprise (22 × 6 m) : 7 gradins en béton
avec sièges bleus tournés vers le terrain, mur arrière, toiture en toile blanche à modules pointus (≈ 5,5 m) sur mâts
blancs, comme sur la vue satellite. Présente dans la vue du lac et la maquette de la baie.

## Maquette « Baie de Sanguinet » et parois coupées

Décidée le 2026-11-24 (`sanguinet.html`, même moteur que `ports.html` : `src/ports.js` avec
`<body data-scope="sanguinet">`). Bouton « Baie de Sanguinet » dans la barre du lac, pastille « Sanguinet » dans les
barres des maquettes.

- **Blocs** : la baie entière (2,9 × 1,9 km, x 2 380–5 260, z −1 700–180), puis l'Estey, le Pavillon et Beaurivage.
  Pas les ports de Biscarrosse ni de Cazaux. La baie contient le bourg (bâtiments IGN avec façades), les trois ports,
  Caton, la forêt et les parcs du bourg, les décors 3D. Les sites archéologiques du bloc (Losa, l'Estey du Large,
  La Forêt) n'ont qu'un repère ambre portant le nom court de leur fiche.
- **Résolution** relevée pour cette page seulement (maillage 640 × 420, données 1 024 × 672), ombres à la taille du
  bloc (carte 4 096).
- **Vue « Paroi coupe »** de la baie : la paroi ouest, qui coupe la vallée noyée de la Gourgue (≈ 11 m).
- **Parois de terre** (toutes les maquettes de `ports.js`) : **coupe schématique**, sans donnée géologique. Elle ne
  porte donc ni nom de couche ni épaisseur. Côté terre : litière, sable clair, bande sombre (alios), sable ocre, plus
  sombre en profondeur. Sous le lac : vase puis sable gris. Les limites ondulent ; un liseré clair suit le profil du
  sol, bleuté sous l'eau.
- **Rendu Naturel** (défaut de la page de la baie, réglé d'après Google Earth et les photos du 24/11/2026,
  `Photosdulac/beau_rivage`) : **même calcul que le rendu « Hybride » de la vue du lac** (`src/main.js`) — rampe de
  profondeur éclairée par le relief + photo IGN (dosage du réglage « Photo IGN (fond) » à 31 % : ≈ 44 % sur les
  hauts-fonds, 13 % au large), pas de photo dans les trois ports ; saturation × 1,4 et luminosité × 0,46 (assombrie
  avec la profondeur) pour compenser l'éclairage plus fort de la maquette ; voile de surface réduit à 35 %. Eau sombre (vase, herbiers, repérés sur la photo IGN très floutée)
  **seulement dans le marais et le port de Beau-Rivage** : appliquée partout, elle faisait des taches brun kaki en
  nuages dans la baie. La bande de sable du rivage n'est posée que là
  où la photo montre du sable clair (pas sur la digue ni les pelouses). La photo du sol est ramenée à un albédo
  plausible (× 0,62) et un peu plus saturée. Roselière du marais de Beau-Rivage dans `src/lakeDecor.js` ; tous les
  roseaux ont des teintes d'automne variées, de la paille au roux. La digue de Beau-Rivage, trop étroite pour la
  grille de 3 m, est gravée dans les données de relief (`DIKES`, `src/ports.js`) : dans un couloir de 12 m autour de
  son axe, son emprise réelle (terre des données IGN) devient un dessus plat en pelouse à +0,7 m aux berges
  verticales, avec au moins 0,6 m d'eau au pied ; le couloir s'arrête avant la plage et la jetée. Herbe vert sombre
  un peu grisée (touffes, feuilles mortes, berge de terre au bord) ; eau sombre au pied (la photo y montre les
  bateaux). **Sable** beige ocre, plus sombre au bord de l'eau (terrain des maquettes et plages de Beau-Rivage) :
  les teintes très claires d'avant sortaient blanches sous le soleil. Les roseaux ne forment qu'une frange le
  long des rives (≤ 3,5 m de la rive dans la roselière, ≤ 4 m ailleurs), jamais au milieu du marais.
- **Parois d'eau** : teintées par la rampe `DEPTH_STOPS` selon la profondeur réelle, un trait par mètre (plus marqué
  tous les 5 m) et des étiquettes « 1 m », « 2 m »… à l'endroit le plus profond du bord (une sur deux au-delà de
  12 m, jamais à moins de 14 px l'une de l'autre).

## Arbitrages complétés (2026-11-25)

- **Couleur d'étiage (« niveau sous la référence »)** : ocre cuivré `#fb923c` (au lieu de `#fcd34d`), franchement distinct de l'ambre archéologique `#fbbf24` tout en gardant un contraste élevé sur `--glass-bg`.
- **Corps de la fiche archéologique (`#archeo-desc`)** : ramené à `12 px` dans `src/uiRefresh.css` (plus de taille hors échelle `11,2 px`).
- **Légende `#legend` adaptative** : affiche la rampe bathymétrique `DEPTH_STOPS` en modes *Bathymétrie* et *Hybride*, bascule sur la rampe optique d'eau en mode *Naturel*, et sur la rampe sable/limon en mode *Sans eau / Asséché* (`syncLegendPalette`, `src/maquetteUi.js`).

## Non tranché

- **Valeurs encore écrites en dur** pour certaines variantes transparentes de l'accent (`rgba(56,189,248,…)`) et du texte dans les feuilles historiques des pages HTML. La règle de factorisation complète reste optionnelle.
