# Voirie de Sanguinet — kit 3D

Quinze modèles GLB séparés inspirés des captures fournies du carrefour de la pharmacie et de la rue principale. Version 2 : panneaux à silhouette découpée, fixations et joints ajoutés, mobilier détaillé et feuillage arrondi. Le fichier `voirie_sanguinet.blend` rassemble les objets dans des collections nommées et les présente sur un plateau d'aperçu. `apercu_carrefour.png` montre une composition à l'échelle de la rue ; ce décor de démonstration n'est pas inclus dans les GLB individuels.

## Contenu

| Catégorie | Modèles |
| --- | --- |
| Signalisation | `panneau_direction_d652`, `panneau_stationnement`, `panneau_cedez_passage` |
| Éclairage | `lampadaire_conique_blanc`, `lampadaire_double_rue` |
| Délimitation | `barriere_pietonne_module_2m`, `barriere_urbaine_basse`, `bordure_beton_module_2m`, `ilot_trottoir_module_2m` |
| Marquage | `passage_pieton_module` |
| Mobilier | `poubelle_urbaine`, `conteneur_tri_vert`, `jardiniere_conique_creme`, `jardiniere_conique_grise`, `banc_metal_place` |

Unité de conception : mètre. Origine des GLB : au sol de l'objet. Blender utilise Z vertical ; glTF exporte Y vertical. Les panneaux regardent vers le côté négatif de l'axe Y dans Blender. Les bordures et barrières sont des modules répétables d'environ 2 m.

Dans Three.js : `GLTFLoader` avec le chemin `/models/voirie_sanguinet/nom_du_modele.glb`. Le terrain et la chaussée doivent fournir les surfaces de contact. Les dimensions, couleurs et dispositions sont estimées visuellement à partir des captures et peuvent être affinées par relevé sur place. Le plateau n'est présent que dans le fichier Blender, jamais dans les GLB individuels.

Pour régénérer la version 2 : exécuter `tools/build_voirie_sanguinet_v2.py` avec Blender en mode arrière-plan depuis la racine du projet.
