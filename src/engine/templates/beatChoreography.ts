import type { DirectorCamera } from '../CameraAndHUD';
import type { BeatStageAction } from '../data/seedpitBlueprints';
import { arcJumpVec2, evaluateEasing, tweenVec2 } from '../PhysicsJuice';
import type { ExpressionState, T9StoryBeat, Vec2 } from '../types';
import { clamp, lerp } from '../utils/draw';

export interface SolveBeatActionOptions {
  beatLocalT: number;
  floorY: number;
  ceilingY?: number;
  arenaW: number;
  arenaH: number;
  heroR: number;
  villainR: number;
  heroStart?: Vec2;
  heroEnd?: Vec2;
  villainStart?: Vec2;
  villainEnd?: Vec2;
  propPos?: Vec2;
  allowAirborne?: boolean;
}

export interface SolvedBeatPose {
  heroPos: Vec2;
  villainPos: Vec2;
  heroRot: number;
  villainRot: number;
  heroCrouch: number;
  heroLandingSquash: number;
  villainCrouch: number;
  propState: number;
  propScale: number;
  heroHiddenInCrate: boolean;
  cameraTargetX: number;
  cameraTargetZoom: number;
  cameraTargetY?: number;
  cameraTargetTiltDeg?: number;
  heroSquash?: { sx: number; sy: number; angle?: number };
  villainSquash?: { sx: number; sy: number; angle?: number };
  showEmote: boolean;
  heroExpressionHint?: ExpressionState;
  villainExpressionHint?: ExpressionState;
}

export function computeCameraBleedPx(camera: DirectorCamera, w: number, h: number): number {
  const z = camera.getEffectiveZoom();
  const zoomBleed = z < 1 ? (1 / z - 1) * Math.max(w, h) * 0.55 : 0;
  const hasVerticalOrTilt = Math.abs(camera.y) > 1e-6 || Math.abs(camera.rotation) > 1e-6;
  if (!hasVerticalOrTilt) {
    return clamp(Math.ceil(Math.abs(camera.x) + zoomBleed + 64), 64, 240);
  }
  const rotBleed = (Math.abs(Math.sin(camera.rotation)) * Math.max(w, h) * 0.5) / Math.max(0.5, z);
  const raw = Math.ceil(Math.abs(camera.x) + Math.abs(camera.y) + zoomBleed + rotBleed + 64);
  return clamp(raw, 64, 480);
}

export function mapT9ActionToBeatStageAction(action: T9StoryBeat['action']): BeatStageAction {
  switch (action) {
    case 'travel':
      return 'enter_left';
    case 'sneak':
      return 'walk_to_prop';
    case 'chase':
      return 'chase_across';
    case 'trap_dodge':
      return 'dodge_obstacle';
    case 'disguise':
      return 'disguise_scan';
    case 'argument':
      return 'reaction_cutaway';
    case 'teamwork':
      return 'operate_prop';
    case 'climax_clash':
      return 'karma_backfire';
    case 'celebrate':
      return 'twist_reveal';
  }
}

function groundVec(pt: Vec2 | undefined, fallbackX: number, floorY: number, r: number, arenaW: number): Vec2 {
  const x = clamp(pt?.x ?? fallbackX, r * 0.5, arenaW - r * 0.5);
  return { x, y: floorY - r };
}

/**
 * Deterministic grounded beat choreographer for all 12 BeatStageActions.
 * Actors stand cleanly on `floorY - r`, roll physically via `dx / r`,
 * perform crouch anticipations, parabolic jump arcs, crate stealth freezes,
 * prop state transitions, and knockback spins — with zero Math.sin(timeSec) bounce loops.
 */
