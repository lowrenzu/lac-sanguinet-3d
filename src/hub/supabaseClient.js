// Client Supabase + API temps réel pour le Hub Territorial V2 (lac-sanguinet-hub)
import { createClient } from '@supabase/supabase-js';

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || '';
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY || '';

export const isSupabaseConfigured = Boolean(SUPABASE_URL && SUPABASE_KEY);

export const supabase = isSupabaseConfigured
  ? createClient(SUPABASE_URL, SUPABASE_KEY, {
      auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true, flowType: 'pkce' },
    })
  : null;

export const HUB_SPACES = [
  {
    id: 'decouverte',
    legacyProfile: 'touriste',
    short: 'Découverte',
    title: 'Découverte & Tourisme',
    desc: 'Plages, ports, visite guidée 3D, balades, agenda du jour et panoramas sur le lac.',
    tags: ['Plages & Ports', 'Visite 3D', 'Agenda'],
    accent: '#38bdf8',
  },
  {
    id: 'commerces',
    legacyProfile: 'habitants',
    short: 'Commerces',
    title: 'Vie Locale & Commerces',
    desc: 'Annuaire 3D de Sanguinet, horaires en direct, hébergements, vélos et accès.',
    tags: ['Bourg 3D', 'Horaires', 'Services'],
    accent: '#34d399',
  },
  {
    id: 'associations',
    legacyProfile: 'specialistes',
    short: 'Assos & Lac',
    title: 'Associations, Nautisme & Pêche',
    desc: 'Clubs voile, AAPPMA, cales de mise à l’eau, herbiers, vent 3D et régates.',
    tags: ['Nautisme', 'AAPPMA', 'Bathy 5 m'],
    accent: '#f59e0b',
  },
  {
    id: 'patrimoine',
    legacyProfile: 'touriste',
    short: 'Patrimoine',
    title: 'Patrimoine & Musée (CRESS)',
    desc: 'Récit animé 4 000 ans, 5 villages engloutis et collection subaquatique du CRESS.',
    tags: ['Histoire 3D', 'CRESS', 'Pirogues'],
    accent: '#fbbf24',
  },
  {
    id: 'mairie',
    legacyProfile: 'habitants',
    short: 'Mairie',
    title: 'Mairie, Services & Territoire',
    desc: 'Niveau NGF en direct, simulations d’étiage, zones réglementaires et validation.',
    tags: ['Niveau NGF', 'Arrêtés', 'Modération'],
    accent: '#60a5fa',
  },
  {
    id: 'exploration',
    legacyProfile: 'projet',
    short: 'Jeux & Tests',
    title: 'Exploration libre, Jeux & Labos',
    desc: 'Conduite libre à Sanguinet, balade parallaxe et ateliers expérimentaux 3D.',
    tags: ['Jeux 3D', 'Parallaxe', 'Labos'],
    accent: '#c084fc',
  },
];

export const getHubSpace = id => {
  const mapOld = { touriste: 'decouverte', habitants: 'commerces', specialistes: 'associations', projet: 'exploration', jeux: 'exploration' };
  const key = mapOld[id] || id;
  return HUB_SPACES.find(s => s.id === key) || HUB_SPACES[0];
};

export async function fetchHubCounts(communeId = 'sanguinet') {
  if (!supabase) return { places: 0, events: 0, online: false };
  try {
    const [pRes, eRes] = await Promise.all([
      supabase.from('hub_places').select('*', { count: 'exact', head: true }).eq('commune_id', communeId),
      supabase.from('hub_events').select('*', { count: 'exact', head: true }).eq('commune_id', communeId),
    ]);
    return {
      places: pRes.count ?? 0,
      events: eRes.count ?? 0,
      online: !pRes.error && !eRes.error,
      error: pRes.error || eRes.error || null,
    };
  } catch (err) {
    return { places: 0, events: 0, online: false, error: err };
  }
}

