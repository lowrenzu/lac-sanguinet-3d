# Plan — structures à modéliser autour du lac (2026-11-23)

## Déjà en place
- 7 739 bâtiments IGN BD TOPO extrudés (`createIGNBuildings`, `buildings.json`) : murs crépi, toits tuile/ortho.
- Couche archéologique (`archaeology.js`) : Losa, L'Estey du Large, La Forêt, Put Blanc, Matocq.
- Ortho + LiDAR HD déjà calés (z0/x0 par zone), POIS = ports Beaurivage, Estey, Pavillon, Navarrosse, Ispe, Cazaux.

## Manque (rien n'est modélisé hors bâtiments)
Ports, pontons, cales, jetées, ponts, digues : absents de la scène.

## Priorités
1. Ports (données : BD TOPO `construction_lineaire` nature = Ponton, Jetée, Digue, Cale, Débarcadère, Passerelle, Pont)
   - Estey : 17 corps-morts, 75 places sur piquets, 5 pontons flottants
   - Beau Rivage : 30 places en pontons ; Pavillon : 70 places sur piquets
   - Navarrosse : écluse en libre passage, ponton visiteurs, ponton technique, cordon extérieur
   - Maguide, Ispe, halte nautique de Cazaux (380 places)
   - 6 cales de mise à l'eau : Navarrosse, Maguide, Beau Rivage, Estey, Cazaux (+1)
2. Pontons de pêche handi-pêche (2 sur le lac nord) : très utile pour un projet pêche.
3. Plages aménagées : Caton, Pavillon (Sanguinet), Navarrosse, Maguide (Biscarrosse) : surfaces sable + bouées de baignade.
4. Aquapark (catapulte géante) : base nautique, lac nord.
5. Bouées jaunes de la zone militaire BA120 + balisage kite/ski (points + ligne).
6. Musée du Lac (Sanguinet) : déjà dans BD TOPO bâtiment, ajouter un marqueur.
7. Piquets de ports / corps-morts : instanciation (InstancedMesh) à partir des polylignes.

## Approche technique
- Nouveau script `tools/ign_structures.py` (calqué sur `ign_3d.py`) : WFS data.geopf.fr, couches
  `BDTOPO_V3:construction_lineaire`, `construction_surfacique`, `construction_ponctuelle`,
  `equipement_de_transport`, `zone_d_activite_ou_d_interet` → `public/data/structures.json`.
  Même repère (lat0/lon0 de lake.json, 1 unité = 1 m), mêmes PAD.
- Nouveau `createLakeStructures()` dans `src/sceneObjects.js` : pontons = boîtes plates (planches + pieux
  InstancedMesh), cales = rampes inclinées, jetées/digues = prismes extrudés, ponts = tablier + piles.
  Hauteur sol via `getLandInfoAt`, eau via niveau du lac (comme les bâtiments).
- Un seul draw call par type (InstancedMesh / géométrie fusionnée), comme les bâtiments.
- Interrupteur « Structures » dans le panneau de contrôle (verre `--glass-bg`, 11 px, cf. design.md).
- Teintes sobres (bois grisé, béton clair), pas de néon (design.md).

## Limite rencontrée
Le réseau du sandbox n'atteint pas data.geopf.fr : le script doit être lancé sur ton PC
(`python tools/ign_structures.py`), comme `ign_3d.py`.

## Sources
- BD TOPO nature construction_linéaire : Ponton, Jetée, Digue, Cale, Débarcadère, Passerelle, Pont isolé…
- Ports de Sanguinet (Click&Boat), règlement lac nord (Bisca Grands Lacs), Tourisme Landes (pontons de pêche),
  projet de réaménagement Navarrosse (DREAL Nouvelle-Aquitaine).
