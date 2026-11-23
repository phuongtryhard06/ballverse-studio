import { LiveWebAudioPlayer } from '../engine/AudioEngine';
import { ensureBrowserFontsLoaded } from '../engine/fonts';
import {
  ALL_STORY_BLUEPRINTS,
  compileLongFormPromptWithSummary,
  compileStoryPair,
  extractChapterOutline,
  sanitizeBeatCaption,
  type CompiledStoryPairResult,
  type CrawledStoryBlueprint,
} from '../engine/PromptDirector';
import { SCENERY_THEME_CATALOG, SCENERY_VARIANTS } from '../engine/SceneryEngine';
import { createSimulationEngine, getBuiltinPresets, type BuiltinPresetEntry } from '../engine/templates';
import { renderThumbnailToCanvas, THUMBNAIL_HEIGHT, THUMBNAIL_WIDTH } from '../engine/ThumbnailGen';
import {
  FIXED_DT,
  FORMAT_DIMENSIONS,
  type Canvas2DLike,
  type EpisodeConfig,
  type PropId,
  type SceneryTheme,
  type SceneryVariant,
  type SimulationEngine,
  type TemplateId,
  type VideoFormat,
} from '../engine/types';
import { formatTimestamp, validateEpisodeConfig } from '../engine/validation';
import {
  ALL_PROP_IDS,
  ALL_WEAPON_IDS,
  applyBeatPatch,
  extractUiBeatsFromConfig,
  type UiBeatPatch,
} from '../ui/beatInspector';

function deepClone<T>(obj: T): T {
  return JSON.parse(JSON.stringify(obj)) as T;
}

export interface StandalonePreviewController {
  getConfig: () => EpisodeConfig;
  setConfig: (next: EpisodeConfig) => void;
  getEngine: () => SimulationEngine | null;
  compilePrompt: (prompt: string, format?: VideoFormat, durationSec?: number) => EpisodeConfig;
  compilePair: (prompt: string, durationSec?: number) => CompiledStoryPairResult;
  stepFrame: (delta?: number) => number;
  seekFrame: (frame: number) => number;
  blueprints: ReadonlyArray<CrawledStoryBlueprint>;
}

declare global {
  interface Window {
    __BALLVERSE_STANDALONE__?: StandalonePreviewController;
  }
}

