import { spawn } from 'node:child_process';
import path from 'node:path';

const apiPort = process.env.BALLVERSE_API_PORT || process.env.API_PORT || process.env.PORT || '3001';
const uiPort = process.env.BALLVERSE_UI_PORT || process.env.VITE_PORT || '5173';
const apiTarget = process.env.VITE_API_TARGET || `http://127.0.0.1:${apiPort}`;

const cwd = process.cwd();
const tsxEntry = path.resolve(cwd, 'node_modules/tsx/dist/cli.mjs');
const viteEntry = path.resolve(cwd, 'node_modules/vite/bin/vite.js');

const apiChild = spawn(process.execPath, [tsxEntry, 'src/server/api.ts'], {
  cwd,
  stdio: 'inherit',
  env: { ...process.env, BALLVERSE_API_PORT: apiPort },
});

const viteChild = spawn(process.execPath, [viteEntry, '--host', '127.0.0.1', '--port', uiPort], {
  cwd,
  stdio: 'inherit',
  env: {
    ...process.env,
    BALLVERSE_API_URL: apiTarget,
    VITE_API_TARGET: apiTarget,
  },
});

const terminateChild = (child, signal) => {
  try {
    if (child && !child.killed) {
      child.kill(signal);
    }
  } catch {
    // ignore termination errors across Windows/Linux
  }
};

const shutdown = (signal) => {
  terminateChild(apiChild, signal);
  terminateChild(viteChild, signal);
  process.exit(0);
};

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

apiChild.on('exit', (code) => {
  if (code && code !== 0) {
    terminateChild(viteChild, 'SIGTERM');
    process.exit(code);
  }
});

viteChild.on('exit', (code) => {
  terminateChild(apiChild, 'SIGTERM');
  process.exit(code ?? 0);
});
