import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { buildAiEpisodePrompt, parseAndValidateAiEpisodeJson } from '../engine/AIBridge';
import { LiveWebAudioPlayer } from '../engine/AudioEngine';
import { ensureBrowserFontsLoaded } from '../engine/fonts';
import { CHARACTER_PRESET_LIST, cloneCast } from '../engine/presets/characters';
import {
  ALL_STORY_BLUEPRINTS,
  compileLongFormPromptWithSummary,
  compileStoryPair,
  DURATION_RANGE_PRESETS,
  extractChapterOutline,
  sanitizeBeatCaption,
  type CompiledStoryPairResult,
  type CrawledStoryBlueprint,
  type DirectorCompileRequest,
  type DurationRange,
  type PromptDirectorChapterPreview,
  type PromptDirectorSummary,
} from '../engine/PromptDirector';
import type { StoryArchetype } from '../engine/data/seedpitBlueprints';
import { SCENERY_THEME_CATALOG, SCENERY_VARIANTS } from '../engine/SceneryEngine';
import { createSimulationEngine, getBuiltinPresets, type BuiltinPresetEntry } from '../engine/templates';
import { renderThumbnailToCanvas, THUMBNAIL_HEIGHT, THUMBNAIL_WIDTH } from '../engine/ThumbnailGen';
import {
  FIXED_DT,
  FORMAT_DIMENSIONS,
  type AccessoryType,
  type CameraShotType,
  type Canvas2DLike,
  type CharacterMaterialEffect,
  type EpisodeConfig,
  type HudStyle,
  type MusicalScale,
  type PropId,
  type SceneryTheme,
  type SceneryVariant,
  type SimulationEngine,
  type TemplateId,
  type VideoFormat,
} from '../engine/types';
import { formatTimestamp, validateEpisodeConfig, type ValidationErrorItem } from '../engine/validation';
import {
  ALL_CAMERA_SHOTS,
  ALL_HUD_STYLES,
  ALL_MATERIAL_EFFECTS,
  ALL_PROP_IDS,
  ALL_WEAPON_IDS,
  applyBeatPatch,
  extractUiBeatsFromConfig,
  type UiBeatPatch,
} from './beatInspector';

interface HealthStatus {
  ok: boolean;
  ffmpegAvailable?: boolean;
  ffprobeAvailable?: boolean;
  version?: string;
}

interface RenderedOutputItem {
  name: string;
  hasVideo: boolean;
  hasThumbnail: boolean;
  hasMetadata: boolean;
  hasChapters: boolean;
  videoUrl?: string;
  thumbnailUrl?: string;
  metadataUrl?: string;
  chaptersUrl?: string;
  sizeBytes: number;
  updatedAtMs: number;
  title?: string;
  durationSec?: number;
  format?: VideoFormat;
}

interface RenderJobSnapshot {
  jobId: string;
  episodeName: string;
  status: 'idle' | 'queued' | 'running' | 'completed' | 'failed' | 'cancelled';
  stage: string;
  currentFrame: number;
  totalFrames: number;
  percent: number;
  etaSec: number;
  outputs?: {
    videoUrl?: string;
    thumbnailUrl?: string;
    metadataUrl?: string;
    chaptersUrl?: string;
  };
  error?: string;
}

const ACCESSORIES: AccessoryType[] = [
  'none',
  'sprout',
  'mini_horns',
  'antenna',
  'crown',
  'halo',
  'cap',
  'bow',
];

const SCALES: MusicalScale[] = [
  'pentatonic_major',
  'pentatonic_minor',
  'major',
  'minor',
  'chromatic',
  'lydian',
];

const TEMPLATE_LABELS: Record<TemplateId, string> = {
  T1_ShortsPhysicsNote: 'T1 — Shorts Physics Note (Cage & Grow/Multiply)',
  T2_ShortsMultiplier: 'T2 — Shorts Multiplier (Escalating Weapons)',
  T3_ShortsDrama3Part: 'T3 — Shorts Drama 3-Part Series',
  T4_Long10LivesGauntlet: 'T4 — Long 10-Lives Survival Gauntlet',
  T5_Long12StagesHeist: 'T5 — Long 12-Stages Heist + Split-Screen',
  T6_LongSizeComparison: 'T6 — Long Size Comparison (To Infinity)',
  T7_Long100DoorsEscape: 'T7 — Long 100 Doors Trap Tower (Vượt Tháp Cửa Bẫy)',
  T8_LongEvolutionTournament: 'T8 — Long Evolution Tournament (Đấu Trường Sinh Tồn)',
  T9_LongStoryAdventureMovie: 'T9 — Long Story Adventure Movie (Phim Phiêu Lưu Đa Hồi)',
  T10_LongVsBossRush: 'T10 — Long Boss Rush & Upgrades (Đại Chiến Siêu Boss)',
};

const DIRECTOR_STARTER_IDEAS: ReadonlyArray<{
  label: string;
  prompt: string;
  durationRange: DurationRange;
  rangeId: string;
  templateId: TemplateId | 'auto';
}> = [
  {
    label: '🌍 2–4 phút: Khoan Xuyên Lõi Trái Đất & 8 Vùng Đất Bí Ẩn',
    prompt:
      'Vex khoan chôn Pip sâu 6.371 km xuống lõi Trái Đất qua địa tầng hóa thạch, hang kim cương xanh, bỏng ngô dung nham, biển ngầm đến Mặt Trăng và trượt cây đậu thần về nhà',
    durationRange: { minSec: 150, maxSec: 238 },
    rangeId: '2_4m',
    templateId: 'auto',
  },
  {
    label: '🚪 4–6 phút: Tháp 100 Cánh Cửa Bẫy Đa Sinh Quyển Của Vex',
    prompt:
      'Vượt 100 cửa bẫy qua 10 vùng đất từ rừng cưa xích, đỉnh băng tuyết lở, hang dung nham, phòng thí nghiệm COPY x2 của Brik, sa mạc Mecha Dino đến kho báu của Vex',
    durationRange: { minSec: 252, maxSec: 356 },
    rangeId: '4_6m',
    templateId: 'auto',
  },
  {
    label: '⚔️ 6–9 phút: Đại Chiến 40 Quái Vật & 6 Siêu Boss Roguelite',
    prompt:
      'Đại chiến 40 quái vật & 6 Siêu Boss Roguelite càng thua càng mạnh, nâng cấp từ Giáp Đồng, Giáp Vàng, Giáp Titan, Giáp Plasma đến Giáp Thần Nova quét sạch vũ trụ',
    durationRange: { minSec: 407, maxSec: 534 },
    rangeId: '6_9m',
    templateId: 'auto',
  },
];

const ARCHETYPE_LABELS: Readonly<Record<StoryArchetype, string>> = {
  S1_Drama3Part: 'S1 — Drama 3-Part',
  S2_EscalationChallenge: 'S2 — Escalation Challenge',
  S3_RulePhysicsLoop: 'S3 — Rule Physics Loop',
  S4_DisguiseSocialGag: 'S4 — Disguise Social Gag',
  L1_10LivesGauntlet: 'L1 — 10-Lives Gauntlet',
  L2_12StagesHeist: 'L2 — 12-Stages Heist',
  L3_SizeComparison: 'L3 — Size Comparison',
  L4_100DoorsBiomes: 'L4 — 100 Doors Biomes',
  L5_BossRushRoguelite: 'L5 — Boss Rush Roguelite',
  L6_EvolutionArcade: 'L6 — Evolution Arcade',
  L7_StoryOdysseyMovie: 'L7 — Story Odyssey Movie',
};

function sanitizeBlueprintForUi(bp: CrawledStoryBlueprint): CrawledStoryBlueprint {
  return {
    ...bp,
    beats: bp.beats.map((b) => ({
      ...b,
      visualActionEn: sanitizeBeatCaption(b.visualActionEn),
      visualActionVi: sanitizeBeatCaption(b.visualActionVi),
    })),
  };
}

function deepCloneConfig(cfg: EpisodeConfig): EpisodeConfig {
  return JSON.parse(JSON.stringify(cfg)) as EpisodeConfig;
}