function mountStandalonePreview(): void {
  const root = document.getElementById('standalone-app') ?? document.body;
  const presets: BuiltinPresetEntry[] = getBuiltinPresets();
  const blueprints: CrawledStoryBlueprint[] = ALL_STORY_BLUEPRINTS.map((bp) => ({
    ...bp,
    beats: bp.beats.map((b) => ({
      ...b,
      visualActionEn: sanitizeBeatCaption(b.visualActionEn),
      visualActionVi: sanitizeBeatCaption(b.visualActionVi),
    })),
  }));

  let activeConfig: EpisodeConfig = deepClone(presets[0]!.config);
  let pairedStory: CompiledStoryPairResult | null = null;
  let engine: SimulationEngine | null = null;
  let currentFrame = 0;
  let isPlaying = false;
  let showSafeZones = false;
  let liveAudioEnabled = false;
  let selectedBeatIdx = 0;
  let bpFormatFilter: 'all' | VideoFormat = 'all';
  let bpQuery = '';
  const audioPlayer = new LiveWebAudioPlayer();

  root.innerHTML = `
    <div class="sp-shell">
      <header class="sp-header">
        <div class="sp-brand">
          <span class="sp-dot"></span>
          <strong>BallVerse Studio — Standalone Real-Engine Preview</strong>
          <span class="sp-tag">SHARED CANVAS2D + MATTER.JS + STORYBEATSPEC</span>
        </div>
        <div class="sp-header-actions">
          <button type="button" id="sp-quick-format-btn" class="sp-btn sp-btn-accent">9:16 ↔ 16:9</button>
          <button type="button" id="sp-thumb-btn" class="sp-btn">Generate 1280×720 Thumbnail</button>
        </div>
      </header>

      <main class="sp-main">
        <aside class="sp-sidebar">
          <section class="sp-card">
            <h3>🎬 Prompt Director & Paired Story Compiler</h3>
            <label class="sp-label" for="sp-prompt-input">Story Prompt (Tiếng Việt / English)</label>
            <textarea id="sp-prompt-input" rows="3">Vex khoan chôn Pip sâu xuống lõi Trái Đất qua tầng hóa thạch, hang kim cương xanh, núi lửa dung nham và trượt cây đậu thần về nhà</textarea>
            <div class="sp-row">
              <div>
                <label class="sp-label" for="sp-duration-input">Duration (15–900s)</label>
                <input id="sp-duration-input" type="number" min="15" max="900" value="198" />
              </div>
              <div>
                <label class="sp-label" for="sp-fps-select">FPS</label>
                <select id="sp-fps-select">
                  <option value="60">60 fps</option>
                  <option value="30">30 fps</option>
                </select>
              </div>
              <div>
                <label class="sp-label" for="sp-format-select">Format</label>
                <select id="sp-format-select">
                  <option value="9:16">9:16 Shorts</option>
                  <option value="16:9">16:9 Long</option>
                </select>
              </div>
            </div>
            <div class="sp-btn-row">
              <button type="button" id="sp-compile-btn" class="sp-btn sp-btn-primary">⚡ Compile Single</button>
              <button type="button" id="sp-compile-pair-btn" class="sp-btn sp-btn-pair">🔗 Compile Long + Shorts Pair</button>
            </div>
            <div id="sp-pair-bar" class="sp-pair-bar" style="display:none;">
              <div id="sp-pair-label" class="sp-pair-label"></div>
              <div class="sp-btn-row">
                <button type="button" id="sp-pair-long-btn" class="sp-btn">📺 Long 16:9</button>
                <button type="button" id="sp-pair-short-btn" class="sp-btn">📱 Shorts 9:16</button>
              </div>
            </div>
          </section>

          <section class="sp-card">
            <h3>📚 Crawled Blueprint Browser (${blueprints.length})</h3>
            <div class="sp-btn-row">
              <button type="button" data-bp-filter="all" class="sp-btn sp-filter-btn active">All (${blueprints.length})</button>
              <button type="button" data-bp-filter="16:9" class="sp-btn sp-filter-btn">Long 16:9</button>
              <button type="button" data-bp-filter="9:16" class="sp-btn sp-filter-btn">Shorts 9:16</button>
            </div>
            <input id="sp-bp-search" type="text" placeholder="Filter blueprints by title, archetype, scenery..." />
            <div id="sp-bp-list" class="sp-list"></div>
          </section>

          <section class="sp-card">
            <h3>🎞️ Storyboard Beat Inspector (2-Way Sync)</h3>
            <div id="sp-beat-list" class="sp-list"></div>
            <div id="sp-beat-editor" class="sp-beat-editor">
              <label class="sp-label" for="sp-beat-title">Beat Title</label>
              <input id="sp-beat-title" type="text" />
              <label class="sp-label" for="sp-beat-sub">Subtitle / Narration</label>
              <input id="sp-beat-sub" type="text" />
              <div class="sp-row">
                <div>
                  <label class="sp-label" for="sp-beat-scenery">Scenery Theme</label>
                  <select id="sp-beat-scenery"></select>
                </div>
                <div>
                  <label class="sp-label" for="sp-beat-variant">Interior Variant</label>
                  <select id="sp-beat-variant"></select>
                </div>
              </div>
              <div class="sp-row">
                <div>
                  <label class="sp-label" for="sp-beat-prop">Primary Prop</label>
                  <select id="sp-beat-prop"></select>
                </div>
                <div>
                  <label class="sp-label" for="sp-beat-dur">Beat Duration (s)</label>
                  <input id="sp-beat-dur" type="number" min="0.5" max="300" step="0.5" />
                </div>
              </div>
            </div>
          </section>
        </aside>

        <section class="sp-stage-col">
          <div class="sp-canvas-wrap">
            <canvas id="sp-canvas" width="1080" height="1920"></canvas>
          </div>
          <div class="sp-transport">
            <input id="sp-scrubber" type="range" min="0" max="1439" value="0" />
            <div class="sp-transport-row">
              <div class="sp-btn-row">
                <button type="button" id="sp-play-btn" class="sp-btn sp-btn-primary">Play</button>
                <button type="button" id="sp-restart-btn" class="sp-btn">Restart</button>
                <button type="button" id="sp-prev-btn" class="sp-btn">Step -1</button>
                <button type="button" id="sp-next-btn" class="sp-btn">Step +1</button>
              </div>
              <span id="sp-readout" class="sp-readout">Frame 0</span>
              <div class="sp-btn-row">
                <label class="sp-check"><input id="sp-safezone-chk" type="checkbox" /> Safe Zones</label>
                <label class="sp-check"><input id="sp-audio-chk" type="checkbox" /> Live Audio</label>
              </div>
            </div>
          </div>
          <div id="sp-thumb-wrap" class="sp-thumb-wrap" style="display:none;">
            <canvas id="sp-thumb-canvas" width="${THUMBNAIL_WIDTH}" height="${THUMBNAIL_HEIGHT}"></canvas>
          </div>
        </section>

        <aside class="sp-sidebar">
          <section class="sp-card">
            <h3>⚙️ Template Preset & Chapter Jumper</h3>
            <label class="sp-label" for="sp-preset-select">Builtin Preset (T1–T10)</label>
            <select id="sp-preset-select"></select>
            <div id="sp-chapters" class="sp-list"></div>
          </section>
          <section class="sp-card">
            <h3>📄 Live EpisodeConfig JSON (v1.0)</h3>
            <div id="sp-status" class="sp-status">Valid EpisodeConfig v1.0</div>
            <textarea id="sp-json" rows="16" spellcheck="false"></textarea>
          </section>
        </aside>
      </main>
    </div>
  `;

  const canvas = document.getElementById('sp-canvas') as HTMLCanvasElement;
  const scrubber = document.getElementById('sp-scrubber') as HTMLInputElement;
  const readout = document.getElementById('sp-readout') as HTMLSpanElement;
  const playBtn = document.getElementById('sp-play-btn') as HTMLButtonElement;
  const presetSelect = document.getElementById('sp-preset-select') as HTMLSelectElement;
  const formatSelect = document.getElementById('sp-format-select') as HTMLSelectElement;
  const fpsSelect = document.getElementById('sp-fps-select') as HTMLSelectElement;
  const durationInput = document.getElementById('sp-duration-input') as HTMLInputElement;
  const promptInput = document.getElementById('sp-prompt-input') as HTMLTextAreaElement;
  const jsonEditor = document.getElementById('sp-json') as HTMLTextAreaElement;
  const statusBox = document.getElementById('sp-status') as HTMLDivElement;
  const bpList = document.getElementById('sp-bp-list') as HTMLDivElement;
  const beatList = document.getElementById('sp-beat-list') as HTMLDivElement;
  const chapterList = document.getElementById('sp-chapters') as HTMLDivElement;
  const pairBar = document.getElementById('sp-pair-bar') as HTMLDivElement;
  const pairLabel = document.getElementById('sp-pair-label') as HTMLDivElement;

  const beatTitleInput = document.getElementById('sp-beat-title') as HTMLInputElement;
  const beatSubInput = document.getElementById('sp-beat-sub') as HTMLInputElement;
  const beatScenerySelect = document.getElementById('sp-beat-scenery') as HTMLSelectElement;
  const beatVariantSelect = document.getElementById('sp-beat-variant') as HTMLSelectElement;
  const beatPropSelect = document.getElementById('sp-beat-prop') as HTMLSelectElement;
  const beatDurInput = document.getElementById('sp-beat-dur') as HTMLInputElement;

  // Populate presets & dropdowns
  presetSelect.innerHTML = presets
    .map((p) => `<option value="${p.id}">${p.name} (${p.format})</option>`)
    .join('');

  beatScenerySelect.innerHTML =
    `<option value="">(Default)</option>` +
    SCENERY_THEME_CATALOG.map((s) => `<option value="${s.id}">${s.labelEn}</option>`).join('');

  beatVariantSelect.innerHTML =
    `<option value="">(None)</option>` +
    SCENERY_VARIANTS.map((v) => `<option value="${v}">${v}</option>`).join('');

  function getTotalFrames(cfg: EpisodeConfig): number {
    return Math.max(1, Math.round(cfg.durationSec * (cfg.fps || 60)));
  }

  function renderFrame(): void {
    if (!engine) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const dims = FORMAT_DIMENSIONS[activeConfig.format];
    if (canvas.width !== dims.width || canvas.height !== dims.height) {
      canvas.width = dims.width;
      canvas.height = dims.height;
    }
    engine.render(ctx as unknown as Canvas2DLike, dims.width, dims.height, {
      showSafeZones,
    });
    const maxF = Math.max(0, getTotalFrames(activeConfig) - 1);
    scrubber.max = String(maxF);
    scrubber.value = String(currentFrame);
    const sec = (currentFrame / (activeConfig.fps || 60)).toFixed(2);
    readout.textContent = `Frame ${currentFrame} / ${maxF} (${sec}s · ${activeConfig.templateId} · ${activeConfig.format})`;
  }

  function rebuildAndSeek(targetFrame: number, cfgOverride?: EpisodeConfig): number {
    const cfg = cfgOverride ?? activeConfig;
    const fps = cfg.fps || 60;
    const dt = 1 / fps || FIXED_DT;
    const maxFrame = Math.max(0, getTotalFrames(cfg) - 1);
    const clamped = Math.max(0, Math.min(maxFrame, Math.round(targetFrame)));

    const canFastForward =
      !cfgOverride &&
      Boolean(engine) &&
      engine!.templateId === cfg.templateId &&
      clamped >= currentFrame &&
      currentFrame > 0;

    if (canFastForward && engine) {
      const delta = clamped - currentFrame;
      for (let i = 0; i < delta; i += 1) {
        engine.step(dt);
        engine.drainAudioEvents();
      }
    } else {
      engine = createSimulationEngine(cfg.templateId);
      engine.init(cfg.seed, cfg);
      for (let i = 0; i < clamped; i += 1) {
        engine.step(dt);
        engine.drainAudioEvents();
      }
    }
    currentFrame = clamped;
    renderFrame();
    return currentFrame;
  }

  function refreshBeatInspector(): void {
    const beats = extractUiBeatsFromConfig(activeConfig);
    if (selectedBeatIdx >= beats.length) {
      selectedBeatIdx = Math.max(0, beats.length - 1);
    }
    beatList.innerHTML = beats
      .map(
        (b) => `
        <button type="button" class="sp-list-item ${b.index === selectedBeatIdx ? 'active' : ''}" data-beat-idx="${b.index}">
          <span class="sp-ts">${formatTimestamp(Math.round(b.startSec))}</span>
          <strong>${b.label}: ${b.title}</strong>
          <span class="sp-meta">${b.scenery || 'default'} ${b.sceneryVariant ? `· ${b.sceneryVariant}` : ''}</span>
        </button>`,
      )
      .join('');

    beatList.querySelectorAll<HTMLButtonElement>('[data-beat-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        selectedBeatIdx = Number(btn.dataset.beatIdx ?? 0);
        const picked = beats[selectedBeatIdx];
        if (picked) {
          rebuildAndSeek(Math.round(picked.startSec * (activeConfig.fps || 60)));
        }
        refreshBeatInspector();
      });
    });

    const activeBeat = beats[selectedBeatIdx];
    const propPool = activeConfig.templateId === 'T2_ShortsMultiplier' ? ALL_WEAPON_IDS : ALL_PROP_IDS;
    beatPropSelect.innerHTML =
      `<option value="">(None)</option>` +
      propPool.map((p) => `<option value="${p}">${p}</option>`).join('');

    if (activeBeat) {
      beatTitleInput.value = activeBeat.title;
      beatSubInput.value = activeBeat.subtitleOrNarration;
      beatSubInput.disabled = !activeBeat.canEditSubtitle;
      beatScenerySelect.value = activeBeat.scenery;
      beatScenerySelect.disabled = !activeBeat.canEditScenery;
      beatVariantSelect.value = activeBeat.sceneryVariant;
      beatVariantSelect.disabled = !activeBeat.canEditScenery;
      beatPropSelect.value = activeBeat.propId;
      beatPropSelect.disabled = !activeBeat.canEditProp;
      beatDurInput.value = String(activeBeat.durationSec);
      beatDurInput.disabled = !activeBeat.canEditTiming;
    }
  }

  function refreshChapters(): void {
    const chapters = extractChapterOutline(activeConfig);
    chapterList.innerHTML = chapters
      .map(
        (c) => `
        <button type="button" class="sp-list-item" data-ch-sec="${c.timeSec}">
          <span class="sp-ts">${c.timestamp}</span>
          <strong>${c.title}</strong>
          <span class="sp-meta">${c.scenery ?? ''}</span>
        </button>`,
      )
      .join('');
    chapterList.querySelectorAll<HTMLButtonElement>('[data-ch-sec]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const sec = Number(btn.dataset.chSec ?? 0);
        rebuildAndSeek(Math.round(sec * (activeConfig.fps || 60)));
      });
    });
  }

  function refreshBlueprints(): void {
    const q = bpQuery.trim().toLowerCase();
    const matched = blueprints.filter((bp) => {
      if (bpFormatFilter !== 'all' && bp.format !== bpFormatFilter) return false;
      if (!q) return true;
      const hay = `${bp.id} ${bp.titleVi} ${bp.titleEn} ${bp.loglineVi} ${bp.loglineEn} ${bp.archetype} ${bp.recommendedTemplate}`.toLowerCase();
      return hay.includes(q);
    });

    bpList.innerHTML = matched
      .map(
        (bp) => `
        <button type="button" class="sp-list-item" data-bp-id="${bp.id}">
          <span class="sp-ts">${bp.format}</span>
          <strong>${bp.titleVi || bp.titleEn}</strong>
          <span class="sp-meta">${bp.recommendedTemplate.split('_')[0]} · ${formatTimestamp(bp.naturalDurationSec)} · ${bp.beats.length} beats</span>
        </button>`,
      )
      .join('');

    bpList.querySelectorAll<HTMLButtonElement>('[data-bp-id]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const bp = blueprints.find((item) => item.id === btn.dataset.bpId);
        if (!bp) return;
        promptInput.value = bp.loglineVi || bp.titleVi || bp.titleEn;
        formatSelect.value = bp.format;
        durationInput.value = String(bp.naturalDurationSec);
        const compiled = compileLongFormPromptWithSummary({
          prompt: promptInput.value,
          durationSec: bp.naturalDurationSec,
          format: bp.format,
          fps: Number(fpsSelect.value) === 30 ? 30 : 60,
          templateId: bp.recommendedTemplate,
          blueprintId: bp.id,
        });
        pairedStory = null;
        pairBar.style.display = 'none';
        applyConfig(compiled.config, 0);
      });
    });
  }

  function applyConfig(next: EpisodeConfig, seekToFrame?: number): void {
    activeConfig = deepClone(next);
    formatSelect.value = activeConfig.format;
    fpsSelect.value = String(activeConfig.fps);
    durationInput.value = String(activeConfig.durationSec);
    jsonEditor.value = JSON.stringify(activeConfig, null, 2);
    statusBox.textContent = `Valid: ${activeConfig.templateId} (${activeConfig.format}, ${activeConfig.durationSec}s @ ${activeConfig.fps}fps)`;
    statusBox.className = 'sp-status ok';
    const target = seekToFrame !== undefined ? seekToFrame : Math.min(currentFrame, getTotalFrames(activeConfig) - 1);
    rebuildAndSeek(target, activeConfig);
    refreshBeatInspector();
    refreshChapters();
  }

  function handlePatchActiveBeat(patch: UiBeatPatch): void {
    const patched = applyBeatPatch(activeConfig, selectedBeatIdx, patch);
    applyConfig(patched, currentFrame);
  }

  beatTitleInput.addEventListener('input', () => handlePatchActiveBeat({ title: beatTitleInput.value }));
  beatSubInput.addEventListener('input', () => handlePatchActiveBeat({ subtitleOrNarration: beatSubInput.value }));
  beatScenerySelect.addEventListener('change', () =>
    handlePatchActiveBeat({ scenery: beatScenerySelect.value as SceneryTheme | '' }),
  );
  beatVariantSelect.addEventListener('change', () =>
    handlePatchActiveBeat({ sceneryVariant: beatVariantSelect.value as SceneryVariant | '' }),
  );
  beatPropSelect.addEventListener('change', () =>
    handlePatchActiveBeat({ propId: beatPropSelect.value as PropId | '' }),
  );
  beatDurInput.addEventListener('change', () => {
    const v = Number(beatDurInput.value);
    if (Number.isFinite(v) && v >= 0.5 && v <= 300) {
      handlePatchActiveBeat({ durationSec: v });
    }
  });

  document.getElementById('sp-compile-btn')?.addEventListener('click', () => {
    const res = compileLongFormPromptWithSummary({
      prompt: promptInput.value.trim() || 'Pip vs Vex adventure',
      durationSec: Math.max(15, Math.min(900, Number(durationInput.value) || 180)),
      format: (formatSelect.value as VideoFormat) || '16:9',
      fps: Number(fpsSelect.value) === 30 ? 30 : 60,
    });
    pairedStory = null;
    pairBar.style.display = 'none';
    applyConfig(res.config, 0);
  });

  document.getElementById('sp-compile-pair-btn')?.addEventListener('click', () => {
    pairedStory = compileStoryPair({
      prompt: promptInput.value.trim() || 'Pip vs Vex vault adventure',
      durationSec: Math.max(60, Math.min(900, Number(durationInput.value) || 180)),
      fps: Number(fpsSelect.value) === 30 ? 30 : 60,
    });
    pairBar.style.display = 'block';
    pairLabel.textContent = `Paired ${pairedStory.sharedStoryId} (${pairedStory.beatMap.length} synced beats)`;
    applyConfig(pairedStory.longForm.config, 0);
  });

  document.getElementById('sp-pair-long-btn')?.addEventListener('click', () => {
    if (pairedStory) applyConfig(pairedStory.longForm.config, 0);
  });
  document.getElementById('sp-pair-short-btn')?.addEventListener('click', () => {
    if (pairedStory) applyConfig(pairedStory.shorts.config, 0);
  });

  document.getElementById('sp-quick-format-btn')?.addEventListener('click', () => {
    if (pairedStory) {
      const next =
        activeConfig.id === pairedStory.longForm.config.id ? pairedStory.shorts.config : pairedStory.longForm.config;
      applyConfig(next, 0);
      return;
    }
    const nextFmt: VideoFormat = activeConfig.format === '16:9' ? '9:16' : '16:9';
    applyConfig({ ...activeConfig, format: nextFmt }, currentFrame);
  });

  document.getElementById('sp-thumb-btn')?.addEventListener('click', () => {
    const wrap = document.getElementById('sp-thumb-wrap') as HTMLDivElement;
    const tCanvas = document.getElementById('sp-thumb-canvas') as HTMLCanvasElement;
    const tCtx = tCanvas.getContext('2d');
    if (tCtx) {
      renderThumbnailToCanvas(tCtx as unknown as Canvas2DLike, activeConfig);
      wrap.style.display = wrap.style.display === 'none' ? 'block' : 'none';
    }
  });

  presetSelect.addEventListener('change', () => {
    const found = presets.find((p) => p.id === presetSelect.value);
    if (found) {
      pairedStory = null;
      pairBar.style.display = 'none';
      applyConfig(found.config, 0);
    }
  });

  formatSelect.addEventListener('change', () => {
    applyConfig({ ...activeConfig, format: formatSelect.value as VideoFormat }, currentFrame);
  });

  fpsSelect.addEventListener('change', () => {
    const nextFps: 30 | 60 = Number(fpsSelect.value) === 30 ? 30 : 60;
    applyConfig({ ...activeConfig, fps: nextFps }, 0);
  });

  jsonEditor.addEventListener('input', () => {
    try {
      const parsed = JSON.parse(jsonEditor.value) as unknown;
      const check = validateEpisodeConfig(parsed);
      if (check.valid) {
        applyConfig(parsed as EpisodeConfig, currentFrame);
      } else {
        statusBox.textContent = `Invalid (${check.errors.length} error(s)) — Canvas preserved`;
        statusBox.className = 'sp-status err';
      }
    } catch (err) {
      statusBox.textContent = `Malformed JSON: ${err instanceof Error ? err.message : 'Syntax error'}`;
      statusBox.className = 'sp-status err';
    }
  });

  document.querySelectorAll<HTMLButtonElement>('.sp-filter-btn').forEach((btn) => {
    btn.addEventListener('click', () => {
      document.querySelectorAll('.sp-filter-btn').forEach((b) => b.classList.remove('active'));
      btn.classList.add('active');
      bpFormatFilter = (btn.dataset.bpFilter as 'all' | VideoFormat) || 'all';
      refreshBlueprints();
    });
  });

  (document.getElementById('sp-bp-search') as HTMLInputElement).addEventListener('input', (e) => {
    bpQuery = (e.target as HTMLInputElement).value;
    refreshBlueprints();
  });

  playBtn.addEventListener('click', () => {
    isPlaying = !isPlaying;
    playBtn.textContent = isPlaying ? 'Pause' : 'Play';
  });

  document.getElementById('sp-restart-btn')?.addEventListener('click', () => {
    isPlaying = false;
    playBtn.textContent = 'Play';
    rebuildAndSeek(0);
  });

  document.getElementById('sp-prev-btn')?.addEventListener('click', () => {
    isPlaying = false;
    playBtn.textContent = 'Play';
    rebuildAndSeek(Math.max(0, currentFrame - 1));
  });

  document.getElementById('sp-next-btn')?.addEventListener('click', () => {
    isPlaying = false;
    playBtn.textContent = 'Play';
    if (!engine) return;
    const maxF = Math.max(0, getTotalFrames(activeConfig) - 1);
    if (currentFrame < maxF) {
      const dt = 1 / (activeConfig.fps || 60) || FIXED_DT;
      engine.step(dt);
      const evs = engine.drainAudioEvents();
      audioPlayer.playEvents(evs, activeConfig.audio);
      currentFrame += 1;
      renderFrame();
    }
  });

  scrubber.addEventListener('input', () => {
    isPlaying = false;
    playBtn.textContent = 'Play';
    rebuildAndSeek(Number(scrubber.value));
  });

  (document.getElementById('sp-safezone-chk') as HTMLInputElement).addEventListener('change', (e) => {
    showSafeZones = (e.target as HTMLInputElement).checked;
    renderFrame();
  });

  (document.getElementById('sp-audio-chk') as HTMLInputElement).addEventListener('change', (e) => {
    liveAudioEnabled = (e.target as HTMLInputElement).checked;
    audioPlayer.setEnabled(liveAudioEnabled);
  });

  let lastTs = performance.now();
  let acc = 0;
  function loop(now: number): void {
    const elapsed = Math.min(0.1, (now - lastTs) / 1000);
    lastTs = now;
    if (isPlaying && engine) {
      acc += elapsed;
      const fps = activeConfig.fps || 60;
      const dt = 1 / fps || FIXED_DT;
      const maxF = Math.max(0, getTotalFrames(activeConfig) - 1);
      let stepped = false;
      while (acc >= dt) {
        acc -= dt;
        if (currentFrame >= maxF) {
          rebuildAndSeek(0);
          stepped = true;
          break;
        }
        engine.step(dt);
        const evs = engine.drainAudioEvents();
        if (evs.length > 0) {
          audioPlayer.playEvents(evs, activeConfig.audio);
        }
        currentFrame += 1;
        stepped = true;
      }
      if (stepped) renderFrame();
    }
    requestAnimationFrame(loop);
  }

  refreshBlueprints();
  applyConfig(activeConfig, 0);
  void ensureBrowserFontsLoaded().then(() => renderFrame());
  requestAnimationFrame(loop);

  window.__BALLVERSE_STANDALONE__ = {
    getConfig: () => deepClone(activeConfig),
    setConfig: (next: EpisodeConfig) => applyConfig(next, 0),
    getEngine: () => engine,
    compilePrompt: (prompt: string, format: VideoFormat = '16:9', durationSec = 180) => {
      const res = compileLongFormPromptWithSummary({ prompt, format, durationSec, fps: activeConfig.fps });
      applyConfig(res.config, 0);
      return res.config;
    },
    compilePair: (prompt: string, durationSec = 180) => {
      const pair = compileStoryPair({ prompt, durationSec, fps: activeConfig.fps });
      pairedStory = pair;
      pairBar.style.display = 'block';
      applyConfig(pair.longForm.config, 0);
      return pair;
    },
    stepFrame: (delta = 1) => rebuildAndSeek(currentFrame + delta),
    seekFrame: (frame: number) => rebuildAndSeek(frame),
    blueprints,
  };
}

if (typeof window !== 'undefined' && typeof document !== 'undefined') {
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', mountStandalonePreview);
  } else {
    mountStandalonePreview();
  }
}
