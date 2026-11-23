import { spawn } from 'node:child_process';
import http from 'node:http';
import https from 'node:https';
import net from 'node:net';
import { PROJECT_ROOT } from './cli.mjs';

const ANSI_ESCAPE_RE = /\u001b\[[0-9;]*[a-zA-Z]/g;
const MAX_LOG_CHARS = 256 * 1024;
const TERMINAL_SSE_EVENTS = new Set(['completed', 'failed', 'cancelled']);

const activeManagedChildren = new Set();
let exitHookRegistered = false;

function registerProcessCleanupHook() {
  if (exitHookRegistered) return;
  exitHookRegistered = true;

  const killAllManagedSync = () => {
    for (const child of activeManagedChildren) {
      if (child.pid) {
        try {
          process.kill(-child.pid, 'SIGKILL');
        } catch {
          try {
            child.kill('SIGKILL');
          } catch {
            // ignore
          }
        }
      }
    }
    activeManagedChildren.clear();
  };

  process.on('exit', killAllManagedSync);
}

function isProcessGroupAlive(pid) {
  if (!pid || pid <= 0) return false;
  try {
    process.kill(-pid, 0);
    return true;
  } catch (err) {
    return Boolean(err && err.code === 'EPERM');
  }
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function normalizeToLocalhost(rawUrl) {
  try {
    const parsed = new URL(rawUrl);
    if (
      parsed.hostname === '127.0.0.1' ||
      parsed.hostname === '0.0.0.0' ||
      parsed.hostname === '[::1]' ||
      parsed.hostname === '::1'
    ) {
      parsed.hostname = 'localhost';
    }
    return `${parsed.protocol}//${parsed.host}`;
  } catch {
    return null;
  }
}

/**
 * Allocates a free ephemeral TCP port on 127.0.0.1.
 *
 * @returns {Promise<number>}
 */
export function findFreePort() {
  return new Promise((resolve, reject) => {
    const srv = net.createServer();
    srv.unref();
    srv.on('error', reject);
    srv.listen(0, '127.0.0.1', () => {
      const addr = srv.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      srv.close((closeErr) => {
        if (closeErr) reject(closeErr);
        else resolve(port);
      });
    });
  });
}

async function probeUiHealthy(origin) {
  if (!origin) return false;
  try {
    const res = await fetch(`${origin.replace(/\/$/, '')}/`, {
      signal: AbortSignal.timeout(2000),
    });
    if (!res.ok) return false;
    const contentType = (res.headers.get('content-type') || '').toLowerCase();
    const text = await res.text();
    return contentType.includes('text/html') || /<!doctype html|<html/i.test(text);
  } catch {
    return false;
  }
}

async function probeApiHealthy(origin) {
  if (!origin) return false;
  try {
    const res = await fetch(`${origin.replace(/\/$/, '')}/api/health`, {
      signal: AbortSignal.timeout(2000),
    });
    if (res.status !== 200) return false;
    const data = await res.json();
    return Boolean(data && data.ok === true);
  } catch {
    return false;
  }
}

async function stopManagedChild(child) {
  activeManagedChildren.delete(child);
  const pid = child.pid;
  if (pid && isProcessGroupAlive(pid)) {
    try {
      process.kill(-pid, 'SIGTERM');
    } catch {
      try {
        child.kill('SIGTERM');
      } catch {
        // ignore
      }
    }

    const sigtermDeadline = Date.now() + 3000;
    while (Date.now() < sigtermDeadline && isProcessGroupAlive(pid)) {
      await sleep(50);
    }

    if (isProcessGroupAlive(pid)) {
      try {
        process.kill(-pid, 'SIGKILL');
      } catch {
        try {
          child.kill('SIGKILL');
        } catch {
          // ignore
        }
      }

      const sigkillDeadline = Date.now() + 1000;
      while (Date.now() < sigkillDeadline && isProcessGroupAlive(pid)) {
        await sleep(50);
      }
    }
  }

  try {
    child.stdout?.destroy();
    child.stderr?.destroy();
  } catch {
    // ignore
  }
  try {
    child.unref();
  } catch {
    // ignore
  }
}

/**
 * Acquires a healthy BallVerse Studio server pair (Vite UI + Local HTTP/SSE API):
 * 1. Reuses `BALLVERSE_URL` / `BALLVERSE_API_URL` if set and healthy.
 * 2. Reuses an already-running local studio on localhost:5173 / localhost:3001 if healthy.
 * 3. Otherwise spawns `npm run dev` in a detached process group on ephemeral free ports and
 *    terminates the entire process group cleanly via `stop()`.
 *
 * @param {object} [options={}]
 * @param {number} [options.startupTimeoutMs=45000]
 * @param {boolean} [options.forceSpawn=false]
 * @returns {Promise<{uiUrl: string, apiUrl: string, managed: boolean, getLogs: () => string, stop: () => Promise<void>}>}
 */
export async function acquireStudioServer(options = {}) {
  const { startupTimeoutMs = 45_000, forceSpawn = false } = options;

  // 1. Reuse explicitly provided environment URLs if healthy
  if (!forceSpawn && (process.env.BALLVERSE_URL || process.env.BALLVERSE_API_URL)) {
    const envUi = process.env.BALLVERSE_URL ? process.env.BALLVERSE_URL.replace(/\/$/, '') : null;
    const envApi = (process.env.BALLVERSE_API_URL || envUi || '').replace(/\/$/, '');
    const uiOk = envUi ? await probeUiHealthy(envUi) : true;
    const apiOk = envApi ? await probeApiHealthy(envApi) : false;
    if (uiOk && apiOk) {
      return {
        uiUrl: envUi || envApi,
        apiUrl: envApi,
        managed: false,
        getLogs: () => '',
        stop: async () => {},
      };
    }
  }

  // 2. Reuse already-running default local studio if both UI and API are healthy
  if (!forceSpawn) {
    const defaultUi = 'http://localhost:5173';
    if (await probeUiHealthy(defaultUi)) {
      if (await probeApiHealthy(defaultUi)) {
        return {
          uiUrl: defaultUi,
          apiUrl: defaultUi,
          managed: false,
          getLogs: () => '',
          stop: async () => {},
        };
      }
      const defaultApi = 'http://localhost:3001';
      if (await probeApiHealthy(defaultApi)) {
        return {
          uiUrl: defaultUi,
          apiUrl: defaultApi,
          managed: false,
          getLogs: () => '',
          stop: async () => {},
        };
      }
    }
  }

  // 3. Managed detached spawn on ephemeral ports
  registerProcessCleanupHook();
  const uiPort = await findFreePort();
  let apiPort = await findFreePort();
  if (apiPort === uiPort) {
    apiPort = await findFreePort();
  }

  const child = spawn('npm', ['run', 'dev'], {
    cwd: PROJECT_ROOT,
    shell: false,
    detached: true,
    stdio: ['ignore', 'pipe', 'pipe'],
    env: {
      ...process.env,
      PORT: String(apiPort),
      API_PORT: String(apiPort),
      BALLVERSE_API_PORT: String(apiPort),
      VITE_PORT: String(uiPort),
      BALLVERSE_UI_PORT: String(uiPort),
      VITE_API_TARGET: `http://127.0.0.1:${apiPort}`,
      BROWSER: 'none',
      CI: 'true',
    },
  });

  activeManagedChildren.add(child);

  let logs = '';
  let parsedViteUrl = null;
  let parsedApiUrl = null;
  let exited = false;
  let exitCode = null;
  let exitSignal = null;
  let spawnErr = null;
  let stopped = false;

  const appendLog = (chunk) => {
    const raw = chunk.toString('utf8');
    logs += raw;
    if (logs.length > MAX_LOG_CHARS) {
      logs = logs.slice(logs.length - MAX_LOG_CHARS);
    }

    const clean = raw.replace(ANSI_ESCAPE_RE, '');
    const viteMatch = clean.match(/Local:\s+(https?:\/\/[^\s/]+)/i);
    if (viteMatch) {
      const normalized = normalizeToLocalhost(viteMatch[1]);
      if (normalized) parsedViteUrl = normalized;
    }

    const apiUrlMatch = clean.match(
      /(?:api|server|backend)[^\n]*(?:listening|running|started)[^\n]*(https?:\/\/[^\s/]+)/i
    );
    if (apiUrlMatch) {
      const normalized = normalizeToLocalhost(apiUrlMatch[1]);
      if (normalized) parsedApiUrl = normalized;
    } else {
      const apiPortMatch = clean.match(
        /(?:api|server|backend)[^\n]*(?:listening|port)[^\n]*?:?(\d{4,5})\b/i
      );
      if (apiPortMatch) {
        parsedApiUrl = `http://localhost:${apiPortMatch[1]}`;
      }
    }
  };

  child.stdout.on('data', appendLog);
  child.stderr.on('data', appendLog);
  child.on('error', (err) => {
    spawnErr = err;
    exited = true;
  });
  child.on('exit', (code, signal) => {
    exited = true;
    exitCode = code;
    exitSignal = signal;
  });

  const stop = async () => {
    if (stopped) return;
    stopped = true;
    await stopManagedChild(child);
  };

  const getLogs = () => logs;

  const deadline = Date.now() + startupTimeoutMs;
  let resolvedUiUrl = null;
  let resolvedApiUrl = null;

  try {
    while (Date.now() < deadline) {
      if (exited) {
        throw new Error(
          `Studio dev server exited early (code=${exitCode}, signal=${exitSignal}${spawnErr ? `, err=${spawnErr.message}` : ''}).\nLogs:\n${logs.slice(-4000)}`
        );
      }

      if (!resolvedUiUrl) {
        const uiCandidates = [
          ...new Set([parsedViteUrl, `http://localhost:${uiPort}`, 'http://localhost:5173'].filter(Boolean)),
        ];
        for (const candidate of uiCandidates) {
          if (await probeUiHealthy(candidate)) {
            resolvedUiUrl = candidate;
            break;
          }
        }
      }

      if (!resolvedApiUrl) {
        const apiCandidates = [
          ...new Set(
            [
              resolvedUiUrl,
              parsedApiUrl,
              `http://localhost:${apiPort}`,
              'http://localhost:3001',
            ].filter(Boolean)
          ),
        ];
        for (const candidate of apiCandidates) {
          if (await probeApiHealthy(candidate)) {
            resolvedApiUrl = candidate;
            break;
          }
        }
      }

      if (resolvedUiUrl && resolvedApiUrl) {
        return {
          uiUrl: resolvedUiUrl,
          apiUrl: resolvedApiUrl,
          managed: true,
          getLogs,
          stop,
        };
      }

      await sleep(250);
    }

    throw new Error(
      `Timed out after ${startupTimeoutMs}ms waiting for Studio server (ui=${resolvedUiUrl}, api=${resolvedApiUrl}).\nLogs:\n${logs.slice(-4000)}`
    );
  } catch (err) {
    await stop();
    throw err;
  }
}

/**
 * Performs an HTTP request via Node 22 fetch with timeout and structured body decoding.
 *
 * @param {string} baseUrl
 * @param {string} reqPath
 * @param {object} [options={}]
 * @param {string} [options.method='GET']
 * @param {unknown} [options.body]
 * @param {Record<string, string>} [options.headers={}]
 * @param {number} [options.timeoutMs=30000]
 * @returns {Promise<{status: number, ok: boolean, headers: Record<string, string>, json: unknown, text: string, buffer: Buffer}>}
 */
export async function apiRequest(baseUrl, reqPath, options = {}) {
  const { method = 'GET', body, headers = {}, timeoutMs = 30_000 } = options;

  const cleanBase = baseUrl.replace(/\/$/, '');
  const cleanPath = reqPath.startsWith('/') ? reqPath : `/${reqPath}`;
  const url = `${cleanBase}${cleanPath}`;

  const reqHeaders = { ...headers };
  const hasContentType = Object.keys(reqHeaders).some((k) => k.toLowerCase() === 'content-type');

  let payload;
  if (body !== undefined && body !== null) {
    if (typeof body === 'string' || Buffer.isBuffer(body) || body instanceof Uint8Array) {
      payload = body;
    } else {
      payload = JSON.stringify(body);
      if (!hasContentType) reqHeaders['content-type'] = 'application/json';
    }
  }

  const res = await fetch(url, {
    method,
    headers: reqHeaders,
    body: payload,
    signal: AbortSignal.timeout(timeoutMs),
  });

  const buffer = Buffer.from(await res.arrayBuffer());
  const text = buffer.toString('utf8');
  const respHeaders = {};
  for (const [k, v] of res.headers.entries()) {
    respHeaders[k.toLowerCase()] = v;
  }

  let json = null;
  const contentType = respHeaders['content-type'] || '';
  const trimmed = text.trim();
  if (
    contentType.includes('application/json') ||
    contentType.includes('+json') ||
    trimmed.startsWith('{') ||
    trimmed.startsWith('[')
  ) {
    try {
      json = JSON.parse(text);
    } catch {
      json = null;
    }
  }

  return {
    status: res.status,
    ok: res.ok,
    headers: respHeaders,
    json,
    text,
    buffer,
  };
}

/**
 * Sends a raw HTTP request via `node:http.request` without WHATWG URL path normalization,
 * so literal path-traversal probes such as `/api/output/../../etc/passwd` reach the server verbatim.
 *
 * @param {string} baseUrl
 * @param {string} rawPath
 * @param {object} [options={}]
 * @param {string} [options.method='GET']
 * @param {Record<string, string>} [options.headers={}]
 * @param {string|Buffer} [options.body]
 * @param {number} [options.timeoutMs=15000]
 * @returns {Promise<{status: number, ok: boolean, headers: Record<string, string|string[]|undefined>, json: unknown, text: string, buffer: Buffer}>}
 */
export function rawHttpRequest(baseUrl, rawPath, options = {}) {
  const { method = 'GET', headers = {}, body, timeoutMs = 15_000 } = options;
  const parsed = new URL(baseUrl);
  const transport = parsed.protocol === 'https:' ? https : http;
  const port = parsed.port ? Number(parsed.port) : parsed.protocol === 'https:' ? 443 : 80;

  return new Promise((resolve, reject) => {
    let settled = false;
    const req = transport.request(
      {
        hostname: parsed.hostname,
        port,
        path: rawPath,
        method,
        headers,
      },
      (res) => {
        const chunks = [];
        res.on('data', (chunk) => chunks.push(chunk));
        res.on('end', () => {
          if (settled) return;
          settled = true;
          clearTimeout(timer);
          const buffer = Buffer.concat(chunks);
          const text = buffer.toString('utf8');
          let json = null;
          const trimmed = text.trim();
          if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
            try {
              json = JSON.parse(text);
            } catch {
              json = null;
            }
          }
          const status = res.statusCode ?? 0;
          resolve({
            status,
            ok: status >= 200 && status < 300,
            headers: res.headers,
            json,
            text,
            buffer,
          });
        });
      }
    );

    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      req.destroy(new Error(`rawHttpRequest timed out after ${timeoutMs}ms for ${rawPath}`));
    }, timeoutMs);
    timer.unref();

    req.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      reject(err);
    });

    if (body !== undefined && body !== null) {
      req.write(body);
    }
    req.end();
  });
}

