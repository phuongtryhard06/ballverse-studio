import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { createCanvas } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import { DirectorCamera, renderHud } from '../src/engine/CameraAndHUD';
import { DEFAULT_DESIGN_TOKENS, getSafeZonesForFormat, rectToPixels } from '../src/engine/designTokens';
import { registerNodeFonts } from '../src/engine/fonts';
import { compileLongFormPromptWithSummary } from '../src/engine/PromptDirector';
import { isIndustrialScenery } from '../src/engine/SceneryEngine';
import { createSimulationEngine, getBuiltinPresets } from '../src/engine/templates';
import { T9LongStoryAdventureMovieEngine } from '../src/engine/templates/T9_LongStoryAdventureMovie';
import { computeCameraBleedPx, solveBeatActionPose } from '../src/engine/templates/beatChoreography';
import { mapDramaEnvironmentToScenery } from '../src/engine/templates/T3_ShortsDrama3Part';
import {
  FIXED_DT,
  type Canvas2DLike,
  type DramaEnvironment,
  type EpisodeConfig,
  type T5SolutionType,
} from '../src/engine/types';

const PROJECT_ROOT = path.resolve(import.meta.dirname, '..');

function sha256(buf: Buffer | Uint8Array): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

function listTsFilesRecursive(dir: string): string[] {
  const out: string[] = [];
  if (!fs.existsSync(dir)) return out;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      out.push(...listTsFilesRecursive(full));
    } else if (entry.isFile() && entry.name.endsWith('.ts')) {
      out.push(full);
    }
  }
  return out;
}

