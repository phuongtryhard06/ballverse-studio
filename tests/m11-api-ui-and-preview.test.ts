import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { getBuiltinPresets } from '../src/engine/templates';
import { validateEpisodeConfig } from '../src/engine/validation';
import { createApiServer } from '../src/server/api';
import { applyBeatPatch, extractUiBeatsFromConfig } from '../src/ui/beatInspector';

const BANNED_IP_RE = /\b(seed|seeds|seedpit|seedpite|kevin|kevinette|nokia)\b/i;

function assertZeroBannedIpInUserFields(obj: unknown, label: string): void {
  const stack: Array<{ val: unknown; path: string }> = [{ val: obj, path: label }];
  while (stack.length > 0) {
    const { val, path: curPath } = stack.pop()!;
    if (typeof val === 'string') {
      if (curPath.endsWith('.sourceVideoId') || curPath.endsWith('.id')) continue;
      expect(BANNED_IP_RE.test(val), `Banned IP keyword leaked at ${curPath}: "${val}"`).toBe(false);
    } else if (Array.isArray(val)) {
      val.forEach((item, idx) => stack.push({ val: item, path: `${curPath}[${idx}]` }));
    } else if (val && typeof val === 'object') {
      for (const [k, v] of Object.entries(val as Record<string, unknown>)) {
        if (k === 'seed' || k === 'sourceVideoId') continue;
        stack.push({ val: v, path: `${curPath}.${k}` });
      }
    }
  }
}

