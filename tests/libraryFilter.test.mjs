import test from 'node:test';
import assert from 'node:assert/strict';
import { filterLibraryItems } from '../src/bibliotheque/libraryFilter.js';

const items = [
  { id: 'a', label: 'Pin mort sec', stem: 'Gravel_Dead_Pine', family: 'Forêt HQ · Été', layer: 'arbres', url: '/props_v2/arbres_foret_ete_hq.glb', kb: 2004, placeable: true },
  { id: 'b', label: 'Bois mort d’épicéa 01 (HQ)', stem: 'Spruce_Log_01', family: 'Bois Mort & Souches HQ', layer: 'details', url: '/props_v2/details_camping_nature_hq.glb', kb: 726, placeable: true },
  { id: 'c', label: 'Bois mort de pin sylvestre 01 (HQ)', stem: 'Pine_Log_01', family: 'Bois Mort & Souches HQ', layer: 'details', url: '/props_v2/details_camping_nature_hq.glb', kb: 726, placeable: false },
  { id: 'd', label: 'Église Saint-Sauveur HD', stem: 'eglise_saint_sauveur', family: 'Monuments', layer: 'batiments', url: '/models/eglise_saint_sauveur.glb', kb: 1180, placeable: false },
];
const ids = list => list.map(i => i.id);

test('recherche : un terme doit commencer un mot (pas de faux positif « camping »)', () => {
  assert.deepEqual(ids(filterLibraryItems(items, { query: 'pin mort' })), ['a', 'c']);
});

test('recherche : insensible aux accents et à la casse', () => {
  assert.deepEqual(ids(filterLibraryItems(items, { query: 'EGLISE' })), ['d']);
  assert.deepEqual(ids(filterLibraryItems(items, { query: 'épicéa' })), ['b']);
});

test('recherche : ne regarde pas le chemin du fichier', () => {
  assert.deepEqual(ids(filterLibraryItems(items, { query: 'props_v2' })), []);
});

test('filtres calque, posables et favoris', () => {
  assert.deepEqual(ids(filterLibraryItems(items, { layer: 'details' })), ['b', 'c']);
  assert.deepEqual(ids(filterLibraryItems(items, { onlyPlaceable: true })), ['a', 'b']);
  assert.deepEqual(ids(filterLibraryItems(items, { onlyFavorites: true, favoritesSet: new Set(['d']) })), ['d']);
});

test('tri par poids décroissant', () => {
  assert.deepEqual(ids(filterLibraryItems(items, { sort: 'size_desc' })), ['a', 'd', 'b', 'c']);
});
