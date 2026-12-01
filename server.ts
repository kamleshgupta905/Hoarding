import express from 'express';
import fs from 'node:fs';
import { createServer } from 'node:http';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { WebSocketServer, WebSocket } from 'ws';
import { GoogleGenAI, ThinkingLevel } from '@google/genai';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;
const REALTIME_STATE_FILE = path.resolve(__dirname, '.realtime-inventory-state.json');

interface RealtimeMutationEntry {
  siteId: string;
  keys: string[];
  fields: Record<string, unknown>;
  action: string;
  updatedAt: number;
}

interface RealtimeServerState {
  version: number;
  deleteAllAt: number;
  deletedKeys: string[];
  mutations: Record<string, RealtimeMutationEntry>;
}

function loadRealtimeState(): RealtimeServerState {
  try {
    if (fs.existsSync(REALTIME_STATE_FILE)) {
      const raw = fs.readFileSync(REALTIME_STATE_FILE, 'utf8');
      const parsed = JSON.parse(raw);
      if (parsed && typeof parsed === 'object') {
        return {
          version: Number(parsed.version) || 1,
          deleteAllAt: Number(parsed.deleteAllAt) || 0,
          deletedKeys: Array.isArray(parsed.deletedKeys) ? parsed.deletedKeys : [],
          mutations: parsed.mutations && typeof parsed.mutations === 'object' ? parsed.mutations : {},
        };
      }
    }
  } catch (err) {
    console.warn('[Realtime Store] Could not load persisted state:', err);
  }
  return {
    version: 1,
    deleteAllAt: 0,
    deletedKeys: [],
    mutations: {},
  };
}

let realtimeState: RealtimeServerState = loadRealtimeState();

function saveRealtimeState() {
  try {
    fs.writeFileSync(REALTIME_STATE_FILE, JSON.stringify(realtimeState, null, 2), 'utf8');
  } catch (err) {
    console.warn('[Realtime Store] Could not persist state:', err);
  }
}

const SERVER_GEMINI_MODELS = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'] as const;

const DEPRECATED_OR_ALIASES: Record<string, string> = {
  'gemini-flash-latest': 'gemini-4-hydrogen',
  'gemini-flash-lite-latest': 'gemini-3.1-flash-lite',
  'gemini-3.8-flash': 'gemini-4-hydrogen',
  'gemini-3.7-flash': 'gemini-4-hydrogen',
  'gemini-3.6-flash': 'gemini-4-hydrogen',
  'gemini-3.5-flash': 'gemini-4-hydrogen',
  'gemini-3.5-flash-lite': 'gemini-3.1-flash-lite',
  'gemini-3-flash-preview': 'gemini-4-hydrogen',
  'gemini-3.1-pro-preview': 'gemini-4-argon',
};

function getServerGeminiKeys(): string[] {
  const candidates = [
    process.env.GEMINI_API_KEY,
    process.env.GEMINI_API_KEY_1,
    process.env.GEMINI_API_KEY_2,
    process.env.GEMINI_API_KEY_3,
    process.env.GEMINI_API_KEY_4,
    process.env.VITE_GEMINI_API_KEY,
    process.env.VITE_GEMINI_API_KEY_1,
    process.env.VITE_GEMINI_API_KEY_2,
    process.env.VITE_GEMINI_API_KEY_3,
    process.env.VITE_GEMINI_API_KEY_4,
  ];
  return Array.from(new Set(candidates.map((k) => String(k || '').trim()).filter(Boolean)));
}