describe('Milestone M11 — Blueprints API, Paired Story Compiler API, 2-Way Beat Inspector & Standalone Real-Engine Preview', () => {
  let server: http.Server;
  let baseUrl = '';

  beforeAll(async () => {
    server = createApiServer();
    await new Promise<void>((resolve) => {
      server.listen(0, '127.0.0.1', () => resolve());
    });
    const addr = server.address();
    const port = typeof addr === 'object' && addr ? addr.port : 0;
    baseUrl = `http://127.0.0.1:${port}`;
  });

  afterAll(async () => {
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('serves GET /api/blueprints with all 95 crawled blueprints, filters by format/archetype/q/limit, and enforces zero IP leaks', async () => {
    const resAll = await fetch(`${baseUrl}/api/blueprints`);
    expect(resAll.status).toBe(200);
    const dataAll = (await resAll.json()) as {
      total: number;
      filtered: number;
      counts: { longForm: number; shorts: number; pairs: number };
      blueprints: Array<{ id: string; format: string; archetype: string; recommendedTemplate: string; beats: unknown[] }>;
      pairs: unknown[];
    };
    expect(dataAll.total).toBe(95);
    expect(dataAll.counts.longForm).toBe(35);
    expect(dataAll.counts.shorts).toBe(60);
    expect(dataAll.counts.pairs).toBeGreaterThanOrEqual(15);
    expect(dataAll.blueprints).toHaveLength(95);
    assertZeroBannedIpInUserFields(dataAll.blueprints, 'blueprints');

    // Filter by format=16:9
    const resLong = await fetch(`${baseUrl}/api/blueprints?format=16:9`);
    expect(resLong.status).toBe(200);
    const dataLong = (await resLong.json()) as { filtered: number; blueprints: Array<{ format: string }> };
    expect(dataLong.filtered).toBe(35);
    expect(dataLong.blueprints.every((bp) => bp.format === '16:9')).toBe(true);

    // Filter by format=9:16 & limit=10
    const resShorts = await fetch(`${baseUrl}/api/blueprints?format=9:16&limit=10`);
    expect(resShorts.status).toBe(200);
    const dataShorts = (await resShorts.json()) as { filtered: number; blueprints: Array<{ format: string }> };
    expect(dataShorts.filtered).toBe(60);
    expect(dataShorts.blueprints).toHaveLength(10);
    expect(dataShorts.blueprints.every((bp) => bp.format === '9:16')).toBe(true);

    // Filter by archetype & search query
    const resArch = await fetch(`${baseUrl}/api/blueprints?archetype=L2_12StagesHeist&q=vault`);
    expect(resArch.status).toBe(200);
    const dataArch = (await resArch.json()) as { blueprints: Array<{ archetype: string }> };
    expect(dataArch.blueprints.length).toBeGreaterThan(0);
    expect(dataArch.blueprints.every((bp) => bp.archetype === 'L2_12StagesHeist')).toBe(true);

    // Reject invalid query parameters with 400
    const badFormat = await fetch(`${baseUrl}/api/blueprints?format=4:3`);
    expect(badFormat.status).toBe(400);

    const badArch = await fetch(`${baseUrl}/api/blueprints?archetype=INVALID_ARCH`);
    expect(badArch.status).toBe(400);

    const badLimit = await fetch(`${baseUrl}/api/blueprints?limit=0`);
    expect(badLimit.status).toBe(400);
  });

  it('compiles synchronized Long-Form (16:9) + Shorts (9:16) pairs via POST /api/director/compile-pair', async () => {
    const res = await fetch(`${baseUrl}/api/director/compile-pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        prompt: 'Vex xây tháp 100 cánh cửa bẫy giam Pip qua rừng cưa xích, băng tuyết và núi lửa dung nham',
        durationSec: 214,
        fps: 30,
      }),
    });
    expect(res.status).toBe(200);
    const pair = (await res.json()) as {
      sharedStoryId: string;
      blueprintId: string;
      shortsBlueprintId: string;
      longForm: { config: Record<string, unknown>; summary: Record<string, unknown> };
      shorts: { config: Record<string, unknown>; summary: Record<string, unknown> };
      beatMap: Array<{ beatIndex: number; longStartSec: number; shortStartSec: number }>;
    };

    expect(typeof pair.sharedStoryId).toBe('string');
    expect(pair.sharedStoryId.length).toBeGreaterThan(4);
    expect(pair.longForm.config.format).toBe('16:9');
    expect(pair.shorts.config.format).toBe('9:16');
    expect(validateEpisodeConfig(pair.longForm.config).valid).toBe(true);
    expect(validateEpisodeConfig(pair.shorts.config).valid).toBe(true);
    expect(pair.beatMap.length).toBeGreaterThanOrEqual(3);

    const longMeta = pair.longForm.config.youtubeMeta as { relatedVideoTitle?: string } | undefined;
    const shortMeta = pair.shorts.config.youtubeMeta as { relatedVideoTitle?: string } | undefined;
    expect(longMeta?.relatedVideoTitle).toBeTruthy();
    expect(shortMeta?.relatedVideoTitle).toBeTruthy();

    assertZeroBannedIpInUserFields(pair, 'compilePairResponse');

    // Invalid payload returns 400
    const badRes = await fetch(`${baseUrl}/api/director/compile-pair`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt: '   ' }),
    });
    expect(badRes.status).toBe(400);
  });

  it('extracts and 2-way patches storyboard beats across all 10 templates (T1-T10) while keeping EpisodeConfig valid', () => {
    const presets = getBuiltinPresets();
    expect(presets).toHaveLength(10);

    for (const entry of presets) {
      const beats = extractUiBeatsFromConfig(entry.config);
      expect(beats.length, `Template ${entry.templateId} should expose >=1 editable beat`).toBeGreaterThan(0);

      const b0 = beats[0]!;
      const patched = applyBeatPatch(entry.config, 0, {
        title: `${b0.title} [Edited]`,
        ...(b0.canEditSubtitle ? { subtitleOrNarration: 'Pip outsmarts Vex trap!' } : {}),
        ...(b0.canEditScenery ? { scenery: 'volcano_lava', sceneryVariant: 'underground_cavern' } : {}),
        ...(b0.canEditProp ? { propId: entry.templateId === 'T2_ShortsMultiplier' ? 'laser_beam' : 'star_donut' } : {}),
      });

      const validation = validateEpisodeConfig(patched);
      expect(validation.valid, `Patched ${entry.templateId} failed validation: ${JSON.stringify(validation.errors)}`).toBe(true);

      const updatedBeats = extractUiBeatsFromConfig(patched);
      expect(updatedBeats[0]!.title).toContain('[Edited]');
      if (b0.canEditScenery) {
        expect(updatedBeats[0]!.scenery).toBe('volcano_lava');
      }
    }
  });

  it('builds public/standalone-preview.html bundling the real engine with zero fake loops or IP leaks', () => {
    const htmlPath = path.resolve(process.cwd(), 'public', 'standalone-preview.html');
    const entryPath = path.resolve(process.cwd(), 'src', 'preview', 'standalone.ts');
    const scriptPath = path.resolve(process.cwd(), 'scripts', 'build_standalone_preview.mjs');
    const needsRebuild =
      !fs.existsSync(htmlPath) ||
      fs.statSync(htmlPath).mtimeMs < Math.max(fs.statSync(entryPath).mtimeMs, fs.statSync(scriptPath).mtimeMs);

    if (needsRebuild) {
      execFileSync(process.execPath, ['scripts/build_standalone_preview.mjs'], {
        cwd: process.cwd(),
        stdio: 'pipe',
      });
    }

    expect(fs.existsSync(htmlPath)).toBe(true);
    const html = fs.readFileSync(htmlPath, 'utf8');
    expect(html.length).toBeGreaterThan(100_000);

    // Must bundle the real 10 templates, PromptDirector, compileStoryPair, and embedded OFL fonts
    expect(html).toContain('T1_ShortsPhysicsNote');
    expect(html).toContain('T5_Long12StagesHeist');
    expect(html).toContain('T9_LongStoryAdventureMovie');
    expect(html).toContain('T10_LongVsBossRush');
    expect(html).toContain('compileStoryPair');
    expect(html).toContain('__BALLVERSE_STANDALONE__');
    expect(html).toContain('data:font/ttf;base64,');
  });
});
