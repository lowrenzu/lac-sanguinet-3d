import './siteNav.js'; // navigation commune : toutes les pages
import './uiFont.css';
import { mountVersionBar } from './hub/versionSwitcher.js';
import { formatArcadeValue } from './hub/sandboxRules.js';

const ARCADE_BOARDS = [
  { id: 'tour_mairie', label: 'Chrono · Tour Mairie', unit: 's', lowerIsBetter: true },
  { id: 'grand_tour', label: 'Chrono · Grand Tour', unit: 's', lowerIsBetter: true },
  { id: 'regate_baie', label: 'Régate · 5 Bouées Baie', unit: 's', lowerIsBetter: true },
  { id: 'gta_cascades', label: 'Primes & Missions GTA', unit: '€', lowerIsBetter: false },
  { id: 'chasse_cites', label: 'Chasse aux 5 Cités', unit: 's', lowerIsBetter: true },
];

let _sb = null;
const getSb = () => (_sb ??= import('./hub/supabaseClient.js'));

mountVersionBar({ activeId: 'fun', mountTarget: document.getElementById('arcade-nav') });

const elAuthBtn = document.getElementById('arcade-auth-btn');
const elPlayerCard = document.getElementById('arcade-player-status');
const elBoardTabs = document.getElementById('arcade-board-tabs');
const elBoardRows = document.getElementById('arcade-board-rows');
const elSyncBtn = document.getElementById('arcade-sync-btn');

let currentUser = null;
let selectedBoardId = 'all';
let leaderboardsCache = { online: false, byBoard: {} };

function renderBoards() {
  if (!elBoardTabs || !elBoardRows) return;
  const tabDefs = [{ id: 'all', label: 'Tous records' }, ...ARCADE_BOARDS.map(b => ({ id: b.id, label: b.label.split('·').pop().trim() }))];
  elBoardTabs.replaceChildren();
  for (const t of tabDefs) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'ar-btn';
    b.classList.toggle('is-active', selectedBoardId === t.id);
    b.textContent = t.label;
    b.addEventListener('click', () => {
      selectedBoardId = t.id;
      renderBoards();
    });
    elBoardTabs.appendChild(b);
  }

  elBoardRows.replaceChildren();
  const makeRow = (left, right, sub = '') => {
    const row = document.createElement('div');
    row.className = 'ar-row';
    const lSpan = document.createElement('span');
    lSpan.textContent = sub ? `${left} · ${sub}` : left;
    const rSpan = document.createElement('span');
    rSpan.textContent = right;
    row.append(lSpan, rSpan);
    return row;
  };

  if (selectedBoardId === 'all') {
    for (const board of ARCADE_BOARDS) {
      const top = leaderboardsCache.byBoard[board.id]?.[0];
      elBoardRows.appendChild(
        makeRow(
          board.label,
          top ? formatArcadeValue(board.id, top.metric_value) : '—',
          top ? `${top.player_name}${top.vehicle_label ? ` (${top.vehicle_label})` : ''}` : 'Aucun record',
        ),
      );
    }
    return;
  }

  const rows = leaderboardsCache.byBoard[selectedBoardId] || [];
  if (!rows.length) {
    elBoardRows.appendChild(makeRow('Aucun score enregistré sur cette épreuve', '—'));
    return;
  }
  rows.forEach((r, idx) => {
    elBoardRows.appendChild(
      makeRow(`#${idx + 1} ${r.player_name}`, formatArcadeValue(selectedBoardId, r.metric_value), r.vehicle_label || ''),
    );
  });
}

async function refreshLeaderboards() {
  const { fetchArcadeLeaderboards } = await getSb();
  leaderboardsCache = await fetchArcadeLeaderboards(5);
  renderBoards();
}

async function syncArcadePlayer() {
  const { getSessionActor } = await getSb();
  const { user, profile } = await getSessionActor();
  currentUser = user;
  if (!elAuthBtn) return;
  if (user) {
    const name = profile?.org_name || user.email || 'Joueur connecté';
    elAuthBtn.textContent = `${name} · Déconnexion`;
    if (elPlayerCard) elPlayerCard.textContent = `Pilote connecté : ${name}. Vos meilleurs temps et gains s'enregistrent dans Supabase.`;
  } else {
    elAuthBtn.textContent = 'Connexion joueur Google';
    if (elPlayerCard) elPlayerCard.textContent = 'Connectez-vous avec Google pour enregistrer vos records sur les circuits et la Régate Baie.';
  }
}

elSyncBtn?.addEventListener('click', async () => {
  if (!currentUser) {
    if (elPlayerCard) elPlayerCard.textContent = 'Connectez-vous d’abord avec Google pour synchroniser vos records locaux.';
    return;
  }
  elSyncBtn.disabled = true;
  try {
    const { syncLocalArcadeScores } = await getSb();
    const count = await syncLocalArcadeScores();
    await refreshLeaderboards();
    if (elPlayerCard) elPlayerCard.textContent = count > 0
      ? `${count} nouveau(x) record(s) local(aux) synchronisé(s) !`
      : 'Classement en ligne déjà à jour avec vos records locaux.';
  } finally {
    elSyncBtn.disabled = false;
  }
});

elAuthBtn?.addEventListener('click', async () => {
  const { signInWithGoogle, signOutActor } = await getSb();
  if (currentUser) {
    await signOutActor();
    await syncArcadePlayer();
    return;
  }
  elAuthBtn.disabled = true;
  try {
    await signInWithGoogle();
    await syncArcadePlayer();
  } catch (err) {
    if (elPlayerCard) elPlayerCard.textContent = err?.message || 'Connexion Google interrompue';
  } finally {
    elAuthBtn.disabled = false;
  }
});

renderBoards();
const initArcadeLive = async () => {
  try {
    const { onActorAuthChange } = await getSb();
    onActorAuthChange(() => { syncArcadePlayer(); });
    syncArcadePlayer();
    refreshLeaderboards();
  } catch {}
};

if ('requestIdleCallback' in window) requestIdleCallback(() => initArcadeLive(), { timeout: 250 });
else requestAnimationFrame(() => setTimeout(initArcadeLive, 80));