export async function fetchHubDirectory(communeId = 'sanguinet') {
  if (!supabase) return { communes: [], places: [], events: [], zones: [], dossiers: [], online: false };
  try {
    const [cRes, pRes, eRes, zRes, dRes] = await Promise.all([
      supabase.from('communes').select('*').order('name'),
      supabase.from('hub_places').select('*').eq('commune_id', communeId).order('name'),
      supabase.from('hub_events').select('*').eq('commune_id', communeId).order('starts_at'),
      supabase.from('hub_zones').select('*').eq('commune_id', communeId).order('created_at', { ascending: false }),
      supabase.from('hub_dossiers').select('*').eq('commune_id', communeId).order('updated_at', { ascending: false }),
    ]);
    return {
      communes: cRes.data || [],
      places: pRes.data || [],
      events: eRes.data || [],
      zones: zRes.data || [],
      dossiers: dRes.data || [],
      online: !pRes.error && !dRes.error,
      error: pRes.error || eRes.error || zRes.error || dRes.error || null,
    };
  } catch (err) {
    return { communes: [], places: [], events: [], zones: [], dossiers: [], online: false, error: err };
  }
}

export async function getSessionActor() {
  if (!supabase) return { user: null, profile: null };
  const { data: { session } } = await supabase.auth.getSession();
  if (!session?.user) return { user: null, profile: null };
  const { data: profile } = await supabase
    .from('actor_profiles')
    .select('*')
    .eq('id', session.user.id)
    .maybeSingle();
  return { user: session.user, profile };
}

export async function signInActor(email, password) {
  if (!supabase) throw new Error('Supabase non configuré');
  const { data, error } = await supabase.auth.signInWithPassword({ email, password });
  if (error) throw error;
  return data;
}

export async function signUpActor({ email, password, role, orgName, communeId = 'sanguinet' }) {
  if (!supabase) throw new Error('Supabase non configuré');
  const { data, error } = await supabase.auth.signUp({
    email,
    password,
    options: {
      data: { role, org_name: orgName, commune_id: communeId },
    },
  });
  if (error) throw error;
  return data;
}

export async function signOutActor() {
  if (!supabase) return;
  await supabase.auth.signOut();
}

async function sha256Hex(str) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(str));
  return [...new Uint8Array(buf)].map(b => b.toString(16).padStart(2, '0')).join('');
}

function randomHex(bytes = 32) {
  const arr = new Uint8Array(bytes);
  crypto.getRandomValues(arr);
  return [...arr].map(b => b.toString(16).padStart(2, '0')).join('');
}

function waitAbortable(ms, signal) {
  return new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(new DOMException('Annulé', 'AbortError'));
    const tid = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(tid);
      reject(new DOMException('Annulé', 'AbortError'));
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });
}

export async function signInWithGoogle({ signal } = {}) {
  if (!supabase) throw new Error('Supabase non configuré');
  try {
    const res = await fetch(`${SUPABASE_URL}/auth/v1/settings`, {
      headers: { apikey: SUPABASE_KEY },
      signal,
    });
    if (res.ok) {
      const settings = await res.json();
      if (settings?.external?.google === false) {
        throw new Error('Connexion Google non encore activée sur Supabase Auth : activez le provider Google dans le Dashboard Supabase (Authentication → Providers → Google).');
      }
    }
  } catch (err) {
    if (err?.name === 'AbortError' || err?.message?.includes('Supabase Auth')) throw err;
  }

  const relayId = crypto.randomUUID();
  const secret = randomHex(32);
  const secretHash = await sha256Hex(secret);
  const relayEndpoint = `${SUPABASE_URL}/functions/v1/auth-relay`;

  const initRes = await fetch(relayEndpoint, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
    body: JSON.stringify({ action: 'init', relay_id: relayId, secret_hash: secretHash }),
    signal,
  });
  if (!initRes.ok) {
    throw new Error('Initialisation du relais OAuth impossible');
  }

  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: `${relayEndpoint}?relay=${relayId}`,
      skipBrowserRedirect: true,
      queryParams: { prompt: 'select_account' },
    },
  });
  if (error) throw error;
  if (!data?.url) throw new Error('URL Google OAuth introuvable');

  window.open(data.url, '_blank', 'noopener');

  const deadline = Date.now() + 150000;
  while (Date.now() < deadline) {
    await waitAbortable(1200, signal);
    const pollRes = await fetch(relayEndpoint, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SUPABASE_KEY },
      body: JSON.stringify({ action: 'poll', relay_id: relayId, secret }),
      signal,
    });
    if (!pollRes.ok) continue;
    const payload = await pollRes.json();
    if (payload.status === 'pending') continue;
    if (payload.status === 'expired') {
      throw new Error('Session OAuth expirée — veuillez réessayer.');
    }
    if (payload.status === 'done') {
      if (payload.error) throw new Error(payload.error);
      const { data: exData, error: exErr } = await supabase.auth.exchangeCodeForSession(
        payload.code,
        data.flowId ? { flowId: data.flowId } : undefined,
      );
      if (exErr) throw exErr;
      return exData;
    }
  }
  throw new Error('Délai d’attente Google dépassé (150 s) — veuillez réessayer.');
}

