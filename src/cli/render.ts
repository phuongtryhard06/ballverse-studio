import fs from 'node:fs';
import path from 'node:path';
import { exportEpisode } from '../engine/Exporter';
import type { EpisodeConfig } from '../engine/types';
import { FORMAT_DIMENSIONS } from '../engine/types';
import { validateEpisodeConfig } from '../engine/validation';

interface CliArgs {
  help: boolean;
  configPath?: string;
  batchDir?: string;
  outDir: string;
  episodeName?: string;
  fps?: number;
  width?: number;
  height?: number;
  duration?: number;
  thumbnailOnly: boolean;
  dryRun: boolean;
  failFast: boolean;
}

const HELP_TEXT = `BallVerse Studio — Headless 30/60fps Video & Thumbnail CLI Factory

Usage:
  npm run render -- --config <episode.json> [options]
  npm run render -- --batch <episodes_dir>  [options]

Options:
  --config <path>      Single EpisodeConfig JSON file to render
  --batch, --dir <dir> Render all *.json EpisodeConfig files in directory (sorted)
  --out <dir>          Output root directory (default: ./output)
  --fps <30|60>        Frames per second (default: config.fps = 60)
  --width <px>         Override video width (must be positive even integer)
  --height <px>        Override video height (must be positive even integer)
  --duration <sec>     Override episode duration in seconds
  --thumbnail-only     Generate thumbnail.png + metadata.json (+ chapters.txt) only
  --dry-run            Validate config(s) and print render plan without writing files
  --fail-fast          Stop batch immediately on first failure
  --help, -h           Show this help message

Exit codes:
  0  Success
  1  Runtime / FFmpeg failure
  2  CLI argument, missing file, JSON syntax, or validation error
`;

function parseIntStrict(flag: string, raw: string | undefined): number {
  if (!raw || !/^\d+$/.test(raw)) {
    throw new CliUsageError(`${flag} requires a positive integer (got "${raw ?? ''}")`);
  }
  return Number.parseInt(raw, 10);
}

function parseFloatStrict(flag: string, raw: string | undefined): number {
  if (!raw) {
    throw new CliUsageError(`${flag} requires a positive number`);
  }
  const n = Number(raw);
  if (!Number.isFinite(n) || n <= 0) {
    throw new CliUsageError(`${flag} requires a positive finite number (got "${raw}")`);
  }
  return n;
}

class CliUsageError extends Error {
  constructor(message: string) {
    super(message);
    this.name = 'CliUsageError';
  }
}

function parseArgs(argv: string[]): CliArgs {
  const args: CliArgs = {
    help: false,
    outDir: path.resolve(process.cwd(), 'output'),
    thumbnailOnly: false,
    dryRun: false,
    failFast: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i]!;
    if (token === '--help' || token === '-h') {
      args.help = true;
      return args;
    } else if (token === '--config') {
      args.configPath = argv[++i];
      if (!args.configPath) throw new CliUsageError('--config requires a file path');
    } else if (token === '--batch' || token === '--dir') {
      args.batchDir = argv[++i];
      if (!args.batchDir) throw new CliUsageError(`${token} requires a directory path`);
    } else if (token === '--out') {
      const out = argv[++i];
      if (!out) throw new CliUsageError('--out requires a directory path');
      args.outDir = path.resolve(out);
    } else if (token === '--name') {
      const name = argv[++i];
      if (!name) throw new CliUsageError('--name requires an output episode folder name');
      args.episodeName = name;
    } else if (token === '--fps') {
      args.fps = parseIntStrict('--fps', argv[++i]);
    } else if (token === '--width') {
      args.width = parseIntStrict('--width', argv[++i]);
    } else if (token === '--height') {
      args.height = parseIntStrict('--height', argv[++i]);
    } else if (token === '--duration') {
      args.duration = parseFloatStrict('--duration', argv[++i]);
    } else if (token === '--thumbnail-only') {
      args.thumbnailOnly = true;
    } else if (token === '--dry-run') {
      args.dryRun = true;
    } else if (token === '--fail-fast') {
      args.failFast = true;
    } else {
      throw new CliUsageError(`Unknown argument: ${token}`);
    }
  }

  if (!args.configPath && !args.batchDir) {
    throw new CliUsageError('Must specify either --config <path.json> or --batch <dir>');
  }
  if (args.configPath && args.batchDir) {
    throw new CliUsageError('Cannot specify both --config and --batch simultaneously');
  }
  if (args.width !== undefined && (args.width <= 0 || args.width % 2 !== 0)) {
    throw new CliUsageError(`--width must be a positive even integer for yuv420p (got ${args.width})`);
  }
  if (args.height !== undefined && (args.height <= 0 || args.height % 2 !== 0)) {
    throw new CliUsageError(`--height must be a positive even integer for yuv420p (got ${args.height})`);
  }
  if (args.fps !== undefined && args.fps !== 30 && args.fps !== 60) {
    throw new CliUsageError(`--fps must be 30 or 60 (got ${args.fps})`);
  }

  return args;
}

