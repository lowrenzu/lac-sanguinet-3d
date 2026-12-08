// Périmètre de l'application (07/12/2026, demande de Low) : on revient à la base — Sanguinet en 3D :
// le lac, la végétation et la ville entière, plus la Bibliothèque 3D des assets.
// Tout le reste est seulement DÉSACTIVÉ « pour l'instant » : aucun fichier ni code n'est supprimé.
// Pour réactiver une partie, passer son interrupteur à true.
export const APP_SCOPE = Object.freeze({
  cars: false,             // voitures garées (src/carFleetAssets.js → mountRealParkedCars)
  people: false,           // piétons, cyclistes et circulation animée (src/sanguinetLivingWorld.js)
  boats: false,            // bateaux des ports, de Caton et du lac (src/boatModels.js → createDetailedBoatFleet)
  birds: false,            // goélands animés et chants/appelants d'oiseaux (src/bayWildlife.js, museeHistoire.js)
  superfluousProps: false, // accessoires éphémères de plage/mouillage (serviettes, ballons, parasols, transats, bouées isolées, remorques)
  guidedTour: false,       // visite guidée 7 chapitres (src/tour.js) et escales du panneau Visite
  annexPages: false,       // jeux, métiers, atelier, musée, labos… : liens masqués dans le portail, le menu Pages et le panneau Visite
});

/** Pages de l'application quand annexPages est désactivé (menu « Pages » et portail). */
export const CORE_PAGES = ['index.html', 'visite.html', 'bibliotheque.html'];
