// Overlay modal « Genie 4 Live World » intégré à Strates 3D (habillage Portail : verre sombre,
// IBM Plex Sans 300 + Geist Mono, zéro gras, zéro emoji).
// Capture la vue 3D courante en 16:9 (< 40 Ko JPEG), lance WebRTC 720p 24 fps + 48 kHz stéréo,
// gère clavier ZQSD/WASD/Flèches + pavé tactile + steering texte + arrêt explicite complete().
import {
  GENIE_STEERING_PRESETS,
  buildStratesWorldPrompt,
} from './geniePromptBuilder.js';
import {
  GenieLiveSession,
  captureCanvasForGenie,
  checkGenieAvailability,
} from './genieLiveBridge.js';

const fmtTimer = sec => {
  const s = Math.max(0, Math.floor(sec));
  const mm = String(Math.floor(s / 60)).padStart(2, '0');
  const ss = String(s % 60).padStart(2, '0');
  return `${mm}:${ss}`;
};

export function createGenieLiveOverlay({
  getCaptureContext,
  onToast = () => {},
}) {
  const modal = document.createElement('div');
  modal.id = 'genie-modal';
  modal.setAttribute('role', 'dialog');
  modal.setAttribute('aria-modal', 'true');
  modal.setAttribute('aria-label', 'Genie 4 Live World — Lac & Sanguinet');
  modal.hidden = true;

  modal.innerHTML = `
    <div class="gm-box">
      <header class="gm-head">
        <div class="gm-brand">
          <span class="gm-kicker">models/genie-4 · Live Interactions v1beta · WebRTC</span>
          <span class="gm-title">Plonger dans Sanguinet en direct</span>
        </div>
        <div class="gm-head-r">
          <span class="gm-badge" id="gm-status-badge">Prêt</span>
          <span class="gm-timer" id="gm-timer">00:00 / 02:00</span>
          <button type="button" class="st-btn" id="gm-mute" title="Couper / Activer l’audio 48 kHz" hidden>Audio actif</button>
          <button type="button" class="st-btn is-danger" id="gm-stop" hidden>Arrêter (complete)</button>
          <button type="button" class="gm-close" id="gm-close" aria-label="Fermer">✕</button>
        </div>
      </header>

      <div class="gm-body">
        <!-- ÉCRAN 1 : PRÉPARATION & CAPTURE 3D -->
        <div class="gm-setup" id="gm-setup">
          <div class="gm-setup-grid">
            <div class="gm-preview-col">
              <div class="gm-preview-frame">
                <img id="gm-preview-img" alt="Capture 3D de la vue Strates actuelle" />
                <div class="gm-preview-meta" id="gm-preview-meta">Capture 16:9…</div>
              </div>
              <div class="gm-preview-actions">
                <label class="gm-check"><input type="checkbox" id="gm-use-ref" checked /> Utiliser cette vue 3D comme image de référence</label>
                <button type="button" class="st-btn" id="gm-recapture">Recapturer</button>
              </div>
            </div>

            <div class="gm-form-col">
              <div class="st-sec-head">
                <span class="st-label">Prompt du monde (1re personne + audio Foley)</span>
                <button type="button" class="st-mini" id="gm-regen-prompt">Régénérer</button>
              </div>
              <textarea id="gm-prompt" rows="6" spellcheck="false"></textarea>

              <div class="gm-server-note" id="gm-server-note">
                Vérification de l’endpoint sécurisé <code>/api/genie-session</code>…
              </div>

              <div class="gm-info-strip">
                <span>Flux 720p · 24 fps · 48 kHz stéréo</span>
                <span>Plafond 120 s · Arrêt facturation par complete()</span>
                <span>Contrôles ZQSD / WASD / Flèches</span>
              </div>

              <div class="gm-launch-row">
                <button type="button" class="st-btn is-primary gm-launch" id="gm-launch">Lancer Genie 4 Live</button>
              </div>
            </div>
          </div>
        </div>

        <!-- ÉCRAN 2 : FLUX LIVE WEBRTC -->
        <div class="gm-stage" id="gm-stage" hidden>
          <div class="gm-video-wrap">
            <video id="gm-video" autoplay playsinline></video>
            <div class="gm-overlay-status" id="gm-overlay-status">Connexion WebRTC…</div>
          </div>

          <div class="gm-controls-bar">
            <div class="gm-pad" aria-label="Contrôles de déplacement">
              <button type="button" class="gm-key" data-input="key_w" title="Avancer (Z / W)">Z</button>
              <div class="gm-pad-row">
                <button type="button" class="gm-key" data-input="key_a" title="Gauche (Q / A)">Q</button>
                <button type="button" class="gm-key" data-input="key_s" title="Reculer (S)">S</button>
                <button type="button" class="gm-key" data-input="key_d" title="Droite (D)">D</button>
              </div>
            </div>

            <div class="gm-pad" aria-label="Orientation caméra">
              <button type="button" class="gm-key" data-input="arrow_up" title="Regarder en haut">↑</button>
              <div class="gm-pad-row">
                <button type="button" class="gm-key" data-input="arrow_left" title="Tourner à gauche">←</button>
                <button type="button" class="gm-key" data-input="arrow_down" title="Regarder en bas">↓</button>
                <button type="button" class="gm-key" data-input="arrow_right" title="Tourner à droite">→</button>
              </div>
            </div>

            <div class="gm-steer-col">
              <form class="gm-steer-form" id="gm-steer-form">
                <input type="text" id="gm-steer-input" placeholder="Piloter le monde en direct (ex. « Un bateau glisse sur le lac doré »)…" autocomplete="off" />
                <button type="submit" class="st-btn is-primary">Envoyer</button>
              </form>
              <div class="gm-chips" id="gm-chips"></div>
            </div>
          </div>
        </div>

        <div class="gm-error" id="gm-error" role="alert" hidden></div>
      </div>
    </div>
  `;
  document.body.appendChild(modal);

  // Références DOM
  const setupEl = modal.querySelector('#gm-setup');
  const stageEl = modal.querySelector('#gm-stage');
  const badgeEl = modal.querySelector('#gm-status-badge');
  const timerEl = modal.querySelector('#gm-timer');
  const muteBtn = modal.querySelector('#gm-mute');
  const stopBtn = modal.querySelector('#gm-stop');
  const closeBtn = modal.querySelector('#gm-close');
  const previewImg = modal.querySelector('#gm-preview-img');
  const previewMeta = modal.querySelector('#gm-preview-meta');
  const useRefCb = modal.querySelector('#gm-use-ref');
  const recaptureBtn = modal.querySelector('#gm-recapture');
  const regenPromptBtn = modal.querySelector('#gm-regen-prompt');
  const promptInput = modal.querySelector('#gm-prompt');
  const serverNoteEl = modal.querySelector('#gm-server-note');
  const launchBtn = modal.querySelector('#gm-launch');
  const videoEl = modal.querySelector('#gm-video');
  const overlayStatusEl = modal.querySelector('#gm-overlay-status');
  const steerForm = modal.querySelector('#gm-steer-form');
  const steerInput = modal.querySelector('#gm-steer-input');
  const chipsHost = modal.querySelector('#gm-chips');
  const errorEl = modal.querySelector('#gm-error');

  let capturedRef = null;
  let serverStatus = { configured: false, reachable: false, maxDurationSec: 120 };

  const showError = msg => {
    errorEl.textContent = msg || '';
    errorEl.hidden = !msg;
  };

  const session = new GenieLiveSession({
    onState: (st, detail) => {
      badgeEl.textContent = st === 'live' ? 'En direct'
        : st === 'connecting' ? 'Connexion…'
        : st === 'stopping' ? 'Arrêt…'
        : st === 'error' ? 'Erreur'
        : 'Prêt';
      badgeEl.dataset.state = st;

      const isActive = st === 'connecting' || st === 'live' || st === 'stopping';
      setupEl.hidden = isActive;
      stageEl.hidden = !isActive;
      stopBtn.hidden = !isActive;
      muteBtn.hidden = st !== 'live';
      overlayStatusEl.hidden = st === 'live';
      overlayStatusEl.textContent = detail || '';

      if (st === 'ended') {
        onToast(detail || 'Session Genie 4 terminée (facturation arrêtée).');
      }
    },
    onError: msg => {
      showError(msg);
    },
    onTick: (elapsed, maxSec) => {
      timerEl.textContent = `${fmtTimer(elapsed)} / ${fmtTimer(maxSec)}`;
      timerEl.classList.toggle('is-warn', elapsed >= maxSec - 25);
    },
  });

  // Peupler les boutons de pilotage rapide Sanguinet
  for (const preset of GENIE_STEERING_PRESETS) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'st-btn';
    b.textContent = preset.label;
    b.addEventListener('click', () => {
      void session.steer(preset.prompt);
      onToast(`Pilotage envoyé : ${preset.label}`);
    });
    chipsHost.appendChild(b);
  }

  // Pavé directionnel souris / tactile (key_down au pointerdown, key_up au pointerup/leave)
  for (const keyBtn of modal.querySelectorAll('.gm-key')) {
    const input = keyBtn.dataset.input;
    const down = e => {
      e.preventDefault();
      keyBtn.classList.add('is-held');
      session.pressInput(input);
    };
    const up = () => {
      keyBtn.classList.remove('is-held');
      session.releaseInput(input);
    };
    keyBtn.addEventListener('pointerdown', down);
    keyBtn.addEventListener('pointerup', up);
    keyBtn.addEventListener('pointerleave', up);
    keyBtn.addEventListener('pointercancel', up);
  }

  const refreshCaptureAndPrompt = ({ keepPrompt = false } = {}) => {
    const ctx = getCaptureContext();
    try {
      capturedRef = captureCanvasForGenie(ctx.canvas, ctx.renderFreshFrame);
      previewImg.src = capturedRef.dataUrl;
      previewMeta.textContent = `${capturedRef.width}×${capturedRef.height} · ${(capturedRef.rawBytes / 1024).toFixed(1)} Ko JPEG (WebRTC < 40 Ko OK)`;
    } catch (err) {
      capturedRef = null;
      previewMeta.textContent = `Capture indisponible : ${err?.message || err}`;
    }

    if (!keepPrompt) {
      promptInput.value = buildStratesWorldPrompt({
        activeLayerIds: ctx.activeLayerIds,
        cameraId: ctx.cameraId,
        lightPreset: ctx.lightPreset,
        waterNgf: ctx.waterNgf,
        refNgf: ctx.refNgf,
      });
    }
  };

  const refreshServerStatus = async () => {
    serverStatus = await checkGenieAvailability();
    if (serverStatus.configured) {
      serverNoteEl.className = 'gm-server-note is-ok';
      serverNoteEl.innerHTML = 'Endpoint sécurisé <code>/api/genie-session</code> prêt (jeton éphémère <code>auth_tokens/...</code> côté serveur, clé <code>GEMINI_API_KEY</code> protégée).';
      launchBtn.disabled = false;
    } else if (serverStatus.reachable) {
      serverNoteEl.className = 'gm-server-note is-warn';
      serverNoteEl.innerHTML = 'Clé serveur <code>GEMINI_API_KEY</code> non détectée. Ajoutez <code>GEMINI_API_KEY=...</code> (compte Gemini API payant) dans <code>.env</code> (sans préfixe <code>VITE_</code>) puis relancez Vite, ou dans les variables d’environnement Vercel.';
      launchBtn.disabled = false; // Laisse l'utilisateur voir l'erreur explicite s'il clique
    } else {
      serverNoteEl.className = 'gm-server-note is-warn';
      serverNoteEl.innerHTML = 'Endpoint <code>/api/genie-session</code> inaccessible. Lancez le serveur via <code>npm run dev</code> ou déployez avec la fonction Vercel <code>api/genie-session.js</code>.';
      launchBtn.disabled = false;
    }
  };

  recaptureBtn.addEventListener('click', () => refreshCaptureAndPrompt({ keepPrompt: true }));
  regenPromptBtn.addEventListener('click', () => refreshCaptureAndPrompt({ keepPrompt: false }));

  launchBtn.addEventListener('click', async () => {
    showError('');
    const promptText = promptInput.value.trim();
    const ref = useRefCb.checked && capturedRef
      ? { mime_type: capturedRef.mime_type, data: capturedRef.data }
      : null;

    if (!promptText && !ref) {
      showError('Renseignez un prompt ou activez la capture 3D de référence.');
      return;
    }

    launchBtn.disabled = true;
    try {
      await session.start({ videoEl, promptText, referenceImage: ref });
    } catch {
      // L'erreur est déjà affichée dans #gm-error via onError
    } finally {
      launchBtn.disabled = false;
    }
  });

  muteBtn.addEventListener('click', () => {
    videoEl.muted = !videoEl.muted;
    muteBtn.textContent = videoEl.muted ? 'Audio coupé' : 'Audio actif';
  });

  stopBtn.addEventListener('click', async () => {
    await session.stop('user');
  });

  steerForm.addEventListener('submit', async ev => {
    ev.preventDefault();
    const txt = steerInput.value.trim();
    if (!txt) return;
    steerInput.value = '';
    try {
      await session.steer(txt);
      onToast('Instruction envoyée à Genie 4.');
    } catch (err) {
      showError(err?.message || 'Impossible d’envoyer le pilotage.');
    }
  });

  const close = async () => {
    if (session.state === 'connecting' || session.state === 'live') {
      await session.stop('close');
    }
    modal.hidden = true;
  };

  closeBtn.addEventListener('click', () => { void close(); });
  modal.addEventListener('click', ev => {
    if (ev.target === modal) void close();
  });
  addEventListener('keydown', ev => {
    if (!modal.hidden && ev.key === 'Escape') {
      ev.stopPropagation();
      void close();
    }
  });

  return {
    async open() {
      showError('');
      timerEl.textContent = '00:00 / 02:00';
      timerEl.classList.remove('is-warn');
      refreshCaptureAndPrompt({ keepPrompt: false });
      modal.hidden = false;
      await refreshServerStatus();
    },
    close,
    getSession: () => session,
  };
}