function loadAndValidateConfigFile(filePath: string): EpisodeConfig {
  const resolved = path.resolve(filePath);
  if (!fs.existsSync(resolved) || !fs.statSync(resolved).isFile()) {
    throw new CliUsageError(`Config file not found: ${filePath}`);
  }
  let parsed: unknown;
  try {
    parsed = JSON.parse(fs.readFileSync(resolved, 'utf8'));
  } catch (err) {
    throw new CliUsageError(
      `Malformed JSON in ${filePath}: ${err instanceof Error ? err.message : String(err)}`,
    );
  }
  const check = validateEpisodeConfig(parsed);
  if (!check.valid) {
    const details = check.errors.map((e) => `${e.path}: ${e.message}`).join('; ');
    throw new CliUsageError(`Validation failed for ${filePath}: ${details}`);
  }
  return parsed as EpisodeConfig;
}

async function runSingleFile(filePath: string, args: CliArgs): Promise<void> {
  const cfg = loadAndValidateConfigFile(filePath);
  const dims = FORMAT_DIMENSIONS[cfg.format];
  const width = args.width ?? dims.width;
  const height = args.height ?? dims.height;
  const durationSec = args.duration ?? cfg.durationSec;
  const fps = args.fps ?? cfg.fps;
  const totalFrames = Math.max(1, Math.round(durationSec * fps));

  if (args.dryRun) {
    console.log(
      `[DRY-RUN] OK ${path.basename(filePath)} -> id=${cfg.id} template=${cfg.templateId} ${width}x${height}@${fps}fps (${totalFrames} frames, ${durationSec}s) out=${args.outDir}`,
    );
    return;
  }

  console.log(
    `[RENDER] Starting ${cfg.id} (${cfg.templateId}, ${width}x${height} @ ${fps}fps, ${durationSec}s)...`,
  );
  let lastLoggedPct = -10;
  const result = await exportEpisode(cfg, {
    outputRootDir: args.outDir,
    ...(args.episodeName ? { episodeName: args.episodeName } : {}),
    width,
    height,
    fps,
    durationSec,
    thumbnailOnly: args.thumbnailOnly,
    onProgress: (p) => {
      if (p.percent >= lastLoggedPct + 20 || p.stage === 'completed') {
        lastLoggedPct = p.percent;
        console.log(
          `[PROGRESS] ${cfg.id} | ${p.stage} | frame ${p.currentFrame}/${p.totalFrames} (${p.percent}%)`,
        );
      }
    },
  });

  console.log(
    `[DONE] ${result.episodeName} in ${result.elapsedSec.toFixed(2)}s -> ${result.outputDir}`,
  );
}

async function main(): Promise<void> {
  let args: CliArgs;
  try {
    args = parseArgs(process.argv.slice(2));
  } catch (err) {
    console.error(`[ERROR] ${err instanceof Error ? err.message : String(err)}`);
    console.error('Run with --help for usage.');
    process.exit(2);
  }

  if (args.help) {
    console.log(HELP_TEXT);
    process.exit(0);
  }

  if (args.configPath) {
    try {
      await runSingleFile(args.configPath, args);
      process.exit(0);
    } catch (err) {
      if (err instanceof CliUsageError) {
        console.error(`[VALIDATION ERROR] ${err.message}`);
        process.exit(2);
      }
      console.error(`[RUNTIME ERROR] ${err instanceof Error ? err.message : String(err)}`);
      process.exit(1);
    }
  }

  // Batch mode
  const batchPath = path.resolve(args.batchDir!);
  if (!fs.existsSync(batchPath) || !fs.statSync(batchPath).isDirectory()) {
    console.error(`[VALIDATION ERROR] Batch directory not found: ${args.batchDir}`);
    process.exit(2);
  }

  const jsonFiles = fs
    .readdirSync(batchPath)
    .filter((f) => f.toLowerCase().endsWith('.json'))
    .sort()
    .map((f) => path.join(batchPath, f));

  if (jsonFiles.length === 0) {
    console.error(`[VALIDATION ERROR] No .json episode configs found in ${args.batchDir}`);
    process.exit(2);
  }

  let succeeded = 0;
  let failed = 0;
  let hadValidationError = false;
  let hadRuntimeError = false;

  for (const file of jsonFiles) {
    try {
      await runSingleFile(file, args);
      succeeded += 1;
    } catch (err) {
      failed += 1;
      if (err instanceof CliUsageError) {
        hadValidationError = true;
        console.error(`[BATCH FAIL - VALIDATION] ${path.basename(file)}: ${err.message}`);
      } else {
        hadRuntimeError = true;
        console.error(
          `[BATCH FAIL - RUNTIME] ${path.basename(file)}: ${err instanceof Error ? err.message : String(err)}`,
        );
      }
      if (args.failFast) {
        break;
      }
    }
  }

  console.log(`[BATCH SUMMARY] ${succeeded} succeeded, ${failed} failed (total ${jsonFiles.length})`);
  if (failed === 0) {
    process.exit(0);
  }
  process.exit(hadRuntimeError ? 1 : hadValidationError ? 2 : 1);
}

void main();
