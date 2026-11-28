# Le Sherlock — Sanguinet

Asset créé à partir des trois captures Street View fournies le 27 novembre 2026 : façade du bar, façade laverie/pizza et vue du pignon gauche.

## Fichiers

- `le_sherlock.glb` : modèle complet, matériaux et six textures inclus dans le fichier.
- `le_sherlock_lod1.glb` : version simplifiée pour la moyenne distance.
- `le_sherlock.blend` : scène Blender modifiable. La collection **LE SHERLOCK | asset** contient le bâtiment ; **APERÇU | sol et éclairage** sert uniquement aux rendus et n'est pas exportée dans le GLB.
- `sherlock_perspective.png` et `sherlock_facade.png` : rendus du modèle réel, sans génération d'image.
- `le_sherlock.metadata.json` : informations de construction.
- `../../../tools/build_sherlock.py` : générateur reproductible (depuis la racine du projet : `tools/build_sherlock.py`).

## Détails reconstruits

Ensemble de plain-pied : laverie à gauche, avancée centrale à pignon pour la pizza, bar-tabac à droite. Toiture à tuiles canal en relief, faîtages, gouttières, descentes et conduit. Enduit ivoire, colombages et bandeaux bordeaux, fenêtre cintrée, vitrines et cadres aluminium. Enseignes LAVERIE, PIZZA, TABAC, CAFE, SNACK-BAR et LE SHERLOCK en maillage 3D. Terrasse avec panneaux opaques, lattes verticales patinées, tables et chaises. Pignon latéral en briques apparentes et zone de maçonnerie grise. Marches, soubassement, trottoir et coffret latéral.

Les petites affiches sont des compositions simplifiées originales ; aucune photographie Google n'est utilisée comme texture. Les machines et le mobilier intérieur sont des évocations sommaires.

## Repère et précision

- Unité : mètre. Largeur de façade estimée : environ 20,5 m.
- Blender : Z vertical, façade vers -Y. Export GLB : Y vertical, façade vers +Z.
- Origine au centre du bâtiment en plan ; niveau du sol à zéro.
- Dimensions, profondeur du toit et arrière : estimés à partir des vues, pas mesurés sur site. La forme de la fenêtre, les enseignes et les volumes sont reconstruits visuellement ; ce n'est pas une restitution photogrammétrique.
- Le point GPS de la capture correspond à la **caméra Street View**, pas au centre du bâtiment. Aucun placement géographique automatique n'a été fait pour éviter un mauvais alignement.

## Aperçu dans le projet

Lancer le serveur habituel du projet (`npm run dev`) puis ouvrir `/apercu_sherlock.html`. Rotation à la souris, zoom à la molette, boutons façade/pignon et filaire.

## Regénération

Depuis `C:\IA\3D\LAC_Sanguinet` :

```powershell
& 'C:\Program Files\Blender Foundation\Blender 5.3\blender.exe' --background --factory-startup --python tools/build_sherlock.py
```

Les fichiers sont créés dans ce dossier. Les modèles existants du village ne sont pas modifiés.
