import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import {
  STRATE_LAYERS,
  STRATE_IDS,
  STRATE_PRESETS,
  STRATE_CAMERAS,
  classifyMeshToLayer,
} from '../src/strates/layerDefinitions.js';
import { LayerManager } from '../src/strates/layerManager.js';
import {
  UndoHistory,
  serializePlacedEntries,
  validateImportPayload,
} from '../src/strates/editorState.js';
import { filterLibraryItems, normSearch } from '../src/bibliotheque/libraryFilter.js';
import { analyzeGeometryUVs, aggregateAssetUVStats } from '../src/bibliotheque/uvAnalysis.js';

test('STRATE_LAYERS définit bien les 10 couches ordonnées du sol jusqu’à la vie', () => {
  assert.equal(STRATE_LAYERS.length, 10);
  assert.deepEqual(STRATE_IDS, [
    'sol', 'eau', 'voirie', 'herbe', 'plantes',
    'arbres', 'details', 'mobilier', 'batiments', 'vie',
  ]);
  for (let i = 0; i < STRATE_LAYERS.length; i++) {
    assert.equal(STRATE_LAYERS[i].order, i + 1);
    assert.equal(STRATE_LAYERS[i].code, String(i + 1).padStart(2, '0'));
  }
  assert.ok(STRATE_PRESETS.length >= 4);
  assert.ok(STRATE_CAMERAS.length >= 5);
});

test('classifyMeshToLayer ventile finement les sous-meshes de quartiers Blender HQ', () => {
  assert.equal(classifyMeshToLayer('Road_Asphalt_01', 'weathered_tarmac'), 'voirie');
  assert.equal(classifyMeshToLayer('Sidewalk_Pavers', 'limestone_pavers'), 'voirie');
  assert.equal(classifyMeshToLayer('Lawn_Patch', 'grass_meadow'), 'herbe');
  assert.equal(classifyMeshToLayer('Hedge_North', 'bush_leaf'), 'plantes');
  assert.equal(classifyMeshToLayer('Reed_Cluster', 'cattail_mat'), 'plantes');
  assert.equal(classifyMeshToLayer('Scoth_Pine_B_LOD0', 'pine_bark'), 'arbres');
  assert.equal(classifyMeshToLayer('Oak_Crown', 'oak_leaf'), 'arbres');
  assert.equal(classifyMeshToLayer('Pine_Humus_Ground', 'pine_humus_ground'), 'voirie');
  assert.equal(classifyMeshToLayer('Rock_Beach_010', 'rock_mat'), 'details');
  assert.equal(classifyMeshToLayer('Ponton_Flottant', 'wood_pier'), 'details');
  assert.equal(classifyMeshToLayer('Lampadaire_Double', 'metal_pole'), 'mobilier');
  assert.equal(classifyMeshToLayer('Banc_Metal_Place', 'bench_mat'), 'mobilier');
  assert.equal(classifyMeshToLayer('House_0_Roof', 'glb_roof'), 'batiments');
  assert.equal(classifyMeshToLayer('Car_Sanguinet_Cabrio', 'car_paint'), 'vie');
  assert.equal(classifyMeshToLayer('Unknown_Mesh', 'custom_mat', 'batiments'), 'batiments');
});

test('LayerManager gère visibilité, mode Solo, séquenceur 0..10 et éclatement vertical', () => {
  const mgr = new LayerManager();
  const fakeGroups = {};
  for (const id of STRATE_IDS) {
    fakeGroups[id] = { visible: true, position: { y: 0 }, traverse: () => {} };
    mgr.bindGroup(id, fakeGroups[id]);
  }

  // Mode Solo
  mgr.toggleSolo('arbres');
  assert.equal(mgr.soloId, 'arbres');
  assert.equal(mgr.isEffectivelyVisible('arbres'), true);
  assert.equal(mgr.isEffectivelyVisible('batiments'), false);
  assert.equal(fakeGroups.arbres.visible, true);
  assert.equal(fakeGroups.batiments.visible, false);

  // Quitter Solo restaure toutes les strates visibles
  mgr.clearSolo();
  assert.equal(mgr.soloId, null);
  assert.equal(fakeGroups.batiments.visible, true);

  // Séquenceur pas à pas (0..10)
  mgr.setStep(4, { animate: false });
  assert.equal(mgr.sequenceStep, 4);
  assert.equal(fakeGroups.sol.visible, true);
  assert.equal(fakeGroups.herbe.visible, true);
  assert.equal(fakeGroups.plantes.visible, false);
  assert.equal(fakeGroups.batiments.visible, false);

  // Vue éclatée + amortissement tick(dt)
  mgr.setExplode(10);
  for (let i = 0; i < 60; i++) mgr.tick(0.05);
  assert.equal(Math.round(fakeGroups.sol.position.y), 0);
  assert.ok(fakeGroups.batiments.position.y > fakeGroups.arbres.position.y);
  assert.ok(fakeGroups.arbres.position.y > fakeGroups.herbe.position.y);

  // Sérialisation & restauration d'état
  const saved = mgr.serializeState();
  const mgr2 = new LayerManager();
  mgr2.restoreState(saved);
  assert.equal(mgr2.explodeMeters, 10);
  assert.equal(mgr2.getState('herbe').visible, true);
  assert.equal(mgr2.getState('plantes').visible, false);
});

