import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);
const PROJECT_ROOT = path.resolve(__dirname, '..');

function loadFontDataUrl(relPath) {
  const fullPath = path.join(PROJECT_ROOT, relPath);
  if (!fs.existsSync(fullPath)) return '';
  const b64 = fs.readFileSync(fullPath).toString('base64');
  return `data:font/ttf;base64,${b64}`;
}

async function buildStandalonePreview() {
  const entryPath = path.join(PROJECT_ROOT, 'src', 'preview', 'standalone.ts');
  if (!fs.existsSync(entryPath)) {
    throw new Error(`Missing standalone preview entry: ${entryPath}`);
  }

  const result = await build({
    root: PROJECT_ROOT,
    configFile: false,
    logLevel: 'warn',
    build: {
      write: false,
      minify: false,
      target: 'es2022',
      lib: {
        entry: entryPath,
        name: 'BallVerseStandalonePreview',
        formats: ['iife'],
        fileName: () => 'standalone.bundle.js',
      },
      rollupOptions: {
        external: ['@napi-rs/canvas', 'node:fs', 'node:path', 'node:child_process'],
      },
    },
  });

  const outputs = Array.isArray(result) ? result : [result];
  let bundledJs = '';
  for (const out of outputs) {
    if ('output' in out && Array.isArray(out.output)) {
      for (const chunk of out.output) {
        if (chunk.type === 'chunk' && chunk.code) {
          bundledJs += chunk.code + '\n';
        }
      }
    }
  }

  if (!bundledJs || bundledJs.length < 10_000) {
    throw new Error(`Standalone bundle unexpectedly small (${bundledJs.length} bytes)`);
  }

  // Safely escape any closing script tags inside string literals
  const safeInlineJs = bundledJs.replace(/<\/script>/gi, '<\\/script>');

  const lilitaDataUrl = loadFontDataUrl('public/fonts/LilitaOne-Regular.ttf');
  const montserratDataUrl = loadFontDataUrl('public/fonts/Montserrat-ExtraBold.ttf');

  const html = `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>BallVerse Studio — Real-Engine Standalone Story Preview</title>
  <style>
    ${
      lilitaDataUrl
        ? `@font-face { font-family: 'Lilita One'; src: url('${lilitaDataUrl}') format('truetype'); font-weight: 400; font-style: normal; }`
        : ''
    }
    ${
      montserratDataUrl
        ? `@font-face { font-family: 'Montserrat'; src: url('${montserratDataUrl}') format('truetype'); font-weight: 800; font-style: normal; }`
        : ''
    }
    * { box-sizing: border-box; }
    body {
      margin: 0;
      background: #0b0f19;
      color: #e2e8f0;
      font-family: 'Montserrat', system-ui, -apple-system, sans-serif;
      font-size: 12px;
    }
    .sp-shell { display: flex; flex-direction: column; min-height: 100vh; }
    .sp-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 10px 16px;
      background: #111827;
      border-bottom: 1px solid #1e293b;
    }
    .sp-brand { display: flex; align-items: center; gap: 10px; font-size: 14px; }
    .sp-dot { width: 10px; height: 10px; border-radius: 50%; background: #4ae8c6; display: inline-block; }
    .sp-tag {
      background: rgba(74, 232, 198, 0.14);
      color: #4ae8c6;
      padding: 2px 8px;
      border-radius: 999px;
      font-size: 10px;
      font-weight: 700;
    }
    .sp-header-actions, .sp-btn-row { display: flex; gap: 6px; flex-wrap: wrap; align-items: center; }
    .sp-main {
      display: grid;
      grid-template-columns: 360px 1fr 340px;
      gap: 12px;
      padding: 12px;
      flex: 1;
    }
    .sp-sidebar { display: flex; flex-direction: column; gap: 10px; overflow-y: auto; max-height: calc(100vh - 70px); }
    .sp-card {
      background: #111827;
      border: 1px solid #1e293b;
      border-radius: 10px;
      padding: 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .sp-card h3 { margin: 0; font-size: 12px; color: #38bdf8; }
    .sp-label { display: block; font-size: 11px; color: #94a3b8; margin-bottom: 2px; }
    .sp-row { display: grid; grid-template-columns: repeat(auto-fit, minmax(90px, 1fr)); gap: 6px; }
    input[type="text"], input[type="number"], select, textarea {
      width: 100%;
      background: #0f172a;
      color: #f8fafc;
      border: 1px solid #334155;
      border-radius: 6px;
      padding: 6px 8px;
      font-size: 11px;
      font-family: inherit;
    }
    textarea#sp-json { font-family: ui-monospace, SFMono-Regular, Consolas, monospace; font-size: 10px; }
    .sp-btn {
      background: #1e293b;
      color: #f1f5f9;
      border: 1px solid #334155;
      border-radius: 6px;
      padding: 6px 10px;
      font-size: 11px;
      font-weight: 700;
      cursor: pointer;
    }
    .sp-btn:hover, .sp-btn.active { background: #334155; border-color: #38bdf8; }
    .sp-btn-primary { background: #0284c7; border-color: #38bdf8; color: #fff; }
    .sp-btn-pair { background: #7c3aed; border-color: #a78bfa; color: #fff; }
    .sp-btn-accent { background: #0d9488; border-color: #2dd4bf; color: #fff; }
    .sp-list {
      max-height: 175px;
      overflow-y: auto;
      display: flex;
      flex-direction: column;
      gap: 4px;
      background: #090d16;
      padding: 6px;
      border-radius: 6px;
      border: 1px solid #1e293b;
    }
    .sp-list-item {
      text-align: left;
      background: #111827;
      color: #e2e8f0;
      border: 1px solid #1e293b;
      border-radius: 6px;
      padding: 5px 8px;
      cursor: pointer;
      display: flex;
      flex-direction: column;
      gap: 2px;
      font-size: 11px;
    }
    .sp-list-item.active, .sp-list-item:hover { border-color: #38bdf8; background: #1e293b; }
    .sp-ts { color: #facc15; font-weight: 800; font-size: 10px; }
    .sp-meta { color: #94a3b8; font-size: 10px; }
    .sp-stage-col { display: flex; flex-direction: column; align-items: center; gap: 10px; }
    .sp-canvas-wrap {
      background: #050811;
      border: 1px solid #1e293b;
      border-radius: 12px;
      padding: 10px;
      display: flex;
      justify-content: center;
      align-items: center;
      max-height: 74vh;
      width: 100%;
    }
    #sp-canvas {
      max-height: 70vh;
      max-width: 100%;
      width: auto;
      height: auto;
      border-radius: 8px;
      box-shadow: 0 12px 32px rgba(0, 0, 0, 0.6);
    }
    .sp-transport {
      width: 100%;
      background: #111827;
      border: 1px solid #1e293b;
      border-radius: 10px;
      padding: 10px;
      display: flex;
      flex-direction: column;
      gap: 8px;
    }
    .sp-transport-row { display: flex; justify-content: space-between; align-items: center; flex-wrap: wrap; gap: 8px; }
    .sp-readout { font-family: ui-monospace, monospace; font-size: 11px; color: #38bdf8; }
    .sp-status { padding: 6px 8px; border-radius: 6px; font-size: 11px; font-weight: 700; }
    .sp-status.ok { background: rgba(16, 185, 129, 0.15); color: #34d399; }
    .sp-status.err { background: rgba(239, 68, 68, 0.15); color: #f87171; }
    .sp-pair-bar {
      background: rgba(124, 58, 237, 0.14);
      border: 1px solid #8b5cf6;
      border-radius: 8px;
      padding: 8px;
    }
    .sp-pair-label { font-size: 11px; color: #ddd6fe; margin-bottom: 6px; font-weight: 700; }
    .sp-thumb-wrap canvas { max-width: 100%; height: auto; border-radius: 8px; border: 1px solid #38bdf8; }
  </style>
</head>
<body>
  <div id="standalone-app"></div>
  <script>
${safeInlineJs}
  </script>
</body>
</html>
`;

  const outPath = path.join(PROJECT_ROOT, 'public', 'standalone-preview.html');
  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, html, 'utf8');
  const bytes = fs.statSync(outPath).size;
  console.log(`[build:preview] Wrote ${outPath} (${(bytes / 1024).toFixed(1)} KB)`);
}

buildStandalonePreview().catch((err) => {
  console.error('[build:preview] Failed:', err);
  process.exit(1);
});