function parseSseBlock(block) {
  const lines = block.split(/\r?\n/);
  let event = 'message';
  let id = null;
  const dataLines = [];

  for (const line of lines) {
    if (!line || line.startsWith(':')) continue;
    const colonIdx = line.indexOf(':');
    const field = colonIdx === -1 ? line : line.slice(0, colonIdx);
    let value = colonIdx === -1 ? '' : line.slice(colonIdx + 1);
    if (value.startsWith(' ')) value = value.slice(1);

    if (field === 'event') event = value || 'message';
    else if (field === 'id') id = value;
    else if (field === 'data') dataLines.push(value);
  }

  if (dataLines.length === 0 && event === 'message' && id === null) {
    return null;
  }

  const rawData = dataLines.join('\n');
  let data = rawData;
  if (rawData.trim().startsWith('{') || rawData.trim().startsWith('[')) {
    try {
      data = JSON.parse(rawData);
    } catch {
      data = rawData;
    }
  }

  return {
    event,
    id,
    data,
    rawData,
    receivedAt: Date.now(),
  };
}

/**
 * Consumes a `text/event-stream` endpoint into structured SSE events with a timeout guard.
 *
 * @param {string} url
 * @param {object} [options={}]
 * @param {number} [options.timeoutMs=120000]
 * @param {boolean} [options.stopOnTerminal=true]
 * @param {Record<string, string>} [options.headers={}]
 * @returns {Promise<Array<{event: string, id: string|null, data: unknown, rawData: string, receivedAt: number}>>}
 */
