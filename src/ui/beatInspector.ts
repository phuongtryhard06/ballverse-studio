import type {
  CameraShotType,
  CharacterMaterialEffect,
  EpisodeConfig,
  HudStyle,
  PropId,
  SceneryTheme,
  SceneryVariant,
  WeaponId,
} from '../engine/types';

export const ALL_PROP_IDS: readonly PropId[] = [
  'star_donut',
  'vault_door',
  'wooden_crate',
  'parachute',
  'earth_globe',
  'knife',
  'hammer',
  'trap',
  'bomb',
  'missile',
  'laser_beam',
  'mini_sun',
  'birthday_cake',
  'house',
  'prison_bars',
  'heart',
  'padlock',
  'alarm_light',
  'security_camera',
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
] as const;

export const ALL_WEAPON_IDS: readonly WeaponId[] = [
  'knife',
  'hammer',
  'trap',
  'bomb',
  'missile',
  'laser_beam',
  'mini_sun',
] as const;

export const ALL_CAMERA_SHOTS: readonly CameraShotType[] = [
  'wide_establishing',
  'two_shot',
  'close_up_hero',
  'close_up_villain',
  'vertical_shaft',
  'dutch_tilt',
] as const;

export const ALL_MATERIAL_EFFECTS: readonly CharacterMaterialEffect[] = [
  'none',
  'frozen_ice',
  'spicy_fire',
  'soot_burnt',
  'cube_crushed',
  'gold_shine',
  'potted_cactus',
] as const;

export const ALL_HUD_STYLES: readonly HudStyle[] = [
  'classic',
  'cinema_clean',
  'level_dots',
  'depth_ruler',
] as const;

export interface UiBeatEntry {
  index: number;
  label: string;
  title: string;
  subtitleOrNarration: string;
  scenery: SceneryTheme | '';
  sceneryVariant: SceneryVariant | '';
  propId: PropId | '';
  startSec: number;
  durationSec: number;
  cameraShot?: CameraShotType | '';
  tetheredCam?: 'none' | 'hero' | 'villain' | 'both' | '';
  heroMaterial?: CharacterMaterialEffect;
  villainMaterial?: CharacterMaterialEffect;
  hudStyle?: HudStyle;
  canEditScenery: boolean;
  canEditProp: boolean;
  canEditSubtitle: boolean;
  canEditTiming: boolean;
  canEditCinema?: boolean;
}

export interface UiBeatPatch {
  title?: string;
  subtitleOrNarration?: string;
  scenery?: SceneryTheme | '';
  sceneryVariant?: SceneryVariant | '';
  propId?: PropId | '';
  durationSec?: number;
  cameraShot?: CameraShotType | '';
  tetheredCam?: 'none' | 'hero' | 'villain' | 'both' | '';
  heroMaterial?: CharacterMaterialEffect;
  villainMaterial?: CharacterMaterialEffect;
  hudStyle?: HudStyle;
}

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function round2(v: number): number {
  return Math.round(v * 100) / 100;
}

function cloneConfig(cfg: EpisodeConfig): EpisodeConfig {
  return JSON.parse(JSON.stringify(cfg)) as EpisodeConfig;
}

function positiveNum(v: unknown): number | undefined {
  return typeof v === 'number' && Number.isFinite(v) && v > 0 ? v : undefined;
}

function strOrEmpty(v: unknown): string {
  return typeof v === 'string' ? v : '';
}

function readBeatSpecProp(obj: Record<string, unknown> | undefined): PropId | '' {
  if (!obj) return '';
  const bs = obj.beatSpec as Record<string, unknown> | undefined;
  if (bs && Array.isArray(bs.props) && bs.props.length > 0) {
    const first = bs.props[0] as Record<string, unknown> | undefined;
    if (first && typeof first.propId === 'string') return first.propId as PropId;
  }
  return '';
}

function writeBeatSpecProp(obj: Record<string, unknown>, propId: PropId | ''): void {
  const bs = obj.beatSpec as Record<string, unknown> | undefined;
  if (!bs || typeof bs !== 'object') return;
  if (propId === '') {
    if (Array.isArray(bs.props) && bs.props.length > 0) {
      bs.props = [];
    }
    return;
  }
  if (Array.isArray(bs.props) && bs.props.length > 0) {
    const first = bs.props[0] as Record<string, unknown>;
    first.propId = propId;
  } else {
    bs.props = [{ propId, role: 'obstacle', pos: { x: 0.5, y: 0.66 } }];
  }
}

function computeWeightedSliceBounds(
  totalDurationSec: number,
  introDur: number,
  outroDur: number,
  weights: number[],
): Array<{ startSec: number; durationSec: number }> {
  const playable = Math.max(0.2, totalDurationSec - introDur - outroDur);
  const totalWeight = weights.reduce((acc, w) => acc + (w > 0 ? w : 1), 0) || 1;
  const out: Array<{ startSec: number; durationSec: number }> = [];
  let cursor = introDur;
  for (const w of weights) {
    const d = ((w > 0 ? w : 1) / totalWeight) * playable;
    out.push({ startSec: round2(cursor), durationSec: round2(d) });
    cursor += d;
  }
  return out;
}

