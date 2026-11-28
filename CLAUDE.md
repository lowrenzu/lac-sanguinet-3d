# CLAUDE.md

## Design Standards

- La référence visuelle est `design.md`. À lire avant toute modification visible de l'interface.
- Couleurs de profondeur : modifier uniquement `DEPTH_STOPS` dans `src/main.js`. La légende et la pastille de survol en dérivent, ne jamais leur donner une palette propre.
- Fonds de panneaux : utiliser `var(--glass-bg)` ou `var(--glass-bg-strong)`, jamais un `rgba(...)` en dur.
- Arrondis : 16 px pour les grands panneaux, 11 px pour les petits éléments du HUD (voir `design.md` § Arrondis).
- Les points listés dans `design.md` § « Non tranché » n'ont pas de règle : ne pas les trancher sans demander.
