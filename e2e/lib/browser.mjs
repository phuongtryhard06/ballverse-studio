import assert from 'node:assert/strict';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { PROJECT_ROOT } from './cli.mjs';

/**
 * Frozen map of all 38 semantic `data-testid` selectors from PROJECT.md § Interface Contracts #5.
 */
export const TEST_IDS = Object.freeze({
  // Group 1 — Left Panel: Format, Template & Character Customizer (9)
  formatSelect: 'format-select',
  templateSelect: 'template-select',
  heroNameInput: 'hero-name-input',
  heroColorInput: 'hero-color-input',
  heroAccessorySelect: 'hero-accessory-select',
  villainNameInput: 'villain-name-input',
  villainColorInput: 'villain-color-input',
  villainGlowInput: 'villain-glow-input',
  villainAccessorySelect: 'villain-accessory-select',

  // Group 2 — Center Viewport: Canvas, Safe Zone & Transport (10)
  previewCanvas: 'preview-canvas',
  safeZoneToggle: 'safe-zone-toggle',
  safeZoneOverlay: 'safe-zone-overlay',
  playPauseBtn: 'play-pause-btn',
  restartBtn: 'restart-btn',
  stepBackBtn: 'step-back-btn',
  stepForwardBtn: 'step-forward-btn',
  timelineScrubber: 'timeline-scrubber',
  frameReadout: 'frame-readout',
  liveAudioToggle: 'live-audio-toggle',

  // Group 3 — Right Panel: Presets, JSON Editor & Thumbnail (6)
  presetSelect: 'preset-select',
  jsonEditor: 'json-editor',
  validateJsonBtn: 'validate-json-btn',
  validationStatus: 'validation-status',
  generateThumbnailBtn: 'generate-thumbnail-btn',
  thumbnailPreviewImg: 'thumbnail-preview-img',

  // Group 4 — Right Panel: AI Episode JSON Generator (8)
  aiTopicInput: 'ai-topic-input',
  aiBuildPromptBtn: 'ai-build-prompt-btn',
  aiPromptOutput: 'ai-prompt-output',
  aiPasteInput: 'ai-paste-input',
  aiImportBtn: 'ai-import-btn',
  aiProviderSelect: 'ai-provider-select',
  aiApikeyInput: 'ai-apikey-input',
  aiGenerateBtn: 'ai-generate-btn',

  // Group 5 — Bottom Export Bar: Render, Cancel, Progress & Outputs (5)
  renderMp4Btn: 'render-mp4-btn',
  cancelRenderBtn: 'cancel-render-btn',
  renderProgressBar: 'render-progress-bar',
  renderStatusText: 'render-status-text',
  renderOutputLinks: 'render-output-links',
});

let cachedPlaywright = null;

function discoverPreinstalledDriverDirs(browsersPath) {
  const dirs = [];
  const linksDir = path.join(browsersPath, '.links');
  try {
    if (fs.existsSync(linksDir)) {
      for (const entry of fs.readdirSync(linksDir)) {
        const entryPath = path.join(linksDir, entry);
        try {
          const stat = fs.lstatSync(entryPath);
          if (stat.isSymbolicLink()) {
            const linked = fs.realpathSync(entryPath);
            if (fs.existsSync(linked)) dirs.push(linked);
          } else if (stat.isFile()) {
            const target = fs.readFileSync(entryPath, 'utf8').trim();
            if (target && fs.existsSync(target)) dirs.push(target);
          }
        } catch {
          // ignore unreadable link
        }
      }
    }
  } catch {
    // ignore missing .links directory
  }

  const pyenvDriver =
    '/opt/pyenv/versions/3.12.16/lib/python3.12/site-packages/playwright/driver/package';
  if (fs.existsSync(pyenvDriver)) {
    dirs.push(pyenvDriver);
  }

  return [...new Set(dirs)];
}

/**
 * Lazily resolves `playwright-core` / `playwright` at runtime (NEVER imported at module top-level):
 * 1. Project `node_modules/playwright-core` → `node_modules/playwright`
 * 2. Bare ESM `import('playwright-core')` → `import('playwright')`
 * 3. Preinstalled `/opt/ms-playwright/.links/*` & pyenv Playwright Node driver package
 */
