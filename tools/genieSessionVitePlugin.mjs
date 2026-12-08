// Middleware Vite (dev & preview) pour /api/genie-session :
// lit GEMINI_API_KEY côté serveur (.env sans préfixe VITE_ + process.env) et ne l'expose jamais au navigateur.
import { loadEnv } from 'vite';
import {
  createGenieSessionToken,
  GENIE_MODEL,
  GENIE_MAX_DURATION_SEC,
} from '../api/genie-session.js';

function attachGenieMiddleware(middlewares, resolveApiKey) {
  middlewares.use('/api/genie-session', async (req, res, next) => {
    const method = (req.method || 'GET').toUpperCase();
    if (method !== 'GET' && method !== 'POST') {
      res.statusCode = 405;
      res.setHeader('Allow', 'GET, POST');
      res.setHeader('Content-Type', 'application/json; charset=utf-8');
      res.end(JSON.stringify({ error: 'Method Not Allowed' }));
      return;
    }

    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    const apiKey = resolveApiKey();

    if (method === 'GET') {
      res.statusCode = 200;
      res.end(JSON.stringify({
        configured: Boolean(apiKey),
        model: GENIE_MODEL,
        maxDurationSec: GENIE_MAX_DURATION_SEC,
      }));
      return;
    }

    try {
      const payload = await createGenieSessionToken(apiKey);
      res.statusCode = 200;
      res.end(JSON.stringify(payload));
    } catch (err) {
      res.statusCode = Number(err?.statusCode || err?.status) || 502;
      res.end(JSON.stringify({
        error: err?.message || 'Erreur lors de la création du jeton Genie 4.',
        code: err?.code || 'GENIE_SESSION_ERROR',
      }));
    }
    void next;
  });
}

export default function genieSessionVitePlugin() {
  let rootDir = process.cwd();
  let mode = 'development';
  const resolveApiKey = () => {
    const env = loadEnv(mode, rootDir, '');
    return (env.GEMINI_API_KEY || process.env.GEMINI_API_KEY || '').trim();
  };

  return {
    name: 'genie-4-session-middleware',
    configResolved(cfg) {
      rootDir = cfg.root;
      mode = cfg.mode;
    },
    configureServer(server) {
      attachGenieMiddleware(server.middlewares, resolveApiKey);
    },
    configurePreviewServer(server) {
      attachGenieMiddleware(server.middlewares, resolveApiKey);
    },
  };
}
