import crypto from 'node:crypto';
import { createCanvas } from '@napi-rs/canvas';
import { describe, expect, it } from 'vitest';
import {
  DirectorCamera,
  renderHud,
  renderTetheredZoomBubble,
} from '../src/engine/CameraAndHUD';
import { CharacterRig } from '../src/engine/CharacterRig';
import { DEFAULT_DESIGN_TOKENS } from '../src/engine/designTokens';
import { registerNodeFonts } from '../src/engine/fonts';
import { PIP_HERO, VEX_VILLAIN } from '../src/engine/presets/characters';
import { drawSceneryBackground } from '../src/engine/SceneryEngine';
import { computeCameraBleedPx, solveBeatActionPose } from '../src/engine/templates/beatChoreography';
import type {
  Canvas2DLike,
  CharacterMaterialEffect,
  EmoteIcon,
  HeldPropHandSide,
  PropId,
} from '../src/engine/types';
import {
  drawComicBurstPopup,
  drawEmoteBubble,
  drawPolaroidCard,
  drawProp,
  drawThoughtChain,
} from '../src/engine/VectorProps';

function sha256(buf: Buffer | Uint8Array): string {
  return crypto.createHash('sha256').update(buf).digest('hex');
}

describe('Milestone M2 Core — CharacterRig Acting/Morphs/Hands, VectorProps, Scenery Stencil, Camera & HUD', () => {
  it('decouples overrideExpression from squash-and-stretch and natural blinking, and supports squashOverride & vocalEnvelope', () => {
    // 1. Squash-and-stretch applies even when overrideExpression is passed
    const rigSquashed = new CharacterRig(PIP_HERO, 11);
    const rigNeutral = new CharacterRig(PIP_HERO, 11);
    rigSquashed.triggerImpactSquash(0, 1, 0.35);

    const c1 = createCanvas(200, 200);
    const c2 = createCanvas(200, 200);
    rigSquashed.render(c1.getContext('2d') as unknown as Canvas2DLike, {
      x: 100,
      y: 100,
      radius: 50,
      overrideExpression: 'surprised',
    });
    rigNeutral.render(c2.getContext('2d') as unknown as Canvas2DLike, {
      x: 100,
      y: 100,
      radius: 50,
      overrideExpression: 'surprised',
    });
    expect(sha256(c1.data())).not.toBe(sha256(c2.data()));

    // 2. Natural blinking applies even when overrideExpression is passed (for non-happy/dizzy/panic/crying)
    const rigBlink = new CharacterRig(PIP_HERO, 17);
    let foundBlinkHash = '';
    const openHash = (() => {
      const c = createCanvas(200, 200);
      rigBlink.render(c.getContext('2d') as unknown as Canvas2DLike, {
        x: 100,
        y: 100,
        radius: 50,
        overrideExpression: 'surprised',
      });
      return sha256(c.data());
    })();

    for (let step = 0; step < 360; step += 1) {
      rigBlink.update(1 / 60, { x: 100, y: 100 }, 50);
      const priv = rigBlink as unknown as { blinkProgress: number };
      if (priv.blinkProgress > 0.25 && priv.blinkProgress < 0.75) {
        const c = createCanvas(200, 200);
        rigBlink.render(c.getContext('2d') as unknown as Canvas2DLike, {
          x: 100,
          y: 100,
          radius: 50,
          overrideExpression: 'surprised',
        });
        foundBlinkHash = sha256(c.data());
        break;
      }
    }
    expect(foundBlinkHash).not.toBe('');
    expect(foundBlinkHash).not.toBe(openHash);

    // 3. squashOverride & vocalEnvelope produce distinct pixel frames
    const cFlat = createCanvas(200, 200);
    const cTalk = createCanvas(200, 200);
    rigNeutral.render(cFlat.getContext('2d') as unknown as Canvas2DLike, {
      x: 100,
      y: 100,
      radius: 50,
      overrideExpression: 'happy',
      squashOverride: { sx: 1.4, sy: 0.65 },
    });
    rigNeutral.render(cTalk.getContext('2d') as unknown as Canvas2DLike, {
      x: 100,
      y: 100,
      radius: 50,
      overrideExpression: 'idle',
      vocalEnvelope: 0.9,
    });
    expect(sha256(cFlat.data())).not.toBe(sha256(c2.data()));
    expect(sha256(cTalk.data())).not.toBe(sha256(c2.data()));
  });

  it('renders all 8 CharacterMaterialEffects and all 4 heldProp handSide placements distinctly', () => {
    const rig = new CharacterRig(PIP_HERO, 5);
    const effects: CharacterMaterialEffect[] = [
      'none',
      'frozen_ice',
      'spicy_fire',
      'soot_burnt',
      'chocolate',
      'gold_shine',
      'cube_crushed',
      'potted_cactus',
    ];
    const effectHashes = new Set<string>();
    for (const mat of effects) {
      const c = createCanvas(220, 220);
      rig.render(c.getContext('2d') as unknown as Canvas2DLike, {
        x: 110,
        y: 110,
        radius: 52,
        overrideExpression: 'surprised',
        materialEffect: mat,
      });
      effectHashes.add(sha256(c.data()));
    }
    expect(effectHashes.size).toBe(8);

    const sides: HeldPropHandSide[] = ['left', 'right', 'both', 'head'];
    const handHashes = new Set<string>();
    for (const handSide of sides) {
      const c = createCanvas(260, 260);
      rig.render(c.getContext('2d') as unknown as Canvas2DLike, {
        x: 130,
        y: 145,
        radius: 48,
        heldProp: { propId: 'watering_can', handSide, state: 0.6 },
      });
      handHashes.add(sha256(c.data()));
    }
    expect(handHashes.size).toBe(4);
  });

  it('renders all 10 new PropIds, 6 new EmoteIcons, drawThoughtChain, drawPolaroidCard & drawComicBurstPopup', async () => {
    await registerNodeFonts();
    const newProps: PropId[] = [
      'watering_can',
      'sprout_pot',
      'flashlight',
      'chainsaw',
      'remote_control',
      'popcorn_bucket',
      'chili_pepper',
      'cactus_pot',
      'giant_fan',
      'boulder',
    ];
    const propHashes = new Set<string>();
    for (const propId of newProps) {
      const c = createCanvas(160, 160);
      drawProp(c.getContext('2d') as unknown as Canvas2DLike, propId, {
        x: 80,
        y: 80,
        size: 96,
        timeSec: 1.2,
        state: 0.6,
      });
      const data = c.data();
      expect(data.some((b) => b > 0)).toBe(true);
      propHashes.add(sha256(data));
    }
    expect(propHashes.size).toBe(10);

    const newEmotes: EmoteIcon[] = ['sprout', 'key', 'lock', 'fire', 'ice', 'arrow_right'];
    const emoteHashes = new Set<string>();
    for (const icon of newEmotes) {
      const c = createCanvas(120, 120);
      drawEmoteBubble(c.getContext('2d') as unknown as Canvas2DLike, icon, 60, 60, 64, 0.5);
      emoteHashes.add(sha256(c.data()));
    }
    expect(emoteHashes.size).toBe(6);

    const tcArrow = createCanvas(260, 140);
    const tcPlain = createCanvas(260, 140);
    drawThoughtChain(tcArrow.getContext('2d') as unknown as Canvas2DLike, ['key', 'lock'], 130, 60, {
      arrow: true,
      size: 46,
    });
    drawThoughtChain(tcPlain.getContext('2d') as unknown as Canvas2DLike, ['key', 'lock'], 130, 60, {
      arrow: false,
      size: 46,
    });
    expect(sha256(tcArrow.data())).not.toBe(sha256(tcPlain.data()));

    const pol = createCanvas(260, 300);
    drawPolaroidCard(pol.getContext('2d') as unknown as Canvas2DLike, 130, 150, 180, {
      title: 'PIP & VEX FOREVER',
    });
    expect(pol.data().some((b) => b > 100)).toBe(true);

    const burst = createCanvas(260, 160);
    drawComicBurstPopup(burst.getContext('2d') as unknown as Canvas2DLike, 'BONK!', 130, 80, {
      color: '#FEE364',
    });
    expect(burst.data().some((b) => b > 100)).toBe(true);
  });

  it('renders stenciled bunker level numbers on concrete_vault and underground_shaft when levelStencil is set', async () => {
    await registerNodeFonts();
    const renderHash = (variant: 'underground_shaft' | undefined, levelStencil?: string | number): string => {
      const c = createCanvas(480, 270);
      drawSceneryBackground(c.getContext('2d') as unknown as Canvas2DLike, 480, 270, 'concrete_vault', {
        timeSec: 1.0,
        seed: 99,
        variant,
        levelStencil,
        shaftDirection: 'down',
      });
      return sha256(c.data());
    };

    const vaultNoStencil = renderHash(undefined, undefined);
    const vaultLvl4 = renderHash(undefined, 4);
    const vaultLvl9 = renderHash(undefined, 9);
    expect(vaultLvl4).not.toBe(vaultNoStencil);
    expect(vaultLvl9).not.toBe(vaultLvl4);

    const shaftNoStencil = renderHash('underground_shaft', undefined);
    const shaftLvl7 = renderHash('underground_shaft', '7');
    expect(shaftLvl7).not.toBe(shaftNoStencil);
  });

  it('supports DirectorCamera rotation/worldToScreen, computeCameraBleedPx, renderTetheredZoomBubble & M2 HUD modes', async () => {
    await registerNodeFonts();
    const cam = new DirectorCamera();
    cam.x = -120;
    cam.zoom = 0.85;
    // y===0 && rotation===0 preserves <= 240 clamp
    expect(computeCameraBleedPx(cam, 1920, 1080)).toBeLessThanOrEqual(240);

    cam.y = -180;
    cam.rotation = (12 * Math.PI) / 180;
    const tiltedBleed = computeCameraBleedPx(cam, 1920, 1080);
    expect(tiltedBleed).toBeGreaterThan(240);
    expect(tiltedBleed).toBeLessThanOrEqual(480);

    const scr = cam.worldToScreen({ x: 960 + cam.x, y: 540 + cam.y }, 1920, 1080);
    expect(scr.x).toBeCloseTo(960, 4);
    expect(scr.y).toBeCloseTo(540, 4);

    // TetheredZoomBubble renders crisp lens + pointer line
    const vexRig = new CharacterRig(VEX_VILLAIN, 8);
    const tbCanvas = createCanvas(480, 270);
    renderTetheredZoomBubble(tbCanvas.getContext('2d') as unknown as Canvas2DLike, {
      rig: vexRig,
      targetScreenPos: { x: 140, y: 210 },
      bubbleCenter: { x: 340, y: 95 },
      radius: 56,
      expression: 'angry',
      ringColor: '#FF2A7A',
      label: 'VEX',
    });
    expect(tbCanvas.data().some((b) => b > 120)).toBe(true);

    // HUD suppression & M2 HUD modes + chapterSplash fade-out >= 2.5s
    const w = 960;
    const h = 540;
    const renderHudHash = (opts: Parameters<typeof renderHud>[1]): string => {
      const c = createCanvas(w, h);
      const ctx = c.getContext('2d') as unknown as Canvas2DLike;
      ctx.fillStyle = '#0B1120';
      ctx.fillRect(0, 0, w, h);
      renderHud(ctx, opts, DEFAULT_DESIGN_TOKENS);
      return sha256(c.data());
    };

    const blankHash = renderHudHash({ format: '16:9', width: w, height: h, hudStyle: 'cinema_clean' });
    const suppressedCleanHash = renderHudHash({
      format: '16:9',
      width: w,
      height: h,
      hudStyle: 'cinema_clean',
      levelBadgeText: 'ACT 1: IGNORED',
      progress: { value: 0.5 },
    });
    expect(suppressedCleanHash).toBe(blankHash);

    const classicHash = renderHudHash({
      format: '16:9',
      width: w,
      height: h,
      levelBadgeText: 'ACT 1: SHOWN',
      progress: { value: 0.5 },
    });
    expect(classicHash).not.toBe(blankHash);

    const dotsA = renderHudHash({
      format: '16:9',
      width: w,
      height: h,
      hudStyle: 'level_dots',
      levelDots: { current: 2, total: 10 },
    });
    const dotsB = renderHudHash({
      format: '16:9',
      width: w,
      height: h,
      hudStyle: 'level_dots',
      levelDots: { current: 5, total: 10 },
    });
    expect(dotsA).not.toBe(blankHash);
    expect(dotsA).not.toBe(dotsB);

    const rulerA = renderHudHash({
      format: '16:9',
      width: w,
      height: h,
      hudStyle: 'depth_ruler',
      depthRuler: { currentMeters: 240, maxMeters: 6371, livesText: '10 LIVES' },
    });
    const rulerB = renderHudHash({
      format: '16:9',
      width: w,
      height: h,
      hudStyle: 'depth_ruler',
      depthRuler: { currentMeters: 4200, maxMeters: 6371, livesText: '10 LIVES' },
    });
    expect(rulerA).not.toBe(blankHash);
    expect(rulerA).not.toBe(rulerB);

    const splashVisible = renderHudHash({
      format: '16:9',
      width: w,
      height: h,
      hudStyle: 'cinema_clean',
      chapterSplash: { title: 'LEVEL 4: FREEZE ROOM', subtitle: 'SUB-ZERO', elapsedSec: 0.8 },
    });
    const splashGone = renderHudHash({
      format: '16:9',
      width: w,
      height: h,
      hudStyle: 'cinema_clean',
      chapterSplash: { title: 'LEVEL 4: FREEZE ROOM', subtitle: 'SUB-ZERO', elapsedSec: 2.6 },
    });
    expect(splashVisible).not.toBe(blankHash);
    expect(splashGone).toBe(blankHash);

    // Beat pose still works cleanly with optional cameraTargetY / cameraTargetTiltDeg / squash
    const elevPose = solveBeatActionPose('elevator_transit', {
      beatLocalT: 0.5,
      floorY: 820,
      arenaW: 1920,
      arenaH: 1080,
      heroR: 54,
      villainR: 60,
    });
    expect(elevPose.cameraTargetY).toBeLessThan(0);
  });
});
