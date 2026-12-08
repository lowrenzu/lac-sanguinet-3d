import './siteNav.js'; // navigation commune : toutes les pages
import './uiFont.css';
import { SHORE_PATH, ISOBATH_PATHS, INTRO_VIEWBOX } from './introVectorData.js';

let _sb = null;
const getSb = () => (_sb ??= import('./hub/supabaseClient.js'));

// Rétrocompatibilité des URL historiques (?cam=..., ?v=..., ?espace=...)
const bootParams = new URLSearchParams(window.location.search);
const vParam = bootParams.get('v') || bootParams.get('espace') || bootParams.get('mode');
if (bootParams.has('cam') || vParam) {
  const routes = {
    visite: './visite.html', touriste: './visite.html', decouverte: './visite.html', patrimoine: './visite.html',
    metiers: './metiers.html', commerces: './metiers.html', associations: './metiers.html', mairie: './metiers.html', habitants: './metiers.html', specialistes: './metiers.html',
    studio: './studio.html', projet: './studio.html',
    fun: './arcade.html', exploration: './arcade.html', jeux: './arcade.html',
  };
  const dest = bootParams.has('cam') ? './carte.html' : (routes[vParam] || './carte.html');
  window.location.replace(`${dest}${window.location.search}`);
}

const mapBg = document.getElementById('portal-lake-svg');
if (mapBg) {
  mapBg.setAttribute('viewBox', INTRO_VIEWBOX);
  const paths = ISOBATH_PATHS.map(p =>
    `<path d="${p.d}" fill="none" stroke="${p.color}" stroke-opacity="${(p.opacity * 0.45).toFixed(2)}" stroke-width="1.3"/>`
  ).join('');
  mapBg.innerHTML = `<path d="${SHORE_PATH}" fill="rgba(18, 109, 168, 0.14)" stroke="rgba(125, 211, 252, 0.28)" stroke-width="1.6"/>${paths}`;
}

const elStatus = document.getElementById('portal-live-status');
const elAuthBtn = document.getElementById('portal-auth-btn');
const elAuthHint = document.getElementById('portal-auth-hint');
let currentUser = null;

async function syncPortalAuth() {
  const { getSessionActor } = await getSb();
  const { user, profile } = await getSessionActor();
  currentUser = user;
  if (!elAuthBtn) return;
  if (user) {
    const label = profile?.org_name || user.email || 'Compte actif';
    const role = profile?.role ? ` · ${profile.role}` : '';
    elAuthBtn.textContent = `${label}${role} · Déconnexion`;
    if (elAuthHint) elAuthHint.textContent = profile?.verified ? 'Accès vérifié sur le Hub territorial' : 'Connecté — rôle modifiable dans Acteurs & Métiers';
  } else {
    elAuthBtn.innerHTML = `
      <svg width="14" height="14" viewBox="0 0 24 24" aria-hidden="true">
        <path fill="#4285F4" d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.46a5.52 5.52 0 0 1-2.39 3.62v3h3.87c2.26-2.08 3.55-5.15 3.55-8.86z"/>
        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.87-3c-1.07.72-2.44 1.15-4.07 1.15-3.13 0-5.78-2.11-6.73-4.96H1.27v3.11A12 12 0 0 0 12 24z"/>
        <path fill="#FBBC05" d="M5.27 14.29A7.22 7.22 0 0 1 4.89 12c0-.79.14-1.56.38-2.29V6.6H1.27a12 12 0 0 0 0 10.8l4-3.11z"/>
        <path fill="#EA4335" d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.6l4 3.11C6.22 6.86 8.87 4.75 12 4.75z"/>
      </svg>
      <span>Continuer avec Google</span>
    `;
    if (elAuthHint) elAuthHint.textContent = '';
  }
}

elAuthBtn?.addEventListener('click', async () => {
  const { signInWithGoogle, signOutActor } = await getSb();
  if (currentUser) {
    await signOutActor();
    await syncPortalAuth();
    return;
  }
  elAuthBtn.disabled = true;
  if (elAuthHint) elAuthHint.textContent = 'Validation Google ouverte dans un nouvel onglet…';
  try {
    await signInWithGoogle();
    await syncPortalAuth();
  } catch (err) {
    if (elAuthHint) elAuthHint.textContent = err?.message || 'Connexion Google interrompue';
  } finally {
    elAuthBtn.disabled = false;
  }
});

const initPortalLive = async () => {
  try {
    const { fetchHubCounts, onActorAuthChange } = await getSb();
    onActorAuthChange(() => { syncPortalAuth(); });
    syncPortalAuth();
    const counts = await fetchHubCounts('sanguinet');
    if (!elStatus) return;
    if (counts.online) {
      elStatus.innerHTML = `<span class="pt-dot on"></span><span>20,70 m NGF · ${counts.places} lieux &amp; ${counts.events} rendez-vous en direct</span>`;
    } else {
      elStatus.innerHTML = `<span class="pt-dot"></span><span>20,70 m NGF · Sanguinet</span>`;
    }
  } catch {}
};

if ('requestIdleCallback' in window) requestIdleCallback(() => initPortalLive(), { timeout: 250 });
else requestAnimationFrame(() => setTimeout(initPortalLive, 80));
