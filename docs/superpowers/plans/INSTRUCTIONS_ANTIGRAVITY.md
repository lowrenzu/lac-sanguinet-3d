# Instructions pour Antigravity — Ville générée depuis les données IGN

Tu travailles dans `C:\IA\3D\LAC_Sanguinet` (app three.js + Vite du lac de Cazaux-Sanguinet).

## Mission

Exécuter le plan `docs/superpowers/plans/2026-11-28-ville-generee-depuis-donnees.md` (v3), tâche par tâche, de 1 à 15, **en autonomie complète**.

**Exigence principale : un rendu superbe, le plus réaliste possible, avec une cohérence parfaite** entre ce qui est généré, les décors HD existants, le terrain, les orthophotos et la lumière. À qualité égale, privilégie toujours le réalisme et la cohérence à la quantité d'objets. La tâche 15 est la passe finale de direction artistique : ne la bâcle pas. Les textures source sont dans `C:\IA\3D\Textures` (tâche 14).
Ignore la ligne « SOUS-SKILL REQUIS » de son en-tête, elle ne te concerne pas.

L'utilisateur ne fera rien de technique et ne répondra pas pendant l'exécution. **Ne t'arrête jamais pour demander un accord, une validation ou une action manuelle.** Tu fais tout toi-même : installations, scripts, réseau, mesures, captures, corrections. Tu enchaînes les 15 tâches jusqu'au bout et tu rends un seul rapport final.

## Avant de commencer

1. Lis en entier : `GEMINI.md`, `CLAUDE.md`, `design.md`, puis le plan.
2. Installe la seule dépendance manquante :
   `npm i -D @gltf-transform/core @gltf-transform/extensions @gltf-transform/functions meshoptimizer`
3. Vérifie que `npm run build` passe avant toute modification. S'il échoue, répare-le d'abord sans changer le rendu, et note-le dans le rapport.
4. Fais une sauvegarde de départ : `npm run sauvegarde -- "avant ville générée"`.

## Règles absolues

- **Ne supprime aucun fichier.** On ajoute, on désactive par drapeau.
- **Ne déploie rien** (Vercel, Netlify).
- **Ne touche à aucun élément HD existant** : `caton.js`, `beaurivageProps.js`, `sanguinetVilleHD.js`, `campingOreades.js`, `sanguinetPortsProps.js`, `cafeDuLac.js`, `museeDuLacBuilding.js`, `leSherlockBuilding.js`, `placeMairieHD.js`, `rueEgliseSanguinet.js`, `rueGrandsLacs.js`, et les remplacements de `buildingFilters.js`. En cas de chevauchement, corrige le masque `isInHdZone`, jamais le module HD.
- **Ne régénère jamais `public/data/buildings.json`.**
- **Lis chaque fichier source cité par une tâche avant de le modifier.** Les numéros de ligne du plan sont indicatifs : repère le code par son nom de fonction.
- **N'invente pas de valeur IGN.** Si un libellé réel (parkings, natures, codes matériaux) diffère du plan, adapte les tables **et** les tests à la valeur réelle, et note l'écart dans le plan.
- **Ne relève jamais un budget de performance** pour faire passer un test. Corrige le code.
- **Téléchargements autorisés :** uniquement les 2 textures CC0 de la tâche 14 (Poly Haven, ambientCG ou ShareTextures, licence CC0 vérifiée) et les paquets npm du plan. Rien d'autre.
- **Ne modifie aucun point de `design.md` § « Non tranché »** : garde l'apparence actuelle.
- UI : `var(--glass-bg)` ou `var(--glass-bg-strong)`, arrondi 11 px pour les petits éléments, teintes sobres, pas de néon.
- **L'app doit toujours rester fonctionnelle** : `npm run build` passe à la fin de chaque tâche.

## Méthode pour chaque tâche

1. Écris d'abord les tests indiqués, lance `npm run test:city` et constate l'échec.
2. Implémente le minimum pour les faire passer.
3. Lance, dans l'ordre : `npm run test:city`, `npm run build`, `npm run perf:check`. Tout doit passer.
4. Pour une tâche visible : avec ton navigateur intégré, sur `npx vite preview --port 5175`, prends des captures aux 3 points de vue (Port de l'Estey, parvis de l'église, plage de Caton) dans `captures/`, et examine-les toi-même. Juge-les comme un directeur artistique exigeant : réalisme, cohérence avec les décors HD voisins, aucun objet flottant, enterré, dans l'eau ou en double, aucun scintillement. Corrige ce qui ne va pas avant de passer à la suite.
5. Sauvegarde avec `npm run sauvegarde -- "<message indiqué dans la tâche>"` (pas de git : le `.git` local est cassé).
6. Coche les cases `- [ ]` → `- [x]` dans le plan.

## Réseau IGN

Tu as accès au réseau sur ce PC. Lance toi-même `tools\run_city_data.cmd` aux tâches 2 et 4.
- BBOX WFS dans l'ordre **lon,lat** (comme `tools/ign_3d.py`) : l'ordre lat,lon renvoie 0 objet.
- Recopie les histogrammes affichés en commentaire en tête de `tools/ign_city.py`.
- Si le serveur IGN ne répond pas, réessaie 3 fois en attendant 1, 5 puis 15 minutes. S'il ne répond toujours pas, fais les tâches qui n'ont pas besoin des données (3, 5, 7, et le décodeur de la 4), puis réessaie.

## Contrôles automatiques (à la place des validations humaines)

Après chacun de ces points, vérifie toi-même, à partir des captures et de `renderer.info` :

- **Tâche 1** : la référence est enregistrée dans `docs/perf/2026-11-28-reference.md`, avec les 3 captures.
- **Tâche 2** : la couverture des bâtiments est d'au moins 90 %. Si elle est plus basse, élargis la tolérance de jointure de 3 m à 5 m, une seule fois. Si elle reste sous 90 %, continue et note-le.
- **Tâche 6** : si un seuil de l'étape 3 est dépassé, réduis les couronnes (−20 %), puis le plafond d'instances (−25 %), et mesure à nouveau, jusqu'à 3 essais. Si c'est toujours dépassé, passe la couche en niveau `low` par défaut et continue.
- **Tâche 8** : l'église, la mairie et le Sherlock HD n'apparaissent qu'une fois. En cas de doublon, corrige la jointure ou `isInHdZone`, jamais un module HD.
- **Tâche 13** : toute optimisation qui ne remplit pas son critère reste désactivée (drapeau à `false`).

## En cas de blocage

Si une étape échoue 3 fois :
1. désactive la fonctionnalité par un drapeau, pour que l'app reste identique à avant sur ce point ;
2. note le problème dans la section « Écarts » du rapport final ;
3. passe à la tâche suivante.

Si le plan contredit le code réel, suis le code réel, adapte le plan et les tests, et note l'écart.

Si le build est cassé et que 3 essais ne le réparent pas : retrouve la dernière sauvegarde avec `npm run historique`, restaure-la, et continue sans cette tâche.

Une action qui supprimerait un fichier ou déploierait en ligne n'est jamais faite : trouve un autre chemin.

## Rapport final (un seul, à la fin)

Écris `docs/perf/<date>-ville-generee.md` en français simple, compréhensible par quelqu'un qui n'est pas développeur :
- ce qui a été ajouté à la scène, en 5 lignes ;
- les captures avant / après aux 3 points de vue, et les comparaisons avec les vraies photos (`Photosdulac/`) et leurs notes de réalisme ;
- la fluidité avant / après, en une phrase ;
- ce qui a été désactivé, et pourquoi ;
- les écarts avec le plan.

Termine en affichant ce résumé dans la conversation.