async function loadPlaywrightCore() {
  if (cachedPlaywright) return cachedPlaywright;

  const browsersPath = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/ms-playwright';
  process.env.PLAYWRIGHT_BROWSERS_PATH = browsersPath;

  const attempts = [];

  // Tier 1: Project-local node_modules via createRequire
  const projectPkgPath = path.join(PROJECT_ROOT, 'package.json');
  try {
    const projectRequire = createRequire(
      fs.existsSync(projectPkgPath) ? projectPkgPath : import.meta.url
    );
    for (const pkgName of ['playwright-core', 'playwright']) {
      try {
        const mod = projectRequire(pkgName);
        if (mod?.chromium?.launch) {
          cachedPlaywright = mod;
          return cachedPlaywright;
        }
      } catch (err) {
        attempts.push(`project require(${pkgName}): ${err.code || err.message}`);
      }
    }
  } catch (err) {
    attempts.push(`project createRequire: ${err.message}`);
  }

  // Tier 2: Bare ESM dynamic import
  for (const pkgName of ['playwright-core', 'playwright']) {
    try {
      const mod = await import(pkgName);
      const resolved = mod?.default?.chromium ? mod.default : mod;
      if (resolved?.chromium?.launch) {
        cachedPlaywright = resolved;
        return cachedPlaywright;
      }
    } catch (err) {
      attempts.push(`import(${pkgName}): ${err.code || err.message}`);
    }
  }

  // Tier 3 & 4: /opt/ms-playwright/.links/* and preinstalled pyenv Playwright driver package
  const driverDirs = discoverPreinstalledDriverDirs(browsersPath);
  for (const driverDir of driverDirs) {
    try {
      const driverRequire = createRequire(path.join(driverDir, 'package.json'));
      const mod = driverRequire(driverDir);
      if (mod?.chromium?.launch) {
        cachedPlaywright = mod;
        return cachedPlaywright;
      }
    } catch (err) {
      attempts.push(`driver(${driverDir}): ${err.code || err.message}`);
    }
  }

  throw new Error(
    `Unable to resolve playwright-core at runtime. Checked:\n  - ${attempts.join('\n  - ')}`
  );
}

/**
 * Guards against Chromium revision mismatch between installed playwright-core and /opt/ms-playwright.
 * Returns undefined when Playwright's default executable already exists on disk.
 */
function resolveChromiumExecutable(pw) {
  try {
    const defaultExe = pw.chromium.executablePath();
    if (defaultExe && fs.existsSync(defaultExe)) {
      return undefined;
    }
  } catch {
    // fall through to browser directory scan
  }

  const browsersPath = process.env.PLAYWRIGHT_BROWSERS_PATH || '/opt/ms-playwright';
  if (fs.existsSync(browsersPath)) {
    const entries = fs.readdirSync(browsersPath).sort().reverse();
    for (const dir of entries) {
      if (dir.startsWith('chromium_headless_shell-')) {
        const candidate = path.join(
          browsersPath,
          dir,
          'chrome-headless-shell-linux64',
          'chrome-headless-shell'
        );
        if (fs.existsSync(candidate)) return candidate;
      }
    }
    for (const dir of entries) {
      if (dir.startsWith('chromium-')) {
        const candidate = path.join(browsersPath, dir, 'chrome-linux64', 'chrome');
        if (fs.existsSync(candidate)) return candidate;
      }
    }
  }

  const fallbackChrome = process.env.CHROME_EXECUTABLE || '/usr/bin/google-chrome';
  if (fs.existsSync(fallbackChrome)) {
    return fallbackChrome;
  }

  return undefined;
}

/**
 * Launches a headless Chromium browser instance suitable for Linux containers/VMs.
 *
 * @param {object} [options={}]
 * @returns {Promise<import('playwright-core').Browser>}
 */
export async function launchStudioBrowser(options = {}) {
  const pw = await loadPlaywrightCore();
  const executablePath = options.executablePath ?? resolveChromiumExecutable(pw);
  const extraArgs = Array.isArray(options.args) ? options.args : [];

  return pw.chromium.launch({
    headless: true,
    ...(executablePath ? { executablePath } : {}),
    args: ['--no-sandbox', '--disable-dev-shm-usage', '--disable-gpu', ...extraArgs],
  });
}

/**
 * Opens an isolated browser context and page pointed at `uiUrl`, capturing console errors
 * and uncaught page exceptions with an `assertZeroPageErrors()` helper.
 *
 * @param {object} browser
 * @param {string} uiUrl
 * @param {object} [options={}]
 * @param {{width: number, height: number}} [options.viewport={width: 1440, height: 900}]
 * @param {'load'|'domcontentloaded'|'networkidle'} [options.waitUntil='domcontentloaded']
 * @param {number} [options.timeoutMs=30000]
 * @returns {Promise<{context: object, page: object, consoleErrors: string[], pageErrors: string[], assertZeroPageErrors: (label?: string) => void, close: () => Promise<void>}>}
 */