function createGeminiClient(apiKey: string) {
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function normalizePart(part: unknown): Record<string, unknown> {
  if (typeof part === 'string') {
    return { text: part };
  }
  if (!part || typeof part !== 'object') {
    return {};
  }
  const p = part as Record<string, unknown>;
  const inlineRaw = (p.inlineData || p.inline_data) as Record<string, unknown> | undefined;
  if (inlineRaw && typeof inlineRaw === 'object') {
    return {
      inlineData: {
        mimeType: String(inlineRaw.mimeType || inlineRaw.mime_type || 'image/jpeg'),
        data: String(inlineRaw.data || ''),
      },
    };
  }
  return p;
}

function normalizeContents(input: unknown) {
  if (typeof input === 'string') return input;
  if (Array.isArray(input)) {
    return input.map((item) => {
      if (item && typeof item === 'object' && Array.isArray((item as Record<string, unknown>).parts)) {
        const obj = item as Record<string, unknown>;
        return {
          ...obj,
          parts: (obj.parts as unknown[]).map(normalizePart),
        };
      }
      return normalizePart(item);
    });
  }
  if (input && typeof input === 'object' && Array.isArray((input as Record<string, unknown>).parts)) {
    const obj = input as Record<string, unknown>;
    return {
      ...obj,
      parts: (obj.parts as unknown[]).map(normalizePart),
    };
  }
  return input;
}

function buildGenerateConfig(body: Record<string, unknown>, model: string) {
  const rawCfg = (body.config || body.generationConfig || {}) as Record<string, unknown>;
  const config: Record<string, unknown> = {};

  if (typeof rawCfg.systemInstruction === 'string' && rawCfg.systemInstruction.trim()) {
    config.systemInstruction = rawCfg.systemInstruction;
  } else if (typeof body.systemInstruction === 'string' && body.systemInstruction.trim()) {
    config.systemInstruction = body.systemInstruction;
  }

  if (rawCfg.responseMimeType) {
    config.responseMimeType = rawCfg.responseMimeType;
  }
  if (rawCfg.responseSchema) {
    config.responseSchema = rawCfg.responseSchema;
  }
  if (typeof rawCfg.seed === 'number') {
    config.seed = rawCfg.seed;
  }

  const isGemini4 = model.startsWith('gemini-4-');
  const isLite = model.includes('lite');

  if (!isGemini4) {
    if (typeof rawCfg.temperature === 'number') config.temperature = rawCfg.temperature;
    if (typeof rawCfg.maxOutputTokens === 'number') {
      config.maxOutputTokens = rawCfg.maxOutputTokens;
    }
  } else {
    // Gemini 4 models support thinkingLevel; avoid deprecated temperature/topP/topK/thinkingBudget
    config.thinkingConfig = { thinkingLevel: ThinkingLevel.LOW };
  }

  if (isLite) {
    delete config.thinkingConfig;
  }

  return config;
}

function resolveModelList(requestedModel: unknown): string[] {
  if (typeof requestedModel === 'string' && requestedModel.trim()) {
    const mapped = DEPRECATED_OR_ALIASES[requestedModel.trim()] || requestedModel.trim();
    return Array.from(new Set([mapped, ...SERVER_GEMINI_MODELS]));
  }
  return [...SERVER_GEMINI_MODELS];
}

function extractRetryableStatus(err: unknown): number {
  const e = err as { status?: number; code?: number; message?: string } | undefined;
  if (typeof e?.status === 'number') return e.status;
  if (typeof e?.code === 'number') return e.code;
  const msg = String(e?.message || '');
  const match = msg.match(/\b(400|401|403|404|429|500|503)\b/);
  return match ? Number(match[1]) : 500;
}

async function runWithRetries<T>(fn: () => Promise<T>, maxAttempts = 2): Promise<T> {
  let lastErr: unknown;
  for (let attempt = 0; attempt < maxAttempts; attempt++) {
    try {
      return await fn();
    } catch (err) {
      lastErr = err;
      const status = extractRetryableStatus(err);
      if ((status === 429 || status === 503) && attempt + 1 < maxAttempts) {
        await new Promise((r) => setTimeout(r, 600 * (attempt + 1)));
        continue;
      }
      throw err;
    }
  }
  throw lastErr;
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '25mb' }));

  app.use('/api', (req, res, next) => {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ ok: true, geminiConfigured: getServerGeminiKeys().length > 0 });
  });

  app.post('/api/gemini/generate', async (req, res) => {
    const apiKeys = getServerGeminiKeys();
    if (apiKeys.length === 0) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const rawContents = body.contents ?? (body.parts ? { parts: body.parts } : body.prompt);
    if (!rawContents) {
      res.status(400).json({ error: 'Request must include contents, parts, or prompt.' });
      return;
    }

    const contents = normalizeContents(rawContents);
    const models = resolveModelList(body.model);
    let lastError: unknown = null;
    let lastStatus = 500;

    for (const apiKey of apiKeys) {
      const ai = createGeminiClient(apiKey);
      for (const model of models) {
        try {
          const config = buildGenerateConfig(body, model);
          const response = await runWithRetries(() =>
            ai.models.generateContent({
              model,
              contents: contents as never,
              config: Object.keys(config).length > 0 ? (config as never) : undefined,
            })
          );
          const text = (response.text || '').trim();
          if (text) {
            res.json({ text, model });
            return;
          }
          lastError = new Error(`Empty response returned by ${model}`);
        } catch (err) {
          lastError = err;
          lastStatus = extractRetryableStatus(err);
          console.warn(`[Gemini Server /generate ${model}] error (${lastStatus}):`, (err as Error)?.message || err);
        }
      }
    }

    const message = (lastError as Error)?.message || 'All Gemini models failed to respond.';
    res.status(lastStatus >= 400 && lastStatus < 600 ? lastStatus : 500).json({ error: message });
  });

  app.post('/api/gemini/stream', async (req, res) => {
    const apiKeys = getServerGeminiKeys();
    if (apiKeys.length === 0) {
      res.status(500).json({ error: 'GEMINI_API_KEY is not configured on the server.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const rawContents = body.contents ?? (body.parts ? { parts: body.parts } : body.prompt);
    if (!rawContents) {
      res.status(400).json({ error: 'Request must include contents, parts, or prompt.' });
      return;
    }

    const contents = normalizeContents(rawContents);
    const models = resolveModelList(body.model);

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');

    let lastError: unknown = null;
    for (const apiKey of apiKeys) {
      const ai = createGeminiClient(apiKey);
      for (const model of models) {
        try {
          const config = buildGenerateConfig(body, model);
          const stream = await ai.models.generateContentStream({
            model,
            contents: contents as never,
            config: Object.keys(config).length > 0 ? (config as never) : undefined,
          });
          for await (const chunk of stream) {
            const text = chunk.text || '';
            if (text) {
              res.write(`data: ${JSON.stringify({ text, model })}\n\n`);
            }
          }
          res.write('data: [DONE]\n\n');
          res.end();
          return;
        } catch (err) {
          lastError = err;
          console.warn(`[Gemini Server /stream ${model}] error:`, (err as Error)?.message || err);
        }
      }
    }

    const message = (lastError as Error)?.message || 'Streaming request failed.';
    res.write(`data: ${JSON.stringify({ error: message })}\n\n`);
    res.end();
  });

  const httpServer = createServer(app);
  const wss = new WebSocketServer({ server: httpServer, path: '/ws/realtime' });

  const broadcastRealtimeEvent = (eventPayload: Record<string, unknown>, excludeClient?: WebSocket) => {
    const serialized = JSON.stringify(eventPayload);
    wss.clients.forEach((client) => {
      if (client !== excludeClient && client.readyState === WebSocket.OPEN) {
        try {
          client.send(serialized);
        } catch {
          // ignore broken socket
        }
      }
    });
  };

  const applyServerRealtimeMutation = (body: Record<string, unknown>) => {
    const action = String(body.action || body.type || '').trim();
    const now = Number(body.updatedAt) || Date.now();
    realtimeState.version += 1;

    if (action === 'DELETE_ALL_HOARDINGS' || action === 'deleteAllHoardings') {
      realtimeState.deleteAllAt = now;
      realtimeState.mutations = {};
      const incomingDeleted = Array.isArray(body.deletedKeys)
        ? body.deletedKeys.map((k) => String(k || '').trim().toLowerCase()).filter(Boolean)
        : [];
      realtimeState.deletedKeys = Array.from(new Set([...realtimeState.deletedKeys, ...incomingDeleted]));
      saveRealtimeState();
      return {
        type: 'REALTIME_MUTATION',
        action: 'DELETE_ALL_HOARDINGS',
        version: realtimeState.version,
        deleteAllAt: now,
        deletedKeys: realtimeState.deletedKeys,
        updatedAt: now,
        senderId: body.senderId || '',
      };
    }

    if (action === 'DELETE_HOARDING' || action === 'BULK_DELETE_HOARDINGS' || action === 'deleteHoarding' || action === 'deleteCityHoardings') {
      const incomingDeleted = Array.isArray(body.deletedKeys)
        ? body.deletedKeys.map((k) => String(k || '').trim().toLowerCase()).filter(Boolean)
        : [];
      const singleId = String(body.siteId || '').trim().toLowerCase();
      if (singleId && !incomingDeleted.includes(singleId)) {
        incomingDeleted.push(singleId);
      }
      const deletedSet = new Set([...realtimeState.deletedKeys, ...incomingDeleted]);
      realtimeState.deletedKeys = Array.from(deletedSet);

      incomingDeleted.forEach((k) => {
        delete realtimeState.mutations[k];
      });
      Object.keys(realtimeState.mutations).forEach((mutKey) => {
        const entry = realtimeState.mutations[mutKey];
        if (entry && entry.keys && entry.keys.some((ek) => deletedSet.has(ek))) {
          delete realtimeState.mutations[mutKey];
        }
      });

      saveRealtimeState();
      return {
        type: 'REALTIME_MUTATION',
        action: 'DELETE_HOARDING',
        version: realtimeState.version,
        siteId: singleId,
        deletedKeys: incomingDeleted,
        city: body.city || '',
        cities: body.cities || [],
        updatedAt: now,
        senderId: body.senderId || '',
      };
    }

    if (
      action === 'ADD_HOARDING' ||
      action === 'UPDATE_HOARDING' ||
      action === 'UPDATE_BOOKING' ||
      action === 'addHoarding' ||
      action === 'updateHoarding'
    ) {
      const rawFields = (body.fields && typeof body.fields === 'object' ? body.fields : {}) as Record<string, unknown>;
      // Strip any transient base64 or blob URLs from persistent server state to keep payloads fast & compact;
      // permanent Google Drive links are stored and broadcast immediately when ready.
      const sanitizedFields: Record<string, unknown> = { ...rawFields };
      const imageFieldNames = [
        'ImageURL', 'imageurl', 'Image URL', 'Site Photo', 'Photo',
        'IMAGE 1', 'Picture', 'Image Link', 'imageLink', 'Image', 'image', 'photo',
      ];
      imageFieldNames.forEach((imgKey) => {
        const val = sanitizedFields[imgKey];
        if (typeof val === 'string' && (val.startsWith('data:image/') || val.startsWith('blob:'))) {
          delete sanitizedFields[imgKey];
        }
      });

      const siteId = String(
        body.siteId ||
        sanitizedFields.UniqueID ||
        sanitizedFields['Unique ID'] ||
        sanitizedFields.ID ||
        sanitizedFields._SiteID ||
        ''
      ).trim().toLowerCase();

      const rawKeys = Array.isArray(body.keys)
        ? body.keys.map((k) => String(k || '').trim().toLowerCase()).filter(Boolean)
        : [];
      if (siteId && !rawKeys.includes(siteId)) {
        rawKeys.unshift(siteId);
      }

      const primaryKey = siteId || rawKeys[0] || `site_${now}`;
      // Remove any tombstones for this site if it is being added or updated
      if (rawKeys.length > 0) {
        const keySet = new Set(rawKeys);
        realtimeState.deletedKeys = realtimeState.deletedKeys.filter((dk) => !keySet.has(dk));
      }

      const prevEntry = realtimeState.mutations[primaryKey];
      const mergedFields: Record<string, unknown> = {
        ...(prevEntry?.fields || {}),
        ...sanitizedFields,
      };
      // Preserve previously resolved Google Drive ImageURL if current update didn't include a new remote image URL
      if (!mergedFields.ImageURL && prevEntry?.fields?.ImageURL) {
        imageFieldNames.forEach((k) => {
          mergedFields[k] = prevEntry.fields.ImageURL;
        });
      }

      const entry: RealtimeMutationEntry = {
        siteId: primaryKey,
        keys: Array.from(new Set([primaryKey, ...rawKeys])),
        fields: mergedFields,
        action: action === 'addHoarding' || action === 'ADD_HOARDING' ? 'ADD_HOARDING' : 'UPDATE_HOARDING',
        updatedAt: now,
      };

      realtimeState.mutations[primaryKey] = entry;
      saveRealtimeState();

      return {
        type: 'REALTIME_MUTATION',
        action: entry.action,
        version: realtimeState.version,
        siteId: primaryKey,
        keys: entry.keys,
        fields: mergedFields,
        updatedAt: now,
        senderId: body.senderId || '',
      };
    }

    saveRealtimeState();
    return {
      type: 'REALTIME_MUTATION',
      action: action || 'REFRESH_HOARDINGS',
      version: realtimeState.version,
      updatedAt: now,
      senderId: body.senderId || '',
    };
  };

  wss.on('connection', (ws) => {
    try {
      ws.send(
        JSON.stringify({
          type: 'REALTIME_INIT',
          state: realtimeState,
        })
      );
    } catch {
      // ignore initial send error
    }

    ws.on('message', (raw) => {
      try {
        const msg = JSON.parse(String(raw));
        if (msg && msg.type === 'REALTIME_MUTATE') {
          const eventPayload = applyServerRealtimeMutation(msg);
          broadcastRealtimeEvent(eventPayload, ws);
        }
      } catch {
        // ignore malformed message
      }
    });
  });

  app.get('/api/realtime/state', (_req, res) => {
    res.json({
      ok: true,
      state: realtimeState,
    });
  });

  app.post('/api/realtime/mutate', (req, res) => {
    const body = (req.body || {}) as Record<string, unknown>;
    const eventPayload = applyServerRealtimeMutation(body);
    broadcastRealtimeEvent(eventPayload);
    res.json({
      ok: true,
      event: eventPayload,
      version: realtimeState.version,
    });
  });

  const distDir = path.resolve(__dirname, 'dist');
  const isProd =
    process.env.NODE_ENV === 'production' ||
    (process.env.npm_lifecycle_event === 'start' && fs.existsSync(path.join(distDir, 'index.html')));

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir));
    app.use((req, res, next) => {
      if (req.method !== 'GET' || req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
