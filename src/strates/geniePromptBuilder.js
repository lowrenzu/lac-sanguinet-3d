// Helpers purs pour Genie 4 Live World (models/genie-4, v1beta) :
// - table de correspondance clavier physique (compatible AZERTY ZQSD + QWERTY WASD + Flèches)
// - génération d'un world_prompt optimisé 1re personne + Foley physique selon les strates actives
// - construction & validation stricte du payload world_setup (< 64 Ko pour RTCDataChannel WebRTC).

export const WEBRTC_DATACHANNEL_MAX_BYTES = 65_536;
export const WEBRTC_SAFE_JSON_BYTES = 62_000;
export const WEBRTC_SAFE_IMAGE_RAW_BYTES = 40_000;

export const GENIE_KEY_MAP = Object.freeze({
  KeyW: 'key_w',
  KeyA: 'key_a',
  KeyS: 'key_s',
  KeyD: 'key_d',
  ArrowUp: 'arrow_up',
  ArrowDown: 'arrow_down',
  ArrowLeft: 'arrow_left',
  ArrowRight: 'arrow_right',
  KeyE: 'key_e',
  Space: 'space',
});

export const GENIE_STEERING_PRESETS = [
  {
    id: 'golden_hour',
    label: 'Soleil couchant',
    prompt: 'Warm golden sunset light sweeps low across Lake Cazaux-Sanguinet, casting long soft shadows over the sand and pines while cicadas chirp softly.',
  },
  {
    id: 'summer_breeze',
    label: 'Brise des pins',
    prompt: 'A fresh Atlantic summer breeze blows through the maritime pines, making needles rustle loudly and small bright ripples lap against the sandy shore.',
  },
  {
    id: 'light_rain',
    label: 'Pluie douce',
    prompt: 'A gentle warm rain starts falling over Sanguinet, darkening the stone pavements and red roof tiles with the crisp sound of raindrops on leaves and water.',
  },
  {
    id: 'evening_lamps',
    label: 'Lumières du soir',
    prompt: 'Dusk settles gently over the village as warm amber street lamps switch on along the sidewalks and soft reflections shimmer across the calm lake.',
  },
  {
    id: 'lakeshore_walk',
    label: 'Bord de plage',
    prompt: 'A wooden boardwalk ahead leads directly onto fine pale golden beach sand beside crystal-clear shallow turquoise lake water gently lapping at the shore.',
  },
  {
    id: 'village_life',
    label: 'Vie du bourg',
    prompt: 'A few pedestrians stroll calmly past the sunlit red-tiled Landes houses and bakery terrace, with quiet footsteps on stone and distant birdsong.',
  },
];

const CAMERA_HINTS = {
  bourg: 'walking at eye level along the sunlit town square and avenues of Sanguinet, passing traditional white-plaster Landes houses with warm clay canal-tile roofs, stone curbs, and trimmed green hedges',
  lac: 'walking along the scenic sandy shoreline of Lake Cazaux-Sanguinet with wide panoramic views across clear freshwater toward distant maritime pine forests',
  eglise: 'walking along the quiet lane beside Saint-Sauveur church in Sanguinet descending toward the tree-lined lake shore',
  beaurivage: 'walking along the wooden lakeside promenade and small boat harbor of Port de Beaurivage beside calm clear water and wooden pontoons',
  caton: 'walking barefoot along the fine golden sand of Caton beach lined with tall reedbeds, maritime pines, and gentle clear shallow water',
  grands_lacs: 'walking along the Avenue des Grands Lacs in Sanguinet past local shops, sunlit sidewalks, white conical street lamps, and pine trees',
  pavillon: 'walking along a quiet sandy path through the Pavillon lakeside neighborhood surrounded by Landes villas and tall maritime pines',
};

const LIGHT_HINTS = {
  morning: 'crisp clear morning sunlight with fresh dew and pale blue Atlantic sky',
  noon: 'bright high summer midday sun with sharp shadows and vivid turquoise shallow water',
  afternoon: 'warm sunlit afternoon light under a bright Landes blue sky with light drifting clouds',
  sunset: 'low amber sunset light painting long warm reflections across the water and facades',
  cinema: 'dramatic golden-hour sunlight with warm amber highlights and cool blue shadows',
};

