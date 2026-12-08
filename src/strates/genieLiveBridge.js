// Client navigateur Genie 4 Live World (models/genie-4 · v1beta · WebRTC) :
// - Import dynamique de @google/genai uniquement au lancement (0 octet sur le bundle initial)
// - Capture 16:9 du canvas 3D Strates compressée strictement < 40 Ko JPEG (< 62 Ko JSON WebRTC)
// - Authentification par jeton éphémère (/api/genie-session, jamais de GEMINI_API_KEY côté client)
// - Contrôles clavier non-répétitifs (key_down / key_up + releaseAllKeys sur blur)
// - Pilotage texte en cours de session (session.send(text))
// - Minuterie 120 s + arrêt explicite via session.complete() pour stopper immédiatement la facturation.
import {
  GENIE_KEY_MAP,
  WEBRTC_SAFE_IMAGE_RAW_BYTES,
  WEBRTC_SAFE_JSON_BYTES,
  buildWorldSetupPayload,
} from './geniePromptBuilder.js';

export async function checkGenieAvailability() {
  try {
    const res = await fetch('/api/genie-session', { method: 'GET', cache: 'no-store' });
    if (!res.ok) return { configured: false, reachable: false, maxDurationSec: 120 };
    const data = await res.json();
    return {
      configured: Boolean(data?.configured),
      reachable: true,
      model: data?.model || 'models/genie-4',
      maxDurationSec: Number(data?.maxDurationSec) || 120,
    };
  } catch {
    return { configured: false, reachable: false, maxDurationSec: 120 };
  }
}

/**
 * Capture le canvas 3D Three.js courant au ratio 16:9 et le compresse en JPEG
 * sous le plafond WebRTC DataChannel (< 40 Ko octets bruts => < 54 Ko base64).
 */
export function captureCanvasForGenie(sourceCanvas, renderFreshFrame = null, maxRawBytes = WEBRTC_SAFE_IMAGE_RAW_BYTES) {
  if (!sourceCanvas) throw new Error('Canvas 3D introuvable pour la capture.');
  if (typeof renderFreshFrame === 'function') renderFreshFrame();

  const sw = sourceCanvas.width || sourceCanvas.clientWidth || 1280;
  const sh = sourceCanvas.height || sourceCanvas.clientHeight || 720;
  const targetRatio = 16 / 9;
  const srcRatio = sw / Math.max(1, sh);

  let sx = 0, sy = 0, cropW = sw, cropH = sh;
  if (srcRatio > targetRatio) {
    cropW = Math.round(sh * targetRatio);
    sx = Math.round((sw - cropW) * 0.5);
  } else if (srcRatio < targetRatio) {
    cropH = Math.round(sw / targetRatio);
    sy = Math.round((sh - cropH) * 0.5);
  }

  const resolutions = [
    [1280, 720],
    [960, 540],
    [768, 432],
    [640, 360],
  ];
  const qualities = [0.76, 0.64, 0.54, 0.45, 0.36];
  const off = document.createElement('canvas');
  const ctx = off.getContext('2d');

  let best = null;
  for (const [tw, th] of resolutions) {
    off.width = tw;
    off.height = th;
    ctx.drawImage(sourceCanvas, sx, sy, cropW, cropH, 0, 0, tw, th);
    for (const q of qualities) {
      const dataUrl = off.toDataURL('image/jpeg', q);
      const base64 = dataUrl.split(',')[1] || '';
      const rawBytes = Math.floor((base64.length * 3) / 4);
      best = {
        mime_type: 'image/jpeg',
        data: base64,
        dataUrl,
        width: tw,
        height: th,
        rawBytes,
        quality: q,
      };
      if (rawBytes <= maxRawBytes) return best;
    }
  }
  return best;
}

export class GenieLiveSession {
  constructor({ onState = () => {}, onError = () => {}, onTick = () => {} } = {}) {
    this.onState = onState;
    this.onError = onError;
    this.onTick = onTick;

    this.state = 'idle'; // 'idle' | 'connecting' | 'live' | 'stopping' | 'ended' | 'error'
    this.session = null;
    this.eventLoop = null;
    this.heldKeys = new Set();
    this.maxDurationSec = 120;
    this.elapsedSec = 0;
    this._timerId = 0;
    this._startedAtMs = 0;
    this._stopping = false;

    this._onKeyDown = this._handleKeyDown.bind(this);
    this._onKeyUp = this._handleKeyUp.bind(this);
    this._onBlur = this.releaseAllKeys.bind(this);
    this._onPageHide = () => { void this.stop('pagehide'); };
  }

  _setState(next, detail = '') {
    this.state = next;
    try { this.onState(next, detail); } catch {}
  }

