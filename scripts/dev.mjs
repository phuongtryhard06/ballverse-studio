import { spawn } from 'node:child_process';
import path from 'node:path';

const apiPort = process.env.BALLVERSE_API_PORT || process.env.API_PORT || process.env.PORT || '3001';
const uiPort = process.env.BALLVERSE_UI_PORT || process.env.VITE_PORT || '5173';
const apiTarget = process.env.VITE_API_TARGET || `http://127.0.0.1:${apiPort}`;

const cwd = process.cwd();
const tsxBin = path.resolve(cwd, 'node_modules/.bin/tsx');
const viteBin = path.resolve(cwd, 'node_modules/.bin/vite');

const apiChild = spawn(tsxBin, ['src/server/api.ts'], {
  cwd,
  stdio: 'inherit',
  env: { ...process.env, BALLVERSE_API_PORT: apiPort },
});

const viteChild = spawn(viteBin, ['--host', '127.0.0.1', '--port', uiPort], {
  cwd,
  stdio: 'inherit',
  env: {
    ...process.env,
    BALLVERSE_API_URL: apiTarget,
    VITE_API_TARGET: apiTarget,
  },
});

const shutdown = (signal) => {
  try {
    apiChild.kill(signal);
  } catch {}
  try {
    viteChild.kill(signal);
  } catch {}
  process.exit(0);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

apiChild.on('exit', (code) => {
  if (code && code !== 0) {
    try {
      viteChild.kill('SIGTERM');
    } catch {}
    process.exit(code);
  }
});

viteChild.on('exit', (code) => {
  try {
    apiChild.kill('SIGTERM');
  } catch {}
  process.exit(code ?? 0);
});