/**
 * Construit un prompt Genie 4 respectant les bonnes pratiques du modèle :
 * perspective piétonne à la première personne + audio Foley physique concret (pas de musique).
 */
export function buildStratesWorldPrompt({
  activeLayerIds = [],
  cameraId = 'bourg',
  lightPreset = 'afternoon',
  waterNgf = 20.7,
  refNgf = 20.7,
} = {}) {
  const has = id => activeLayerIds.includes(id);
  const place = CAMERA_HINTS[cameraId] || CAMERA_HINTS.bourg;
  const light = LIGHT_HINTS[lightPreset] || LIGHT_HINTS.afternoon;

  const elements = [];
  if (has('eau')) {
    const levelNote = waterNgf < refNgf - 1.2
      ? 'with lowered water level exposing wide pale sandy shoals'
      : 'with clear freshwater gently lapping the sandy shore';
    elements.push(`lake water ${levelNote}`);
  } else {
    elements.push('a completely drained sandy lakebed revealing the sculpted ancient riverbed of the Gourgue valley');
  }

  if (has('herbe') || has('plantes')) {
    elements.push('lush meadow grass, coastal dunes, bracken ferns, heather, and lakeside reedbeds');
  }
  if (has('arbres')) {
    elements.push('tall Landes maritime pines and pedunculate oaks');
  }
  if (has('voirie')) {
    elements.push('clean asphalt streets, stone sidewalks, and sandy bike paths');
  }
  if (has('mobilier') || has('details')) {
    elements.push('benches, wooden piers, coastal rocks, street lamps, and flower planters');
  }
  if (has('batiments')) {
    elements.push('authentic whitewashed Landes villas and Sanguinet village buildings with terracotta tile roofs');
  } else {
    elements.push('an untouched natural landscape with no buildings');
  }

  const foleyParts = [];
  if (has('voirie') || has('batiments')) foleyParts.push('natural footsteps on paved stone and gravel');
  else foleyParts.push('soft footsteps on dry sand and pine needles');
  if (has('eau')) foleyParts.push('gentle lake ripples lapping on the shore');
  if (has('arbres') || has('plantes')) foleyParts.push('pine needles and reeds rustling in a light breeze, distant birdsong');
  if (!foleyParts.length) foleyParts.push('soft wind across open sandy terrain');

  return (
    `Photorealistic first-person walking view in Sanguinet (Landes, southwest France), ${place}, ` +
    `bathed in ${light}. The scene features ${elements.join(', ')}. ` +
    `Faithfully preserve the layout and atmosphere of the reference view as a living real-world environment. ` +
    `Audio: ${foleyParts.join(', ')}.`
  );
}

/**
 * Assemble l'événement obligatoire `world_setup` selon le protocole exact Genie 4 v1beta :
 * - `world_prompt`: `{ text }` (sans champ "type")
 * - `reference_image`: sibling de premier niveau `{ mime_type, data }` (sans champ "type")
 * - Vérifie que la taille JSON sérialisée reste strictement sous 64 Ko pour WebRTC.
 */
export function buildWorldSetupPayload({ text, referenceImage = null, transport = 'webrtc' } = {}) {
  const cleanText = String(text || '').trim();
  if (!cleanText && !referenceImage) {
    throw new Error('world_setup exige au moins un world_prompt ou une reference_image.');
  }

  const payload = {
    event_type: 'world_setup',
  };
  if (cleanText) {
    payload.world_prompt = { text: cleanText };
  }
  if (referenceImage && referenceImage.data) {
    payload.reference_image = {
      mime_type: referenceImage.mime_type || 'image/jpeg',
      data: referenceImage.data,
    };
  }

  const serializedBytes = new TextEncoder().encode(JSON.stringify(payload)).length;
  if (transport === 'webrtc' && serializedBytes >= WEBRTC_DATACHANNEL_MAX_BYTES) {
    throw new Error(
      `Payload world_setup trop volumineux pour WebRTC (${serializedBytes} octets >= ${WEBRTC_DATACHANNEL_MAX_BYTES}). Compressez davantage l'image de référence.`
    );
  }

  return { payload, serializedBytes };
}