describe('Milestone M10 Worker 2 — Grounded StoryBeatSpec Acting, Camera Sync, Foreground, Hazard Guard & HUD Fade', () => {
  it('solves all 12 BeatStageActions deterministically on grounded floorY with physical rolling & prop interaction', () => {
    const actions = [
      'enter_left',
      'walk_to_prop',
      'operate_prop',
      'transform_env',
      'dodge_obstacle',
      'disguise_scan',
      'split_multiply',
      'chase_across',
      'elevator_transit',
      'reaction_cutaway',
      'karma_backfire',
      'twist_reveal',
    ] as const;

    const floorY = 820;
    const heroR = 54;
    const villainR = 60;
    const signatures = new Set<string>();

    for (const action of actions) {
      const early = solveBeatActionPose(action, {
        beatLocalT: 0.12,
        floorY,
        arenaW: 1920,
        arenaH: 1080,
        heroR,
        villainR,
        heroStart: { x: 380, y: floorY - heroR },
        heroEnd: { x: 960, y: floorY - heroR },
        villainStart: { x: 1450, y: floorY - villainR },
        villainEnd: { x: 1520, y: floorY - villainR },
        propPos: { x: 880, y: floorY - 56 },
      });
      const mid = solveBeatActionPose(action, {
        beatLocalT: 0.5,
        floorY,
        arenaW: 1920,
        arenaH: 1080,
        heroR,
        villainR,
        heroStart: { x: 380, y: floorY - heroR },
        heroEnd: { x: 960, y: floorY - heroR },
        villainStart: { x: 1450, y: floorY - villainR },
        villainEnd: { x: 1520, y: floorY - villainR },
        propPos: { x: 880, y: floorY - 56 },
      });
      const late = solveBeatActionPose(action, {
        beatLocalT: 0.92,
        floorY,
        arenaW: 1920,
        arenaH: 1080,
        heroR,
        villainR,
        heroStart: { x: 380, y: floorY - heroR },
        heroEnd: { x: 960, y: floorY - heroR },
        villainStart: { x: 1450, y: floorY - villainR },
        villainEnd: { x: 1520, y: floorY - villainR },
        propPos: { x: 880, y: floorY - 56 },
      });

      expect(late.heroPos.y).toBeLessThanOrEqual(floorY - heroR + 0.01);
      expect(late.villainPos.y).toBeLessThanOrEqual(floorY - villainR + 0.01);

      if (action === 'disguise_scan') {
        expect(mid.heroHiddenInCrate).toBe(true);
      }
      if (action === 'operate_prop' || action === 'twist_reveal') {
        expect(late.propState).toBeGreaterThan(0.9);
      }
      if (action === 'dodge_obstacle') {
        expect(mid.heroPos.y).toBeLessThan(floorY - heroR - 40);
        expect(late.heroPos.y).toBeCloseTo(floorY - heroR, 1);
      }
      if (action === 'karma_backfire') {
        expect(mid.villainPos.y).toBeLessThan(floorY - villainR - 30);
        expect(mid.villainRot).toBeGreaterThan(1);
      }

      signatures.add(
        `${Math.round(early.heroPos.x)},${Math.round(mid.heroPos.x)},${Math.round(mid.heroPos.y)},${Math.round(mid.villainPos.x)},${Math.round(mid.villainPos.y)},${mid.propState.toFixed(2)},${mid.heroHiddenInCrate}`,
      );
    }

    expect(signatures.size).toBeGreaterThanOrEqual(10);

    const cam = new DirectorCamera();
    cam.x = -140;
    cam.zoom = 0.85;
    const bleed = computeCameraBleedPx(cam, 1920, 1080);
    expect(bleed).toBeGreaterThanOrEqual(64);
    expect(bleed).toBeLessThanOrEqual(240);
  });

  it('executes all 8 T5SolutionType behaviors with distinct trajectories, prop states, and rendered frames', async () => {
    await registerNodeFonts();
    const base = getBuiltinPresets().find((p) => p.templateId === 'T5_Long12StagesHeist')!.config;
    const solutions: T5SolutionType[] = [
      'bounce_over',
      'squeeze_under',
      'brik_smash',
      'parachute_drift',
      'donut_bait',
      'button_accident',
      'disguise',
      'ricochet',
    ];

    const frameHashes = new Set<string>();
    const heroStates = new Set<string>();

    for (const sol of solutions) {
      const cfg: EpisodeConfig = {
        ...base,
        format: '16:9',
        durationSec: 6,
        fps: 30,
        params: {
          theme: 'security_vault',
          overviewDurationSec: 0,
          splitScreenEnabled: false,
          stages: [
            {
              stageNumber: 1,
              name: `Stage ${sol}`,
              obstacleProp: 'laser_beam',
              solutionType: sol,
              setupCaption: `SETUP ${sol}`,
              solutionCaption: `SOLVE ${sol}`,
              heroExpression: 'happy',
              villainReaction: 'panic',
              accentColor: '#38BDF8',
              mapPos: { x: 0.5, y: 0.5 },
            },
          ],
          secretReveal: {
            title: 'SECRET',
            prop: 'star_donut',
            caption: 'DONE',
            villainExpression: 'crying',
            heroExpression: 'eating',
          },
        },
      };

      const eng = createSimulationEngine('T5_Long12StagesHeist');
      eng.init(cfg.seed, cfg);
      // Step to ~45% of stage (peak of 'solution' beat: 2.5s out of 5.04s stage)
      const targetFrames = Math.round(2.4 * 30);
      for (let f = 0; f < targetFrames; f += 1) {
        eng.step(1 / 30);
      }

      const priv = eng as unknown as {
        heroPos: { x: number; y: number };
        villainPos: { x: number; y: number };
        heroHiddenInCrate: boolean;
        heroParachuteActive: boolean;
        heroSquashY: number;
      };
      heroStates.add(
        `${Math.round(priv.heroPos.x / 10)},${Math.round(priv.heroPos.y / 10)},${Math.round(priv.villainPos.x / 10)},${priv.heroHiddenInCrate},${priv.heroParachuteActive},${priv.heroSquashY.toFixed(1)}`,
      );

      const canvas = createCanvas(480, 270);
      eng.render(canvas.getContext('2d') as unknown as Canvas2DLike, 480, 270, { showSafeZones: false });
      frameHashes.add(sha256(canvas.data()));
    }

    expect(heroStates.size).toBeGreaterThanOrEqual(7);
    expect(frameHashes.size).toBe(8);
  });

  it('maps T3 DramaEnvironments to M9 SceneryVariants, shifts camera.targetX via cameraFocus, and omits empty hookText', async () => {
    await registerNodeFonts();
    const expected: Record<DramaEnvironment, { theme: string; variant?: string }> = {
      cozy_house: { theme: 'sunny_village', variant: 'cozy_living_room' },
      birthday_room: { theme: 'sunny_village', variant: 'party_room' },
      prison_cell: { theme: 'concrete_vault', variant: 'prison_cell' },
      rainy_street: { theme: 'night_yard', variant: 'rainy_suburb' },
      sunny_park: { theme: 'sunny_village', variant: 'picnic_meadow' },
      luxury_mansion: { theme: 'treasure_vault', variant: undefined },
    };

    for (const [env, exp] of Object.entries(expected)) {
      const mapped = mapDramaEnvironmentToScenery(env as DramaEnvironment);
      expect(mapped.theme).toBe(exp.theme);
      expect(mapped.variant).toBe(exp.variant);
    }

    const base = getBuiltinPresets().find((p) => p.templateId === 'T3_ShortsDrama3Part')!.config;
    const makeFocusCfg = (cameraFocus: 'hero' | 'villain' | 'center'): EpisodeConfig => ({
      ...base,
      format: '16:9',
      durationSec: 4,
      fps: 30,
      hookText: '',
      params: {
        partNumber: 1,
        seriesTitle: 'FOCUS TEST',
        scenes: [
          {
            id: 's1',
            environment: 'prison_cell',
            weather: 'clear',
            startSec: 0,
            endSec: 4,
            beats: [
              {
                timeSec: 0,
                durationSec: 4,
                caption: 'PRISON CELL',
                heroTarget: { x: 0.25, y: 0.65 },
                villainTarget: { x: 0.8, y: 0.65 },
                heroExpression: 'surprised',
                villainExpression: 'evil',
                cameraFocus,
                stageAction: 'reaction_cutaway',
              },
            ],
          },
        ],
      },
    });

    const eHero = createSimulationEngine('T3_ShortsDrama3Part');
    const eVil = createSimulationEngine('T3_ShortsDrama3Part');
    eHero.init(1, makeFocusCfg('hero'));
    eVil.init(1, makeFocusCfg('villain'));
    for (let i = 0; i < 30; i += 1) {
      eHero.step(1 / 30);
      eVil.step(1 / 30);
    }
    const camHero = (eHero as unknown as { camera: DirectorCamera }).camera;
    const camVil = (eVil as unknown as { camera: DirectorCamera }).camera;
    expect(camHero.targetX).toBeLessThan(-40);
    expect(camVil.targetX).toBeGreaterThan(40);
  });

  it('renders T6 chapters with non-uniform multi-scenery backgrounds instead of uniform deep_space_glass', async () => {
    await registerNodeFonts();
    const compiled = compileLongFormPromptWithSummary({
      prompt: 'Pip eats everything from micro crystals to cosmic infinity',
      templateId: 'T6_LongSizeComparison',
      format: '16:9',
      durationSec: 36,
      fps: 30,
      seed: 606,
    });
    const eng = createSimulationEngine('T6_LongSizeComparison');
    eng.init(compiled.config.seed, compiled.config);

    // Inspect normalized items scenery diversity
    const items = (eng as unknown as { params: { items: Array<{ scenery: string }> } }).params.items;
    const uniqueSceneries = new Set(items.map((it) => it.scenery));
    expect(uniqueSceneries.size).toBeGreaterThanOrEqual(4);
    expect(uniqueSceneries.has('laser_lab')).toBe(true);
    expect(uniqueSceneries.has('sunny_village')).toBe(true);
    expect(uniqueSceneries.has('neon_cyber_city')).toBe(true);
    expect(uniqueSceneries.has('deep_space_glass')).toBe(true);
  });

  it('keeps T9 actors grounded at floorY - r on legacy floating coords and visibly renders act.narrationSubtitle', async () => {
    await registerNodeFonts();
    const base = getBuiltinPresets().find((p) => p.templateId === 'T9_LongStoryAdventureMovie')!.config;
    const cfg: EpisodeConfig = {
      ...base,
      format: '16:9',
      durationSec: 12,
      fps: 30,
      hookText: '',
      params: {
        movieTitle: 'GROUNDING & SUBTITLE TEST',
        logline: 'Test grounding and narrationSubtitle',
        showCinematicBars: false,
        endingCardText: 'END',
        acts: [
          {
            actNumber: 1,
            title: 'Village Walk',
            locationLabel: 'SUNNY VILLAGE',
            scenery: 'sunny_village',
            weather: 'clear',
            transitionIn: 'none',
            durationSec: 12,
            bgmMood: 'playful',
            narrationSubtitle: 'NARRATION SUBTITLE MUST BE VISIBLE HERE!',
            beats: [
              {
                offsetRatio: 0,
                caption: '',
                action: 'travel',
                // Deliberately pass legacy high y=0.55 to verify floorY - r clamping
                heroPos: { x: 0.35, y: 0.55 },
                villainPos: { x: 0.72, y: 0.54 },
                heroExpression: 'happy',
                villainExpression: 'evil',
              },
            ],
          },
        ],
      },
    };

    const eng = createSimulationEngine('T9_LongStoryAdventureMovie');
    eng.init(cfg.seed, cfg);
    for (let f = 0; f < 90; f += 1) {
      eng.step(1 / 30);
    }
    const priv = eng as unknown as {
      heroPos: { x: number; y: number };
      villainPos: { x: number; y: number };
    };
    const expectedFloorY = 1080 * 0.76;
    const heroR = 62;
    const villainR = heroR * 1.12;
    expect(priv.heroPos.y).toBeCloseTo(expectedFloorY - heroR, 1);
    expect(priv.villainPos.y).toBeCloseTo(expectedFloorY - villainR, 1);

    // Compare rendered frame with narrationSubtitle vs empty narrationSubtitle to prove subtitle pixels draw!
    const cWithSub = createCanvas(640, 360);
    eng.render(cWithSub.getContext('2d') as unknown as Canvas2DLike, 640, 360, { showSafeZones: false });

    const cfgNoSub: EpisodeConfig = {
      ...cfg,
      params: {
        ...(cfg.params as Record<string, unknown>),
        acts: [
          {
            ...((cfg.params as { acts: Array<Record<string, unknown>> }).acts[0]!),
            narrationSubtitle: '   ',
          },
        ],
      },
    };
    const engNoSub = createSimulationEngine('T9_LongStoryAdventureMovie');
    engNoSub.init(cfgNoSub.seed, cfgNoSub);
    for (let f = 0; f < 90; f += 1) {
      engNoSub.step(1 / 30);
    }
    const cNoSub = createCanvas(640, 360);
    engNoSub.render(cNoSub.getContext('2d') as unknown as Canvas2DLike, 640, 360, { showSafeZones: false });

    expect(Buffer.from(cWithSub.data()).equals(Buffer.from(cNoSub.data()))).toBe(false);
  });

  it('guards drawHazardStripe in T7-T10 via isIndustrialScenery (no yellow-black floor stripe outdoors)', async () => {
    await registerNodeFonts();
    const baseT7 = getBuiltinPresets().find((p) => p.templateId === 'T7_Long100DoorsEscape')!.config;
    const makeT7 = (scenery: 'sunny_village' | 'concrete_vault'): EpisodeConfig => ({
      ...baseT7,
      format: '16:9',
      durationSec: 8,
      fps: 30,
      hookText: '',
      params: {
        facilityTitle: 'GUARD CHECK',
        totalDoorsLabel: 10,
        towerCutawayEnabled: false,
        finalVaultRewardProp: 'star_donut',
        finalRevealCaption: 'DONE',
        rooms: [
          {
            roomNumber: 1,
            title: 'Test Room',
            scenery,
            trapType: 'lasers',
            solutionHint: 'DODGE',
            heroExpression: 'happy',
            villainReaction: 'panic',
            hasSplitScreen: false,
          },
        ],
      },
    });

    const countBrightYellowFloorPixels = (cfg: EpisodeConfig): number => {
      const eng = createSimulationEngine('T7_Long100DoorsEscape');
      eng.init(cfg.seed, cfg);
      for (let f = 0; f < 60; f += 1) {
        eng.step(1 / 30);
      }
      const w = 960;
      const h = 540;
      const canvas = createCanvas(w, h);
      eng.render(canvas.getContext('2d') as unknown as Canvas2DLike, w, h, { showSafeZones: false });
      const data = canvas.data();
      // Floor stripe region in T7 (16:9 floorYRatio = 0.78 -> y = 421..430)
      let yellowCount = 0;
      const yStart = Math.round(h * 0.78);
      const yEnd = Math.min(h - 1, yStart + 8);
      for (let y = yStart; y <= yEnd; y += 1) {
        for (let x = 80; x < w - 80; x += 2) {
          const i = (y * w + x) * 4;
          const r = data[i]!;
          const g = data[i + 1]!;
          const b = data[i + 2]!;
          if (r > 210 && g > 170 && b < 80) {
            yellowCount += 1;
          }
        }
      }
      return yellowCount;
    };

    const outdoorYellow = countBrightYellowFloorPixels(makeT7('sunny_village'));
    const industrialYellow = countBrightYellowFloorPixels(makeT7('concrete_vault'));
    expect(isIndustrialScenery('sunny_village')).toBe(false);
    expect(isIndustrialScenery('concrete_vault')).toBe(true);
    expect(outdoorYellow).toBe(0);
    expect(industrialYellow).toBeGreaterThan(200);
  });

  it('fades HUD hookBanner smoothly after Cold Open (~3s): visible at 0.5s and hidden at 4.0s', async () => {
    await registerNodeFonts();
    const w = 960;
    const h = 540;
    const zones = getSafeZonesForFormat('16:9', DEFAULT_DESIGN_TOKENS);
    const hookBox = rectToPixels(zones.hookBanner, w, h);

    const renderTopHash = (timeSec: number, hookText?: string): string => {
      const canvas = createCanvas(w, h);
      const ctx = canvas.getContext('2d') as unknown as Canvas2DLike;
      ctx.fillStyle = '#0F172A';
      ctx.fillRect(0, 0, w, h);
      renderHud(
        ctx,
        {
          format: '16:9',
          width: w,
          height: h,
          hookText,
          hookSubtext: hookText ? 'SUBTEXT' : undefined,
          timeSec,
        },
        DEFAULT_DESIGN_TOKENS,
      );
      // Extract only pixels inside hookBanner region
      const data = canvas.data();
      const slice: number[] = [];
      for (let y = Math.floor(hookBox.y); y < Math.ceil(hookBox.y + hookBox.h); y += 2) {
        for (let x = Math.floor(hookBox.x); x < Math.ceil(hookBox.x + hookBox.w); x += 4) {
          const idx = (y * w + x) * 4;
          slice.push(data[idx]!, data[idx + 1]!, data[idx + 2]!);
        }
      }
      return sha256(Uint8Array.from(slice));
    };

    const baselineNoHook = renderTopHash(0.5, undefined);
    const atEarly = renderTopHash(0.5, 'CAN PIP ESCAPE THE VAULT?');
    const atLate = renderTopHash(4.0, 'CAN PIP ESCAPE THE VAULT?');

    expect(atEarly).not.toBe(baselineNoHook);
    expect(atLate).toBe(baselineNoHook);
  });

  it('keeps T2-T10 deterministic and translating across beats with zero static determinism or IP comment leaks', async () => {
    await registerNodeFonts();
    const presets = getBuiltinPresets().filter((p) => p.templateId !== 'T1_ShortsPhysicsNote');
    for (const preset of presets) {
      const cfg: EpisodeConfig = { ...preset.config, durationSec: 2.0, fps: 30 };
      const e1 = createSimulationEngine(cfg.templateId);
      const e2 = createSimulationEngine(cfg.templateId);
      e1.init(cfg.seed, cfg);
      e2.init(cfg.seed, cfg);

      const c0 = createCanvas(480, 270);
      e1.render(c0.getContext('2d') as unknown as Canvas2DLike, 480, 270, { showSafeZones: false });
      const f0Hash = sha256(c0.data());

      for (let i = 0; i < 45; i += 1) {
        e1.step(FIXED_DT);
        e2.step(FIXED_DT);
      }

      const c1 = createCanvas(480, 270);
      const c2 = createCanvas(480, 270);
      e1.render(c1.getContext('2d') as unknown as Canvas2DLike, 480, 270, { showSafeZones: false });
      e2.render(c2.getContext('2d') as unknown as Canvas2DLike, 480, 270, { showSafeZones: false });

      expect(sha256(c1.data())).toBe(sha256(c2.data()));
      expect(sha256(c1.data())).not.toBe(f0Hash);
    }

    // Static determinism & IP comment check across CameraAndHUD.ts, CharacterRig.ts, and templates/
    const engineFiles = listTsFilesRecursive(path.join(PROJECT_ROOT, 'src', 'engine'));
    for (const file of engineFiles) {
      const text = fs.readFileSync(file, 'utf8');
      expect(text).not.toMatch(/Math\.random|Date\.now|performance\.now|\.roundRect\(/);
    }

    for (const rel of ['src/engine/CameraAndHUD.ts', 'src/engine/CharacterRig.ts']) {
      const content = fs.readFileSync(path.join(PROJECT_ROOT, rel), 'utf8');
      expect(content).not.toMatch(/SEEDPIT|@seedpit|Kevin|Nokia|\bSeed\b/);
    }
  });

  it('guards T9 act splash & metadata against ACT N: ACT N: and gates T8 elimination banner hazard stripes by biome', async () => {
    await registerNodeFonts();

    // 1. T9 guard: act title already prefixed with "Act 1:" must not become "ACT 1: ACT 1:"
    const t9Base = getBuiltinPresets().find((p) => p.templateId === 'T9_LongStoryAdventureMovie')!.config;
    const t9Cfg: EpisodeConfig = {
      ...t9Base,
      format: '16:9',
      durationSec: 12,
      fps: 30,
      params: {
        movieTitle: 'PREFIX GUARD',
        logline: 'Guard check',
        showCinematicBars: false,
        endingCardText: 'END',
        acts: [
          {
            actNumber: 1,
            title: 'Act 1: Vex Catches Pip',
            locationLabel: 'SUNNY VILLAGE',
            scenery: 'sunny_village',
            weather: 'clear',
            transitionIn: 'none',
            durationSec: 6,
            bgmMood: 'playful',
            beats: [
              {
                offsetRatio: 0,
                caption: '',
                action: 'travel',
                heroPos: { x: 0.3, y: 0.72 },
                villainPos: { x: 0.7, y: 0.72 },
                heroExpression: 'happy',
                villainExpression: 'evil',
              },
            ],
          },
          {
            actNumber: 2,
            title: 'Volcano Dash',
            locationLabel: 'VOLCANO',
            scenery: 'volcano_lava',
            weather: 'clear',
            transitionIn: 'none',
            durationSec: 6,
            bgmMood: 'intense',
            beats: [
              {
                offsetRatio: 0,
                caption: '',
                action: 'travel',
                heroPos: { x: 0.3, y: 0.72 },
                villainPos: { x: 0.7, y: 0.72 },
                heroExpression: 'happy',
                villainExpression: 'angry',
              },
            ],
          },
        ],
      },
    };
    const t9Eng = new T9LongStoryAdventureMovieEngine();
    t9Eng.init(1, t9Cfg);
    const metaTitles = t9Eng.getMetadata().chapters.map((c) => c.title);
    expect(metaTitles).toContain('Act 1: Vex Catches Pip');
    expect(metaTitles).toContain('Act 2: Volcano Dash');
    expect(metaTitles.some((t) => /act\s*\d+\s*:\s*act\s*\d+/i.test(t))).toBe(false);

    // 2. T8 elimination banner gates drawHazardStripe via isIndustrialScenery
    const t8Base = getBuiltinPresets().find((p) => p.templateId === 'T8_LongEvolutionTournament')!.config;
    const renderT8BannerRegion = (scenery: 'sunny_village' | 'concrete_vault'): number => {
      const cfg: EpisodeConfig = {
        ...t8Base,
        format: '16:9',
        durationSec: 12,
        fps: 30,
        hookText: '',
        params: {
          tournamentTitle: 'BANNER CHECK',
          totalContestants: 8,
          trophyCaption: 'WIN',
          rounds: [
            {
              roundNumber: 1,
              title: 'Round 1',
              arenaMode: 'shrinking_ring',
              scenery,
              survivingCount: 4,
              durationSec: 10,
              bgmMood: 'intense',
            },
          ],
        },
      };
      const eng = createSimulationEngine('T8_LongEvolutionTournament');
      eng.init(77, cfg);
      // Step until elimBanner becomes active
      const priv = eng as unknown as { elimBanner: { text: string; accent: string; timer: number; maxTimer: number } | null };
      for (let f = 0; f < 300 && !priv.elimBanner; f += 1) {
        eng.step(1 / 30);
      }
      expect(priv.elimBanner).not.toBeNull();
      // Step a few frames so enterScale reaches 1.0 while elimBanner remains active
      for (let f = 0; f < 6; f += 1) {
        eng.step(1 / 30);
      }
      expect(priv.elimBanner).not.toBeNull();
      const w = 1920;
      const h = 1080;
      const canvas = createCanvas(w, h);
      eng.render(canvas.getContext('2d') as unknown as Canvas2DLike, w, h, { showSafeZones: false });
      const data = canvas.data();
      // Sample inside left trim of livesBar in 1920x1080 arena space
      const zones = getSafeZonesForFormat('16:9', DEFAULT_DESIGN_TOKENS);
      const box = rectToPixels(zones.livesBar, w, h);
      let stripeYellow = 0;
      const bw = Math.min(box.w, 660);
      const leftTrimXStart = Math.floor(box.x + box.w * 0.5 - bw / 2);
      const leftTrimXEnd = leftTrimXStart + 34;
      for (let y = Math.floor(box.y + 8); y < Math.ceil(box.y + box.h - 8); y += 1) {
        for (let x = leftTrimXStart; x <= leftTrimXEnd; x += 1) {
          const idx = (y * w + x) * 4;
          const r = data[idx]!;
          const g = data[idx + 1]!;
          const b = data[idx + 2]!;
          // Matches drawHazardStripe (#FFE055 / #F5C419) and excludes solid #F59E0B (g=158) / #EF4444 (g=68)
          if (r >= 210 && g >= 185 && b >= 14 && b <= 95) {
            stripeYellow += 1;
          }
        }
      }
      return stripeYellow;
    };

    const outdoorBannerYellow = renderT8BannerRegion('sunny_village');
    const industrialBannerYellow = renderT8BannerRegion('concrete_vault');
    expect(outdoorBannerYellow).toBe(0);
    expect(industrialBannerYellow).toBeGreaterThan(20);
  });
});
