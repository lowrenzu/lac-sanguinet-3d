// Filtrage et tri purs de la Bibliothèque 3D des assets de Sanguinet
// (sans dépendance DOM/Three.js pour les tests unitaires Node).

export const normSearch = s => String(s || '')
  .normalize('NFD')
  .replace(/[̀-ͯ]/g, '')
  .toLowerCase()
  .trim();

const splitWords = s => normSearch(s).split(/[^a-z0-9]+/).filter(Boolean);

export function filterLibraryItems(items, {
  query = '',
  layer = 'all',
  family = 'all',
  onlyFavorites = false,
  onlyPlaceable = false,
  sort = 'layer',
  favoritesSet = new Set(),
} = {}) {
  // Chaque terme de la recherche doit être le DÉBUT d'un mot de l'asset
  // (« pin » trouve Pin, Pine, Pins… mais plus « cam-PIN-g » ni les chemins de fichiers).
  const terms = splitWords(query);

  const filtered = items.filter(it => {
    if (layer !== 'all' && it.layer !== layer) return false;
    if (family !== 'all' && it.family !== family) return false;
    if (onlyFavorites && !favoritesSet.has(it.id)) return false;
    if (onlyPlaceable && !it.placeable) return false;
    if (terms.length) {
      const words = splitWords(`${it.label} ${it.stem} ${it.family} ${it.layer} ${it.note || ''}`);
      for (const t of terms) {
        if (!words.some(w => w.startsWith(t))) return false;
      }
    }
    return true;
  });

  if (sort === 'alpha') {
    filtered.sort((a, b) => a.label.localeCompare(b.label, 'fr'));
  } else if (sort === 'size_asc') {
    filtered.sort((a, b) => (a.kb || 0) - (b.kb || 0));
  } else if (sort === 'size_desc') {
    filtered.sort((a, b) => (b.kb || 0) - (a.kb || 0));
  }
  return filtered;
}
