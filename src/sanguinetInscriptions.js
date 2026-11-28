// Inscriptions gravées du monument aux morts, relevées sur les photos et la liste de noms de
// https://www.geneanet.org/cimetieres/view/2715328 . La répartition des noms entre les faces est supposée.
const noms = [
  'BERNOS Henri', 'BERNOS René', 'BOURROUX Clément', 'CASTERA Jean', 'CASTAIGNÈDE Louis', 'CONDOU Raphaël',
  'CORNEILLE Maxime', 'DALBOS Casimir', 'DALBOS Henri', 'DALBOS Emmanuel', 'DALBOS Jean-Marie', 'DAMBLON Antoine',
  'DARCHE Clovis', 'DAURIS Jean', 'DEGUILHEM Jean', 'DEVERT Jean', 'DIGNAN Dejean', 'DIGNAN Edouard',
  'DUBERN François', 'DUBOS Jean', 'DUBOURG Daniel', 'DUBRANA Paul', 'DUCOURNEAU Marcel', 'DUPIN Fernand',
  'DUPONT Gaston', 'DUPUY Jean Baptiste', 'DUPUY Vincent', 'DUPUY Jean', 'DUPUY Pierre', 'DUTRUCH Albert',
  'DUVERGER Emile', 'LABAT Ernest', 'LAFITTE Jean', 'LALANNE Félix', 'LESCOMMERES Jean', 'MERIL Jules',
  'NOAILLES Anselme', 'NOAILLES Laurent', 'NOAILLES Louis', 'NADEAU Ferdinand', 'PLANTEY Léonce',
  'SAUBESTY André', 'TRISCOS Pierre', 'TAUZIN Gaston', 'VILLENAVE Delphin', 'VILLENAVE Georges',
];

export const INSCRIPTIONS = {
  text_dedicace: {
    size: 66, gap: 1.5,
    lines: ['A La', 'Mémoire Glorieuse', 'Des Enfants De', 'Sanguinet', 'Morts', 'Pour La France'],
  },
  text_noms_g: { size: 34, gap: 1.12, align: 'left', lines: noms.slice(0, 23) },
  text_noms_d: { size: 34, gap: 1.12, align: 'left', lines: noms.slice(23) },
  text_1939: {
    size: 40, gap: 1.6, title: '1939-1945',
    pairs: [['DALBOS', 'JEAN'], ['DEGUILHEM', 'ANDRE'], ['LABAT', 'ROGER'], ['LESCOMMERES', 'MARCEL'],
      ['NOAILLES', 'MARC']],
  },
};