test('UndoHistory et sérialisation JSON Atelier fonctionnent en round-trip', () => {
  const hist = new UndoHistory(3);
  let val = 0;
  hist.push({ undo: () => { val -= 1; }, redo: () => { val += 1; } }); val += 1;
  hist.push({ undo: () => { val -= 10; }, redo: () => { val += 10; } }); val += 10;
  assert.equal(val, 11);
  assert.equal(hist.canUndo, true);
  assert.equal(hist.canRedo, false);

  hist.undo();
  assert.equal(val, 1);
  assert.equal(hist.canRedo, true);

  hist.redo();
  assert.equal(val, 11);

  const exported = serializePlacedEntries([
    { uid: 'a1', assetId: 'arbre_pin_b', layerId: 'arbres', position: [4910.1234, 5.2, -312.5678], rotationY: 1.23456, scale: 1.15 },
  ]);
  assert.equal(exported.schema, 'lac-sanguinet-strates-v1');
  const imported = validateImportPayload(exported);
  assert.equal(imported.items.length, 1);
  assert.equal(imported.items[0].assetId, 'arbre_pin_b');
  assert.deepEqual(imported.items[0].position, [4910.123, 5.2, -312.568]);

  assert.throws(() => validateImportPayload({ bad: true }), /Format JSON invalide/);
});

test('Bibliothèque 3D : manifeste JSON complet et filtrage/tri multi-critères', () => {
  const manifestPath = resolve(import.meta.dirname, '..', 'public_v2', 'data', 'sanguinet_library_manifest.json');
  const manifest = JSON.parse(readFileSync(manifestPath, 'utf8'));

  assert.ok(Array.isArray(manifest.items) && manifest.items.length >= 200, 'au moins 200 assets uniques');
  const seenIds = new Set();
  for (const it of manifest.items) {
    assert.ok(it.id && typeof it.id === 'string');
    assert.ok(!seenIds.has(it.id), `id dupliqué: ${it.id}`);
    seenIds.add(it.id);
    assert.ok(it.label && it.url && it.family);
    assert.ok(STRATE_IDS.includes(it.layer), `couche invalide ${it.layer} sur ${it.id}`);
  }

  // Recherche insensible aux accents et multi-mots
  assert.equal(normSearch('Église Saint-Sauveur'), 'eglise saint-sauveur');
  const eglises = filterLibraryItems(manifest.items, { query: 'eglise sauveur' });
  assert.ok(eglises.some(i => i.id.includes('eglise_saint_sauveur')));

  // Filtrage par strate + favoris + posable (couverture complète tous domaines HQ)
  assert.ok(manifest.items.length >= 500, `attendu >= 500 assets uniques, obtenu ${manifest.items.length}`);
  assert.ok((manifest.byLayer?.voirie || 0) >= 30, `voirie >= 30, obtenu ${manifest.byLayer?.voirie}`);
  assert.ok((manifest.byLayer?.plantes || 0) >= 32, `plantes >= 32, obtenu ${manifest.byLayer?.plantes}`);
  assert.ok((manifest.byLayer?.mobilier || 0) >= 75, `mobilier >= 75, obtenu ${manifest.byLayer?.mobilier}`);
  assert.ok((manifest.byLayer?.batiments || 0) >= 65, `batiments >= 65, obtenu ${manifest.byLayer?.batiments}`);
  assert.ok((manifest.byLayer?.vie || 0) >= 25, `vie >= 25, obtenu ${manifest.byLayer?.vie}`);

  const herbes = filterLibraryItems(manifest.items, { layer: 'herbe', onlyPlaceable: true });
  assert.ok(herbes.length >= 50, `attendu >= 50 herbes HQ, obtenu ${herbes.length}`);
  assert.ok(herbes.every(i => i.layer === 'herbe' && i.placeable));

  const rochers = filterLibraryItems(manifest.items, { layer: 'details', query: 'rocher' });
  assert.ok(rochers.length >= 40, `attendu >= 40 rochers HQ, obtenu ${rochers.length}`);

  const arbres = filterLibraryItems(manifest.items, { layer: 'arbres', onlyPlaceable: true });
  assert.ok(arbres.length >= 80, `attendu >= 80 arbres HQ, obtenu ${arbres.length}`);
  assert.ok(arbres.every(i => i.layer === 'arbres' && i.placeable));
  // Aucune pirogue ni bloc de quartier dans les arbres
  assert.equal(arbres.some(i => /pirogue|port_beaurivage/i.test(i.stem)), false, 'aucune pirogue dans arbres');
  // Toutes les pirogues archéologiques doivent être dans details
  const archPirogues = manifest.items.filter(i => /^pirogue_/i.test(i.stem) && i.stem !== 'pirogue_hawaienne');
  assert.equal(archPirogues.length, 10);
  assert.ok(archPirogues.every(i => i.layer === 'details'));
  // Abribus dans mobilier, pas dans bâtiments
  const abribus = manifest.items.find(i => i.stem === 'abribus_mairie_sanguinet');
  assert.equal(abribus?.layer, 'mobilier');

  const favId = arbres[0].id;
  const favs = filterLibraryItems(manifest.items, {
    onlyFavorites: true,
    favoritesSet: new Set([favId]),
  });
  assert.equal(favs.length, 1);
  assert.equal(favs[0].id, favId);

  // Tri par taille décroissante
  const bySizeDesc = filterLibraryItems(manifest.items, { sort: 'size_desc' });
  assert.ok((bySizeDesc[0].kb || 0) >= (bySizeDesc[bySizeDesc.length - 1].kb || 0));
});