  async start({ videoEl, promptText, referenceImage = null }) {
    if (this.state === 'connecting' || this.state === 'live') return;
    this._stopping = false;
    this.elapsedSec = 0;
    this._setState('connecting', 'Création du jeton éphémère sécurisé…');

    try {
      // 1. Valider la taille du payload world_setup AVANT de consommer un jeton serveur
      const { payload: setupPayload, serializedBytes } = buildWorldSetupPayload({
        text: promptText,
        referenceImage,
        transport: 'webrtc',
      });
      if (serializedBytes > WEBRTC_SAFE_JSON_BYTES) {
        throw new Error(`Image de référence trop lourde pour WebRTC (${serializedBytes} octets).`);
      }

      // 2. Demander interactionId + authToken au backend (/api/genie-session)
      const resp = await fetch('/api/genie-session', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data?.interactionId || !data?.authToken) {
        throw new Error(data?.error || `Échec /api/genie-session (HTTP ${resp.status}).`);
      }
      this.maxDurationSec = Number(data.maxDurationSec) || 120;

      // 3. Charger @google/genai à la demande et ouvrir la session WebRTC v1beta
      this._setState('connecting', 'Connexion WebRTC 720p 24 fps · 48 kHz…');
      const { GoogleGenAI } = await import('@google/genai');
      const clientAi = new GoogleGenAI({
        apiKey: data.authToken,
        apiVersion: 'v1beta',
      });

      const session = await clientAi.interactions.connect(
        data.interactionId,
        { transport: 'webrtc', api_version: 'v1beta' },
        { timeout_ms: 30_000 },
      );
      this.session = session;

      // Attacher les pistes vidéo 16:9 + audio stéréo 48 kHz au <video autoplay playsinline>
      session.transport.setVideoElement(videoEl);

      // 4. Boucle unique de réception des événements (jamais de while(true) autour)
      this.eventLoop = (async () => {
        try {
          for await (const event of session.receive()) {
            if (event.event_type === 'error') {
              const msg = event.error?.message || JSON.stringify(event.error || 'Erreur Genie 4');
              this.onError(msg);
              this._setState('error', msg);
            } else if (event.event_type === 'interaction.completed' || event.event_type === 'interaction.canceled') {
              break;
            }
          }
        } catch (err) {
          if (!this._stopping) {
            const msg = err?.message || 'Flux Genie 4 interrompu.';
            this.onError(msg);
            this._setState('error', msg);
          }
        } finally {
          this._clearTimer();
          this._unbindListeners();
          if (!this._stopping && this.state === 'live') {
            this._setState('ended', 'Session Genie 4 terminée.');
          }
        }
      })();

      // 5. Envoyer l'événement world_setup obligatoire avant toute action
      this._setState('connecting', 'Initialisation du monde vivant de Sanguinet…');
      await session.send(setupPayload);

      // 6. Activer les contrôles clavier & minuterie 120 s
      this._bindListeners();
      this._startedAtMs = performance.now();
      this._timerId = setInterval(() => {
        this.elapsedSec = Math.min(this.maxDurationSec, (performance.now() - this._startedAtMs) / 1000);
        this.onTick(this.elapsedSec, this.maxDurationSec);
        if (this.elapsedSec >= this.maxDurationSec - 1) {
          void this.stop('limit');
        }
      }, 250);

      this._setState('live', 'En direct · 720p 24 fps · Audio 48 kHz');
    } catch (err) {
      this._clearTimer();
      this._unbindListeners();
      const msg = err?.message || 'Erreur lors du lancement de Genie 4.';
      this.onError(msg);
      this._setState('error', msg);
      throw err;
    }
  }

  async steer(text) {
    const clean = String(text || '').trim();
    if (!clean || !this.session || this.state !== 'live') return;
    await this.session.send(clean);
  }

  pressInput(input) {
    if (!this.session || this.state !== 'live' || !input || this.heldKeys.has(input)) return;
    this.heldKeys.add(input);
    void this.session
      .send({ event_type: 'user_action', action: 'key_down', input })
      .catch(() => {});
  }

  releaseInput(input) {
    if (!this.session || !input || !this.heldKeys.delete(input)) return;
    void this.session
      .send({ event_type: 'user_action', action: 'key_up', input })
      .catch(() => {});
  }

  releaseAllKeys() {
    if (!this.heldKeys.size) return;
    for (const input of this.heldKeys) {
      if (this.session) {
        void this.session
          .send({ event_type: 'user_action', action: 'key_up', input })
          .catch(() => {});
      }
    }
    this.heldKeys.clear();
  }

  _handleKeyDown(ev) {
    if (this.state !== 'live') return;
    if (ev.target && /INPUT|TEXTAREA|SELECT/.test(ev.target.tagName)) return;
    if (ev.repeat) return;
    const input = GENIE_KEY_MAP[ev.code];
    if (!input || this.heldKeys.has(input)) return;
    ev.preventDefault();
    this.pressInput(input);
  }

  _handleKeyUp(ev) {
    const input = GENIE_KEY_MAP[ev.code];
    if (!input || !this.heldKeys.has(input)) return;
    ev.preventDefault();
    this.releaseInput(input);
  }

  _bindListeners() {
    window.addEventListener('keydown', this._onKeyDown);
    window.addEventListener('keyup', this._onKeyUp);
    window.addEventListener('blur', this._onBlur);
    window.addEventListener('pagehide', this._onPageHide);
  }

  _unbindListeners() {
    window.removeEventListener('keydown', this._onKeyDown);
    window.removeEventListener('keyup', this._onKeyUp);
    window.removeEventListener('blur', this._onBlur);
    window.removeEventListener('pagehide', this._onPageHide);
  }

  _clearTimer() {
    if (this._timerId) {
      clearInterval(this._timerId);
      this._timerId = 0;
    }
  }

  async stop(reason = 'user') {
    if (this._stopping) return;
    this._stopping = true;
    this._clearTimer();
    this._unbindListeners();
    this.releaseAllKeys();

    const sess = this.session;
    const loop = this.eventLoop;
    this.session = null;
    this.eventLoop = null;

    if (sess) {
      this._setState('stopping', 'Clôture propre de la session (arrêt facturation)…');
      try {
        // Toujours appeler complete() (et non detach()) pour stopper immédiatement le flux serveur et la facturation
        await sess.complete();
      } catch {
        try { await sess.cancel(); } catch {}
      }
      if (loop) {
        await Promise.race([loop, new Promise(r => setTimeout(r, 2500))]).catch(() => {});
      }
    }

    this._setState('ended', reason === 'limit' ? 'Durée maximale (120 s) atteinte.' : 'Session clôturée.');
  }
}