export async function consumeSseEvents(url, options = {}) {
  const { timeoutMs = 120_000, stopOnTerminal = true, headers = {} } = options;

  const res = await fetch(url, {
    headers: {
      Accept: 'text/event-stream',
      ...headers,
    },
    signal: AbortSignal.timeout(timeoutMs),
  });

  if (!res.ok) {
    const bodyText = await res.text();
    const err = new Error(`SSE stream request failed (${res.status}) for ${url}: ${bodyText}`);
    err.status = res.status;
    throw err;
  }

  const events = [];
  if (!res.body) return events;

  const reader = res.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';

  const isTerminal = (parsed) => {
    if (TERMINAL_SSE_EVENTS.has(parsed.event)) return true;
    if (
      parsed.data &&
      typeof parsed.data === 'object' &&
      typeof parsed.data.status === 'string' &&
      TERMINAL_SSE_EVENTS.has(parsed.data.status)
    ) {
      return true;
    }
    return false;
  };

  try {
    let doneReading = false;
    while (!doneReading) {
      const { value, done } = await reader.read();
      if (done) {
        buffer += decoder.decode();
        doneReading = true;
      } else {
        buffer += decoder.decode(value, { stream: true });
      }

      const blocks = buffer.split(/\r?\n\r?\n/);
      buffer = doneReading ? '' : blocks.pop() ?? '';

      for (const block of blocks) {
        const parsed = parseSseBlock(block);
        if (!parsed) continue;
        events.push(parsed);
        if (stopOnTerminal && isTerminal(parsed)) {
          return events;
        }
      }
    }
  } finally {
    try {
      await reader.cancel();
    } catch {
      // ignore cancellation error on closed stream
    }
  }

  return events;
}

