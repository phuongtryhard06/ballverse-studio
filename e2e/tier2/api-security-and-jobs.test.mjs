import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import { after, before, test } from 'node:test';

import { PROJECT_ROOT } from '../lib/cli.mjs';
import { cloneFixture } from '../lib/fixtures.mjs';
import { acquireStudioServer, apiRequest, rawHttpRequest, startMockAiServer } from '../lib/server.mjs';

let server;

before(async () => {
  server = await acquireStudioServer({ startupTimeoutMs: 45_000 });
});

after(async () => {
  if (server) await server.stop();
});

test('T2.12 POST /api/validate returns 400 with itemized JSONPath errors on invalid EpisodeConfig', async () => {
  const res = await apiRequest(server.apiUrl, '/api/validate', {
    method: 'POST',
    body: { config: { templateId: 'T99_Bogus', format: '4:3', fps: 0, durationSec: -3 } },
  });
  assert.strictEqual(res.status, 400);
  assert.strictEqual(res.json.valid, false);
  assert.ok(Array.isArray(res.json.errors) && res.json.errors.length >= 3);
  assert.ok(res.json.errors.some((e) => e.path.includes('templateId')));
});

test('T2.13 POST /api/validate returns 400 on malformed JSON request body', async () => {
  const res = await fetch(`${server.apiUrl}/api/validate`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: '{ invalid-json',
  });
  assert.strictEqual(res.status, 400);
});

test('T2.14 POST /api/thumbnail returns 400 when given invalid config', async () => {
  const res = await apiRequest(server.apiUrl, '/api/thumbnail', {
    method: 'POST',
    body: { config: { templateId: 'Invalid' } },
  });
  assert.strictEqual(res.status, 400);
});

test('T2.15 Raw literal path traversal GET /api/output/../../etc/passwd is rejected with 400/403', async () => {
  const res = await rawHttpRequest(server.apiUrl, '/api/output/../../etc/passwd');
  assert.ok(res.status === 400 || res.status === 403, `Expected 400/403, got ${res.status}`);
});

test('T2.16 URL-encoded path traversal GET /api/output/%2e%2e/%2e%2e/etc/passwd is rejected with 400/403', async () => {
  const res = await rawHttpRequest(server.apiUrl, '/api/output/%2e%2e/%2e%2e/etc/passwd');
  assert.ok(res.status === 400 || res.status === 403, `Expected 400/403, got ${res.status}`);
});

test('T2.17 GET /api/output rejects disallowed arbitrary file names with 403', async () => {
  const res = await apiRequest(server.apiUrl, '/api/output/flagship_shorts_9x16/package.json');
  assert.strictEqual(res.status, 403);
});

test('T2.18 Unknown render jobId returns 404 on GET /api/render/:id and POST /api/render/:id/cancel', async () => {
  const rGet = await apiRequest(server.apiUrl, '/api/render/no-such-job-id');
  assert.strictEqual(rGet.status, 404);
  const rCancel = await apiRequest(server.apiUrl, '/api/render/no-such-job-id/cancel', { method: 'POST' });
  assert.strictEqual(rCancel.status, 404);
});

test('T2.19 Concurrent POST /api/render returns 409 and POST /cancel terminates job & unlocks queue', async () => {
  const slugA = `e2e_t2_cancel_${crypto.randomBytes(4).toString('hex')}`;
  const slugB = `e2e_t2_after_${crypto.randomBytes(4).toString('hex')}`;
  const cfgLong = cloneFixture('t1-physics-9x16.json', { id: slugA, slug: slugA, durationSec: 12 });
  const cfgShort = cloneFixture('t1-physics-9x16.json', { id: slugB, slug: slugB, durationSec: 1.0 });

  try {
    const startA = await apiRequest(server.apiUrl, '/api/render', { method: 'POST', body: { config: cfgLong } });
    assert.strictEqual(startA.status, 202);
    const jobA = startA.json.jobId;

    const dup = await apiRequest(server.apiUrl, '/api/render', { method: 'POST', body: { config: cfgShort } });
    assert.strictEqual(dup.status, 409);

    const cancelRes = await apiRequest(server.apiUrl, `/api/render/${jobA}/cancel`, { method: 'POST' });
    assert.strictEqual(cancelRes.status, 200);
    assert.strictEqual(cancelRes.json.status, 'cancelled');

    const startB = await apiRequest(server.apiUrl, '/api/render', { method: 'POST', body: { config: cfgShort } });
    assert.strictEqual(startB.status, 202);
    // Wait briefly or cancel B so cleanup is immediate
    await apiRequest(server.apiUrl, `/api/render/${startB.json.jobId}/cancel`, { method: 'POST' });
  } finally {
    await new Promise((r) => setTimeout(r, 400));
    await fs.rm(path.join(PROJECT_ROOT, 'output', slugA), { recursive: true, force: true });
    await fs.rm(path.join(PROJECT_ROOT, 'output', slugB), { recursive: true, force: true });
  }
});

test('T2.20 POST /api/ai/generate returns 400 on missing API key and 401 on mock unauthorized without leaking secret', async () => {
  const secretSentinel = 'sk-super-secret-do-not-log-987654';
  const rEmpty = await apiRequest(server.apiUrl, '/api/ai/generate', {
    method: 'POST',
    body: { provider: 'openai', apiKey: '', templateId: 'T1_ShortsPhysicsNote', format: '9:16', topic: 'test', durationSec: 10 },
  });
  assert.strictEqual(rEmpty.status, 400);

  const mock = await startMockAiServer(() => ({ status: 401, body: { error: 'Unauthorized' } }));
  try {
    const rUnauth = await apiRequest(server.apiUrl, '/api/ai/generate', {
      method: 'POST',
      body: {
        provider: 'openai',
        apiKey: secretSentinel,
        baseUrl: mock.url,
        templateId: 'T1_ShortsPhysicsNote',
        format: '9:16',
        topic: 'test',
        durationSec: 10,
      },
    });
    assert.strictEqual(rUnauth.status, 401);
    assert.strictEqual(server.getLogs().includes(secretSentinel), false, 'API key leaked into server logs!');
  } finally {
    await mock.close();
  }
});

test('T2.21 POST /api/ai/generate maps upstream 429 rate-limit and invalid provider cleanly', async () => {
  const rProv = await apiRequest(server.apiUrl, '/api/ai/generate', {
    method: 'POST',
    body: { provider: 'unknown_llm', apiKey: 'k', templateId: 'T1_ShortsPhysicsNote', format: '9:16', topic: 'test', durationSec: 10 },
  });
  assert.strictEqual(rProv.status, 400);

  const mock429 = await startMockAiServer(() => ({ status: 429, body: { error: 'Too many requests' } }));
  try {
    const rRate = await apiRequest(server.apiUrl, '/api/ai/generate', {
      method: 'POST',
      body: {
        provider: 'gemini',
        apiKey: 'mock-key',
        baseUrl: mock429.url,
        templateId: 'T1_ShortsPhysicsNote',
        format: '9:16',
        topic: 'test',
        durationSec: 10,
      },
    });
    assert.strictEqual(rRate.status, 429);
  } finally {
    await mock429.close();
  }
});
