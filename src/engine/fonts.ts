export interface BundledFontSpec {
  readonly id: 'display' | 'hud';
  readonly family: string;
  readonly fileName: string;
  readonly publicUrl: string;
  readonly weightRange: string;
  readonly style: 'normal';
  readonly license: 'SIL OFL 1.1';
}

export interface GlobalFontsLike {
  has(name: string): boolean;
  registerFromPath(
    path: string,
    nameAlias?: string,
    descriptors?: { weight?: string | number; style?: 'normal' | 'italic' | 'oblique' },
  ): unknown;
}

export interface FontRegistrationResult {
  registered: string[];
  missing: string[];
  alreadyLoaded: boolean;
}

export const DISPLAY_FONT_NAME = 'BallVerse Display' as const;
export const HUD_FONT_NAME = 'BallVerse HUD' as const;
export const DISPLAY_FONT_FAMILY = `"${DISPLAY_FONT_NAME}", "DejaVu Sans", sans-serif` as const;
export const HUD_FONT_FAMILY = `"${HUD_FONT_NAME}", "DejaVu Sans", sans-serif` as const;

export const BUNDLED_FONTS: readonly BundledFontSpec[] = [
  {
    id: 'display',
    family: DISPLAY_FONT_NAME,
    fileName: 'LilitaOne-Regular.ttf',
    publicUrl: '/fonts/LilitaOne-Regular.ttf',
    weightRange: '100 900',
    style: 'normal',
    license: 'SIL OFL 1.1',
  },
  {
    id: 'hud',
    family: HUD_FONT_NAME,
    fileName: 'Montserrat-ExtraBold.ttf',
    publicUrl: '/fonts/Montserrat-ExtraBold.ttf',
    weightRange: '100 900',
    style: 'normal',
    license: 'SIL OFL 1.1',
  },
] as const;

export function buildCanvasFont(
  role: 'display' | 'hud',
  sizePx: number,
  weight: number | 'normal' | 'bold' = 700,
): string {
  const safeSize = Number.isFinite(sizePx) ? Math.max(1, Math.round(sizePx)) : 16;
  const family = role === 'display' ? DISPLAY_FONT_FAMILY : HUD_FONT_FAMILY;
  return `${weight} ${safeSize}px ${family}`;
}

export function generateFontFaceCss(baseUrl = ''): string {
  const normalizedBase = baseUrl.endsWith('/') ? baseUrl.slice(0, -1) : baseUrl;
  return BUNDLED_FONTS.map(
    (spec) =>
      `@font-face {\n` +
      `  font-family: '${spec.family}';\n` +
      `  src: url('${normalizedBase}${spec.publicUrl}') format('truetype');\n` +
      `  font-weight: ${spec.weightRange};\n` +
      `  font-style: ${spec.style};\n` +
      `  font-display: block;\n` +
      `}`,
  ).join('\n\n');
}

export async function ensureBrowserFontsLoaded(baseUrl = ''): Promise<boolean> {
  if (typeof document === 'undefined') {
    return false;
  }

  const styleId = 'ballverse-bundled-fonts';
  if (!document.getElementById(styleId) && document.head) {
    const styleEl = document.createElement('style');
    styleEl.id = styleId;
    styleEl.textContent = generateFontFaceCss(baseUrl);
    document.head.appendChild(styleEl);
  }

  if (typeof document.fonts !== 'undefined') {
    const loads = BUNDLED_FONTS.map((spec) =>
      document.fonts.load(`700 32px "${spec.family}"`).catch(() => []),
    );
    await Promise.all(loads);
    await document.fonts.ready;
    return true;
  }

  return true;
}

export function registerFontsWithGlobalFonts(
  globalFonts: GlobalFontsLike,
  resolveFontPath: (fileName: string) => string,
  fileExists: (fullPath: string) => boolean,
): FontRegistrationResult {
  const allAlreadyPresent = BUNDLED_FONTS.every((spec) => globalFonts.has(spec.family));
  if (allAlreadyPresent) {
    return {
      registered: [],
      missing: [],
      alreadyLoaded: true,
    };
  }

  const registered: string[] = [];
  const missing: string[] = [];

  for (const spec of BUNDLED_FONTS) {
    if (globalFonts.has(spec.family)) {
      continue;
    }

    const fullPath = resolveFontPath(spec.fileName);
    if (!fileExists(fullPath)) {
      missing.push(spec.fileName);
      continue;
    }

    const key = globalFonts.registerFromPath(fullPath, spec.family, {
      weight: spec.weightRange,
      style: spec.style,
    });
    if (key) {
      registered.push(spec.family);
    } else {
      missing.push(spec.fileName);
    }
  }

  return {
    registered,
    missing,
    alreadyLoaded: false,
  };
}

interface NapiCanvasFontsModule {
  GlobalFonts?: GlobalFontsLike;
  default?: {
    GlobalFonts?: GlobalFontsLike;
  };
}

function isNodeRuntime(): boolean {
  return (
    typeof process !== 'undefined' &&
    typeof process.versions?.node === 'string' &&
    typeof window === 'undefined'
  );
}

async function loadRuntimeModule<T>(specifier: string): Promise<T> {
  return (await import(/* @vite-ignore */ specifier)) as T;
}

export async function registerNodeFonts(options?: {
  fontsDir?: string;
}): Promise<FontRegistrationResult> {
  if (!isNodeRuntime()) {
    return {
      registered: [],
      missing: [],
      alreadyLoaded: false,
    };
  }

  const [fsMod, pathMod, urlMod, canvasMod] = await Promise.all([
    loadRuntimeModule<typeof import('node:fs')>('node:' + 'fs'),
    loadRuntimeModule<typeof import('node:path')>('node:' + 'path'),
    loadRuntimeModule<typeof import('node:url')>('node:' + 'url'),
    loadRuntimeModule<NapiCanvasFontsModule>('@napi-rs/' + 'canvas'),
  ]);

  const GlobalFonts = canvasMod.GlobalFonts ?? canvasMod.default?.GlobalFonts;
  if (!GlobalFonts) {
    throw new Error('Failed to resolve GlobalFonts from @napi-rs/canvas');
  }

  const candidateDirs = options?.fontsDir
    ? [pathMod.resolve(options.fontsDir)]
    : [
        pathMod.resolve(pathMod.dirname(urlMod.fileURLToPath(import.meta.url)), '../../public/fonts'),
        pathMod.resolve(process.cwd(), 'public/fonts'),
      ];

  const fontsDir = candidateDirs.find((dir) => fsMod.existsSync(dir)) ?? candidateDirs[0]!;

  return registerFontsWithGlobalFonts(
    GlobalFonts,
    (fileName) => pathMod.join(fontsDir, fileName),
    (fullPath) => fsMod.existsSync(fullPath),
  );
}

export const registerEngineFonts = registerNodeFonts;