export function solveBeatActionPose(action: BeatStageAction, opts: SolveBeatActionOptions): SolvedBeatPose {
  const t = clamp(opts.beatLocalT, 0, 1);
  const { floorY, arenaW, arenaH, heroR, villainR } = opts;
  const heroGroundY = floorY - heroR;
  const villainGroundY = floorY - villainR;

  const hStart = groundVec(opts.heroStart, arenaW * 0.22, floorY, heroR, arenaW);
  const hEnd = groundVec(opts.heroEnd, arenaW * 0.54, floorY, heroR, arenaW);
  const vStart = groundVec(opts.villainStart, arenaW * 0.78, floorY, villainR, arenaW);
  const vEnd = groundVec(opts.villainEnd, arenaW * 0.82, floorY, villainR, arenaW);
  const propX = clamp(opts.propPos?.x ?? arenaW * 0.52, arenaW * 0.18, arenaW * 0.86);

  let heroPos: Vec2 = { ...hEnd };
  let villainPos: Vec2 = { ...vEnd };
  let heroRot = 0;
  let villainRot = 0;
  let heroCrouch = 0;
  let heroLandingSquash = 0;
  let villainCrouch = 0;
  let propState = 0;
  let propScale = 1;
  let heroHiddenInCrate = false;
  let cameraTargetX = 0;
  let cameraTargetZoom = 1;
  let cameraTargetY: number | undefined;
  let cameraTargetTiltDeg: number | undefined;
  let heroSquash: { sx: number; sy: number; angle?: number } | undefined;
  let villainSquash: { sx: number; sy: number; angle?: number } | undefined;
  let showEmote = false;
  let heroExpressionHint: ExpressionState | undefined;
  let villainExpressionHint: ExpressionState | undefined;

  switch (action) {
    case 'enter_left': {
      const enterFromX = Math.min(hStart.x, Math.max(-heroR * 0.6, hEnd.x - arenaW * 0.18));
      const u = evaluateEasing('easeInOutCubic', clamp(t / 0.85, 0, 1));
      const hx = lerp(enterFromX, hEnd.x, u);
      heroPos = { x: hx, y: heroGroundY };
      heroRot = (hx - enterFromX) / Math.max(12, heroR);
      const vu = evaluateEasing('easeInOutCubic', clamp(t / 0.75, 0, 1));
      villainPos = { x: lerp(vStart.x, vEnd.x, vu), y: villainGroundY };
      cameraTargetX = clamp((hx - arenaW * 0.5) * 0.16, -arenaW * 0.12, arenaW * 0.12);
      break;
    }

    case 'walk_to_prop': {
      const targetX = clamp(propX - heroR * 1.45, arenaW * 0.1, arenaW * 0.84);
      const moveU = evaluateEasing('easeInOutCubic', clamp(t / 0.65, 0, 1));
      const hx = lerp(hStart.x, targetX, moveU);
      heroPos = { x: hx, y: heroGroundY };
      heroRot = (hx - hStart.x) / Math.max(12, heroR);
      if (t > 0.65) {
        const inspectT = (t - 0.65) / 0.35;
        heroCrouch = Math.sin(inspectT * Math.PI) * 0.16;
      }
      villainPos = tweenVec2(vStart, vEnd, clamp(t * 1.2, 0, 1), 'easeInOutCubic');
      propState = t > 0.72 ? clamp((t - 0.72) / 0.28, 0, 0.35) : 0;
      cameraTargetX = clamp((hx - arenaW * 0.5) * 0.18, -arenaW * 0.12, arenaW * 0.12);
      break;
    }

    case 'operate_prop': {
      const standX = clamp(propX - heroR * 1.35, arenaW * 0.1, arenaW * 0.82);
      const retreatX = clamp(standX - heroR * 1.1, arenaW * 0.08, arenaW * 0.8);
      if (t < 0.2) {
        heroPos = tweenVec2(hStart, { x: standX, y: heroGroundY }, t / 0.2, 'easeInOutCubic');
        heroRot = (heroPos.x - hStart.x) / Math.max(12, heroR);
      } else if (t < 0.4) {
        const cT = (t - 0.2) / 0.2;
        heroPos = { x: standX, y: heroGroundY };
        heroCrouch = Math.sin(cT * Math.PI) * 0.24;
      } else if (t < 0.75) {
        heroPos = { x: standX, y: heroGroundY };
        propState = clamp((t - 0.35) / 0.4, 0, 1);
      } else {
        const bT = (t - 0.75) / 0.25;
        heroPos = tweenVec2({ x: standX, y: heroGroundY }, { x: Math.max(retreatX, hEnd.x), y: heroGroundY }, bT, 'easeInOutCubic');
        heroRot = (heroPos.x - standX) / Math.max(12, heroR);
        propState = 1;
      }
      const vRecoil = t > 0.55 ? evaluateEasing('easeOutBack', clamp((t - 0.55) / 0.3, 0, 1)) : 0;
      villainPos = {
        x: clamp(lerp(vStart.x, vEnd.x, clamp(t * 1.2, 0, 1)) + vRecoil * villainR * 0.6, villainR, arenaW - villainR),
        y: villainGroundY,
      };
      showEmote = t > 0.55;
      break;
    }

    case 'transform_env': {
      const activeT = clamp((t - 0.28) / 0.42, 0, 1);
      propState = evaluateEasing('easeOutBack', activeT);
      propScale = 1 + 0.18 * propState;
      const stepBackX = clamp(hStart.x - heroR * 1.35, arenaW * 0.1, arenaW * 0.82);
      heroPos = tweenVec2(hStart, { x: t > 0.28 ? stepBackX : hEnd.x, y: heroGroundY }, activeT, 'easeOutBack');
      villainPos = tweenVec2(vStart, vEnd, clamp(t * 1.2, 0, 1), 'easeInOutCubic');
      cameraTargetZoom = lerp(1, 1.06, clamp(t * 1.8, 0, 1));
      heroExpressionHint = t > 0.32 ? 'surprised' : undefined;
      showEmote = t > 0.35;
      break;
    }

    case 'dodge_obstacle': {
      const jumpStartX = clamp(Math.min(hStart.x, propX - heroR * 2.2), arenaW * 0.08, arenaW * 0.75);
      const jumpEndX = clamp(Math.max(hEnd.x, propX + heroR * 2.2), arenaW * 0.22, arenaW * 0.9);
      const jumpH = opts.allowAirborne === false ? 0 : Math.min(arenaH * 0.22, Math.max(110, heroR * 2.7));
      if (t < 0.18) {
        heroPos = { x: jumpStartX, y: heroGroundY };
        heroCrouch = (t / 0.18) * 0.26;
      } else if (t < 0.78) {
        const jU = (t - 0.18) / 0.6;
        heroPos = arcJumpVec2({ x: jumpStartX, y: heroGroundY }, { x: jumpEndX, y: heroGroundY }, jU, jumpH);
        heroRot = jU * Math.PI * 2;
      } else {
        const landU = (t - 0.78) / 0.22;
        heroPos = { x: jumpEndX, y: heroGroundY };
        heroLandingSquash = Math.max(0, 1 - landU * 1.6) * 0.28;
        if (heroLandingSquash > 0.04) {
          heroSquash = { sx: 1 + heroLandingSquash * 0.7, sy: 1 / (1 + heroLandingSquash * 0.7) };
        }
      }
      propState = clamp((t - 0.38) / 0.38, 0, 1);
      villainPos = tweenVec2(vStart, vEnd, clamp(t * 1.15, 0, 1), 'easeInOutCubic');
      cameraTargetX = clamp((heroPos.x - arenaW * 0.5) * 0.2, -arenaW * 0.12, arenaW * 0.12);
      if (heroPos.y < heroGroundY - 20) {
        cameraTargetY = (heroPos.y - heroGroundY) * 0.25;
      }
      break;
    }

    case 'disguise_scan': {
      const midX = clamp((hStart.x + hEnd.x) * 0.5, arenaW * 0.16, arenaW * 0.74);
      if (t < 0.34) {
        const u = evaluateEasing('easeInOutCubic', t / 0.34);
        heroPos = { x: lerp(hStart.x, midX, u), y: heroGroundY };
        heroRot = (heroPos.x - hStart.x) / Math.max(12, heroR);
        heroHiddenInCrate = t > 0.24;
      } else if (t < 0.6) {
        // Freeze motionless inside wooden crate while scanner sweeps!
        heroPos = { x: midX, y: heroGroundY };
        heroHiddenInCrate = true;
      } else {
        const u = evaluateEasing('easeInOutCubic', (t - 0.6) / 0.4);
        heroPos = { x: lerp(midX, Math.max(midX + heroR * 1.6, hEnd.x), u), y: heroGroundY };
        heroRot = (heroPos.x - midX) / Math.max(12, heroR);
        heroHiddenInCrate = t < 0.88;
      }
      const scanWave = t >= 0.32 && t <= 0.68 ? Math.sin(((t - 0.32) / 0.36) * Math.PI) : 0;
      villainPos = {
        x: clamp(lerp(vStart.x, vEnd.x, clamp(t, 0, 1)) - scanWave * arenaW * 0.1, midX + heroR * 2.2, arenaW - villainR),
        y: villainGroundY,
      };
      propState = scanWave;
      showEmote = t >= 0.36 && t <= 0.66;
      heroExpressionHint = 'smug';
      villainExpressionHint = scanWave > 0.4 ? 'surprised' : undefined;
      break;
    }

    case 'split_multiply': {
      if (t < 0.24) {
        heroPos = { x: hStart.x, y: heroGroundY };
        heroCrouch = (t / 0.24) * 0.22;
      } else if (t < 0.68) {
        const dU = (t - 0.24) / 0.44;
        const dashE = evaluateEasing('easeOutBack', dU);
        const hop = opts.allowAirborne === false ? 0 : Math.sin(dU * Math.PI) * heroR * 0.65;
        heroPos = { x: lerp(hStart.x, hEnd.x, dashE), y: heroGroundY - hop };
        heroRot = dU * Math.PI;
      } else {
        heroPos = { x: hEnd.x, y: heroGroundY };
      }
      propState = clamp((t - 0.28) / 0.42, 0, 1);
      const recoil = evaluateEasing('easeOutBack', clamp((t - 0.35) / 0.4, 0, 1));
      villainPos = {
        x: clamp(lerp(vStart.x, vEnd.x, clamp(t, 0, 1)) + recoil * villainR * 0.85, villainR, arenaW - villainR),
        y: villainGroundY,
      };
      villainExpressionHint = t > 0.4 ? 'panic' : undefined;
      break;
    }

    case 'chase_across': {
      const sprintStartX = clamp(Math.min(hStart.x, arenaW * 0.14), heroR, arenaW * 0.65);
      const sprintEndX = clamp(Math.max(hEnd.x, sprintStartX + arenaW * 0.34), arenaW * 0.35, arenaW * 0.86);
      const u = clamp((t - 0.08) / 0.84, 0, 1);
      const hx = lerp(sprintStartX, sprintEndX, u);
      const stridePhase = (u * 3) % 1;
      const strideLift = opts.allowAirborne === false ? 0 : Math.sin(stridePhase * Math.PI) * 14;
      heroPos = { x: hx, y: heroGroundY - strideLift };
      heroRot = (hx - sprintStartX) / Math.max(12, heroR);

      const minGap = Math.max(145, heroR + villainR + 40);
      const vxTarget = clamp(hx + minGap, arenaW * 0.28, arenaW - villainR);
      const vStride = opts.allowAirborne === false ? 0 : Math.sin(((u * 3 + 0.35) % 1) * Math.PI) * 12;
      villainPos = {
        x: lerp(Math.max(vStart.x, hx + minGap), vxTarget, 0.7),
        y: villainGroundY - vStride,
      };
      villainRot = (villainPos.x - vStart.x) / Math.max(12, villainR);
      cameraTargetX = clamp((hx - arenaW * 0.5) * 0.25, -arenaW * 0.14, arenaW * 0.14);
      break;
    }

    case 'elevator_transit': {
      const topY = Math.max(heroR * 1.8, (opts.ceilingY ?? arenaH * 0.24) + heroR * 1.15);
      const rideU = t < 0.5 ? t * 2 : 2 - t * 2;
      const easedRide = evaluateEasing('easeInOutCubic', rideU);
      const hx = lerp(hStart.x, hEnd.x, 0.5);
      heroPos = {
        x: hx,
        y: opts.allowAirborne === false ? heroGroundY : lerp(heroGroundY, topY, easedRide),
      };
      villainPos = tweenVec2(vStart, vEnd, clamp(t * 1.2, 0, 1), 'easeInOutCubic');
      propState = t;
      cameraTargetY = (heroPos.y - heroGroundY) * 0.45;
      if (opts.allowAirborne !== false) {
        const liftPulse = Math.sin(rideU * Math.PI);
        heroSquash = { sx: 1 - liftPulse * 0.08, sy: 1 + liftPulse * 0.1 };
      }
      break;
    }

    case 'reaction_cutaway': {
      const settleU = clamp(t * 1.6, 0, 1);
      heroPos = tweenVec2(hStart, hEnd, settleU, 'easeInOutCubic');
      villainPos = tweenVec2(vStart, vEnd, settleU, 'easeInOutCubic');
      cameraTargetZoom = lerp(1, 1.12, evaluateEasing('easeInOutCubic', clamp(t * 2, 0, 1)));
      showEmote = true;
      break;
    }

    case 'karma_backfire': {
      const braceU = clamp(t / 0.22, 0, 1);
      heroPos = tweenVec2(hStart, hEnd, braceU, 'easeInOutCubic');
      propState = clamp(t / 0.28, 0, 1);
      if (t < 0.2) {
        villainPos = { ...vStart };
        villainCrouch = (t / 0.2) * 0.22;
      } else if (t < 0.82) {
        const launchU = (t - 0.2) / 0.62;
        const knockEnd = {
          x: clamp(Math.max(vEnd.x, vStart.x + arenaW * 0.08), arenaW * 0.55, arenaW - villainR),
          y: villainGroundY,
        };
        const knockH = opts.allowAirborne === false ? 0 : Math.min(arenaH * 0.22, 165);
        villainPos = arcJumpVec2(vStart, knockEnd, launchU, knockH);
        villainRot = launchU * Math.PI * 3;
        villainExpressionHint = 'dizzy';
        cameraTargetTiltDeg = Math.sin(launchU * Math.PI) * 5.5;
        villainSquash = { sx: 1.16, sy: 0.86 };
      } else {
        const landEndX = clamp(Math.max(vEnd.x, vStart.x + arenaW * 0.08), arenaW * 0.55, arenaW - villainR);
        villainPos = { x: landEndX, y: villainGroundY };
        villainRot = Math.PI * 3;
        villainExpressionHint = 'dizzy';
        villainSquash = { sx: 1.24, sy: 0.78 };
      }
      cameraTargetZoom = lerp(1, 1.07, clamp((t - 0.15) * 2, 0, 1));
      showEmote = t > 0.25;
      break;
    }

    case 'twist_reveal': {
      const revealU = clamp(t * 1.6, 0, 1);
      propScale = evaluateEasing('easeOutBack', revealU);
      propState = clamp(t * 1.35, 0, 1);
      heroPos = tweenVec2(hStart, hEnd, clamp(t * 1.35, 0, 1), 'easeInOutCubic');
      heroRot = (heroPos.x - hStart.x) / Math.max(12, heroR);
      const backAwayX = clamp(Math.max(vEnd.x, vStart.x + villainR * 0.9), arenaW * 0.55, arenaW - villainR);
      villainPos = tweenVec2(vStart, { x: backAwayX, y: villainGroundY }, clamp(t * 1.35, 0, 1), 'easeInOutCubic');
      cameraTargetZoom = lerp(1, 1.08, revealU);
      if (t < 0.65) {
        cameraTargetTiltDeg = -3.5 * Math.sin((t / 0.65) * Math.PI);
      }
      const startle = Math.sin(revealU * Math.PI);
      villainSquash = { sx: 1 - startle * 0.12, sy: 1 + startle * 0.16 };
      heroExpressionHint = 'eating';
      villainExpressionHint = 'panic';
      showEmote = t > 0.35;
      break;
    }
  }

  return {
    heroPos,
    villainPos,
    heroRot,
    villainRot,
    heroCrouch,
    heroLandingSquash,
    villainCrouch,
    propState,
    propScale,
    heroHiddenInCrate,
    cameraTargetX,
    cameraTargetZoom,
    cameraTargetY,
    cameraTargetTiltDeg,
    heroSquash,
    villainSquash,
    showEmote,
    heroExpressionHint,
    villainExpressionHint,
  };
}
