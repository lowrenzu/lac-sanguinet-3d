// Backend sécurisé (Vercel Function + module partagé dev/prod) pour Genie 4 Live World :
// crée une interaction `models/genie-4` (v1beta) et délivre un jeton éphémère `auth_tokens/...`
// sans JAMAIS exposer `GEMINI_API_KEY` côté navigateur.
import { GoogleGenAI } from '@google/genai';

export const GENIE_MODEL = 'models/genie-4';
export const GENIE_API_VERSION = 'v1beta';
export const GENIE_MAX_DURATION_SEC = 120;

export async function createGenieSessionToken(apiKey) {
  if (!apiKey || !String(apiKey).trim()) {
    const err = new Error(
      'Clé serveur GEMINI_API_KEY absente. Ajoutez GEMINI_API_KEY (compte Gemini API payant) dans .env côté serveur ou dans les variables d’environnement Vercel.'
    );
    err.statusCode = 503;
    err.code = 'MISSING_GEMINI_API_KEY';
    throw err;
  }

  const serverAi = new GoogleGenAI({
    apiKey: String(apiKey).trim(),
    apiVersion: GENIE_API_VERSION,
  });

  const interaction = await serverAi.interactions.create(
    {
      model: GENIE_MODEL,
      api_version: GENIE_API_VERSION,
    },
    { timeout_ms: 30_000 },
  );

  try {
    const tokenResp = await serverAi.interactions.authTokens.create(
      interaction.id,
      { api_version: GENIE_API_VERSION },
      { timeout_ms: 30_000 },
    );

    return {
      interactionId: interaction.id,
      authToken: tokenResp.auth_token,
      model: GENIE_MODEL,
      apiVersion: GENIE_API_VERSION,
      maxDurationSec: GENIE_MAX_DURATION_SEC,
    };
  } catch (err) {
    await serverAi.interactions
      .cancel(interaction.id, { api_version: GENIE_API_VERSION }, { timeout_ms: 15_000 })
      .catch(() => {});
    throw err;
  }
}

export default async function handler(req, res) {
  res.setHeader('Cache-Control', 'no-store');
  res.setHeader('Content-Type', 'application/json; charset=utf-8');

  const apiKey = process.env.GEMINI_API_KEY || '';

  if (req.method === 'GET') {
    res.status(200).json({
      configured: Boolean(apiKey.trim()),
      model: GENIE_MODEL,
      maxDurationSec: GENIE_MAX_DURATION_SEC,
    });
    return;
  }

  if (req.method !== 'POST') {
    res.setHeader('Allow', 'GET, POST');
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  try {
    const session = await createGenieSessionToken(apiKey);
    res.status(200).json(session);
  } catch (err) {
    const status = Number(err?.statusCode || err?.status) || 502;
    res.status(status).json({
      error: err?.message || 'Impossible de créer une session Genie 4.',
      code: err?.code || 'GENIE_SESSION_ERROR',
    });
  }
}