export function App(): React.ReactElement {
  const initialPresets = useMemo(() => getBuiltinPresets(), []);
  const [presets, setPresets] = useState<BuiltinPresetEntry[]>(initialPresets);
  const [selectedPresetId, setSelectedPresetId] = useState<string>(initialPresets[0]!.id);

  // Active valid EpisodeConfig drives Canvas & Controls; jsonText holds raw editor content
  const [config, setConfig] = useState<EpisodeConfig>(() => deepCloneConfig(initialPresets[0]!.config));
  const [jsonText, setJsonText] = useState<string>(() => JSON.stringify(initialPresets[0]!.config, null, 2));
  const [jsonValid, setJsonValid] = useState<boolean>(true);
  const [validationErrors, setValidationErrors] = useState<ValidationErrorItem[]>([]);
  const [validationMessage, setValidationMessage] = useState<string>('Valid EpisodeConfig v1.0');

  // Viewport & Transport state
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [showSafeZones, setShowSafeZones] = useState<boolean>(false);
  const [liveAudioEnabled, setLiveAudioEnabled] = useState<boolean>(false);
  const [currentFrame, setCurrentFrame] = useState<number>(0);

  // Backend health & drop-in audio assets
  const [health, setHealth] = useState<HealthStatus>({ ok: false });
  const [audioAssets, setAudioAssets] = useState<{ sfx: string[]; bgm: string[] }>({ sfx: [], bgm: [] });

  // Thumbnail Preview
  const [thumbnailDataUrl, setThumbnailDataUrl] = useState<string>('');
  const [thumbBusy, setThumbBusy] = useState<boolean>(false);

  // Long-Form Prompt Director state (Zero API key Vietnamese & English compiler)
  const [directorPrompt, setDirectorPrompt] = useState<string>(DIRECTOR_STARTER_IDEAS[0]!.prompt);
  const [directorDurationRange, setDirectorDurationRange] = useState<DurationRange | null>(
    DIRECTOR_STARTER_IDEAS[0]!.durationRange,
  );
  const [directorRangeId, setDirectorRangeId] = useState<string | null>(DIRECTOR_STARTER_IDEAS[0]!.rangeId);
  const [directorDurationSec, setDirectorDurationSec] = useState<number>(204);
  const [directorFormat, setDirectorFormat] = useState<VideoFormat>('16:9');
  const [directorFps, setDirectorFps] = useState<30 | 60>(60);
  const [directorTemplateId, setDirectorTemplateId] = useState<TemplateId | 'auto'>('auto');
  const [directorScenery, setDirectorScenery] = useState<SceneryTheme | 'auto'>('auto');
  const [directorBusy, setDirectorBusy] = useState<boolean>(false);
  const [directorSummary, setDirectorSummary] = useState<PromptDirectorSummary | null>(null);
  const [directorError, setDirectorError] = useState<string>('');
  const [chaptersOpen, setChaptersOpen] = useState<boolean>(true);
  const [pairedStory, setPairedStory] = useState<CompiledStoryPairResult | null>(null);

  // Blueprint Browser state (95 crawled IP-clean story blueprints)
  const fallbackBlueprints = useMemo(() => ALL_STORY_BLUEPRINTS.map(sanitizeBlueprintForUi), []);
  const [blueprints, setBlueprints] = useState<CrawledStoryBlueprint[]>(fallbackBlueprints);
  const [blueprintFilterFormat, setBlueprintFilterFormat] = useState<'all' | VideoFormat>('all');
  const [blueprintFilterArchetype, setBlueprintFilterArchetype] = useState<'all' | StoryArchetype>('all');
  const [blueprintSearch, setBlueprintSearch] = useState<string>('');
  const [selectedBlueprintId, setSelectedBlueprintId] = useState<string | null>(null);

  // 2-Way Storyboard Beat Inspector state
  const [selectedBeatIdx, setSelectedBeatIdx] = useState<number>(0);

  // Rendered Video Library & QA Player state
  const [renderedOutputs, setRenderedOutputs] = useState<RenderedOutputItem[]>([]);
  const [selectedOutput, setSelectedOutput] = useState<RenderedOutputItem | null>(null);
  const [selectedOutputChapters, setSelectedOutputChapters] = useState<string>('');

  const handleSelectOutputItem = useCallback((item: RenderedOutputItem) => {
    setSelectedOutput(item);
    if (item.chaptersUrl) {
      fetch(item.chaptersUrl)
        .then((r) => (r.ok ? r.text() : ''))
        .then((txt) => setSelectedOutputChapters(txt))
        .catch(() => setSelectedOutputChapters(''));
    } else {
      setSelectedOutputChapters('');
    }
  }, []);

  const refreshOutputs = useCallback(() => {
    fetch('/api/outputs')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { outputs?: RenderedOutputItem[] } | null) => {
        if (data?.outputs) {
          setRenderedOutputs(data.outputs);
          setSelectedOutput((prev) => {
            const next = (prev && data.outputs!.find((o) => o.name === prev.name)) ?? data.outputs![0] ?? null;
            if (next && next.chaptersUrl) {
              fetch(next.chaptersUrl)
                .then((r) => (r.ok ? r.text() : ''))
                .then((txt) => setSelectedOutputChapters(txt))
                .catch(() => setSelectedOutputChapters(''));
            }
            return next;
          });
        }
      })
      .catch(() => {});
  }, []);

  const jumpToSection = useCallback((id: string) => {
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }, []);

  // AI Episode Generator state (apiKey stays ONLY in memory, never persisted or logged!)
  const [aiTopic, setAiTopic] = useState<string>('Vex hides 12 security lasers to protect his Star-Donuts');
  const [aiPromptOutput, setAiPromptOutput] = useState<string>('');
  const [aiPasteText, setAiPasteText] = useState<string>('');
  const [aiProvider, setAiProvider] = useState<'gemini' | 'openai'>('gemini');
  const [aiApiKey, setAiApiKey] = useState<string>('');
  const [aiStatusMsg, setAiStatusMsg] = useState<string>('');
  const [aiBusy, setAiBusy] = useState<boolean>(false);

  // Render Job & SSE progress state
  const [renderJob, setRenderJob] = useState<RenderJobSnapshot>({
    jobId: '',
    episodeName: '',
    status: 'idle',
    stage: 'idle',
    currentFrame: 0,
    totalFrames: Math.max(1, Math.round(initialPresets[0]!.config.durationSec * initialPresets[0]!.config.fps)),
    percent: 0,
    etaSec: 0,
  });

  // Mutable engine & audio refs
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<SimulationEngine | null>(null);
  const audioPlayerRef = useRef<LiveWebAudioPlayer | null>(null);
  const sseRef = useRef<EventSource | null>(null);
  const currentFrameRef = useRef<number>(0);
  const isPlayingRef = useRef<boolean>(false);
  const showSafeZonesRef = useRef<boolean>(false);
  const configRef = useRef<EpisodeConfig>(config);

  const dims = FORMAT_DIMENSIONS[config.format];
  const totalFrames = Math.max(1, Math.round(config.durationSec * config.fps));

  useEffect(() => {
    isPlayingRef.current = isPlaying;
  }, [isPlaying]);

  useEffect(() => {
    showSafeZonesRef.current = showSafeZones;
  }, [showSafeZones]);

  useEffect(() => {
    configRef.current = config;
  }, [config]);

  // Helper: sync config -> JSON editor cleanly
  const applyValidConfig = useCallback((next: EpisodeConfig) => {
    const cloned = deepCloneConfig(next);
    setConfig(cloned);
    setJsonText(JSON.stringify(cloned, null, 2));
    setJsonValid(true);
    setValidationErrors([]);
    setValidationMessage(
      `Valid: ${cloned.templateId} (${cloned.format}, ${cloned.durationSec}s @ ${cloned.fps}fps)`,
    );
  }, []);

  // Deterministic frame seek & render on HTML5 Canvas
  const renderCurrentFrame = useCallback(() => {
    const canvas = canvasRef.current;
    const engine = engineRef.current;
    if (!canvas || !engine) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    const d = FORMAT_DIMENSIONS[configRef.current.format];
    if (canvas.width !== d.width || canvas.height !== d.height) {
      canvas.width = d.width;
      canvas.height = d.height;
    }
    engine.render(ctx as unknown as Canvas2DLike, d.width, d.height, {
      showSafeZones: showSafeZonesRef.current,
    });
  }, []);

  const rebuildAndSeek = useCallback(
    (targetFrame: number, cfgOverride?: EpisodeConfig) => {
      const activeCfg = cfgOverride ?? configRef.current;
      const activeFps = activeCfg.fps || 60;
      const stepDt = 1 / activeFps || FIXED_DT;
      const maxFrame = Math.max(0, Math.round(activeCfg.durationSec * activeFps) - 1);
      const clampedTarget = Math.max(0, Math.min(maxFrame, Math.round(targetFrame)));

      let eng = engineRef.current;
      const canFastForward =
        !cfgOverride &&
        Boolean(eng) &&
        eng!.templateId === activeCfg.templateId &&
        clampedTarget >= currentFrameRef.current &&
        currentFrameRef.current > 0;

      if (canFastForward && eng) {
        const delta = clampedTarget - currentFrameRef.current;
        for (let f = 0; f < delta; f += 1) {
          eng.step(stepDt);
          eng.drainAudioEvents();
        }
      } else {
        eng = createSimulationEngine(activeCfg.templateId);
        if (!eng) return;
        eng.init(activeCfg.seed, activeCfg);
        for (let f = 0; f < clampedTarget; f += 1) {
          eng.step(stepDt);
          eng.drainAudioEvents();
        }
        engineRef.current = eng;
      }

      currentFrameRef.current = clampedTarget;
      setCurrentFrame(clampedTarget);

      // Render immediately to canvas
      const canvas = canvasRef.current;
      if (canvas && eng) {
        const d = FORMAT_DIMENSIONS[activeCfg.format];
        if (canvas.width !== d.width || canvas.height !== d.height) {
          canvas.width = d.width;
          canvas.height = d.height;
        }
        const ctx = canvas.getContext('2d');
        if (ctx) {
          eng.render(ctx as unknown as Canvas2DLike, d.width, d.height, {
            showSafeZones: showSafeZonesRef.current,
          });
        }
      }
    },
    [],
  );

  // Load bundled OFL fonts + backend health/presets/audio assets on mount
  useEffect(() => {
    audioPlayerRef.current = new LiveWebAudioPlayer();
    void ensureBrowserFontsLoaded().then(() => {
      renderCurrentFrame();
    });

    fetch('/api/health')
      .then((r) => (r.ok ? r.json() : { ok: false }))
      .then((data: HealthStatus) => setHealth(data))
      .catch(() => setHealth({ ok: false }));

    fetch('/api/presets')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { presets?: BuiltinPresetEntry[] } | null) => {
        if (data?.presets && data.presets.length > 0) {
          setPresets(data.presets);
        }
      })
      .catch(() => {});

    fetch('/api/assets/audio')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { sfx: string[]; bgm: string[] } | null) => {
        if (data) setAudioAssets(data);
      })
      .catch(() => {});

    fetch('/api/blueprints')
      .then((r) => (r.ok ? r.json() : null))
      .then((data: { blueprints?: CrawledStoryBlueprint[] } | null) => {
        if (data?.blueprints && data.blueprints.length > 0) {
          setBlueprints(data.blueprints.map(sanitizeBlueprintForUi));
        }
      })
      .catch(() => {});

    refreshOutputs();

    return () => {
      audioPlayerRef.current?.dispose();
      sseRef.current?.close();
    };
  }, [renderCurrentFrame, refreshOutputs]);

  // Re-initialize deterministic engine whenever valid config changes (preserving scrubbed frame!)
  useEffect(() => {
    const maxF = Math.max(0, Math.round(config.durationSec * config.fps) - 1);
    const keepFrame = Math.min(currentFrameRef.current, maxF);
    rebuildAndSeek(keepFrame, config);
  }, [config, rebuildAndSeek]);

  // Re-render canvas immediately when Safe Zone overlay is toggled
  useEffect(() => {
    renderCurrentFrame();
  }, [showSafeZones, renderCurrentFrame]);

  // Toggle Live Web Audio
  useEffect(() => {
    audioPlayerRef.current?.setEnabled(liveAudioEnabled);
  }, [liveAudioEnabled]);

  // 60fps requestAnimationFrame playback loop
  useEffect(() => {
    if (!isPlaying) return;
    let rafId = 0;
    let lastTs = performance.now();
    let acc = 0;

    const tick = (now: number) => {
      if (!isPlayingRef.current) return;
      const elapsed = Math.min(0.1, (now - lastTs) / 1000);
      lastTs = now;
      acc += elapsed;

      const eng = engineRef.current;
      const activeCfg = configRef.current;
      const activeFps = activeCfg.fps || 60;
      const stepDt = 1 / activeFps || FIXED_DT;
      const maxFrame = Math.max(0, Math.round(activeCfg.durationSec * activeFps) - 1);

      let stepped = false;
      while (acc >= stepDt && eng) {
        acc -= stepDt;
        if (currentFrameRef.current >= maxFrame) {
          // Loop cleanly from frame 0
          rebuildAndSeek(0, activeCfg);
          stepped = true;
          break;
        }
        eng.step(stepDt);
        const events = eng.drainAudioEvents();
        if (events.length > 0) {
          audioPlayerRef.current?.playEvents(events, activeCfg.audio);
        }
        currentFrameRef.current += 1;
        stepped = true;
      }

      if (stepped) {
        setCurrentFrame(currentFrameRef.current);
        renderCurrentFrame();
      }
      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [isPlaying, rebuildAndSeek, renderCurrentFrame]);

  // Transport handlers
  const handleStepForward = useCallback(() => {
    setIsPlaying(false);
    const maxFrame = Math.max(0, totalFrames - 1);
    if (currentFrameRef.current >= maxFrame) {
      setCurrentFrame(maxFrame);
      return;
    }
    const eng = engineRef.current;
    if (eng) {
      const stepDt = 1 / (configRef.current.fps || 60) || FIXED_DT;
      eng.step(stepDt);
      const evs = eng.drainAudioEvents();
      audioPlayerRef.current?.playEvents(evs, configRef.current.audio);
      currentFrameRef.current = Math.min(maxFrame, currentFrameRef.current + 1);
      setCurrentFrame(currentFrameRef.current);
      renderCurrentFrame();
    }
  }, [totalFrames, renderCurrentFrame]);

  const handleStepBack = useCallback(() => {
    setIsPlaying(false);
    const nextF = Math.max(0, currentFrameRef.current - 1);
    rebuildAndSeek(nextF);
  }, [rebuildAndSeek]);

  const handleRestart = useCallback(() => {
    setIsPlaying(false);
    rebuildAndSeek(0);
  }, [rebuildAndSeek]);

  const handleScrub = useCallback(
    (frame: number) => {
      setIsPlaying(false);
      rebuildAndSeek(frame);
    },
    [rebuildAndSeek],
  );

  // Format & Template switchers
  const handleFormatChange = (nextFormat: VideoFormat) => {
    applyValidConfig({ ...config, format: nextFormat });
  };

  const handleTemplateChange = (nextTemplate: TemplateId) => {
    const match = presets.find((p) => p.templateId === nextTemplate) ?? initialPresets.find((p) => p.templateId === nextTemplate);
    if (match) {
      const merged: EpisodeConfig = {
        ...deepCloneConfig(match.config),
        format: config.format,
        characters: deepCloneConfig(config).characters,
      };
      setSelectedPresetId(match.id);
      applyValidConfig(merged);
      rebuildAndSeek(0, merged);
      return;
    }
    // Compile instant rich starter config for long-form templates T7-T10
    const compiled = compileLongFormPromptWithSummary({
      prompt: directorPrompt || TEMPLATE_LABELS[nextTemplate],
      durationSec: Math.max(60, Math.min(900, directorDurationSec || 180)),
      format: config.format,
      fps: config.fps,
      templateId: nextTemplate,
      characters: {
        hero: config.characters.hero,
        villain: config.characters.villain,
      },
    });
    setDirectorSummary(compiled.summary);
    applyValidConfig(compiled.config);
    rebuildAndSeek(0, compiled.config);
  };

  const handlePresetSelect = (presetId: string) => {
    setSelectedPresetId(presetId);
    const found = presets.find((p) => p.id === presetId);
    if (found) {
      const cloned = deepCloneConfig(found.config);
      applyValidConfig(cloned);
      rebuildAndSeek(0, cloned);
    }
  };

  const handleCompileDirectorPrompt = async () => {
    const trimmed = directorPrompt.trim();
    if (!trimmed) {
      setDirectorError('Vui lòng nhập ý tưởng video (tiếng Việt hoặc English) trước khi tạo kịch bản.');
      return;
    }
    const safeDuration = Math.max(15, Math.min(900, Math.round(Number(directorDurationSec) || 180)));
    setDirectorError('');
    setDirectorBusy(true);
    setIsPlaying(false);

    const payload: DirectorCompileRequest = {
      prompt: trimmed,
      ...(directorDurationRange ? { durationRange: directorDurationRange } : { durationSec: safeDuration }),
      format: directorFormat,
      fps: directorFps,
      templateId: directorTemplateId,
      sceneryPreference: directorScenery,
      ...(selectedBlueprintId ? { blueprintId: selectedBlueprintId } : {}),
      characters: {
        hero: config.characters.hero,
        villain: config.characters.villain,
      },
    };

    try {
      const res = await fetch('/api/director/compile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = (await res.json()) as { config: EpisodeConfig; summary: PromptDirectorSummary };
        setDirectorDurationSec(data.config.durationSec);
        setDirectorSummary(data.summary);
        setPairedStory(null);
        setChaptersOpen(true);
        applyValidConfig(data.config);
        rebuildAndSeek(0, data.config);
        return;
      }
    } catch {
      // Offline fallback to local deterministic PromptDirector compiler
    } finally {
      setDirectorBusy(false);
    }

    const localResult = compileLongFormPromptWithSummary(payload);
    setDirectorDurationSec(localResult.config.durationSec);
    setDirectorSummary(localResult.summary);
    setPairedStory(null);
    setChaptersOpen(true);
    applyValidConfig(localResult.config);
    rebuildAndSeek(0, localResult.config);
  };

  const handleCompileStoryPair = async () => {
    const trimmed = directorPrompt.trim();
    if (!trimmed) {
      setDirectorError('Vui lòng nhập ý tưởng video (tiếng Việt hoặc English) trước khi tạo cặp Long + Shorts.');
      return;
    }
    const safeDuration = Math.max(15, Math.min(900, Math.round(Number(directorDurationSec) || 180)));
    setDirectorError('');
    setDirectorBusy(true);
    setIsPlaying(false);

    const payload: DirectorCompileRequest = {
      prompt: trimmed,
      ...(directorDurationRange ? { durationRange: directorDurationRange } : { durationSec: safeDuration }),
      fps: directorFps,
      templateId: directorTemplateId,
      sceneryPreference: directorScenery,
      ...(selectedBlueprintId ? { blueprintId: selectedBlueprintId } : {}),
      characters: {
        hero: config.characters.hero,
        villain: config.characters.villain,
      },
    };

    const applyPairResult = (pair: CompiledStoryPairResult) => {
      setPairedStory(pair);
      setDirectorFormat('16:9');
      setDirectorDurationSec(pair.longForm.config.durationSec);
      setDirectorSummary(pair.longForm.summary);
      setChaptersOpen(true);
      applyValidConfig(pair.longForm.config);
      rebuildAndSeek(0, pair.longForm.config);
    };

    try {
      const res = await fetch('/api/director/compile-pair', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = (await res.json()) as CompiledStoryPairResult;
        applyPairResult(data);
        return;
      }
    } catch {
      // Offline fallback to local deterministic compileStoryPair
    } finally {
      setDirectorBusy(false);
    }

    const localPair = compileStoryPair(payload);
    applyPairResult(localPair);
  };

  const handleSwitchPairedFormat = (target: '16:9' | '9:16') => {
    if (!pairedStory) {
      handleFormatChange(target);
      return;
    }
    const chosen = target === '16:9' ? pairedStory.longForm : pairedStory.shorts;
    setDirectorFormat(chosen.config.format);
    setDirectorSummary(chosen.summary);
    setDirectorDurationSec(chosen.config.durationSec);
    applyValidConfig(chosen.config);
    rebuildAndSeek(0, chosen.config);
  };

  const handleQuickFormatSwitch = () => {
    if (pairedStory) {
      if (config.id === pairedStory.longForm.config.id) {
        handleSwitchPairedFormat('9:16');
        return;
      }
      if (config.id === pairedStory.shorts.config.id) {
        handleSwitchPairedFormat('16:9');
        return;
      }
    }
    handleFormatChange(config.format === '16:9' ? '9:16' : '16:9');
  };

  const handleSelectBlueprint = async (bp: CrawledStoryBlueprint) => {
    const promptText = bp.loglineVi || bp.titleVi || bp.titleEn;
    const targetDuration = Math.max(15, Math.min(900, Math.round(bp.naturalDurationSec || 180)));
    setSelectedBlueprintId(bp.id);
    setDirectorPrompt(promptText);
    setDirectorFormat(bp.format);
    setDirectorTemplateId(bp.recommendedTemplate);
    setDirectorDurationRange(null);
    setDirectorRangeId(null);
    setDirectorDurationSec(targetDuration);
    setDirectorError('');
    setDirectorBusy(true);
    setIsPlaying(false);

    const payload: DirectorCompileRequest = {
      prompt: promptText,
      durationSec: targetDuration,
      format: bp.format,
      fps: directorFps,
      templateId: bp.recommendedTemplate,
      sceneryPreference: directorScenery,
      blueprintId: bp.id,
      characters: {
        hero: config.characters.hero,
        villain: config.characters.villain,
      },
    };

    try {
      const res = await fetch('/api/director/compile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      if (res.ok) {
        const data = (await res.json()) as { config: EpisodeConfig; summary: PromptDirectorSummary };
        setDirectorSummary(data.summary);
        setPairedStory(null);
        setChaptersOpen(true);
        applyValidConfig(data.config);
        rebuildAndSeek(0, data.config);
        return;
      }
    } catch {
      // Offline fallback to local compiler
    } finally {
      setDirectorBusy(false);
    }

    const localResult = compileLongFormPromptWithSummary(payload);
    setDirectorSummary(localResult.summary);
    setPairedStory(null);
    setChaptersOpen(true);
    applyValidConfig(localResult.config);
    rebuildAndSeek(0, localResult.config);
  };

  const blueprintCounts = useMemo(() => {
    let longForm = 0;
    let shorts = 0;
    for (const bp of blueprints) {
      if (bp.format === '16:9') longForm += 1;
      else shorts += 1;
    }
    return { total: blueprints.length, longForm, shorts };
  }, [blueprints]);

  const filteredBlueprints = useMemo(() => {
    const q = blueprintSearch.trim().toLowerCase();
    return blueprints.filter((bp) => {
      if (blueprintFilterFormat !== 'all' && bp.format !== blueprintFilterFormat) return false;
      if (blueprintFilterArchetype !== 'all' && bp.archetype !== blueprintFilterArchetype) return false;
      if (!q) return true;
      const hay = `${bp.id} ${bp.titleVi} ${bp.titleEn} ${bp.loglineVi} ${bp.loglineEn} ${bp.archetype} ${bp.recommendedTemplate} ${bp.keywords.join(' ')}`.toLowerCase();
      return hay.includes(q);
    });
  }, [blueprints, blueprintFilterFormat, blueprintFilterArchetype, blueprintSearch]);

  const storyboardBeats = useMemo(() => extractUiBeatsFromConfig(config), [config]);
  const activeBeatIdx = Math.max(0, Math.min(selectedBeatIdx, Math.max(0, storyboardBeats.length - 1)));
  const activeBeat = storyboardBeats[activeBeatIdx] ?? null;

  const handlePatchBeat = (patch: UiBeatPatch) => {
    const nextCfg = applyBeatPatch(config, activeBeatIdx, patch);
    applyValidConfig(nextCfg);
  };

  const chapterOutline: PromptDirectorChapterPreview[] = useMemo(() => {
    return extractChapterOutline(config);
  }, [config]);

  // JSON Editor change + live validation (NEVER crashes Canvas on malformed JSON!)
  const handleJsonEditorChange = (raw: string) => {
    setJsonText(raw);
    try {
      const parsed = JSON.parse(raw) as unknown;
      const check = validateEpisodeConfig(parsed);
      if (check.valid) {
        const nextCfg = parsed as EpisodeConfig;
        setConfig(nextCfg);
        setJsonValid(true);
        setValidationErrors([]);
        setValidationMessage(`Valid EpisodeConfig v1.0 (${nextCfg.templateId}, ${nextCfg.format})`);
      } else {
        setJsonValid(false);
        setValidationErrors(check.errors);
        setValidationMessage(`Invalid (${check.errors.length} errors) — Canvas frozen on last valid script`);
      }
    } catch (err) {
      setJsonValid(false);
      setValidationErrors([{ path: '$', message: err instanceof Error ? err.message : 'Syntax error' }]);
      setValidationMessage('Malformed JSON syntax — Canvas frozen on last valid script');
    }
  };

  const handleValidateClick = async () => {
    let parsed: unknown;
    try {
      parsed = JSON.parse(jsonText);
    } catch (err) {
      setJsonValid(false);
      setValidationErrors([{ path: '$', message: err instanceof Error ? err.message : 'Malformed JSON' }]);
      setValidationMessage('Validation Failed: Malformed JSON syntax');
      return;
    }

    const localCheck = validateEpisodeConfig(parsed);
    if (!localCheck.valid) {
      setJsonValid(false);
      setValidationErrors(localCheck.errors);
      setValidationMessage(`Validation Failed (${localCheck.errors.length} error(s))`);
      return;
    }

    try {
      const res = await fetch('/api/validate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config: parsed }),
      });
      const data = (await res.json()) as { valid: boolean; errors?: ValidationErrorItem[] };
      if (data.valid) {
        setConfig(parsed as EpisodeConfig);
        setJsonValid(true);
        setValidationErrors([]);
        setValidationMessage('Validated OK by Studio API!');
      } else {
        setJsonValid(false);
        setValidationErrors(data.errors ?? []);
        setValidationMessage(`API Validation Failed (${data.errors?.length ?? 1} error(s))`);
      }
    } catch {
      // Offline fallback to local validator
      setConfig(parsed as EpisodeConfig);
      setJsonValid(true);
      setValidationErrors([]);
      setValidationMessage('Validated OK (local engine)');
    }
  };

  // Thumbnail Preview generator (calls backend /api/thumbnail + falls back to local Canvas2D!)
  const handleGenerateThumbnail = async () => {
    setThumbBusy(true);
    try {
      const res = await fetch('/api/thumbnail?encoding=json', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config }),
      });
      if (res.ok) {
        const data = (await res.json()) as { dataUrl: string };
        setThumbnailDataUrl(data.dataUrl);
        return;
      }
    } catch {
      // fall through to local canvas render
    } finally {
      setThumbBusy(false);
    }

    // Client-side exact Canvas2D fallback
    const off = document.createElement('canvas');
    off.width = THUMBNAIL_WIDTH;
    off.height = THUMBNAIL_HEIGHT;
    const octx = off.getContext('2d');
    if (octx) {
      renderThumbnailToCanvas(octx as unknown as Canvas2DLike, config);
      setThumbnailDataUrl(off.toDataURL('image/png'));
    }
  };

  // AI Bridge handlers
  const handleBuildAiPrompt = async () => {
    try {
      const res = await fetch('/api/ai/prompt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          templateId: config.templateId,
          topic: aiTopic,
          format: config.format,
          durationSec: config.durationSec,
          fps: config.fps,
          characters: {
            hero: { name: config.characters.hero.name },
            villain: { name: config.characters.villain.name },
          },
        }),
      });
      if (res.ok) {
        const data = (await res.json()) as { prompt: string };
        setAiPromptOutput(data.prompt);
        setAiStatusMsg('Prompt generated! Copy & paste into Gemini/ChatGPT/Claude.');
        return;
      }
    } catch {
      // fall through to local prompt builder
    }
    const localPrompt = buildAiEpisodePrompt({
      templateId: config.templateId,
      topic: aiTopic,
      format: config.format,
      durationSec: config.durationSec,
      fps: config.fps,
      characters: {
        hero: { name: config.characters.hero.name },
        villain: { name: config.characters.villain.name },
      },
    });
    setAiPromptOutput(localPrompt);
    setAiStatusMsg('Prompt generated locally.');
  };

  const handleImportAiPaste = () => {
    const parsed = parseAndValidateAiEpisodeJson(aiPasteText);
    if (!parsed.valid || !parsed.config) {
      setAiStatusMsg(
        `Import rejected (current script preserved): ${parsed.errors.map((e) => `${e.path}: ${e.message}`).join('; ')}`,
      );
      return;
    }
    applyValidConfig(parsed.config);
    rebuildAndSeek(0, parsed.config);
    setAiStatusMsg(`Imported "${parsed.config.title}" successfully!`);
  };

  const handleGenerateViaAiApi = async () => {
    if (!aiApiKey.trim()) {
      setAiStatusMsg('Please enter an API key first (or use Free Copy-Prompt / Paste JSON mode).');
      return;
    }
    setAiBusy(true);
    setAiStatusMsg(`Calling ${aiProvider} API...`);
    try {
      const res = await fetch('/api/ai/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          provider: aiProvider,
          apiKey: aiApiKey,
          templateId: config.templateId,
          topic: aiTopic,
          format: config.format,
          durationSec: config.durationSec,
          fps: config.fps,
          characters: {
            hero: { name: config.characters.hero.name },
            villain: { name: config.characters.villain.name },
          },
        }),
      });
      const data = (await res.json()) as { config?: EpisodeConfig; error?: string };
      if (!res.ok || !data.config) {
        setAiStatusMsg(`AI API Error (${res.status}): ${data.error ?? 'Request failed'}`);
        return;
      }
      applyValidConfig(data.config);
      rebuildAndSeek(0, data.config);
      setAiStatusMsg(`Generated "${data.config.title}" via ${aiProvider}!`);
    } catch {
      setAiStatusMsg('Network error reaching local /api/ai/generate.');
    } finally {
      setAiBusy(false);
    }
  };

  // Real Backend Render MP4 + SSE live progress
  const handleStartRender = async () => {
    if (!jsonValid) return;
    sseRef.current?.close();
    setRenderJob({
      jobId: '',
      episodeName: config.slug || config.id,
      status: 'running',
      stage: 'initializing',
      currentFrame: 0,
      totalFrames,
      percent: 1,
      etaSec: 0,
    });

    try {
      const res = await fetch('/api/render', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ config }),
      });
      const data = (await res.json()) as {
        jobId?: string;
        episodeName?: string;
        totalFrames?: number;
        error?: string;
      };
      if (!res.ok || !data.jobId) {
        setRenderJob((prev) => ({
          ...prev,
          status: 'failed',
          stage: 'failed',
          error: data.error ?? `HTTP ${res.status}`,
        }));
        return;
      }

      const jobId = data.jobId;
      setRenderJob((prev) => ({
        ...prev,
        jobId,
        episodeName: data.episodeName ?? prev.episodeName,
        totalFrames: data.totalFrames ?? prev.totalFrames,
      }));

      const es = new EventSource(`/api/render/${encodeURIComponent(jobId)}/events`);
      sseRef.current = es;

      let terminalReached = false;
      const applyRenderSnapshot = (snap: RenderJobSnapshot) => {
        const isTerminal = snap.status === 'completed' || snap.status === 'failed' || snap.status === 'cancelled';
        if (terminalReached && !isTerminal) return;
        if (isTerminal) {
          terminalReached = true;
          if (pollTimer) {
            clearInterval(pollTimer);
            pollTimer = null;
          }
          es.close();
          if (snap.status === 'completed') refreshOutputs();
        }
        setRenderJob((prev) => {
          const prevTerminal =
            prev.jobId === snap.jobId &&
            (prev.status === 'completed' || prev.status === 'failed' || prev.status === 'cancelled');
          if (prevTerminal && !isTerminal) return prev;
          return {
            ...snap,
            outputs: snap.outputs ?? (prev.jobId === snap.jobId ? prev.outputs : undefined),
          };
        });
      };

      let pollTimer: ReturnType<typeof setInterval> | null = setInterval(async () => {
        if (terminalReached) return;
        try {
          const pollRes = await fetch(`/api/render/${encodeURIComponent(jobId)}`);
          if (!pollRes.ok || terminalReached) return;
          const snap = (await pollRes.json()) as RenderJobSnapshot;
          applyRenderSnapshot(snap);
        } catch {
          // ignore transient poll errors
        }
      }, 1000);

      const handleUpdate = (ev: MessageEvent) => {
        try {
          const snap = JSON.parse(ev.data) as RenderJobSnapshot;
          applyRenderSnapshot(snap);
        } catch {
          // ignore
        }
      };

      es.addEventListener('progress', handleUpdate as EventListener);
      es.addEventListener('stage', handleUpdate as EventListener);
      es.addEventListener('completed', handleUpdate as EventListener);
      es.addEventListener('failed', handleUpdate as EventListener);
      es.addEventListener('cancelled', handleUpdate as EventListener);
      es.onerror = () => {
        es.close();
      };
    } catch (err) {
      setRenderJob((prev) => ({
        ...prev,
        status: 'failed',
        stage: 'failed',
        error: err instanceof Error ? err.message : 'Failed to start render',
      }));
    }
  };

  const handleCancelRender = async () => {
    if (!renderJob.jobId) return;
    try {
      await fetch(`/api/render/${encodeURIComponent(renderJob.jobId)}/cancel`, { method: 'POST' });
    } catch {
      // ignore
    }
    sseRef.current?.close();
    setRenderJob((prev) => ({ ...prev, status: 'cancelled', stage: 'cancelled' }));
  };

  const isRendering = renderJob.status === 'running' || renderJob.status === 'queued';

  return (
    <div className="studio-shell">
      {/* TOP BAR */}
      <header className="topbar">
        <div className="brand">
          <span className="brand-dot" />
          <span>BallVerse Studio</span>
          <span style={{ fontSize: 11, color: '#94a3b8', fontWeight: 500 }}>
            2D Procedural 60fps YouTube Factory
          </span>
        </div>
        <div className="topbar-actions">
          <button
            type="button"
            className="btn btn-chip btn-format-switch"
            data-testid="quick-format-switch-btn"
            onClick={handleQuickFormatSwitch}
            title="Chuyển nhanh 16:9 ↔ 9:16 (hoặc chuyển giữa cặp Long/Shorts)"
          >
            {config.format === '16:9' ? '16:9 ↔ 9:16' : '9:16 ↔ 16:9'}
          </button>
          <div className="health-pill">
            <span className={`health-dot ${health.ok ? '' : 'offline'}`} />
            <span>
              API: {health.ok ? 'Online' : 'Offline'} | FFmpeg: {health.ffmpegAvailable ? 'Ready' : 'Check'}
            </span>
          </div>
        </div>
      </header>

      {/* MAIN 3-COLUMN WORKSPACE */}
      <main className="workspace">
        {/* LEFT PANEL: Format, Template, Character Customizer, Sim & Audio */}
        <aside className="panel">
          <section className="card">
            <h3 className="card-title">1. Format & Template</h3>
            <div className="field">
              <label htmlFor="format-select">Aspect Format</label>
              <select
                id="format-select"
                data-testid="format-select"
                value={config.format}
                onChange={(e) => handleFormatChange(e.target.value as VideoFormat)}
              >
                <option value="9:16">9:16 — YouTube Shorts (1080×1920)</option>
                <option value="16:9">16:9 — Long-Form (1920×1080)</option>
              </select>
            </div>
            <div className="field">
              <label htmlFor="template-select">Viral Template (T1–T10)</label>
              <select
                id="template-select"
                data-testid="template-select"
                value={config.templateId}
                onChange={(e) => handleTemplateChange(e.target.value as TemplateId)}
              >
                {(Object.keys(TEMPLATE_LABELS) as TemplateId[]).map((tid) => (
                  <option key={tid} value={tid}>
                    {TEMPLATE_LABELS[tid]}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>Quick Cast Preset (Copyright-Safe Original IP)</label>
              <div style={{ display: 'flex', gap: 4, flexWrap: 'wrap' }}>
                {CHARACTER_PRESET_LIST.map((cast) => (
                  <button
                    key={cast.id}
                    type="button"
                    className="btn btn-chip"
                    onClick={() => applyValidConfig({ ...config, characters: cloneCast(cast) })}
                  >
                    {cast.hero.name} &amp; {cast.villain.name}
                  </button>
                ))}
              </div>
            </div>
          </section>

          <section className="card">
            <h3 className="card-title">2. Character Customizer (Hero)</h3>
            <div className="field-row">
              <div className="field">
                <label htmlFor="hero-name">Hero Name</label>
                <input
                  id="hero-name"
                  data-testid="hero-name-input"
                  type="text"
                  value={config.characters.hero.name}
                  onChange={(e) =>
                    applyValidConfig({
                      ...config,
                      characters: {
                        ...config.characters,
                        hero: { ...config.characters.hero, name: e.target.value },
                      },
                    })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor="hero-color">Body Color</label>
                <input
                  id="hero-color"
                  data-testid="hero-color-input"
                  type="color"
                  value={config.characters.hero.palette.bodyMid}
                  onChange={(e) =>
                    applyValidConfig({
                      ...config,
                      characters: {
                        ...config.characters,
                        hero: {
                          ...config.characters.hero,
                          palette: {
                            ...config.characters.hero.palette,
                            bodyMid: e.target.value,
                          },
                          trail: { ...config.characters.hero.trail, color: e.target.value },
                        },
                      },
                    })
                  }
                />
              </div>
            </div>
            <div className="field">
              <label htmlFor="hero-acc">Hero Accessory</label>
              <select
                id="hero-acc"
                data-testid="hero-accessory-select"
                value={config.characters.hero.accessory.type}
                onChange={(e) =>
                  applyValidConfig({
                    ...config,
                    characters: {
                      ...config.characters,
                      hero: {
                        ...config.characters.hero,
                        accessory: {
                          ...config.characters.hero.accessory,
                          type: e.target.value as AccessoryType,
                        },
                      },
                    },
                  })
                }
              >
                {ACCESSORIES.map((acc) => (
                  <option key={acc} value={acc}>
                    {acc}
                  </option>
                ))}
              </select>
            </div>
          </section>

          <section className="card">
            <h3 className="card-title">3. Character Customizer (Villain)</h3>
            <div className="field-row">
              <div className="field">
                <label htmlFor="villain-name">Villain Name</label>
                <input
                  id="villain-name"
                  data-testid="villain-name-input"
                  type="text"
                  value={config.characters.villain.name}
                  onChange={(e) =>
                    applyValidConfig({
                      ...config,
                      characters: {
                        ...config.characters,
                        villain: { ...config.characters.villain, name: e.target.value },
                      },
                    })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor="villain-color">Body Color</label>
                <input
                  id="villain-color"
                  data-testid="villain-color-input"
                  type="color"
                  value={config.characters.villain.palette.bodyMid}
                  onChange={(e) =>
                    applyValidConfig({
                      ...config,
                      characters: {
                        ...config.characters,
                        villain: {
                          ...config.characters.villain,
                          palette: {
                            ...config.characters.villain.palette,
                            bodyMid: e.target.value,
                          },
                        },
                      },
                    })
                  }
                />
              </div>
            </div>
            <div className="field-row">
              <div className="field">
                <label htmlFor="villain-glow">Neon Rim Glow</label>
                <input
                  id="villain-glow"
                  data-testid="villain-glow-input"
                  type="color"
                  value={config.characters.villain.palette.glowColor ?? '#FF006E'}
                  onChange={(e) =>
                    applyValidConfig({
                      ...config,
                      characters: {
                        ...config.characters,
                        villain: {
                          ...config.characters.villain,
                          palette: {
                            ...config.characters.villain.palette,
                            glowColor: e.target.value,
                            glowRimStrokeColor: e.target.value,
                          },
                          trail: { ...config.characters.villain.trail, color: e.target.value },
                        },
                      },
                    })
                  }
                />
              </div>
              <div className="field">
                <label htmlFor="villain-acc">Accessory</label>
                <select
                  id="villain-acc"
                  data-testid="villain-accessory-select"
                  value={config.characters.villain.accessory.type}
                  onChange={(e) =>
                    applyValidConfig({
                      ...config,
                      characters: {
                        ...config.characters,
                        villain: {
                          ...config.characters.villain,
                          accessory: {
                            ...config.characters.villain.accessory,
                            type: e.target.value as AccessoryType,
                          },
                        },
                      },
                    })
                  }
                >
                  {ACCESSORIES.map((acc) => (
                    <option key={acc} value={acc}>
                      {acc}
                    </option>
                  ))}
                </select>
              </div>
            </div>
          </section>

          <section className="card">
            <h3 className="card-title">4. Simulation & Audio</h3>
            <div className="field-row">
              <div className="field">
                <label htmlFor="duration-input">Duration (1–900s)</label>
                <input
                  id="duration-input"
                  data-testid="duration-input"
                  type="number"
                  min={1}
                  max={900}
                  step={1}
                  value={config.durationSec}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v) && v >= 1 && v <= 900) {
                      applyValidConfig({ ...config, durationSec: v });
                    }
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="fps-select">Frame Rate (FPS)</label>
                <select
                  id="fps-select"
                  data-testid="fps-select"
                  value={config.fps}
                  onChange={(e) => {
                    const nextFps = Number(e.target.value) === 30 ? 30 : 60;
                    applyValidConfig({ ...config, fps: nextFps });
                  }}
                >
                  <option value={60}>60 fps</option>
                  <option value={30}>30 fps</option>
                </select>
              </div>
            </div>
            <div className="field">
              <label>Seed (Deterministic)</label>
              <input
                type="number"
                value={config.seed}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) {
                    applyValidConfig({ ...config, seed: Math.round(v) });
                  }
                }}
              />
            </div>
            <div className="field">
              <label>
                <span>Musical Scale</span>
                <span>{config.audio.scale}</span>
              </label>
              <select
                value={config.audio.scale}
                onChange={(e) =>
                  applyValidConfig({
                    ...config,
                    audio: { ...config.audio, scale: e.target.value as MusicalScale },
                  })
                }
              >
                {SCALES.map((sc) => (
                  <option key={sc} value={sc}>
                    {sc}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label>
                <span>SFX Volume</span>
                <span>{Math.round(config.audio.sfxVolume * 100)}%</span>
              </label>
              <input
                type="range"
                min={0}
                max={1.2}
                step={0.05}
                value={config.audio.sfxVolume}
                onChange={(e) =>
                  applyValidConfig({
                    ...config,
                    audio: { ...config.audio, sfxVolume: Number(e.target.value) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>
                <span>Note Volume</span>
                <span>{Math.round(config.audio.noteVolume * 100)}%</span>
              </label>
              <input
                type="range"
                min={0}
                max={1.2}
                step={0.05}
                value={config.audio.noteVolume}
                onChange={(e) =>
                  applyValidConfig({
                    ...config,
                    audio: { ...config.audio, noteVolume: Number(e.target.value) },
                  })
                }
              />
            </div>
            <div className="field">
              <label>
                <span>BGM Volume ({audioAssets.bgm.length > 0 ? `${audioAssets.bgm.length} drop-in` : 'Procedural'})</span>
                <span>{Math.round(config.audio.bgmVolume * 100)}%</span>
              </label>
              <input
                type="range"
                min={0}
                max={1.0}
                step={0.05}
                value={config.audio.bgmVolume}
                onChange={(e) =>
                  applyValidConfig({
                    ...config,
                    audio: { ...config.audio, bgmVolume: Number(e.target.value) },
                  })
                }
              />
            </div>
          </section>
        </aside>

        {/* CENTER PANEL: Live 60fps HTML5 Canvas + Safe Zone + Transport */}
        <section className="viewport-col">
          <div className="viewport-stage">
            <div className="canvas-frame">
              <canvas
                ref={canvasRef}
                data-testid="preview-canvas"
                width={dims.width}
                height={dims.height}
              />
              {showSafeZones && (
                <div className="safe-zone-badge" data-testid="safe-zone-overlay">
                  YOUTUBE {config.format} SAFE ZONE ACTIVE (PREVIEW ONLY)
                </div>
              )}
            </div>
          </div>

          <div className="transport-bar">
            <input
              type="range"
              data-testid="timeline-scrubber"
              min={0}
              max={Math.max(0, totalFrames - 1)}
              value={currentFrame}
              onChange={(e) => handleScrub(Number(e.target.value))}
            />
            <div className="transport-controls">
              <div className="transport-group">
                <button
                  type="button"
                  className="btn btn-primary"
                  data-testid="play-pause-btn"
                  onClick={() => setIsPlaying((p) => !p)}
                >
                  {isPlaying ? 'Pause' : 'Play'}
                </button>
                <button
                  type="button"
                  className="btn"
                  data-testid="restart-btn"
                  onClick={handleRestart}
                >
                  Restart
                </button>
                <button
                  type="button"
                  className="btn"
                  data-testid="step-back-btn"
                  onClick={handleStepBack}
                >
                  Step -1
                </button>
                <button
                  type="button"
                  className="btn"
                  data-testid="step-forward-btn"
                  onClick={handleStepForward}
                >
                  Step +1
                </button>
              </div>

              <span className="frame-readout" data-testid="frame-readout">
                Frame {currentFrame} / {Math.max(0, totalFrames - 1)} ({(currentFrame / (config.fps || 60)).toFixed(2)}s)
              </span>

              <div className="transport-group">
                <label className="toggle-label">
                  <input
                    type="checkbox"
                    data-testid="safe-zone-toggle"
                    checked={showSafeZones}
                    onChange={(e) => setShowSafeZones(e.target.checked)}
                  />
                  Safe Zone Guide
                </label>
                <label className="toggle-label">
                  <input
                    type="checkbox"
                    data-testid="live-audio-toggle"
                    checked={liveAudioEnabled}
                    onChange={(e) => setLiveAudioEnabled(e.target.checked)}
                  />
                  Live Audio
                </label>
              </div>
            </div>
          </div>
        </section>

        {/* RIGHT PANEL: Long-Form Prompt Director, Presets, JSON Editor, Thumbnail, AI Generator */}
        <aside className="panel panel-right">
          <nav className="studio-quick-nav" aria-label="Studio panel jump">
            <button type="button" className="btn-pill" onClick={() => jumpToSection('studio-sec-director')}>
              🎬 Director
            </button>
            <button type="button" className="btn-pill" onClick={() => jumpToSection('studio-sec-blueprints')}>
              📚 Blueprints
            </button>
            <button type="button" className="btn-pill" onClick={() => jumpToSection('studio-sec-inspector')}>
              🎞️ Beat/Cam
            </button>
            <button type="button" className="btn-pill" onClick={() => jumpToSection('studio-sec-outputs')}>
              🎥 Outputs ({renderedOutputs.length})
            </button>
            <button type="button" className="btn-pill" onClick={() => jumpToSection('studio-sec-presets')}>
              📦 JSON
            </button>
          </nav>

          <section className="card card-director" id="studio-sec-director">
            <div className="director-header">
              <h3 className="card-title" style={{ color: '#4ae8c6' }}>
                🎬 Prompt Director
              </h3>
              <span className="director-badge">ZERO API KEY</span>
            </div>

            <div className="idea-chips">
              {DIRECTOR_STARTER_IDEAS.map((idea, idx) => (
                <button
                  key={idea.label}
                  type="button"
                  className="btn-idea"
                  data-testid={`director-idea-chip-${idx}`}
                  onClick={() => {
                    setDirectorPrompt(idea.prompt);
                    setDirectorDurationRange(idea.durationRange);
                    setDirectorRangeId(idea.rangeId);
                    setDirectorDurationSec(Math.round((idea.durationRange.minSec + idea.durationRange.maxSec) * 0.52));
                    setDirectorTemplateId(idea.templateId);
                    setDirectorFormat('16:9');
                  }}
                >
                  {idea.label}
                </button>
              ))}
            </div>

            <div className="field">
              <label htmlFor="director-prompt">
                <span>Story Prompt (VI / EN)</span>
              </label>
              <textarea
                id="director-prompt"
                data-testid="director-prompt-input"
                rows={3}
                placeholder="VD: Phiêu lưu qua làng quê, sa mạc kim tự tháp, Nam Cực băng giá và núi lửa đánh bại Vex..."
                value={directorPrompt}
                onChange={(e) => {
                  setDirectorPrompt(e.target.value);
                  setSelectedBlueprintId(null);
                }}
              />
            </div>

            <div className="field">
              <label>
                <span>Duration Range</span>
                <span style={{ color: '#fee364', fontWeight: 700 }}>
                  {directorDurationRange
                    ? `Auto ${formatTimestamp(directorDurationRange.minSec)}–${formatTimestamp(directorDurationRange.maxSec)}`
                    : `${formatTimestamp(directorDurationSec)} (${directorDurationSec}s)`}
                </span>
              </label>
              <div className="duration-pills">
                {DURATION_RANGE_PRESETS.map((preset) => (
                  <button
                    key={preset.id}
                    type="button"
                    className={`btn-pill ${directorRangeId === preset.id ? 'active' : ''}`}
                    data-testid={`director-range-pill-${preset.id}`}
                    onClick={() => {
                      setDirectorRangeId(preset.id);
                      setDirectorDurationRange({ minSec: preset.minSec, maxSec: preset.maxSec });
                      setDirectorDurationSec(Math.round((preset.minSec + preset.maxSec) * 0.5));
                      if (preset.id === 'shorts') {
                        setDirectorFormat('9:16');
                      }
                    }}
                  >
                    {preset.labelVi}
                  </button>
                ))}
              </div>
              <input
                type="range"
                data-testid="director-duration-slider"
                min={15}
                max={900}
                step={1}
                value={directorDurationSec}
                onChange={(e) => {
                  const v = Number(e.target.value);
                  if (Number.isFinite(v)) {
                    setDirectorDurationRange(null);
                    setDirectorRangeId(null);
                    setDirectorDurationSec(Math.max(15, Math.min(900, Math.round(v))));
                  }
                }}
              />
            </div>

            <div className="field-row">
              <div className="field">
                <label htmlFor="director-duration">
                  <span>Seconds</span>
                  <span>{formatTimestamp(directorDurationSec)}</span>
                </label>
                <input
                  id="director-duration"
                  data-testid="director-duration-input"
                  type="number"
                  min={15}
                  max={900}
                  step={1}
                  value={directorDurationSec}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    if (Number.isFinite(v)) {
                      setDirectorDurationRange(null);
                      setDirectorRangeId(null);
                      setDirectorDurationSec(Math.max(15, Math.min(900, Math.round(v))));
                    }
                  }}
                />
              </div>
              <div className="field">
                <label htmlFor="director-fps">Frame Rate</label>
                <select
                  id="director-fps"
                  data-testid="director-fps-select"
                  value={directorFps}
                  onChange={(e) => setDirectorFps(Number(e.target.value) === 30 ? 30 : 60)}
                >
                  <option value={60}>60 fps (Smooth)</option>
                  <option value={30}>30 fps (Fast Long)</option>
                </select>
              </div>
            </div>

            <div className="field-row">
              <div className="field">
                <label htmlFor="director-template">Template</label>
                <select
                  id="director-template"
                  data-testid="director-template-select"
                  value={directorTemplateId}
                  onChange={(e) => setDirectorTemplateId(e.target.value as TemplateId | 'auto')}
                >
                  <option value="auto">Auto (Smart)</option>
                  {(Object.keys(TEMPLATE_LABELS) as TemplateId[]).map((tid) => (
                    <option key={tid} value={tid}>
                      {TEMPLATE_LABELS[tid]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="director-scenery">Scenery</label>
                <select
                  id="director-scenery"
                  data-testid="director-scenery-select"
                  value={directorScenery}
                  onChange={(e) => setDirectorScenery(e.target.value as SceneryTheme | 'auto')}
                >
                  <option value="auto">Auto (Multi-Biome)</option>
                  {SCENERY_THEME_CATALOG.map((sc) => (
                    <option key={sc.id} value={sc.id}>
                      {sc.labelVi} ({sc.labelEn})
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="field">
              <label htmlFor="director-format">Export Format</label>
              <select
                id="director-format"
                data-testid="director-format-select"
                value={directorFormat}
                onChange={(e) => setDirectorFormat(e.target.value as VideoFormat)}
              >
                <option value="16:9">16:9 — YouTube Long-Form (1920×1080)</option>
                <option value="9:16">9:16 — YouTube Shorts / Reels (1080×1920)</option>
              </select>
            </div>

            <button
              type="button"
              className="btn-director"
              data-testid="director-compile-btn"
              disabled={directorBusy}
              onClick={handleCompileDirectorPrompt}
            >
              {directorBusy ? '⏳ Đang dựng kịch bản đa hồi...' : '⚡ Tạo Kịch Bản Video Dài Ngay'}
            </button>

            <button
              type="button"
              className="btn btn-pair"
              data-testid="director-compile-pair-btn"
              disabled={directorBusy}
              onClick={handleCompileStoryPair}
            >
              🔗 Tạo Cặp Video Dài (16:9) + Shorts (9:16)
            </button>

            {directorError && (
              <div className="validation-box err">{directorError}</div>
            )}

            {pairedStory && (
              <div className="pair-banner" data-testid="director-pair-banner">
                <div className="pair-banner-title">
                  🔗 Đồng bộ cặp <strong>{pairedStory.sharedStoryId}</strong> · {pairedStory.beatMap.length} synced beats
                </div>
                <div className="pair-banner-meta">
                  Long ↔ Shorts: {pairedStory.longForm.config.youtubeMeta?.relatedVideoTitle || pairedStory.shorts.config.title}
                </div>
                <div className="pair-banner-actions">
                  <button
                    type="button"
                    className={`btn btn-chip ${config.id === pairedStory.longForm.config.id ? 'btn-primary' : ''}`}
                    data-testid="pair-switch-long-btn"
                    onClick={() => handleSwitchPairedFormat('16:9')}
                  >
                    📺 Xem Long 16:9 ({pairedStory.longForm.config.durationSec}s)
                  </button>
                  <button
                    type="button"
                    className={`btn btn-chip ${config.id === pairedStory.shorts.config.id ? 'btn-primary' : ''}`}
                    data-testid="pair-switch-shorts-btn"
                    onClick={() => handleSwitchPairedFormat('9:16')}
                  >
                    📱 Xem Shorts 9:16 ({pairedStory.shorts.config.durationSec}s)
                  </button>
                </div>
              </div>
            )}

            {directorSummary && (
              <div className="director-summary" data-testid="director-status-banner">
                <strong>✓ Đã dựng kịch bản:</strong> {directorSummary.templateId} ·{' '}
                {directorSummary.formattedDuration} ({directorSummary.durationSec}s) @ {directorSummary.fps}fps ·{' '}
                {directorSummary.estimatedChapters} phân cảnh · {directorSummary.sceneries.length} bối cảnh
              </div>
            )}

            {chapterOutline.length > 0 && (
              <details
                className="chapter-details"
                open={chaptersOpen}
                onToggle={(e) => setChaptersOpen((e.target as HTMLDetailsElement).open)}
              >
                <summary>
                  📑 Chapter Timeline Outline ({chapterOutline.length} phân cảnh — Click để tua nhanh)
                </summary>
                <div className="chapter-list" data-testid="director-chapter-list">
                  {chapterOutline.map((ch) => (
                    <button
                      key={`${ch.index}-${ch.timeSec}`}
                      type="button"
                      className="chapter-item"
                      data-testid="director-chapter-item"
                      onClick={() => handleScrub(Math.round(ch.timeSec * (config.fps || 60)))}
                    >
                      <span className="chapter-ts">{ch.timestamp}</span>
                      <span className="chapter-title">{ch.title}</span>
                      {ch.scenery && <span className="chapter-scenery">{ch.scenery}</span>}
                    </button>
                  ))}
                </div>
              </details>
            )}
          </section>

          <section className="card card-blueprints" id="studio-sec-blueprints" data-testid="blueprint-browser-card">
            <div className="director-header">
              <h3 className="card-title" style={{ color: '#bae6fd' }}>
                📚 Blueprint Library ({blueprintCounts.total} Kịch Bản)
              </h3>
              <span className="director-badge">{filteredBlueprints.length} MATCH</span>
            </div>

            <div className="duration-pills">
              <button
                type="button"
                className={`btn-pill ${blueprintFilterFormat === 'all' ? 'active' : ''}`}
                data-testid="blueprint-filter-all"
                onClick={() => setBlueprintFilterFormat('all')}
              >
                Tất cả ({blueprintCounts.total})
              </button>
              <button
                type="button"
                className={`btn-pill ${blueprintFilterFormat === '16:9' ? 'active' : ''}`}
                data-testid="blueprint-filter-long"
                onClick={() => setBlueprintFilterFormat('16:9')}
              >
                Long-Form 16:9 ({blueprintCounts.longForm})
              </button>
              <button
                type="button"
                className={`btn-pill ${blueprintFilterFormat === '9:16' ? 'active' : ''}`}
                data-testid="blueprint-filter-shorts"
                onClick={() => setBlueprintFilterFormat('9:16')}
              >
                Shorts 9:16 ({blueprintCounts.shorts})
              </button>
            </div>

            <div className="field-row">
              <div className="field">
                <label htmlFor="blueprint-archetype">Archetype</label>
                <select
                  id="blueprint-archetype"
                  data-testid="blueprint-archetype-select"
                  value={blueprintFilterArchetype}
                  onChange={(e) => setBlueprintFilterArchetype(e.target.value as 'all' | StoryArchetype)}
                >
                  <option value="all">Tất cả Archetypes (11)</option>
                  {(Object.keys(ARCHETYPE_LABELS) as StoryArchetype[]).map((arch) => (
                    <option key={arch} value={arch}>
                      {ARCHETYPE_LABELS[arch]}
                    </option>
                  ))}
                </select>
              </div>
              <div className="field">
                <label htmlFor="blueprint-search">Tìm kiếm</label>
                <input
                  id="blueprint-search"
                  data-testid="blueprint-search-input"
                  type="text"
                  placeholder="vault, heist, volcano..."
                  value={blueprintSearch}
                  onChange={(e) => setBlueprintSearch(e.target.value)}
                />
              </div>
            </div>

            <div className="blueprint-list" data-testid="blueprint-list">
              {filteredBlueprints.map((bp) => (
                <button
                  key={bp.id}
                  type="button"
                  className={`blueprint-item ${selectedBlueprintId === bp.id ? 'active' : ''}`}
                  data-testid="blueprint-item"
                  onClick={() => handleSelectBlueprint(bp)}
                >
                  <div className="blueprint-item-top">
                    <span className={`bp-format-tag ${bp.format === '16:9' ? 'long' : 'short'}`}>{bp.format}</span>
                    <span className="bp-template-tag">{bp.recommendedTemplate.split('_')[0]}</span>
                    <span className="bp-title">{bp.titleVi || bp.titleEn}</span>
                  </div>
                  <div className="blueprint-item-meta">
                    <span>{bp.archetype}</span>
                    <span>
                      {formatTimestamp(bp.naturalDurationSec)} · {bp.beats.length} beats
                    </span>
                  </div>
                </button>
              ))}
              {filteredBlueprints.length === 0 && (
                <div className="blueprint-empty">Không tìm thấy kịch bản phù hợp bộ lọc.</div>
              )}
            </div>
          </section>

          <section className="card card-beat-inspector" id="studio-sec-inspector" data-testid="beat-inspector-card">
            <div className="director-header">
              <h3 className="card-title" style={{ color: '#fee364' }}>
                🎞️ Storyboard Beat Inspector ({storyboardBeats.length})
              </h3>
              <span className="director-badge">2-WAY SYNC</span>
            </div>

            <div className="beat-list" data-testid="beat-inspector-list">
              {storyboardBeats.map((b) => (
                <button
                  key={`${b.index}-${b.label}`}
                  type="button"
                  className={`beat-item ${b.index === activeBeatIdx ? 'active' : ''}`}
                  data-testid="beat-inspector-item"
                  onClick={() => {
                    setSelectedBeatIdx(b.index);
                    handleScrub(Math.round(b.startSec * (config.fps || 60)));
                  }}
                >
                  <span className="chapter-ts">{formatTimestamp(Math.round(b.startSec))}</span>
                  <span className="beat-label">{b.label}</span>
                  <span className="chapter-title">{b.title}</span>
                  {b.scenery && <span className="chapter-scenery">{b.scenery}</span>}
                </button>
              ))}
            </div>

            {activeBeat && (
              <div className="beat-editor-box">
                <div className="field">
                  <label htmlFor="beat-editor-title">
                    <span>Beat Title ({activeBeat.label})</span>
                    <span>{activeBeat.durationSec}s</span>
                  </label>
                  <input
                    id="beat-editor-title"
                    data-testid="beat-editor-title"
                    type="text"
                    value={activeBeat.title}
                    onChange={(e) => handlePatchBeat({ title: e.target.value })}
                  />
                </div>
                <div className="field">
                  <label htmlFor="beat-editor-subtitle">Subtitle / Narration / Hint</label>
                  <input
                    id="beat-editor-subtitle"
                    data-testid="beat-editor-subtitle"
                    type="text"
                    disabled={!activeBeat.canEditSubtitle}
                    value={activeBeat.subtitleOrNarration}
                    onChange={(e) => handlePatchBeat({ subtitleOrNarration: e.target.value })}
                  />
                </div>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor="beat-editor-scenery">Scenery Theme</label>
                    <select
                      id="beat-editor-scenery"
                      data-testid="beat-editor-scenery"
                      disabled={!activeBeat.canEditScenery}
                      value={activeBeat.scenery}
                      onChange={(e) => handlePatchBeat({ scenery: e.target.value as SceneryTheme })}
                    >
                      {activeBeat.scenery === '' && <option value="">(Theme default)</option>}
                      {SCENERY_THEME_CATALOG.map((sc) => (
                        <option key={sc.id} value={sc.id}>
                          {sc.labelEn}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="beat-editor-variant">Cutaway Variant</label>
                    <select
                      id="beat-editor-variant"
                      data-testid="beat-editor-variant"
                      disabled={!activeBeat.canEditScenery}
                      value={activeBeat.sceneryVariant}
                      onChange={(e) => handlePatchBeat({ sceneryVariant: e.target.value as SceneryVariant | '' })}
                    >
                      <option value="">(None — Scenery Theme)</option>
                      {SCENERY_VARIANTS.map((v) => (
                        <option key={v} value={v}>
                          {v}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
                <div className="field-row">
                  <div className="field">
                    <label htmlFor="beat-editor-prop">Primary Prop / Weapon</label>
                    <select
                      id="beat-editor-prop"
                      data-testid="beat-editor-prop"
                      disabled={!activeBeat.canEditProp}
                      value={activeBeat.propId}
                      onChange={(e) => handlePatchBeat({ propId: e.target.value as PropId | '' })}
                    >
                      <option value="">(None)</option>
                      {(config.templateId === 'T2_ShortsMultiplier' ? ALL_WEAPON_IDS : ALL_PROP_IDS).map((pid) => (
                        <option key={pid} value={pid}>
                          {pid}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="field">
                    <label htmlFor="beat-editor-duration">Duration (sec)</label>
                    <input
                      id="beat-editor-duration"
                      data-testid="beat-editor-duration"
                      type="number"
                      min={0.5}
                      max={300}
                      step={0.5}
                      disabled={!activeBeat.canEditTiming}
                      value={activeBeat.durationSec}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (Number.isFinite(v) && v >= 0.5 && v <= 300) {
                          handlePatchBeat({ durationSec: v });
                        }
                      }}
                    />
                  </div>
                </div>
                {activeBeat.canEditCinema && (
                  <>
                    <div className="field-row">
                      <div className="field">
                        <label htmlFor="beat-editor-hud">HUD Mode</label>
                        <select
                          id="beat-editor-hud"
                          data-testid="beat-editor-hud"
                          value={activeBeat.hudStyle ?? 'classic'}
                          onChange={(e) => handlePatchBeat({ hudStyle: e.target.value as HudStyle })}
                        >
                          {ALL_HUD_STYLES.map((hs) => (
                            <option key={hs} value={hs}>
                              {hs}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div className="field">
                        <label htmlFor="beat-editor-shot">Camera Shot</label>
                        <select
                          id="beat-editor-shot"
                          data-testid="beat-editor-shot"
                          value={activeBeat.cameraShot ?? ''}
                          onChange={(e) =>
                            handlePatchBeat({ cameraShot: e.target.value as CameraShotType | '' })
                          }
                        >
                          <option value="">(Auto)</option>
                          {ALL_CAMERA_SHOTS.map((cs) => (
                            <option key={cs} value={cs}>
                              {cs}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="field-row">
                      <div className="field">
                        <label htmlFor="beat-editor-tether">Tethered Zoom Cam</label>
                        <select
                          id="beat-editor-tether"
                          data-testid="beat-editor-tether"
                          value={activeBeat.tetheredCam ?? ''}
                          onChange={(e) =>
                            handlePatchBeat({
                              tetheredCam: e.target.value as 'none' | 'hero' | 'villain' | 'both' | '',
                            })
                          }
                        >
                          <option value="">(Auto)</option>
                          <option value="none">none</option>
                          <option value="hero">hero (Pip)</option>
                          <option value="villain">villain (Vex)</option>
                          <option value="both">both</option>
                        </select>
                      </div>
                      <div className="field">
                        <label htmlFor="beat-editor-hero-mat">Hero Material</label>
                        <select
                          id="beat-editor-hero-mat"
                          data-testid="beat-editor-hero-mat"
                          value={activeBeat.heroMaterial ?? 'none'}
                          onChange={(e) =>
                            handlePatchBeat({ heroMaterial: e.target.value as CharacterMaterialEffect })
                          }
                        >
                          {ALL_MATERIAL_EFFECTS.map((m) => (
                            <option key={m} value={m}>
                              {m}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                    <div className="field">
                      <label htmlFor="beat-editor-villain-mat">Villain Material / Karma Morph</label>
                      <select
                        id="beat-editor-villain-mat"
                        data-testid="beat-editor-villain-mat"
                        value={activeBeat.villainMaterial ?? 'none'}
                        onChange={(e) =>
                          handlePatchBeat({ villainMaterial: e.target.value as CharacterMaterialEffect })
                        }
                      >
                        {ALL_MATERIAL_EFFECTS.map((m) => (
                          <option key={m} value={m}>
                            {m}
                          </option>
                        ))}
                      </select>
                    </div>
                  </>
                )}
              </div>
            )}
          </section>

          <section className="card" id="studio-sec-outputs" data-testid="outputs-gallery-card">
            <div className="director-header">
              <h3 className="card-title" style={{ color: '#4ae8c6' }}>
                🎥 Rendered Video Library ({renderedOutputs.length})
              </h3>
              <button
                type="button"
                className="btn btn-chip"
                data-testid="outputs-refresh-btn"
                onClick={refreshOutputs}
              >
                ↻ Refresh
              </button>
            </div>

            {renderedOutputs.length === 0 ? (
              <div className="blueprint-empty">
                Chưa có video render trong thư mục output/. Bấm Render MP4 bên dưới để tạo video mới.
              </div>
            ) : (
              <div className="outputs-list" data-testid="outputs-list">
                {renderedOutputs.map((out) => (
                  <button
                    key={out.name}
                    type="button"
                    className={`output-item ${selectedOutput?.name === out.name ? 'active' : ''}`}
                    data-testid="output-gallery-item"
                    onClick={() => handleSelectOutputItem(out)}
                  >
                    {out.thumbnailUrl ? (
                      <img className="output-thumb-mini" src={out.thumbnailUrl} alt={out.name} />
                    ) : (
                      <div className="output-thumb-mini" />
                    )}
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div className="bp-title">{out.title || out.name}</div>
                      <div className="blueprint-item-meta">
                        <span>
                          {out.format ?? 'MP4'} · {out.durationSec ? formatTimestamp(Math.round(out.durationSec)) : '—'}
                        </span>
                        <span>{out.sizeBytes > 0 ? `${(out.sizeBytes / (1024 * 1024)).toFixed(1)} MB` : 'thumb'}</span>
                      </div>
                    </div>
                  </button>
                ))}
              </div>
            )}

            {selectedOutput && (
              <div className="output-player-box" data-testid="output-player-box">
                {selectedOutput.videoUrl && (
                  <video
                    key={selectedOutput.videoUrl}
                    className="output-video-el"
                    data-testid="output-video-player"
                    controls
                    preload="metadata"
                    poster={selectedOutput.thumbnailUrl}
                    src={selectedOutput.videoUrl}
                  />
                )}
                <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                  {presets.some((p) => p.id === selectedOutput.name) && (
                    <button
                      type="button"
                      className="btn btn-chip btn-primary"
                      data-testid="output-load-preset-btn"
                      onClick={() => handlePresetSelect(selectedOutput.name)}
                    >
                      Load Script to Editor
                    </button>
                  )}
                  {selectedOutput.videoUrl && (
                    <a className="btn btn-chip" href={selectedOutput.videoUrl} target="_blank" rel="noreferrer">
                      Open MP4
                    </a>
                  )}
                  {selectedOutput.thumbnailUrl && (
                    <a className="btn btn-chip" href={selectedOutput.thumbnailUrl} target="_blank" rel="noreferrer">
                      Thumbnail
                    </a>
                  )}
                </div>
                {selectedOutputChapters && (
                  <pre className="chapters-preview" data-testid="output-chapters-preview">
                    {selectedOutputChapters}
                  </pre>
                )}
              </div>
            )}
          </section>

          <section className="card" id="studio-sec-presets">
            <h3 className="card-title">5. Presets & Episode JSON Script</h3>
            <div className="field">
              <label htmlFor="preset-select">Episode Preset Library</label>
              <select
                id="preset-select"
                data-testid="preset-select"
                value={selectedPresetId}
                onChange={(e) => handlePresetSelect(e.target.value)}
              >
                {presets.map((pr) => (
                  <option key={pr.id} value={pr.id}>
                    {pr.name}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label htmlFor="json-editor">Episode JSON (v1.0)</label>
              <textarea
                id="json-editor"
                data-testid="json-editor"
                className="mono"
                rows={10}
                value={jsonText}
                onChange={(e) => handleJsonEditorChange(e.target.value)}
              />
            </div>
            <div style={{ display: 'flex', gap: 8 }}>
              <button
                type="button"
                className="btn btn-primary"
                data-testid="validate-json-btn"
                onClick={handleValidateClick}
              >
                Validate JSON
              </button>
              <button
                type="button"
                className="btn"
                data-testid="generate-thumbnail-btn"
                disabled={!jsonValid || thumbBusy}
                onClick={handleGenerateThumbnail}
              >
                {thumbBusy ? 'Generating...' : 'Generate Thumbnail Preview'}
              </button>
            </div>
            <div
              className={`validation-box ${jsonValid ? 'ok' : 'err'}`}
              data-testid="validation-status"
            >
              <div>{validationMessage}</div>
              {validationErrors.slice(0, 4).map((er, i) => (
                <div key={i}>
                  • {er.path}: {er.message}
                </div>
              ))}
            </div>
            {thumbnailDataUrl && (
              <img
                className="thumb-preview"
                data-testid="thumbnail-preview-img"
                src={thumbnailDataUrl}
                alt="1280x720 YouTube Thumbnail Preview"
              />
            )}
          </section>

          <section className="card">
            <h3 className="card-title">6. AI Episode JSON Generator</h3>
            <div className="field">
              <label htmlFor="ai-topic">Episode Idea / Topic</label>
              <input
                id="ai-topic"
                data-testid="ai-topic-input"
                type="text"
                value={aiTopic}
                onChange={(e) => setAiTopic(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="btn"
              data-testid="ai-build-prompt-btn"
              onClick={handleBuildAiPrompt}
            >
              Build Zero-Key Master Prompt
            </button>
            <textarea
              data-testid="ai-prompt-output"
              className="mono"
              rows={3}
              readOnly
              placeholder="Generated schema-aware LLM prompt appears here..."
              value={aiPromptOutput}
            />
            <div className="field">
              <label htmlFor="ai-paste">Paste LLM JSON Output (strips ```json fences)</label>
              <textarea
                id="ai-paste"
                data-testid="ai-paste-input"
                className="mono"
                rows={3}
                placeholder="Paste raw or ```json fenced output here..."
                value={aiPasteText}
                onChange={(e) => setAiPasteText(e.target.value)}
              />
            </div>
            <button
              type="button"
              className="btn btn-primary"
              data-testid="ai-import-btn"
              onClick={handleImportAiPaste}
            >
              Import Pasted JSON
            </button>

            <div className="field-row" style={{ marginTop: 4 }}>
              <div className="field">
                <label htmlFor="ai-provider">Optional API</label>
                <select
                  id="ai-provider"
                  data-testid="ai-provider-select"
                  value={aiProvider}
                  onChange={(e) => setAiProvider(e.target.value as 'gemini' | 'openai')}
                >
                  <option value="gemini">Google Gemini</option>
                  <option value="openai">OpenAI</option>
                </select>
              </div>
              <div className="field">
                <label htmlFor="ai-apikey">API Key (Memory Only)</label>
                <input
                  id="ai-apikey"
                  data-testid="ai-apikey-input"
                  type="password"
                  autoComplete="off"
                  placeholder="Optional..."
                  value={aiApiKey}
                  onChange={(e) => setAiApiKey(e.target.value)}
                />
              </div>
            </div>
            <button
              type="button"
              className="btn"
              data-testid="ai-generate-btn"
              disabled={aiBusy}
              onClick={handleGenerateViaAiApi}
            >
              {aiBusy ? 'Generating via AI...' : 'Generate Episode via API'}
            </button>
            {aiStatusMsg && (
              <div style={{ fontSize: 11, color: '#94a3b8' }}>{aiStatusMsg}</div>
            )}
          </section>
        </aside>
      </main>

      {/* BOTTOM EXPORT BAR */}
      <footer className="export-bar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <button
            type="button"
            className="btn btn-render"
            data-testid="render-mp4-btn"
            disabled={!jsonValid || isRendering}
            onClick={handleStartRender}
          >
            {isRendering ? 'Rendering...' : `Render MP4 (${config.fps}fps + Audio)`}
          </button>
          {isRendering && (
            <button
              type="button"
              className="btn btn-danger"
              data-testid="cancel-render-btn"
              onClick={handleCancelRender}
            >
              Cancel
            </button>
          )}
        </div>

        <div className="progress-wrap">
          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11 }}>
            <span data-testid="render-status-text">
              {renderJob.status === 'idle'
                ? `Ready (${dims.width}×${dims.height} @ ${config.fps}fps · ${totalFrames} frames)`
                : renderJob.status === 'completed'
                  ? `Completed: ${renderJob.episodeName} (${renderJob.totalFrames}/${renderJob.totalFrames} frames · 100%)`
                  : renderJob.status === 'failed'
                    ? `Failed: ${renderJob.error ?? 'Unknown error'}`
                    : renderJob.status === 'cancelled'
                      ? 'Cancelled'
                      : `Stage: ${renderJob.stage === 'completed' ? 'finalizing' : renderJob.stage} · frame ${renderJob.currentFrame} / ${renderJob.totalFrames} (${renderJob.percent}% · ETA ${renderJob.etaSec}s)`}
            </span>
          </div>
          <div
            className="progress-track"
            data-testid="render-progress-bar"
            role="progressbar"
            aria-valuenow={renderJob.percent}
            aria-valuemin={0}
            aria-valuemax={100}
          >
            <div className="progress-fill" style={{ width: `${renderJob.percent}%` }} />
          </div>
        </div>

        <div className="output-links" data-testid="render-output-links">
          {renderJob.outputs?.videoUrl && (
            <a href={renderJob.outputs.videoUrl} target="_blank" rel="noreferrer">
              video.mp4
            </a>
          )}
          {renderJob.outputs?.thumbnailUrl && (
            <a href={renderJob.outputs.thumbnailUrl} target="_blank" rel="noreferrer">
              thumbnail.png
            </a>
          )}
          {renderJob.outputs?.metadataUrl && (
            <a href={renderJob.outputs.metadataUrl} target="_blank" rel="noreferrer">
              metadata.json
            </a>
          )}
          {renderJob.outputs?.chaptersUrl && (
            <a href={renderJob.outputs.chaptersUrl} target="_blank" rel="noreferrer">
              chapters.txt
            </a>
          )}
        </div>
      </footer>
    </div>
  );
}