function isWeaponId(id: string): id is WeaponId {
  return (ALL_WEAPON_IDS as readonly string[]).includes(id);
}

export function extractUiBeatsFromConfig(config: EpisodeConfig): UiBeatEntry[] {
  const p = (config.params ?? {}) as Record<string, unknown>;
  const totalDur = Math.max(1, config.durationSec || 24);

  switch (config.templateId) {
    case 'T9_LongStoryAdventureMovie': {
      const acts = Array.isArray(p.acts) ? (p.acts as Array<Record<string, unknown>>) : [];
      if (acts.length === 0) break;
      const openingDur = clamp(totalDur * 0.06, Math.min(0.24, totalDur * 0.14), 5.0);
      const endingDur = clamp(totalDur * 0.09, Math.min(0.28, totalDur * 0.16), 10.0);
      const slices = computeWeightedSliceBounds(
        totalDur,
        openingDur,
        endingDur,
        acts.map((a) => positiveNum(a.durationSec) ?? 1),
      );
      return acts.map((act, i) => {
        const beats = Array.isArray(act.beats) ? (act.beats as Array<Record<string, unknown>>) : [];
        const b0 = beats[0];
        const b0Props = b0 && Array.isArray(b0.props) ? (b0.props as Array<Record<string, unknown>>) : [];
        const prop =
          (b0 && typeof b0.prop === 'string' ? (b0.prop as PropId) : undefined) ??
          (b0Props[0] && typeof b0Props[0].propId === 'string' ? (b0Props[0].propId as PropId) : undefined) ??
          (readBeatSpecProp(b0) || '');
        const actNum = typeof act.actNumber === 'number' ? act.actNumber : i + 1;
        return {
          index: i,
          label: `Act ${actNum}`,
          title: strOrEmpty(act.title) || `Act ${actNum}`,
          subtitleOrNarration: strOrEmpty(act.narrationSubtitle) || (b0 ? strOrEmpty(b0.caption) : ''),
          scenery: (strOrEmpty(act.scenery) as SceneryTheme | '') || '',
          sceneryVariant: (strOrEmpty(act.variant) as SceneryVariant | '') || '',
          propId: prop,
          startSec: slices[i]!.startSec,
          durationSec: round2(positiveNum(act.durationSec) ?? slices[i]!.durationSec),
          cameraShot: (b0 ? (strOrEmpty(b0.cameraShot) as CameraShotType | '') : '') || '',
          tetheredCam: (b0 ? (strOrEmpty(b0.tetheredCam) as 'none' | 'hero' | 'villain' | 'both' | '') : '') || '',
          heroMaterial: (b0 && typeof b0.heroMaterial === 'string' ? b0.heroMaterial : 'none') as CharacterMaterialEffect,
          villainMaterial: (b0 && typeof b0.villainMaterial === 'string' ? b0.villainMaterial : 'none') as CharacterMaterialEffect,
          hudStyle: (typeof act.hudStyle === 'string' ? act.hudStyle : typeof p.hudStyle === 'string' ? p.hudStyle : 'classic') as HudStyle,
          canEditScenery: true,
          canEditProp: true,
          canEditSubtitle: true,
          canEditTiming: true,
          canEditCinema: true,
        };
      });
    }

    case 'T7_Long100DoorsEscape': {
      const rooms = Array.isArray(p.rooms) ? (p.rooms as Array<Record<string, unknown>>) : [];
      if (rooms.length === 0) break;
      const cutaway = typeof p.towerCutawayEnabled === 'boolean' ? p.towerCutawayEnabled : true;
      const introDur = cutaway ? clamp(totalDur * 0.075, Math.min(0.28, totalDur * 0.12), 6.0) : 0;
      const finaleDur = clamp(totalDur * 0.11, Math.min(0.32, totalDur * 0.18), 14.0);
      const slices = computeWeightedSliceBounds(
        totalDur,
        introDur,
        finaleDur,
        rooms.map((r) => positiveNum(r.durationSec) ?? 1),
      );
      return rooms.map((room, i) => {
        const num = typeof room.roomNumber === 'number' ? room.roomNumber : i + 1;
        const prop =
          readBeatSpecProp(room) ||
          (i === rooms.length - 1 && typeof p.finalVaultRewardProp === 'string'
            ? (p.finalVaultRewardProp as PropId)
            : '');
        return {
          index: i,
          label: `Door ${num}`,
          title: strOrEmpty(room.title) || `Door ${num}`,
          subtitleOrNarration: strOrEmpty(room.solutionHint),
          scenery: (strOrEmpty(room.scenery) as SceneryTheme | '') || '',
          sceneryVariant: (strOrEmpty(room.variant) as SceneryVariant | '') || '',
          propId: prop,
          startSec: slices[i]!.startSec,
          durationSec: round2(positiveNum(room.durationSec) ?? slices[i]!.durationSec),
          canEditScenery: true,
          canEditProp: true,
          canEditSubtitle: true,
          canEditTiming: true,
        };
      });
    }

    case 'T8_LongEvolutionTournament': {
      const rounds = Array.isArray(p.rounds) ? (p.rounds as Array<Record<string, unknown>>) : [];
      if (rounds.length === 0) break;
      const introDur = clamp(totalDur * 0.08, Math.min(0.26, totalDur * 0.14), 6.0);
      const podiumDur = clamp(totalDur * 0.13, Math.min(0.32, totalDur * 0.18), 14.0);
      const slices = computeWeightedSliceBounds(
        totalDur,
        introDur,
        podiumDur,
        rounds.map((r) => positiveNum(r.durationSec) ?? 1),
      );
      return rounds.map((round, i) => {
        const num = typeof round.roundNumber === 'number' ? round.roundNumber : i + 1;
        return {
          index: i,
          label: `Round ${num}`,
          title: strOrEmpty(round.title) || `Round ${num}`,
          subtitleOrNarration: strOrEmpty(round.arenaMode),
          scenery: (strOrEmpty(round.scenery) as SceneryTheme | '') || '',
          sceneryVariant: (strOrEmpty(round.variant) as SceneryVariant | '') || '',
          propId: readBeatSpecProp(round),
          startSec: slices[i]!.startSec,
          durationSec: round2(positiveNum(round.durationSec) ?? slices[i]!.durationSec),
          canEditScenery: true,
          canEditProp: Boolean(round.beatSpec),
          canEditSubtitle: true,
          canEditTiming: true,
        };
      });
    }

    case 'T10_LongVsBossRush': {
      const bosses = Array.isArray(p.bosses) ? (p.bosses as Array<Record<string, unknown>>) : [];
      if (bosses.length === 0) break;
      const introDur = clamp(totalDur * 0.06, Math.min(0.24, totalDur * 0.14), 4.5);
      const victoryDur = clamp(totalDur * 0.1, Math.min(0.3, totalDur * 0.16), 10.0);
      const slices = computeWeightedSliceBounds(
        totalDur,
        introDur,
        victoryDur,
        bosses.map((b) => positiveNum(b.durationSec) ?? 1),
      );
      return bosses.map((boss, i) => {
        const num = typeof boss.bossNumber === 'number' ? boss.bossNumber : i + 1;
        return {
          index: i,
          label: `Boss ${num}`,
          title: strOrEmpty(boss.title) || strOrEmpty(boss.name) || `Boss ${num}`,
          subtitleOrNarration: strOrEmpty(boss.rewardUpgradeName),
          scenery: (strOrEmpty(boss.scenery) as SceneryTheme | '') || '',
          sceneryVariant: (strOrEmpty(boss.variant) as SceneryVariant | '') || '',
          propId: (strOrEmpty(boss.rewardUpgradeIcon) as PropId | '') || '',
          startSec: slices[i]!.startSec,
          durationSec: round2(positiveNum(boss.durationSec) ?? slices[i]!.durationSec),
          canEditScenery: true,
          canEditProp: true,
          canEditSubtitle: true,
          canEditTiming: true,
        };
      });
    }

    case 'T5_Long12StagesHeist': {
      const stages = Array.isArray(p.stages) ? (p.stages as Array<Record<string, unknown>>) : [];
      if (stages.length === 0) break;
      const overviewDur = typeof p.overviewDurationSec === 'number' ? Math.max(0, p.overviewDurationSec) : 0;
      const secretDur = Math.min(4.0, totalDur * 0.16);
      const stagesDur = Math.max(0.2, totalDur - overviewDur - secretDur);
      const perStage = stagesDur / stages.length;
      return stages.map((st, i) => {
        const num = typeof st.stageNumber === 'number' ? st.stageNumber : typeof st.index === 'number' ? st.index : i + 1;
        return {
          index: i,
          label: `Stage ${num}`,
          title: strOrEmpty(st.name) || `Stage ${num}`,
          subtitleOrNarration: strOrEmpty(st.solutionCaption) || strOrEmpty(st.solutionSummary),
          scenery: (strOrEmpty(st.scenery) as SceneryTheme | '') || '',
          sceneryVariant: (strOrEmpty(st.variant) as SceneryVariant | '') || '',
          propId: (strOrEmpty(st.obstacleProp) as PropId | '') || '',
          startSec: round2(overviewDur + i * perStage),
          durationSec: round2(positiveNum(st.durationSec) ?? perStage),
          canEditScenery: true,
          canEditProp: true,
          canEditSubtitle: true,
          canEditTiming: true,
        };
      });
    }

    case 'T4_Long10LivesGauntlet': {
      const levels = Array.isArray(p.levels) ? (p.levels as Array<Record<string, unknown>>) : [];
      if (levels.length === 0) break;
      const coldOpenSec =
        typeof p.coldOpenDurationSec === 'number'
          ? Math.max(0, p.coldOpenDurationSec)
          : typeof p.coldOpenSec === 'number'
            ? Math.max(0, p.coldOpenSec)
            : 0;
      const playableDur = Math.max(0.2, totalDur - coldOpenSec);
      const perLevel = playableDur / levels.length;
      return levels.map((lv, i) => {
        const num = typeof lv.levelNumber === 'number' ? lv.levelNumber : typeof lv.index === 'number' ? lv.index : i + 1;
        return {
          index: i,
          label: `Level ${num}`,
          title: strOrEmpty(lv.name) || `Level ${num}`,
          subtitleOrNarration: strOrEmpty(lv.statLabel) || strOrEmpty(lv.subtitle),
          scenery: (strOrEmpty(lv.scenery) as SceneryTheme | '') || '',
          sceneryVariant: (strOrEmpty(lv.variant) as SceneryVariant | '') || '',
          propId: (strOrEmpty(lv.gagProp) || strOrEmpty(lv.hazardProp) || '') as PropId | '',
          startSec: round2(coldOpenSec + i * perLevel),
          durationSec: round2(positiveNum(lv.durationSec) ?? perLevel),
          canEditScenery: true,
          canEditProp: true,
          canEditSubtitle: true,
          canEditTiming: true,
        };
      });
    }

    case 'T6_LongSizeComparison': {
      const chapters = Array.isArray(p.chapters) ? (p.chapters as Array<Record<string, unknown>>) : [];
      const flatItems = Array.isArray(p.items) ? (p.items as Array<Record<string, unknown>>) : [];
      const entries: Array<{ item: Record<string, unknown>; chapterScenery: SceneryTheme | ''; chapterVariant: SceneryVariant | '' }> = [];
      if (chapters.length > 0) {
        for (const ch of chapters) {
          const items = Array.isArray(ch.items) ? (ch.items as Array<Record<string, unknown>>) : [];
          const chScenery = (strOrEmpty(ch.scenery) as SceneryTheme | '') || '';
          const chVariant = (strOrEmpty(ch.variant) as SceneryVariant | '') || '';
          for (const item of items) {
            entries.push({ item, chapterScenery: chScenery, chapterVariant: chVariant });
          }
        }
      } else if (flatItems.length > 0) {
        for (const item of flatItems) {
          entries.push({ item, chapterScenery: '', chapterVariant: '' });
        }
      }
      if (entries.length === 0) break;
      const perItem = Math.max(0.1, totalDur / entries.length);
      return entries.map(({ item, chapterScenery, chapterVariant }, i) => ({
        index: i,
        label: `Item ${i + 1}`,
        title: strOrEmpty(item.name) || `Item ${i + 1}`,
        subtitleOrNarration: strOrEmpty(item.gagCaption) || strOrEmpty(item.displaySize),
        scenery: ((strOrEmpty(item.scenery) as SceneryTheme | '') || chapterScenery) as SceneryTheme | '',
        sceneryVariant: ((strOrEmpty(item.variant) as SceneryVariant | '') || chapterVariant) as SceneryVariant | '',
        propId: (strOrEmpty(item.propId) as PropId | '') || '',
        startSec: round2(i * perItem),
        durationSec: round2(positiveNum(item.durationSec) ?? perItem),
        canEditScenery: true,
        canEditProp: true,
        canEditSubtitle: true,
        canEditTiming: true,
      }));
    }

    case 'T3_ShortsDrama3Part': {
      const scenes = Array.isArray(p.scenes) ? (p.scenes as Array<Record<string, unknown>>) : [];
      if (scenes.length === 0) break;
      return scenes.map((sc, i) => {
        const beats = Array.isArray(sc.beats) ? (sc.beats as Array<Record<string, unknown>>) : [];
        const b0 = beats[0];
        const b0Props = b0 && Array.isArray(b0.props) ? (b0.props as Array<Record<string, unknown>>) : [];
        const startSec =
          typeof b0?.timeSec === 'number'
            ? b0.timeSec
            : typeof sc.startSec === 'number'
              ? sc.startSec
              : round2((i / scenes.length) * totalDur);
        const endSec = typeof sc.endSec === 'number' ? sc.endSec : round2(((i + 1) / scenes.length) * totalDur);
        const durSec =
          typeof b0?.durationSec === 'number'
            ? b0.durationSec
            : Math.max(0.5, round2(endSec - startSec));
        const title =
          (b0 ? strOrEmpty(b0.caption) : '') ||
          strOrEmpty(sc.caption) ||
          strOrEmpty(sc.id) ||
          `Scene ${i + 1}`;
        return {
          index: i,
          label: `Scene ${i + 1}`,
          title,
          subtitleOrNarration: (b0 ? strOrEmpty(b0.caption) : '') || strOrEmpty(sc.caption),
          scenery: (strOrEmpty(sc.scenery) as SceneryTheme | '') || '',
          sceneryVariant: ((b0 ? strOrEmpty(b0.variant) : '') || strOrEmpty(sc.variant)) as SceneryVariant | '',
          propId: (b0Props[0] && typeof b0Props[0].propId === 'string' ? (b0Props[0].propId as PropId) : '') || '',
          startSec: round2(startSec),
          durationSec: round2(durSec),
          canEditScenery: true,
          canEditProp: Boolean(b0),
          canEditSubtitle: true,
          canEditTiming: true,
        };
      });
    }

    case 'T2_ShortsMultiplier': {
      const tiers = Array.isArray(p.tiers) ? (p.tiers as Array<Record<string, unknown>>) : [];
      const weapons = Array.isArray(p.weapons) ? (p.weapons as string[]) : [];
      const fallbackScenery = (strOrEmpty(p.scenery) as SceneryTheme | '') || '';
      const fallbackVariant = (strOrEmpty(p.variant) as SceneryVariant | '') || '';
      if (tiers.length > 0) {
        const tierWindow = totalDur * 0.84;
        const perTier = tierWindow / tiers.length;
        return tiers.map((tier, i) => ({
          index: i,
          label: `Tier ${i + 1}`,
          title: strOrEmpty(tier.name) || `Tier ${i + 1}`,
          subtitleOrNarration: strOrEmpty(tier.popupText),
          scenery: ((strOrEmpty(tier.scenery) as SceneryTheme | '') || fallbackScenery) as SceneryTheme | '',
          sceneryVariant: ((strOrEmpty(tier.variant) as SceneryVariant | '') || fallbackVariant) as SceneryVariant | '',
          propId: (strOrEmpty(tier.weapon) as PropId | '') || '',
          startSec: round2((i / tiers.length) * tierWindow),
          durationSec: round2(positiveNum(tier.durationSec) ?? perTier),
          canEditScenery: true,
          canEditProp: true,
          canEditSubtitle: true,
          canEditTiming: true,
        }));
      }
      if (weapons.length > 0) {
        const tierTitles = Array.isArray(p.tierTitles) ? (p.tierTitles as string[]) : [];
        const tierWindow = totalDur * 0.84;
        const perTier = tierWindow / weapons.length;
        return weapons.map((w, i) => ({
          index: i,
          label: `Tier ${i + 1}`,
          title: strOrEmpty(tierTitles[i]) || w.replace(/_/g, ' ').toUpperCase(),
          subtitleOrNarration: '',
          scenery: fallbackScenery,
          sceneryVariant: fallbackVariant,
          propId: w as PropId,
          startSec: round2((i / weapons.length) * tierWindow),
          durationSec: round2(perTier),
          canEditScenery: true,
          canEditProp: true,
          canEditSubtitle: false,
          canEditTiming: false,
        }));
      }
      break;
    }

    case 'T1_ShortsPhysicsNote': {
      const chapters = Array.isArray(p.chapters) ? (p.chapters as Array<Record<string, unknown>>) : [];
      const fallbackScenery = (strOrEmpty(p.scenery) as SceneryTheme | '') || '';
      const fallbackVariant = (strOrEmpty(p.sceneryVariant) as SceneryVariant | '') || '';
      if (chapters.length > 0) {
        const perCh = totalDur / chapters.length;
        return chapters.map((ch, i) => ({
          index: i,
          label: `Beat ${i + 1}`,
          title: strOrEmpty(ch.title) || `Beat ${i + 1}`,
          subtitleOrNarration: strOrEmpty(p.climaxTitle) || config.hookText,
          scenery: ((strOrEmpty(ch.scenery) as SceneryTheme | '') || fallbackScenery) as SceneryTheme | '',
          sceneryVariant: fallbackVariant,
          propId: '',
          startSec: round2(i * perCh),
          durationSec: round2(perCh),
          canEditScenery: true,
          canEditProp: false,
          canEditSubtitle: true,
          canEditTiming: false,
        }));
      }
      return [
        {
          index: 0,
          label: 'Beat 1',
          title: config.hookText || config.title,
          subtitleOrNarration: strOrEmpty(p.climaxTitle) || config.ctaText || '',
          scenery: fallbackScenery,
          sceneryVariant: fallbackVariant,
          propId: '',
          startSec: 0,
          durationSec: round2(totalDur),
          canEditScenery: true,
          canEditProp: false,
          canEditSubtitle: true,
          canEditTiming: false,
        },
      ];
    }
  }

  return [
    {
      index: 0,
      label: 'Beat 1',
      title: config.title,
      subtitleOrNarration: config.hookText,
      scenery: '',
      sceneryVariant: '',
      propId: '',
      startSec: 0,
      durationSec: round2(totalDur),
      canEditScenery: false,
      canEditProp: false,
      canEditSubtitle: false,
      canEditTiming: false,
    },
  ];
}