/**
 * Starts a tiny loopback HTTP mock server for offline testing of optional AI endpoints,
 * raw HTTP traversal, or SSE streaming.
 *
 * The handler receives `(reqRecord, res, rawReq)` and may either write directly to `res`
 * or return `{ status, headers, body }`.
 *
 * @param {(reqRecord: {method: string, url: string, headers: object, rawBody: string, body: unknown, receivedAt: number}, res: http.ServerResponse, rawReq: http.IncomingMessage) => unknown} handler
 * @returns {Promise<{url: string, port: number, requests: Array<object>, close: () => Promise<void>}>}
 */
export function startMockAiServer(handler) {
  const requests = [];

  const server = http.createServer((req, res) => {
    const chunks = [];
    req.on('data', (chunk) => chunks.push(chunk));
    req.on('end', async () => {
      const rawBody = Buffer.concat(chunks).toString('utf8');
      let body = null;
      const trimmed = rawBody.trim();
      if (trimmed.startsWith('{') || trimmed.startsWith('[')) {
        try {
          body = JSON.parse(rawBody);
        } catch {
          body = null;
        }
      }

      const record = {
        method: req.method || 'GET',
        url: req.url || '/',
        headers: { ...req.headers },
        rawBody,
        body,
        receivedAt: Date.now(),
      };
      requests.push(record);

      try {
        const outcome = await handler(record, res, req);
        if (!res.writableEnded) {
          const status = outcome?.status ?? 200;
          const outHeaders = { ...(outcome?.headers || {}) };
          let payload = outcome?.body ?? '';
          if (payload !== null && typeof payload === 'object' && !Buffer.isBuffer(payload)) {
            payload = JSON.stringify(payload);
            if (!Object.keys(outHeaders).some((k) => k.toLowerCase() === 'content-type')) {
              outHeaders['content-type'] = 'application/json';
            }
          }
          res.writeHead(status, outHeaders);
          res.end(payload);
        }
      } catch (err) {
        if (!res.writableEnded) {
          res.writeHead(500, { 'content-type': 'application/json' });
          res.end(JSON.stringify({ error: err?.message || String(err) }));
        }
      }
    });
  });

  return new Promise((resolve, reject) => {
    server.on('error', reject);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      const port = typeof addr === 'object' && addr ? addr.port : 0;
      resolve({
        url: `http://127.0.0.1:${port}`,
        port,
        requests,
        close: () =>
          new Promise((resClose) => {
            server.closeAllConnections?.();
            server.close(() => resClose());
          }),
      });
    });
  });
}
