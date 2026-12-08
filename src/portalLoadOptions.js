// Panneau « Charger au démarrage » de la carte Sanguinet 3D du portail : cases à cocher + poids de chaque option.
import { LOAD_OPTION_DEFS, readLoadOptions, saveLoadOptions, loadOptionsMb } from './loadOptions.js';

const mo = n => `${n.toLocaleString('fr-FR')} Mo`;

export function mountLoadOptions(host) {
  if (!host) return;
  const state = readLoadOptions();
  host.textContent = '';

  const legend = document.createElement('legend');
  legend.textContent = 'Charger au démarrage';
  host.append(legend);

  const total = document.createElement('div');
  total.className = 'pt-opt-total';
  const inputs = new Map();

  const sync = () => {
    for (const d of LOAD_OPTION_DEFS) {
      const input = inputs.get(d.id);
      input.checked = Boolean(state[d.id]);
      if (d.parent) input.disabled = !state[d.parent];
      input.closest('label').classList.toggle('is-off', !state[d.id]);
    }
    total.textContent = `Téléchargement ≈ ${mo(loadOptionsMb(state))}`;
  };

  for (const d of LOAD_OPTION_DEFS) {
    const label = document.createElement('label');
    label.className = 'pt-opt' + (d.parent ? ' pt-opt-sub' : '');
    const input = document.createElement('input');
    input.type = 'checkbox';
    input.disabled = Boolean(d.locked);
    input.addEventListener('change', () => {
      state[d.id] = input.checked;
      if (d.id === 'arbres' && !input.checked) state.vegetation = false;
      if (d.id === 'arbres' && input.checked) state.vegetation = true;
      saveLoadOptions(state);
      sync();
    });
    const text = document.createElement('span');
    text.className = 'pt-opt-text';
    const name = document.createElement('b');
    name.textContent = d.label;
    const hint = document.createElement('small');
    hint.textContent = d.hint;
    text.append(name, hint);
    const weight = document.createElement('span');
    weight.className = 'pt-opt-mb';
    weight.textContent = `${d.mb} Mo`;
    label.append(input, text, weight);
    host.append(label);
    inputs.set(d.id, input);
  }
  host.append(total);
  saveLoadOptions(state);
  sync();
}