export function applyBeatPatch(config: EpisodeConfig, beatIndex: number, patch: UiBeatPatch): EpisodeConfig {
  const next = cloneConfig(config);
  const p = next.params as Record<string, unknown>;
  const existingBeats = extractUiBeatsFromConfig(config);
  if (beatIndex < 0 || beatIndex >= existingBeats.length) {
    return next;
  }
  const currentBeat = existingBeats[beatIndex]!;

  const adjustTotalDuration = (oldDur: number, requestedDur: number | undefined): number | undefined => {
    if (typeof requestedDur !== 'number' || !Number.isFinite(requestedDur) || requestedDur <= 0) {
      return undefined;
    }
    const clampedNew = clamp(round2(requestedDur), 0.5, 300);
    const delta = clampedNew - oldDur;
    next.durationSec = clamp(round2(next.durationSec + delta), 1, 900);
    return clampedNew;
  };

  switch (next.templateId) {
    case 'T9_LongStoryAdventureMovie': {
      const acts = Array.isArray(p.acts) ? (p.acts as Array<Record<string, unknown>>) : [];
      const act = acts[beatIndex];
      if (!act) return next;
      if (patch.title !== undefined) act.title = patch.title;
      if (patch.subtitleOrNarration !== undefined) act.narrationSubtitle = patch.subtitleOrNarration;
      if (patch.scenery !== undefined && patch.scenery !== '') act.scenery = patch.scenery;
      if (patch.sceneryVariant !== undefined) {
        if (patch.sceneryVariant === '') delete act.variant;
        else act.variant = patch.sceneryVariant;
      }
      if (patch.propId !== undefined) {
        const beats = Array.isArray(act.beats) ? (act.beats as Array<Record<string, unknown>>) : [];
        if (beats.length === 0 && patch.propId !== '') {
          act.beats = [
            {
              offsetRatio: 0,
              caption: strOrEmpty(act.narrationSubtitle) || strOrEmpty(act.title),
              action: 'travel',
              heroPos: { x: 0.34, y: 0.72 },
              villainPos: { x: 0.72, y: 0.72 },
              heroExpression: 'happy',
              villainExpression: 'evil',
              prop: patch.propId,
            },
          ];
        } else if (beats[0]) {
          if (patch.propId === '') {
            delete beats[0].prop;
          } else {
            beats[0].prop = patch.propId;
            if (Array.isArray(beats[0].props) && beats[0].props[0]) {
              (beats[0].props[0] as Record<string, unknown>).propId = patch.propId;
            }
          }
          writeBeatSpecProp(beats[0], patch.propId);
        }
      }
      if (patch.hudStyle !== undefined) {
        act.hudStyle = patch.hudStyle;
      }
      const ensureFirstBeat = (): Record<string, unknown> | undefined => {
        const beats = Array.isArray(act.beats) ? (act.beats as Array<Record<string, unknown>>) : [];
        return beats[0];
      };
      const b0 = ensureFirstBeat();
      if (b0) {
        if (patch.cameraShot !== undefined) {
          if (patch.cameraShot === '') delete b0.cameraShot;
          else b0.cameraShot = patch.cameraShot;
        }
        if (patch.tetheredCam !== undefined) {
          if (patch.tetheredCam === '') delete b0.tetheredCam;
          else b0.tetheredCam = patch.tetheredCam;
        }
        if (patch.heroMaterial !== undefined) {
          if (patch.heroMaterial === 'none') delete b0.heroMaterial;
          else b0.heroMaterial = patch.heroMaterial;
        }
        if (patch.villainMaterial !== undefined) {
          if (patch.villainMaterial === 'none') delete b0.villainMaterial;
          else b0.villainMaterial = patch.villainMaterial;
        }
      }
      const newDur = adjustTotalDuration(currentBeat.durationSec, patch.durationSec);
      if (newDur !== undefined) act.durationSec = newDur;
      return next;
    }

    case 'T7_Long100DoorsEscape': {
      const rooms = Array.isArray(p.rooms) ? (p.rooms as Array<Record<string, unknown>>) : [];
      const room = rooms[beatIndex];
      if (!room) return next;
      if (patch.title !== undefined) room.title = patch.title;
      if (patch.subtitleOrNarration !== undefined) room.solutionHint = patch.subtitleOrNarration;
      if (patch.scenery !== undefined && patch.scenery !== '') room.scenery = patch.scenery;
      if (patch.sceneryVariant !== undefined) {
        if (patch.sceneryVariant === '') delete room.variant;
        else room.variant = patch.sceneryVariant;
      }
      if (patch.propId !== undefined) {
        if (room.beatSpec && typeof room.beatSpec === 'object') {
          writeBeatSpecProp(room, patch.propId);
        }
        if (beatIndex === rooms.length - 1 && patch.propId !== '') {
          p.finalVaultRewardProp = patch.propId;
        }
      }
      const newDur = adjustTotalDuration(currentBeat.durationSec, patch.durationSec);
      if (newDur !== undefined) room.durationSec = newDur;
      return next;
    }

    case 'T8_LongEvolutionTournament': {
      const rounds = Array.isArray(p.rounds) ? (p.rounds as Array<Record<string, unknown>>) : [];
      const round = rounds[beatIndex];
      if (!round) return next;
      if (patch.title !== undefined) round.title = patch.title;
      if (patch.subtitleOrNarration !== undefined) round.arenaMode = patch.subtitleOrNarration;
      if (patch.scenery !== undefined && patch.scenery !== '') round.scenery = patch.scenery;
      if (patch.sceneryVariant !== undefined) {
        if (patch.sceneryVariant === '') delete round.variant;
        else round.variant = patch.sceneryVariant;
      }
      if (patch.propId !== undefined && round.beatSpec && typeof round.beatSpec === 'object') {
        writeBeatSpecProp(round, patch.propId);
      }
      const newDur = adjustTotalDuration(currentBeat.durationSec, patch.durationSec);
      if (newDur !== undefined) round.durationSec = newDur;
      return next;
    }

    case 'T10_LongVsBossRush': {
      const bosses = Array.isArray(p.bosses) ? (p.bosses as Array<Record<string, unknown>>) : [];
      const boss = bosses[beatIndex];
      if (!boss) return next;
      if (patch.title !== undefined) boss.title = patch.title;
      if (patch.subtitleOrNarration !== undefined) boss.rewardUpgradeName = patch.subtitleOrNarration;
      if (patch.scenery !== undefined && patch.scenery !== '') boss.scenery = patch.scenery;
      if (patch.sceneryVariant !== undefined) {
        if (patch.sceneryVariant === '') delete boss.variant;
        else boss.variant = patch.sceneryVariant;
      }
      if (patch.propId !== undefined && patch.propId !== '') boss.rewardUpgradeIcon = patch.propId;
      const newDur = adjustTotalDuration(currentBeat.durationSec, patch.durationSec);
      if (newDur !== undefined) boss.durationSec = newDur;
      return next;
    }

    case 'T5_Long12StagesHeist': {
      const stages = Array.isArray(p.stages) ? (p.stages as Array<Record<string, unknown>>) : [];
      const stage = stages[beatIndex];
      if (!stage) return next;
      if (patch.title !== undefined) stage.name = patch.title;
      if (patch.subtitleOrNarration !== undefined) {
        stage.solutionCaption = patch.subtitleOrNarration;
        if (typeof stage.solutionSummary === 'string') {
          stage.solutionSummary = patch.subtitleOrNarration;
        }
      }
      if (patch.scenery !== undefined && patch.scenery !== '') stage.scenery = patch.scenery;
      if (patch.sceneryVariant !== undefined) {
        if (patch.sceneryVariant === '') delete stage.variant;
        else stage.variant = patch.sceneryVariant;
      }
      if (patch.propId !== undefined && patch.propId !== '') stage.obstacleProp = patch.propId;
      const newDur = adjustTotalDuration(currentBeat.durationSec, patch.durationSec);
      if (newDur !== undefined) stage.durationSec = newDur;
      return next;
    }

    case 'T4_Long10LivesGauntlet': {
      const levels = Array.isArray(p.levels) ? (p.levels as Array<Record<string, unknown>>) : [];
      const level = levels[beatIndex];
      if (!level) return next;
      if (patch.title !== undefined) level.name = patch.title;
      if (patch.subtitleOrNarration !== undefined) {
        if (typeof level.subtitle === 'string' && typeof level.statLabel !== 'string') {
          level.subtitle = patch.subtitleOrNarration;
        } else {
          level.statLabel = patch.subtitleOrNarration;
          if (typeof level.subtitle === 'string') level.subtitle = patch.subtitleOrNarration;
        }
      }
      if (patch.scenery !== undefined && patch.scenery !== '') level.scenery = patch.scenery;
      if (patch.sceneryVariant !== undefined) {
        if (patch.sceneryVariant === '') delete level.variant;
        else level.variant = patch.sceneryVariant;
      }
      if (patch.propId !== undefined && patch.propId !== '') {
        if (typeof level.hazardProp === 'string' && typeof level.gagProp !== 'string') {
          level.hazardProp = patch.propId;
        } else {
          level.gagProp = patch.propId;
          if (typeof level.hazardProp === 'string') level.hazardProp = patch.propId;
        }
      }
      const newDur = adjustTotalDuration(currentBeat.durationSec, patch.durationSec);
      if (newDur !== undefined) level.durationSec = newDur;
      return next;
    }

    case 'T6_LongSizeComparison': {
      const chapters = Array.isArray(p.chapters) ? (p.chapters as Array<Record<string, unknown>>) : [];
      const flatItems = Array.isArray(p.items) ? (p.items as Array<Record<string, unknown>>) : [];
      let targetItem: Record<string, unknown> | undefined;
      if (chapters.length > 0) {
        let idx = 0;
        for (const ch of chapters) {
          const items = Array.isArray(ch.items) ? (ch.items as Array<Record<string, unknown>>) : [];
          for (const item of items) {
            if (idx === beatIndex) {
              targetItem = item;
              break;
            }
            idx += 1;
          }
          if (targetItem) break;
        }
      } else {
        targetItem = flatItems[beatIndex];
      }
      if (!targetItem) return next;
      if (patch.title !== undefined) targetItem.name = patch.title;
      if (patch.subtitleOrNarration !== undefined) {
        targetItem.gagCaption = patch.subtitleOrNarration;
      }
      if (patch.scenery !== undefined && patch.scenery !== '') targetItem.scenery = patch.scenery;
      if (patch.sceneryVariant !== undefined) {
        if (patch.sceneryVariant === '') delete targetItem.variant;
        else targetItem.variant = patch.sceneryVariant;
      }
      if (patch.propId !== undefined) {
        if (patch.propId === '') delete targetItem.propId;
        else targetItem.propId = patch.propId;
      }
      const newDur = adjustTotalDuration(currentBeat.durationSec, patch.durationSec);
      if (newDur !== undefined) targetItem.durationSec = newDur;
      return next;
    }

    case 'T3_ShortsDrama3Part': {
      const scenes = Array.isArray(p.scenes) ? (p.scenes as Array<Record<string, unknown>>) : [];
      const scene = scenes[beatIndex];
      if (!scene) return next;
      const beats = Array.isArray(scene.beats) ? (scene.beats as Array<Record<string, unknown>>) : [];
      const b0 = beats[0];
      if (patch.subtitleOrNarration !== undefined) {
        if (b0 && patch.title === undefined) b0.caption = patch.subtitleOrNarration;
        else scene.caption = patch.subtitleOrNarration;
      }
      if (patch.title !== undefined) {
        if (b0) b0.caption = patch.title;
        else scene.caption = patch.title;
      }
      if (patch.scenery !== undefined && patch.scenery !== '') scene.scenery = patch.scenery;
      if (patch.sceneryVariant !== undefined) {
        if (patch.sceneryVariant === '') {
          delete scene.variant;
          if (b0) delete b0.variant;
        } else {
          scene.variant = patch.sceneryVariant;
          if (b0) b0.variant = patch.sceneryVariant;
        }
      }
      if (patch.propId !== undefined && b0) {
        if (patch.propId === '') {
          if (Array.isArray(b0.props)) b0.props = [];
        } else if (Array.isArray(b0.props) && b0.props[0]) {
          (b0.props[0] as Record<string, unknown>).propId = patch.propId;
        } else {
          b0.props = [{ propId: patch.propId, pos: { x: 0.5, y: 0.66 } }];
        }
      }
      if (typeof patch.durationSec === 'number' && Number.isFinite(patch.durationSec) && patch.durationSec > 0) {
        const newDur = clamp(round2(patch.durationSec), 0.5, 300);
        const delta = newDur - currentBeat.durationSec;
        const scStart = typeof scene.startSec === 'number' ? scene.startSec : currentBeat.startSec;
        scene.endSec = round2(scStart + newDur);
        if (b0) {
          b0.timeSec = scStart;
          b0.durationSec = newDur;
        }
        for (let k = beatIndex + 1; k < scenes.length; k += 1) {
          const sNext = scenes[k]!;
          if (typeof sNext.startSec === 'number') sNext.startSec = round2(Math.max(0, sNext.startSec + delta));
          if (typeof sNext.endSec === 'number') sNext.endSec = round2(Math.max(0.5, sNext.endSec + delta));
          const nb = Array.isArray(sNext.beats) ? (sNext.beats as Array<Record<string, unknown>>) : [];
          for (const b of nb) {
            if (typeof b.timeSec === 'number') b.timeSec = round2(Math.max(0, b.timeSec + delta));
          }
        }
        next.durationSec = clamp(round2(next.durationSec + delta), 1, 900);
      }
      return next;
    }

    case 'T2_ShortsMultiplier': {
      const tiers = Array.isArray(p.tiers) ? (p.tiers as Array<Record<string, unknown>>) : [];
      const weapons = Array.isArray(p.weapons) ? (p.weapons as string[]) : [];
      if (tiers[beatIndex]) {
        const tier = tiers[beatIndex]!;
        if (patch.title !== undefined) tier.name = patch.title;
        if (patch.subtitleOrNarration !== undefined) tier.popupText = patch.subtitleOrNarration;
        if (patch.scenery !== undefined && patch.scenery !== '') tier.scenery = patch.scenery;
        if (patch.sceneryVariant !== undefined) {
          if (patch.sceneryVariant === '') delete tier.variant;
          else tier.variant = patch.sceneryVariant;
        }
        if (patch.propId !== undefined && patch.propId !== '' && isWeaponId(patch.propId)) {
          tier.weapon = patch.propId;
        }
        const newDur = adjustTotalDuration(currentBeat.durationSec, patch.durationSec);
        if (newDur !== undefined) tier.durationSec = newDur;
      } else if (weapons[beatIndex] !== undefined) {
        if (patch.title !== undefined) {
          const tierTitles = Array.isArray(p.tierTitles)
            ? [...(p.tierTitles as string[])]
            : weapons.map((w) => w.replace(/_/g, ' ').toUpperCase());
          tierTitles[beatIndex] = patch.title;
          p.tierTitles = tierTitles;
        }
        if (patch.scenery !== undefined && patch.scenery !== '') p.scenery = patch.scenery;
        if (patch.sceneryVariant !== undefined) {
          if (patch.sceneryVariant === '') delete p.variant;
          else p.variant = patch.sceneryVariant;
        }
        if (patch.propId !== undefined && patch.propId !== '' && isWeaponId(patch.propId)) {
          weapons[beatIndex] = patch.propId;
        }
      }
      return next;
    }

    case 'T1_ShortsPhysicsNote': {
      const chapters = Array.isArray(p.chapters) ? (p.chapters as Array<Record<string, unknown>>) : [];
      if (chapters[beatIndex]) {
        const ch = chapters[beatIndex]!;
        if (patch.title !== undefined) ch.title = patch.title;
        if (patch.scenery !== undefined && patch.scenery !== '') {
          ch.scenery = patch.scenery;
          p.scenery = patch.scenery;
        }
      } else {
        if (patch.title !== undefined) next.hookText = patch.title;
        if (patch.scenery !== undefined && patch.scenery !== '') p.scenery = patch.scenery;
      }
      if (patch.subtitleOrNarration !== undefined) p.climaxTitle = patch.subtitleOrNarration;
      if (patch.sceneryVariant !== undefined) {
        if (patch.sceneryVariant === '') delete p.sceneryVariant;
        else p.sceneryVariant = patch.sceneryVariant;
      }
      return next;
    }
  }

  return next;
}