export async function updateActorProfile({ userId, role, orgName, communeId = 'sanguinet' }) {
  if (!supabase) throw new Error('Supabase non configuré');
  const { data, error } = await supabase
    .from('actor_profiles')
    .update({
      role,
      org_name: orgName,
      commune_id: communeId,
    })
    .eq('id', userId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export function onActorAuthChange(cb) {
  if (!supabase) return () => {};
  const { data: { subscription } } = supabase.auth.onAuthStateChange((event, session) => cb(event, session));
  return () => subscription.unsubscribe();
}

export async function submitHubPlace(payload) {
  if (!supabase) throw new Error('Supabase non configuré');
  const { data, error } = await supabase.from('hub_places').insert(payload).select().single();
  if (error) throw error;
  return data;
}

export async function moderateHubPlace(placeId, nextStatus) {
  if (!supabase) throw new Error('Supabase non configuré');
  const { data, error } = await supabase
    .from('hub_places')
    .update({ status: nextStatus, updated_at: new Date().toISOString() })
    .eq('id', placeId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function fetchSharedDossierByToken(token) {
  if (!supabase || !token) return null;
  const { data, error } = await supabase.rpc('get_shared_dossier', { p_token: String(token).trim() });
  if (error) throw error;
  return Array.isArray(data) ? (data[0] || null) : (data || null);
}

export async function saveHubDossier(payload) {
  if (!supabase) throw new Error('Supabase non configuré');
  const nowIso = new Date().toISOString();
  if (payload?.id) {
    const patch = {
      domain: payload.domain,
      title: payload.title,
      description: payload.description ?? '',
      visibility: payload.visibility,
      approved: Boolean(payload.approved),
      features: Array.isArray(payload.features) ? payload.features : [],
      slides: Array.isArray(payload.slides) ? payload.slides : [],
      updated_at: nowIso,
    };
    const { data, error } = await supabase
      .from('hub_dossiers')
      .update(patch)
      .eq('id', payload.id)
      .select()
      .single();
    if (error) throw error;
    return data;
  }
  const row = {
    commune_id: payload.commune_id || 'sanguinet',
    owner_id: payload.owner_id,
    author_label: payload.author_label || '',
    domain: payload.domain || 'mairie',
    title: payload.title,
    description: payload.description ?? '',
    visibility: payload.visibility || 'private',
    approved: Boolean(payload.approved),
    features: Array.isArray(payload.features) ? payload.features : [],
    slides: Array.isArray(payload.slides) ? payload.slides : [],
    updated_at: nowIso,
  };
  const { data, error } = await supabase.from('hub_dossiers').insert(row).select().single();
  if (error) throw error;
  return data;
}

export async function moderateHubDossier(dossierId, approved) {
  if (!supabase) throw new Error('Supabase non configuré');
  const { data, error } = await supabase
    .from('hub_dossiers')
    .update({
      approved: Boolean(approved),
      visibility: approved ? 'public' : 'link',
      updated_at: new Date().toISOString(),
    })
    .eq('id', dossierId)
    .select()
    .single();
  if (error) throw error;
  return data;
}

export async function deleteHubDossier(dossierId) {
  if (!supabase) throw new Error('Supabase non configuré');
  const { error } = await supabase.from('hub_dossiers').delete().eq('id', dossierId);
  if (error) throw error;
  return true;
}

export const ARCADE_BOARDS = [
  { id: 'tour_mairie', label: 'Chrono · Tour Mairie', unit: 's', lowerIsBetter: true },
  { id: 'grand_tour', label: 'Chrono · Grand Tour', unit: 's', lowerIsBetter: true },
  { id: 'regate_baie', label: 'Régate · 5 Bouées Baie', unit: 's', lowerIsBetter: true },
  { id: 'gta_cascades', label: 'Primes & Missions GTA', unit: '€', lowerIsBetter: false },
  { id: 'chasse_cites', label: 'Chasse aux 5 Cités', unit: 's', lowerIsBetter: true },
];

export async function fetchArcadeLeaderboards(limitPerBoard = 5) {
  const byBoard = Object.fromEntries(ARCADE_BOARDS.map(b => [b.id, []]));
  if (!supabase) return { online: false, byBoard };
  try {
    const { data, error } = await supabase
      .from('arcade_scores')
      .select('*')
      .order('updated_at', { ascending: false })
      .limit(200);
    if (error) return { online: false, byBoard, error };
    for (const row of data || []) {
      if (byBoard[row.board_id]) byBoard[row.board_id].push(row);
    }
    for (const b of ARCADE_BOARDS) {
      byBoard[b.id].sort((a, c) =>
        b.lowerIsBetter
          ? Number(a.metric_value) - Number(c.metric_value)
          : Number(c.metric_value) - Number(a.metric_value),
      );
      byBoard[b.id] = byBoard[b.id].slice(0, limitPerBoard);
    }
    return { online: true, byBoard };
  } catch (err) {
    return { online: false, byBoard, error: err };
  }
}

export async function submitArcadeScore({ boardId, metricValue, lowerIsBetter = true, vehicleLabel = '' }) {
  const val = Number(metricValue);
  if (!boardId || !Number.isFinite(val) || val <= 0) return { saved: false, local: false };
  const lsKey = `sanguinet-arcade:best:${boardId}`;
  try {
    const prevLocal = Number(localStorage.getItem(lsKey));
    const betterLocal = !Number.isFinite(prevLocal) || prevLocal <= 0 || (lowerIsBetter ? val < prevLocal : val > prevLocal);
    if (betterLocal) localStorage.setItem(lsKey, val.toFixed(2));
  } catch {}

  if (!supabase) return { saved: false, local: true };
  try {
    const { user, profile } = await getSessionActor();
    if (!user) return { saved: false, local: true };
    const { data: existing } = await supabase
      .from('arcade_scores')
      .select('id, metric_value')
      .eq('user_id', user.id)
      .eq('board_id', boardId)
      .maybeSingle();

    if (existing) {
      const oldVal = Number(existing.metric_value);
      const isBetter = lowerIsBetter ? val < oldVal : val > oldVal;
      if (!isBetter) return { saved: false, local: true, keptBest: oldVal };
      const { data, error } = await supabase
        .from('arcade_scores')
        .update({
          metric_value: Number(val.toFixed(2)),
          vehicle_label: vehicleLabel || '',
          player_name: profile?.org_name || user.user_metadata?.full_name || user.email || 'Pilote',
          updated_at: new Date().toISOString(),
        })
        .eq('id', existing.id)
        .select()
        .single();
      if (error) throw error;
      return { saved: true, local: true, row: data };
    }

    const { data, error } = await supabase
      .from('arcade_scores')
      .insert({
        user_id: user.id,
        player_name: profile?.org_name || user.user_metadata?.full_name || user.email || 'Pilote',
        board_id: boardId,
        metric_value: Number(val.toFixed(2)),
        lower_is_better: Boolean(lowerIsBetter),
        vehicle_label: vehicleLabel || '',
      })
      .select()
      .single();
    if (error) throw error;
    return { saved: true, local: true, row: data };
  } catch (err) {
    return { saved: false, local: true, error: err };
  }
}

export async function syncLocalArcadeScores() {
  const candidates = [
    { key: 'sanguinet-drive:mairie-best-lap-v1', boardId: 'tour_mairie', lowerIsBetter: true, vehicleLabel: 'Sanguinet Drive' },
    { key: 'sanguinet-drive:best-time-v1', boardId: 'grand_tour', lowerIsBetter: true, vehicleLabel: 'Sanguinet Drive' },
    { key: 'sanguinet-drive:cash-v1', boardId: 'gta_cascades', lowerIsBetter: false, vehicleLabel: 'Garage Sanguinet' },
    { key: 'sanguinet-arcade:best:regate_baie', boardId: 'regate_baie', lowerIsBetter: true, vehicleLabel: 'Bateau Hors-Bord' },
    { key: 'sanguinet-arcade:best:chasse_cites', boardId: 'chasse_cites', lowerIsBetter: true, vehicleLabel: 'Radar 3D' },
  ];
  let synced = 0;
  for (const c of candidates) {
    try {
      const v = Number(localStorage.getItem(c.key));
      if (!Number.isFinite(v) || v <= 0) continue;
      const res = await submitArcadeScore({
        boardId: c.boardId,
        metricValue: v,
        lowerIsBetter: c.lowerIsBetter,
        vehicleLabel: c.vehicleLabel,
      });
      if (res.saved) synced++;
    } catch {}
  }
  return synced;
}