export async function openStudioPage(browser, uiUrl, options = {}) {
  const {
    viewport = { width: 1440, height: 900 },
    waitUntil = 'domcontentloaded',
    timeoutMs = 30_000,
  } = options;

  const context = await browser.newContext({ viewport });
  const page = await context.newPage();

  const consoleErrors = [];
  const pageErrors = [];

  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      consoleErrors.push(msg.text());
    }
  });
  page.on('pageerror', (err) => {
    pageErrors.push(err?.stack || err?.message || String(err));
  });

  await page.goto(uiUrl, { waitUntil, timeout: timeoutMs });

  const assertZeroPageErrors = (label = 'Web Studio UI') => {
    assert.strictEqual(
      pageErrors.length,
      0,
      `${label} had ${pageErrors.length} uncaught pageerror(s):\n${pageErrors.join('\n')}`
    );
    assert.strictEqual(
      consoleErrors.length,
      0,
      `${label} had ${consoleErrors.length} console.error(s):\n${consoleErrors.join('\n')}`
    );
  };

  const close = async () => {
    try {
      await context.close();
    } catch {
      // ignore if already closed
    }
  };

  return {
    context,
    page,
    consoleErrors,
    pageErrors,
    assertZeroPageErrors,
    close,
  };
}

/**
 * Returns a Playwright Locator for a semantic `data-testid` selector.
 *
 * @param {object} page
 * @param {string} testId
 * @returns {object}
 */
export function byTestId(page, testId) {
  return page.locator(`[data-testid="${testId}"]`);
}

/**
 * Inspects the rendered HTML5 `<canvas>` pixels inside the browser context, returning
 * dimensions, PNG data URL, deterministic pixel hash, color richness, and luma stats.
 *
 * @param {object} page
 * @param {string} [testId=TEST_IDS.previewCanvas]
 * @returns {Promise<{width: number, height: number, clientWidth: number, clientHeight: number, hash: string, dataUrl: string, uniqueColorSampleCount: number, nonBlackRatio: number, meanLuma: number, stdLuma: number}>}
 */
export async function captureCanvasSnapshot(page, testId = TEST_IDS.previewCanvas) {
  const snapshot = await page.evaluate((id) => {
    const el = document.querySelector(`[data-testid="${id}"]`);
    if (!el || el.tagName.toLowerCase() !== 'canvas') {
      throw new Error(`Canvas element [data-testid="${id}"] not found`);
    }
    const width = el.width;
    const height = el.height;
    if (width <= 0 || height <= 0) {
      throw new Error(`Canvas [data-testid="${id}"] has invalid dimensions ${width}x${height}`);
    }

    const rect = el.getBoundingClientRect();
    const ctx = el.getContext('2d');
    if (!ctx) {
      throw new Error(`Unable to acquire 2D context for canvas [data-testid="${id}"]`);
    }

    const imgData = ctx.getImageData(0, 0, width, height).data;
    const totalPixels = width * height;

    // Dual 32-bit FNV-1a hash across all RGBA bytes for exact mutation detection
    let h1 = 0x811c9dc5;
    let h2 = 0x9e3779b9;
    for (let i = 0; i < imgData.length; i++) {
      h1 ^= imgData[i];
      h1 = Math.imul(h1, 0x01000193);
      h2 ^= imgData[i];
      h2 = Math.imul(h2, 0x85ebca6b);
    }
    const hash =
      (h1 >>> 0).toString(16).padStart(8, '0') + (h2 >>> 0).toString(16).padStart(8, '0');

    const step = totalPixels <= 65536 ? 1 : Math.max(1, Math.floor(Math.sqrt(totalPixels / 16384)));
    const uniqueColors = new Set();
    let sampled = 0;
    let nonBlack = 0;
    let lumaSum = 0;
    let lumaSqSum = 0;

    for (let y = 0; y < height; y += step) {
      const rowOffset = y * width * 4;
      for (let x = 0; x < width; x += step) {
        const idx = rowOffset + x * 4;
        const r = imgData[idx];
        const g = imgData[idx + 1];
        const b = imgData[idx + 2];

        uniqueColors.add(((r >> 4) << 8) | ((g >> 4) << 4) | (b >> 4));
        if (r > 12 || g > 12 || b > 12) nonBlack++;

        const luma = 0.2126 * r + 0.7152 * g + 0.0722 * b;
        lumaSum += luma;
        lumaSqSum += luma * luma;
        sampled++;
      }
    }

    const meanLuma = sampled > 0 ? lumaSum / sampled : 0;
    const variance = sampled > 0 ? Math.max(0, lumaSqSum / sampled - meanLuma * meanLuma) : 0;

    return {
      width,
      height,
      clientWidth: rect.width,
      clientHeight: rect.height,
      hash,
      dataUrl: el.toDataURL('image/png'),
      uniqueColorSampleCount: uniqueColors.size,
      nonBlackRatio: sampled > 0 ? nonBlack / sampled : 0,
      meanLuma,
      stdLuma: Math.sqrt(variance),
    };
  }, testId);

  return snapshot;
}