test('Inspecteur UV : analyse géométrique (propre, tuilée, miroir, sans UV)', () => {
  // Quad 1×1 m avec UV propres [0..1]²
  const cleanQuad = {
    attributes: {
      position: { count: 4, array: new Float32Array([0, 0, 0, 1, 0, 0, 1, 1, 0, 0, 1, 0]) },
      uv: { count: 4, array: new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]) },
    },
    index: { array: new Uint16Array([0, 1, 2, 0, 2, 3]) },
  };
  const sClean = analyzeGeometryUVs(cleanQuad, 'uv');
  assert.equal(sClean.hasChannel, true);
  assert.equal(sClean.triangleCount, 2);
  assert.ok(Math.abs(sClean.uvAreaSum - 1) < 1e-5);
  assert.equal(sClean.outOfUnitRatio, 0);
  assert.equal(sClean.flippedRatio, 0);
  assert.equal(aggregateAssetUVStats([sClean]).status, 'ok');

  // Quad tuilé hors [0..1] (0..3)
  const tiledQuad = {
    attributes: {
      position: cleanQuad.attributes.position,
      uv: { count: 4, array: new Float32Array([0, 0, 3, 0, 3, 3, 0, 3]) },
    },
    index: cleanQuad.index,
  };
  const sTiled = analyzeGeometryUVs(tiledQuad, 'uv');
  assert.ok(sTiled.outOfUnitRatio > 0.5);
  assert.equal(aggregateAssetUVStats([sTiled]).status, 'tiled');

  // Quad inversé (winding négatif en UV)
  const flippedQuad = {
    attributes: {
      position: cleanQuad.attributes.position,
      uv: { count: 4, array: new Float32Array([1, 0, 0, 0, 0, 1, 1, 1]) },
    },
    index: cleanQuad.index,
  };
  const sFlipped = analyzeGeometryUVs(flippedQuad, 'uv');
  assert.equal(sFlipped.flippedRatio, 1);
  assert.equal(aggregateAssetUVStats([sFlipped]).status, 'warn');

  // Géométrie sans UV
  const noUv = { attributes: { position: cleanQuad.attributes.position }, index: cleanQuad.index };
  const sMissing = analyzeGeometryUVs(noUv, 'uv');
  assert.equal(sMissing.hasChannel, false);
  assert.equal(aggregateAssetUVStats([sMissing]).status, 'missing');
});
