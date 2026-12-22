import express from 'express';
import path from 'node:path';
import fs from 'node:fs';
import {fileURLToPath} from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

type WinGoMode = 'WinGo_30S' | 'WinGo_1M' | 'WinGo_3M' | 'WinGo_5M';

const ALLOWED_MODES = new Set<WinGoMode>([
  'WinGo_30S',
  'WinGo_1M',
  'WinGo_3M',
  'WinGo_5M',
]);

const MODE_INTERVAL_SECONDS: Record<WinGoMode, number> = {
  WinGo_30S: 30,
  WinGo_1M: 60,
  WinGo_3M: 180,
  WinGo_5M: 300,
};

interface SanitizedDraw {
  issueNumber: string;
  number: number;
  color: string;
  size: 'BIG' | 'SMALL';
  premium: string;
  fetchedAt: number;
}

interface ModeCache {
  draws: Map<string, SanitizedDraw>;
  lastFetchAt: number;
  lastServiceTime: number;
  lastError: string | null;
}

const MAX_CACHED_ISSUES = 300;
const MIN_UPSTREAM_GAP_MS = 3000;

const caches = new Map<WinGoMode, ModeCache>();
for (const mode of ALLOWED_MODES) {
  caches.set(mode, {
    draws: new Map<string, SanitizedDraw>(),
    lastFetchAt: 0,
    lastServiceTime: Date.now(),
    lastError: null,
  });
}

function getValidatedMode(raw: string): WinGoMode | null {
  if (ALLOWED_MODES.has(raw as WinGoMode)) {
    return raw as WinGoMode;
  }
  return null;
}

function sanitizeColor(num: number, rawColor: unknown): string {
  if (typeof rawColor === 'string' && rawColor.length > 0 && rawColor.length < 32) {
    const allowedParts = rawColor
      .split(',')
      .map((part) => part.trim().toLowerCase())
      .filter((part) => part === 'green' || part === 'red' || part === 'violet');
    if (allowedParts.length > 0) {
      return allowedParts.join(',');
    }
  }
  if (num === 0) return 'red,violet';
  if (num === 5) return 'green,violet';
  return num % 2 === 0 ? 'red' : 'green';
}

function sanitizeDraw(entry: unknown, fetchedAt: number): SanitizedDraw | null {
  if (!entry || typeof entry !== 'object') return null;
  const record = entry as Record<string, unknown>;
  const issueNumber = typeof record.issueNumber === 'string' ? record.issueNumber.trim() : '';
  if (!/^\d{8,24}$/.test(issueNumber)) return null;

  const numParsed = Number(record.number);
  if (!Number.isInteger(numParsed) || numParsed < 0 || numParsed > 9) return null;

  const color = sanitizeColor(numParsed, record.color);
  const premium =
    typeof record.premium === 'string' && /^\d{1,4}$/.test(record.premium.trim())
      ? record.premium.trim()
      : String(numParsed);

  return {
    issueNumber,
    number: numParsed,
    color,
    size: numParsed >= 5 ? 'BIG' : 'SMALL',
    premium,
    fetchedAt,
  };
}

function getSortedDraws(cache: ModeCache): SanitizedDraw[] {
  return Array.from(cache.draws.values()).sort((a, b) => {
    if (a.issueNumber === b.issueNumber) return 0;
    return a.issueNumber > b.issueNumber ? -1 : 1;
  });
}

function trimCache(cache: ModeCache): void {
  if (cache.draws.size <= MAX_CACHED_ISSUES) return;
  const sorted = getSortedDraws(cache);
  for (let i = MAX_CACHED_ISSUES; i < sorted.length; i++) {
    cache.draws.delete(sorted[i].issueNumber);
  }
}

async function fetchModeFromUpstream(mode: WinGoMode, force = false): Promise<ModeCache> {
  const cache = caches.get(mode)!;
  const now = Date.now();
  if (!force && now - cache.lastFetchAt < MIN_UPSTREAM_GAP_MS && cache.draws.size > 0) {
    return cache;
  }

  const upstreamUrl = `https://draw.ar-lottery01.com/WinGo/${mode}/GetHistoryIssuePage.json?ts=${now}`;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const response = await fetch(upstreamUrl, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        'User-Agent': 'NEXORA-V1/1.0',
      },
      signal: controller.signal,
    });

    if (!response.ok) {
      throw new Error(`Upstream responded with status ${response.status}`);
    }

    const payload = (await response.json()) as Record<string, unknown>;
    const dataObj =
      payload && typeof payload.data === 'object' && payload.data !== null
        ? (payload.data as Record<string, unknown>)
        : null;
    const rawList = dataObj && Array.isArray(dataObj.list) ? dataObj.list : [];

    for (const item of rawList) {
      const sanitized = sanitizeDraw(item, now);
      if (sanitized && !cache.draws.has(sanitized.issueNumber)) {
        cache.draws.set(sanitized.issueNumber, sanitized);
      }
    }

    trimCache(cache);
    cache.lastFetchAt = now;
    const serviceTimeRaw = Number(payload.serviceTime);
    cache.lastServiceTime =
      Number.isFinite(serviceTimeRaw) && serviceTimeRaw > 1_000_000_000_000
        ? serviceTimeRaw
        : now;
    cache.lastError = null;
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Unknown upstream fetch error';
    cache.lastError = message;
    cache.lastFetchAt = now;
  } finally {
    clearTimeout(timeout);
  }

  return cache;
}

async function startServer(): Promise<void> {
  const app = express();
  app.disable('x-powered-by');
  app.use(express.json({limit: '64kb'}));

  app.get('/api/health', (_req, res) => {
    res.json({ok: true, serverTime: Date.now()});
  });

  app.get('/api/wingo/:mode', async (req, res) => {
    const mode = getValidatedMode(req.params.mode);
    if (!mode) {
      res.status(400).json({error: 'INVALID MODE. ALLOWED: WinGo_30S, WinGo_1M, WinGo_3M, WinGo_5M'});
      return;
    }

    const force = req.query.force === '1' || req.query.force === 'true';
    const cache = await fetchModeFromUpstream(mode, force);
    const list = getSortedDraws(cache);

    const estimatedServiceTime =
      cache.lastServiceTime + Math.max(0, Date.now() - cache.lastFetchAt);

    res.setHeader('Cache-Control', 'no-store');
    res.json({
      mode,
      intervalSeconds: MODE_INTERVAL_SECONDS[mode],
      serviceTime: estimatedServiceTime,
      fetchedAt: cache.lastFetchAt,
      cachedCount: list.length,
      error: cache.lastError,
      sourceUrl: `https://draw.ar-lottery01.com/WinGo/${mode}/GetHistoryIssuePage.json`,
      list,
    });
  });

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');

  if (!isProd) {
    const {createServer: createViteServer} = await import('vite');
    const vite = await createViteServer({
      server: {middlewareMode: true},
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else if (fs.existsSync(distDir)) {
    app.use(express.static(distDir));
    app.use((req, res) => {
      if (req.path.startsWith('/api/')) {
        res.status(404).json({error: 'NOT FOUND'});
        return;
      }
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Prime WinGo_1M cache on boot so initial page load is instant
  void fetchModeFromUpstream('WinGo_1M', true);

  // Light background sync for WinGo_1M so history deepens automatically
  const pollTimer = setInterval(() => {
    void fetchModeFromUpstream('WinGo_1M', false);
  }, 60_000);
  pollTimer.unref?.();

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`NEXORA V1 server listening on http://localhost:${port}`);
  });
}

void startServer();
