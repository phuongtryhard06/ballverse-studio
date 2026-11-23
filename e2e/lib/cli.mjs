import { spawn } from 'node:child_process';
import fs from 'node:fs/promises';
import os from 'node:os';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

export const PROJECT_ROOT = path.resolve(__dirname, '../..');

const DEFAULT_MAX_BYTES = 64 * 1024 * 1024; // 64 MB (covers 8.29 MB 1080p RGBA frames safely)
const DEFAULT_TIMEOUT_MS = 120_000;
const DEFAULT_RENDER_TIMEOUT_MS = 180_000;

/**
 * Creates an isolated temporary directory inside os.tmpdir().
 * @param {string} [prefix='ballverse-e2e-']
 * @returns {Promise<string>}
 */
export async function createTempDir(prefix = 'ballverse-e2e-') {
  return fs.mkdtemp(path.join(os.tmpdir(), prefix));
}

/**
 * Recursively deletes a temporary directory after verifying strict confinement inside os.tmpdir().
 * @param {string} dirPath
 * @returns {Promise<void>}
 */
export async function cleanupTempDir(dirPath) {
  if (!dirPath) return;
  const resolvedTmp = path.resolve(os.tmpdir());
  const resolvedDir = path.resolve(dirPath);
  if (resolvedDir === resolvedTmp || !resolvedDir.startsWith(resolvedTmp + path.sep)) {
    throw new Error(`Refusing to remove directory outside os.tmpdir(): ${dirPath}`);
  }
  await fs.rm(resolvedDir, { recursive: true, force: true });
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

function terminateProcessGroup(child) {
  const pid = child.pid;
  if (!pid) return null;

  try {
    process.kill(-pid, 'SIGTERM');
  } catch {
    try {
      child.kill('SIGTERM');
    } catch {
      // already exited
    }
  }

  const killTimer = setTimeout(() => {
    if (isProcessGroupAlive(pid)) {
      try {
        process.kill(-pid, 'SIGKILL');
      } catch {
        try {
          child.kill('SIGKILL');
        } catch {
          // already exited
        }
      }
    }
  }, 2000);
  killTimer.unref();
  return killTimer;
}

/**
 * Spawns an executable safely without a shell, using a detached process group and
 * streaming Buffer capture up to maxBytes (default 64 MB).
 *
 * @param {string} cmd
 * @param {string[]} [args=[]]
 * @param {object} [options={}]
 * @param {string} [options.cwd=PROJECT_ROOT]
 * @param {NodeJS.ProcessEnv} [options.env=process.env]
 * @param {number} [options.timeoutMs=120000]
 * @param {number} [options.maxBytes=67108864]
 * @param {'utf8'|'buffer'|BufferEncoding} [options.encoding='utf8']
 * @returns {Promise<{code: number|null, signal: NodeJS.Signals|null, stdout: string, stderr: string, stdoutBuffer: Buffer, stderrBuffer: Buffer, durationMs: number, timedOut: boolean}>}
 */
export function execCommand(cmd, args = [], options = {}) {
  const {
    cwd = PROJECT_ROOT,
    env = process.env,
    timeoutMs = DEFAULT_TIMEOUT_MS,
    maxBytes = DEFAULT_MAX_BYTES,
    encoding = 'utf8',
  } = options;

  return new Promise((resolve, reject) => {
    const startTime = Date.now();
    const child = spawn(cmd, args, {
      cwd,
      env,
      shell: false,
      detached: true,
      stdio: ['ignore', 'pipe', 'pipe'],
    });

    const stdoutChunks = [];
    const stderrChunks = [];
    let stdoutBytes = 0;
    let stderrBytes = 0;
    let timedOut = false;
    let settled = false;
    let killTimer = null;

    const clearTimers = () => {
      if (timeoutTimer) clearTimeout(timeoutTimer);
      if (killTimer) clearTimeout(killTimer);
    };

    const timeoutTimer =
      timeoutMs > 0
        ? setTimeout(() => {
            timedOut = true;
            killTimer = terminateProcessGroup(child);
          }, timeoutMs)
        : null;
    if (timeoutTimer) timeoutTimer.unref();

    child.stdout.on('data', (chunk) => {
      if (stdoutBytes >= maxBytes) return;
      const remaining = maxBytes - stdoutBytes;
      if (chunk.length <= remaining) {
        stdoutChunks.push(chunk);
        stdoutBytes += chunk.length;
      } else {
        stdoutChunks.push(chunk.subarray(0, remaining));
        stdoutBytes += remaining;
      }
    });

    child.stderr.on('data', (chunk) => {
      if (stderrBytes >= maxBytes) return;
      const remaining = maxBytes - stderrBytes;
      if (chunk.length <= remaining) {
        stderrChunks.push(chunk);
        stderrBytes += chunk.length;
      } else {
        stderrChunks.push(chunk.subarray(0, remaining));
        stderrBytes += remaining;
      }
    });

    child.on('error', (err) => {
      if (settled) return;
      settled = true;
      clearTimers();
      err.message = `Failed to spawn "${cmd} ${args.join(' ')}": ${err.message}`;
      reject(err);
    });

    child.on('close', (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimers();

      const stdoutBuffer = Buffer.concat(stdoutChunks, stdoutBytes);
      const stderrBuffer = Buffer.concat(stderrChunks, stderrBytes);
      const stdout = encoding === 'buffer' ? '' : stdoutBuffer.toString(encoding);
      const stderr = stderrBuffer.toString('utf8');

      resolve({
        code,
        signal,
        stdout,
        stderr,
        stdoutBuffer,
        stderrBuffer,
        durationMs: Date.now() - startTime,
        timedOut,
      });
    });
  });
}

/**
 * Executes the BallVerse Studio CLI batch renderer: `npm run render -- ...args`.
 *
 * @param {string[]} [args=[]]
 * @param {object} [options={}]
 * @returns {Promise<{code: number|null, signal: NodeJS.Signals|null, stdout: string, stderr: string, stdoutBuffer: Buffer, stderrBuffer: Buffer, durationMs: number, timedOut: boolean}>}
 */
export function runRenderCli(args = [], options = {}) {
  return execCommand('npm', ['run', 'render', '--', ...args], {
    cwd: PROJECT_ROOT,
    timeoutMs: DEFAULT_RENDER_TIMEOUT_MS,
    ...options,
  });
}

async function pathExists(p) {
  try {
    await fs.lstat(p);
    return true;
  } catch (err) {
    if (err && err.code === 'ENOENT') return false;
    throw err;
  }
}

/**
 * Temporarily stages audio files inside PROJECT_ROOT/assets/ (or custom baseDir for self-tests),
 * backing up any pre-existing files in memory and tracking newly created directories so that
 * everything is restored cleanly in `finally` even when `fn()` throws.
 *
 * @template T
 * @param {Record<string, Buffer|Uint8Array|string|null>} filesMap
 * @param {(ctx: {assetsDir: string, writtenPaths: string[]}) => Promise<T>} fn
 * @param {object} [options={}]
 * @param {string} [options.baseDir]
 * @returns {Promise<T>}
 */
export async function withTemporaryAudioAssets(filesMap, fn, options = {}) {
  const assetsRoot = path.resolve(options.baseDir ?? path.join(PROJECT_ROOT, 'assets'));
  const entries = Object.entries(filesMap || {});

  const backups = new Map();
  const createdFiles = [];
  const createdDirs = new Set();
  const writtenPaths = [];

  // Phase 1: Validate ALL paths strictly before touching the filesystem
  const resolvedEntries = entries.map(([rawKey, content]) => {
    if (typeof rawKey !== 'string' || rawKey.trim().length === 0) {
      throw new Error(`Invalid temporary audio asset key: ${String(rawKey)}`);
    }
    if (rawKey.includes('\0')) {
      throw new Error(`Audio asset key contains null byte: ${rawKey}`);
    }
    const stripped = rawKey.replace(/^assets[\\/]/, '');
    if (path.isAbsolute(stripped)) {
      throw new Error(`Audio asset path must be relative to assets/: ${rawKey}`);
    }
    const targetPath = path.resolve(assetsRoot, stripped);
    if (targetPath === assetsRoot || !targetPath.startsWith(assetsRoot + path.sep)) {
      throw new Error(`Audio asset path escapes assets directory: ${rawKey}`);
    }
    return { rawKey, targetPath, content };
  });

  // Helper to record non-existent directories along the chain up to assetsRoot
  const recordMissingDirs = async (leafDir) => {
    const missingChain = [];
    let current = path.resolve(leafDir);
    while (current === assetsRoot || current.startsWith(assetsRoot + path.sep)) {
      if (await pathExists(current)) break;
      missingChain.push(current);
      if (current === assetsRoot) break;
      const parent = path.dirname(current);
      if (parent === current) break;
      current = parent;
    }
    for (const dir of missingChain) {
      createdDirs.add(dir);
    }
  };

  let fnError = null;
  let result;

  try {
    for (const { targetPath, content } of resolvedEntries) {
      const parentDir = path.dirname(targetPath);
      await recordMissingDirs(parentDir);

      let existed = false;
      try {
        const stat = await fs.lstat(targetPath);
        if (stat.isDirectory()) {
          throw new Error(`Cannot overwrite directory as audio asset: ${targetPath}`);
        }
        existed = true;
      } catch (err) {
        if (!err || err.code !== 'ENOENT') throw err;
      }

      if (existed) {
        if (!backups.has(targetPath)) {
          backups.set(targetPath, await fs.readFile(targetPath));
        }
      } else {
        createdFiles.push(targetPath);
      }

      if (content === null) {
        await fs.rm(targetPath, { force: true });
      } else {
        await fs.mkdir(parentDir, { recursive: true });
        const payload =
          Buffer.isBuffer(content) || content instanceof Uint8Array
            ? content
            : Buffer.from(String(content), 'utf8');
        await fs.writeFile(targetPath, payload);
        writtenPaths.push(targetPath);
      }
    }

    result = await fn({ assetsDir: assetsRoot, writtenPaths });
  } catch (err) {
    fnError = err;
  } finally {
    const cleanupErrors = [];

    // 1. Restore pre-existing files verbatim
    for (const [filePath, originalBuffer] of backups.entries()) {
      try {
        await fs.mkdir(path.dirname(filePath), { recursive: true });
        await fs.writeFile(filePath, originalBuffer);
      } catch (err) {
        cleanupErrors.push(err);
      }
    }

    // 2. Delete newly created files
    for (const filePath of createdFiles) {
      if (backups.has(filePath)) continue;
      try {
        await fs.rm(filePath, { force: true });
      } catch (err) {
        cleanupErrors.push(err);
      }
    }

    // 3. Remove newly created directories deepest-first if now empty
    const sortedDirs = [...createdDirs].sort((a, b) => b.length - a.length);
    for (const dirPath of sortedDirs) {
      try {
        await fs.rmdir(dirPath);
      } catch (err) {
        if (!err || (err.code !== 'ENOENT' && err.code !== 'ENOTEMPTY')) {
          cleanupErrors.push(err);
        }
      }
    }

    if (!fnError && cleanupErrors.length > 0) {
      fnError = new AggregateError(
        cleanupErrors,
        `Failed to restore temporary audio assets cleanly: ${cleanupErrors.map((e) => e.message).join('; ')}`
      );
    }
  }

  if (fnError) throw fnError;
  return result;
}
