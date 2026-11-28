// Curseurs du menu : la piste est remplie (couleur d'accent) jusqu'à la valeur courante. Le pourcentage est écrit
// dans la variable CSS --fill de chaque curseur (src/uiRefresh.css). Zéro réveil CPU au repos : on synchronise sur
// input/change, après un clic sur un bouton de préréglage, et en interceptant l'affectation `.value` en JS.
const sync = el => {
  const min = +el.min || 0, max = +el.max || 100;
  const pct = max > min ? ((+el.value - min) / (max - min)) * 100 : 0;
  const v = `${Math.max(0, Math.min(100, pct)).toFixed(2)}%`;
  if (el.style.getPropertyValue('--fill') !== v) el.style.setProperty('--fill', v);
};
const syncAll = () => document.querySelectorAll('input[type="range"]').forEach(sync);

const desc = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value');
if (desc && desc.set && desc.get) {
  Object.defineProperty(HTMLInputElement.prototype, 'value', {
    configurable: true,
    enumerable: desc.enumerable,
    get() { return desc.get.call(this); },
    set(v) {
      desc.set.call(this, v);
      if (this.type === 'range') sync(this);
    },
  });
}

const start = () => {
  syncAll();
  document.addEventListener('input', e => { if (e.target.type === 'range') sync(e.target); }, true);
  document.addEventListener('change', e => { if (e.target.type === 'range') sync(e.target); }, true);
  document.addEventListener('click', () => requestAnimationFrame(syncAll), { passive: true });
};
if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start);
else start();
