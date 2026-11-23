import { cloneCast, DEFAULT_CAST } from '../presets/characters';
import type { EpisodeConfig, SimulationEngine, TemplateId } from '../types';
import { T1ShortsPhysicsNoteEngine } from './T1_ShortsPhysicsNote';
import { T2ShortsMultiplierEngine } from './T2_ShortsMultiplier';
import { T3ShortsDrama3PartEngine } from './T3_ShortsDrama3Part';
import { T4Long10LivesGauntletEngine } from './T4_Long10LivesGauntlet';
import { T5Long12StagesHeistEngine } from './T5_Long12StagesHeist';
import { T6LongSizeComparisonEngine } from './T6_LongSizeComparison';
import { T7Long100DoorsEscapeEngine } from './T7_Long100DoorsEscape';
import { T8LongEvolutionTournamentEngine } from './T8_LongEvolutionTournament';
import { T9LongStoryAdventureMovieEngine } from './T9_LongStoryAdventureMovie';
import { T10LongVsBossRushEngine } from './T10_LongVsBossRush';

export const ALL_TEMPLATE_IDS: readonly TemplateId[] = [
  'T1_ShortsPhysicsNote',
  'T2_ShortsMultiplier',
  'T3_ShortsDrama3Part',
  'T4_Long10LivesGauntlet',
  'T5_Long12StagesHeist',
  'T6_LongSizeComparison',
  'T7_Long100DoorsEscape',
  'T8_LongEvolutionTournament',
  'T9_LongStoryAdventureMovie',
  'T10_LongVsBossRush',
] as const;

export function createSimulationEngine(templateId: TemplateId): SimulationEngine {
  switch (templateId) {
    case 'T1_ShortsPhysicsNote':
      return new T1ShortsPhysicsNoteEngine();
    case 'T2_ShortsMultiplier':
      return new T2ShortsMultiplierEngine();
    case 'T3_ShortsDrama3Part':
      return new T3ShortsDrama3PartEngine();
    case 'T4_Long10LivesGauntlet':
      return new T4Long10LivesGauntletEngine();
    case 'T5_Long12StagesHeist':
      return new T5Long12StagesHeistEngine();
    case 'T6_LongSizeComparison':
      return new T6LongSizeComparisonEngine();
    case 'T7_Long100DoorsEscape':
      return new T7Long100DoorsEscapeEngine();
    case 'T8_LongEvolutionTournament':
      return new T8LongEvolutionTournamentEngine();
    case 'T9_LongStoryAdventureMovie':
      return new T9LongStoryAdventureMovieEngine();
    case 'T10_LongVsBossRush':
      return new T10LongVsBossRushEngine();
  }
}

export interface BuiltinPresetEntry {
  id: string;
  name: string;
  templateId: TemplateId;
  format: '9:16' | '16:9';
  source: 'builtin' | 'file';
  config: EpisodeConfig;
}

export function getBuiltinPresets(): BuiltinPresetEntry[] {
  const cast = () => cloneCast(DEFAULT_CAST);

  const t1: EpisodeConfig = {
    schemaVersion: '1.0',
    id: 'preset_t1_physics_grow',
    title: 'Vex Grows +11.5% Every Miss — Can Pip Survive?',
    slug: 'preset_t1_physics_grow',
    templateId: 'T1_ShortsPhysicsNote',
    format: '9:16',
    fps: 60,
    durationSec: 24,
    seed: 101,
    hookText: 'VEX GROWS +11.5% EVERY MISS!',
    ctaText: 'HOW MANY DID PIP DODGE? COMMENT!',
    partBadge: null,
    characters: cast(),
    audio: {
      masterVolume: 0.92,
      noteVolume: 0.88,
      sfxVolume: 0.85,
      bgmVolume: 0.42,
      scale: 'pentatonic_major',
      instrument: 'marimba',
      bgmEnabled: true,
      bgmMood: 'playful',
    },
    thumbnail: {
      layout: 'world_action',
      headline: '+11.5% GIANT!',
      heroExpression: 'surprised',
      villainExpression: 'angry',
      accentProp: 'star_donut',
    },
    params: {
      variant: 'grow_on_miss',
      cageShape: 'circle',
      cageSides: 12,
      cageRotationSpeed: 0.8,
      growthRate: 0.115,
      multiplyFactor: 2,
      gravity: 900,
      restitution: 0.98,
      initialSpeed: 760,
      maxActiveBodies: 120,
      shatterAtProgress: 0.86,
      counterLabel: 'DODGES',
      climaxTitle: 'CAGE SHATTERED!',
    },
  };

  const t2: EpisodeConfig = {
    schemaVersion: '1.0',
    id: 'preset_t2_multiplier',
    title: 'Can Vex Slice Pip? Every Cut Makes MORE!',
    slug: 'preset_t2_multiplier',
    templateId: 'T2_ShortsMultiplier',
    format: '9:16',
    fps: 60,
    durationSec: 24,
    seed: 202,
    hookText: 'EVERY HIT MULTIPLIES PIP x2!',
    ctaText: 'WHAT SHOULD VEX TRY NEXT?',
    partBadge: null,
    characters: cast(),
    audio: {
      masterVolume: 0.92,
      noteVolume: 0.8,
      sfxVolume: 0.9,
      bgmVolume: 0.45,
      scale: 'pentatonic_minor',
      instrument: 'soft_synth',
      bgmEnabled: true,
      bgmMood: 'scheming',
    },
    thumbnail: {
      layout: 'split_panic',
      headline: '1,000,000 PIPS!',
      heroExpression: 'happy',
      villainExpression: 'panic',
      accentProp: 'mini_sun',
    },
    params: {
      ruleLabel: 'EVERY HIT = x2 MORE PIPS',
      multiplyFactor: 2,
      weapons: ['knife', 'hammer', 'trap', 'bomb', 'missile', 'laser_beam', 'mini_sun'],
      targetCounter: 1000000,
      maxActiveBodies: 180,
    },
  };

  const t3: EpisodeConfig = {
    schemaVersion: '1.0',
    id: 'preset_t3_drama_part1',
    title: 'Vex Kicked Pip Out In The Rain! (PART 1)',
    slug: 'preset_t3_drama_part1',
    templateId: 'T3_ShortsDrama3Part',
    format: '9:16',
    fps: 60,
    durationSec: 24,
    seed: 303,
    hookText: 'VEX LOCKED PIP OUTSIDE!',
    ctaText: 'PART 2 TOMORROW — SUBSCRIBE!',
    partBadge: 'PART 1',
    characters: cast(),
    audio: {
      masterVolume: 0.92,
      noteVolume: 0.7,
      sfxVolume: 0.9,
      bgmVolume: 0.5,
      scale: 'minor',
      instrument: 'kalimba',
      bgmEnabled: true,
      bgmMood: 'playful',
    },
    thumbnail: {
      layout: 'split_panic',
      headline: 'LOCKED OUT!',
      heroExpression: 'crying',
      villainExpression: 'evil',
      accentProp: 'house',
    },
    params: {
      partNumber: 1,
      seriesTitle: 'PIP MOVED OUT',
      cliffhangerText: 'PART 2 TOMORROW — SUBSCRIBE!',
      scenes: [
        {
          startSec: 0,
          endSec: 8,
          environment: 'cozy_house',
          weather: 'clear',
          heroExpression: 'happy',
          villainExpression: 'evil',
          heroPos: { x: 0.34, y: 0.62 },
          villainPos: { x: 0.74, y: 0.58 },
          emoteIcon: 'star_donut',
          caption: 'PIP SHARED HIS DONUT',
          bgmMood: 'playful',
          sfx: 'pop',
        },
        {
          startSec: 8,
          endSec: 16,
          environment: 'cozy_house',
          weather: 'clear',
          heroExpression: 'surprised',
          villainExpression: 'angry',
          heroPos: { x: 0.22, y: 0.63 },
          villainPos: { x: 0.54, y: 0.58 },
          emoteIcon: 'exclamation',
          caption: 'VEX GOT JEALOUS!',
          bgmMood: 'scheming',
          sfx: 'whoosh',
        },
        {
          startSec: 16,
          endSec: 24,
          environment: 'rainy_street',
          weather: 'rain',
          heroExpression: 'crying',
          villainExpression: 'smug',
          heroPos: { x: 0.42, y: 0.66 },
          villainPos: { x: 0.78, y: 0.48 },
          emoteIcon: 'broken_heart',
          caption: 'LOCKED IN THE RAIN...',
          bgmMood: 'intense',
          sfx: 'heart_break',
        },
      ],
    },
  };

  const t4: EpisodeConfig = {
    schemaVersion: '1.0',
    id: 'preset_t4_10lives_gauntlet',
    title: 'Pip vs 10 Deadly Worlds — 10 Lives Survival Gauntlet!',
    slug: 'preset_t4_10lives_gauntlet',
    templateId: 'T4_Long10LivesGauntlet',
    format: '16:9',
    fps: 60,
    durationSec: 36,
    seed: 404,
    hookText: '10 LIVES TO SURVIVE EVERY WORLD!',
    ctaText: 'SUBSCRIBE FOR 100 TRAPS CHALLENGE!',
    partBadge: null,
    characters: cast(),
    audio: {
      masterVolume: 0.92,
      noteVolume: 0.8,
      sfxVolume: 0.9,
      bgmVolume: 0.45,
      scale: 'pentatonic_major',
      instrument: 'marimba',
      bgmEnabled: true,
      bgmMood: 'playful',
    },
    thumbnail: {
      layout: 'world_action',
      headline: '10 LIVES!',
      heroExpression: 'surprised',
      villainExpression: 'evil',
      accentProp: 'earth_globe',
    },
    params: {
      theme: 'planets_gravity',
      startingLives: 10,
      coldOpenDurationSec: 3,
      levels: [
        { index: 1, name: 'Moon Low-G', subtitle: '1.62 m/s²', hazardProp: 'wooden_crate', losesLife: false, gagText: 'EASY!' },
        { index: 2, name: 'Mars Laser Field', subtitle: '3.71 m/s²', hazardProp: 'laser_beam', losesLife: true, gagText: '-1 LIFE!' },
        { index: 3, name: 'Venus Fire Pit', subtitle: '8.87 m/s²', hazardProp: 'mini_sun', losesLife: true, gagText: 'TOO HOT!' },
        { index: 4, name: 'Saturn Ring Traps', subtitle: '10.4 m/s²', hazardProp: 'trap', losesLife: true, gagText: '-1 LIFE!' },
        { index: 5, name: 'Neptune Missile Storm', subtitle: '11.2 m/s²', hazardProp: 'missile', losesLife: true, gagText: 'CLOSE!' },
        { index: 6, name: 'Jupiter Mega Boss', subtitle: '24.8 m/s²', hazardProp: 'bomb', losesLife: false, gagText: 'CLUTCH WIN!', isBoss: true },
      ],
    },
  };

  const t5: EpisodeConfig = {
    schemaVersion: '1.0',
    id: 'preset_t5_12stages_vault',
    title: "What's Inside Vex's Secret Vault? 6 Security Levels!",
    slug: 'preset_t5_12stages_vault',
    templateId: 'T5_Long12StagesHeist',
    format: '16:9',
    fps: 60,
    durationSec: 30,
    seed: 505,
    hookText: "WHAT'S INSIDE VEX'S SECRET VAULT?",
    ctaText: 'DID YOU GUESS THE SECRET? COMMENT!',
    partBadge: null,
    characters: cast(),
    audio: {
      masterVolume: 0.92,
      noteVolume: 0.78,
      sfxVolume: 0.9,
      bgmVolume: 0.45,
      scale: 'pentatonic_minor',
      instrument: 'soft_synth',
      bgmEnabled: true,
      bgmMood: 'scheming',
    },
    thumbnail: {
      layout: 'vault_confrontation',
      headline: '12 LEVELS!',
      heroExpression: 'surprised',
      villainExpression: 'angry',
      accentProp: 'vault_door',
    },
    params: {
      theme: 'security_vault',
      overviewDurationSec: 2,
      splitScreenEnabled: true,
      stages: [
        { index: 1, name: 'Laser Hallway', obstacleProp: 'laser_beam', solutionSummary: 'Pip bounces right under!', heroExpression: 'happy', villainExpression: 'smug' },
        { index: 2, name: 'Titanium Padlock', obstacleProp: 'padlock', solutionSummary: 'Brik smashes the lock!', heroExpression: 'smug', villainExpression: 'surprised' },
        { index: 3, name: 'CCTV Scanner', obstacleProp: 'security_camera', solutionSummary: 'Pip hides in a crate!', heroExpression: 'happy', villainExpression: 'panic' },
        { index: 4, name: 'Golden Vault Door', obstacleProp: 'vault_door', solutionSummary: 'Pip cracks the code!', heroExpression: 'eating', villainExpression: 'panic' },
      ],
      secretReveal: {
        title: 'SECRET STAR-DONUT STASH',
        prop: 'star_donut',
        caption: 'VEX HID THE DONUTS!',
      },
    },
  };

  const t6: EpisodeConfig = {
    schemaVersion: '1.0',
    id: 'preset_t6_size_comparison',
    title: 'Pip Eats Everything — Micro To Absolute Infinity!',
    slug: 'preset_t6_size_comparison',
    templateId: 'T6_LongSizeComparison',
    format: '16:9',
    fps: 60,
    durationSec: 36,
    seed: 606,
    hookText: 'EVERY BITE MAKES PIP BIGGER!',
    ctaText: 'WHAT SHOULD PIP EAT NEXT?',
    partBadge: null,
    characters: cast(),
    audio: {
      masterVolume: 0.92,
      noteVolume: 0.8,
      sfxVolume: 0.88,
      bgmVolume: 0.44,
      scale: 'lydian',
      instrument: 'kalimba',
      bgmEnabled: true,
      bgmMood: 'playful',
    },
    thumbnail: {
      layout: 'world_action',
      headline: 'TO INFINITY!',
      heroExpression: 'eating',
      villainExpression: 'panic',
      accentProp: 'earth_globe',
    },
    params: {
      mode: 'eat_everything',
      items: [
        { name: 'Sugar Crystal', chapter: 'Micro World', log10Meters: -4, displaySize: '0.1 mm', color: '#E0FBFC', gag: 'none' },
        { name: 'Spicy Star-Donut', chapter: 'Everyday Snacks', log10Meters: -1, displaySize: '10 cm', color: '#FF6B35', propId: 'star_donut', gag: 'spicy_fire' },
        { name: 'Brik Brick', chapter: 'Everyday Snacks', log10Meters: 0, displaySize: '1 m', color: '#64748B', gag: 'hard_tooth_break' },
        { name: 'Planet Earth', chapter: 'Planetary Scale', log10Meters: 7.1, displaySize: '12,742 km', color: '#38BDF8', propId: 'earth_globe', gag: 'villain_steal' },
        { name: 'Vex-Only Universe', chapter: 'Parallel Universes', log10Meters: 26.9, displaySize: '93B ly', color: '#FF006E', gag: 'villain_universe' },
        { name: 'Absolute Infinity', chapter: 'Beyond Multiverse', log10Meters: 35, displaySize: '∞', isInfinity: true, color: '#FFD166', gag: 'none' },
      ],
    },
  };

  const t7: EpisodeConfig = {
    schemaVersion: '1.0',
    id: 'preset_t7_100_doors_escape',
    title: 'Pip Escapes 100 Deadly Trap Doors — Can Vex Stop Him?',
    slug: 'preset_t7_100_doors_escape',
    templateId: 'T7_Long100DoorsEscape',
    format: '16:9',
    fps: 30,
    durationSec: 180,
    seed: 707,
    hookText: 'CAN PIP ESCAPE ALL 100 DEADLY DOORS?!',
    ctaText: 'WHICH DOOR WAS CRAZIEST? COMMENT!',
    partBadge: null,
    characters: cast(),
    audio: {
      masterVolume: 0.92,
      noteVolume: 0.8,
      sfxVolume: 0.88,
      bgmVolume: 0.45,
      scale: 'pentatonic_minor',
      instrument: 'soft_synth',
      bgmEnabled: true,
      bgmMood: 'scheming',
    },
    thumbnail: {
      layout: 'vault_confrontation',
      headline: '100 DOORS!',
      heroExpression: 'surprised',
      villainExpression: 'panic',
      accentProp: 'vault_door',
    },
    params: {
      facilityTitle: "VEX'S 100-DOOR TRAP TOWER",
      totalDoorsLabel: 100,
      towerCutawayEnabled: true,
      finalVaultRewardProp: 'star_donut',
      finalRevealCaption: 'DOOR 100 GOLDEN STAR-DONUT VAULT!',
      rooms: [
        { roomNumber: 1, title: 'Laser Entry Hall', scenery: 'laser_lab', trapType: 'lasers', solutionHint: 'SLIDE UNDER THE BEAM!', heroExpression: 'happy', villainReaction: 'smug', hasSplitScreen: false, bgmMood: 'scheming' },
        { roomNumber: 12, title: 'Hydraulic Crusher Bay', scenery: 'concrete_vault', trapType: 'crusher', solutionHint: 'SPRINT BETWEEN SLAMS!', heroExpression: 'surprised', villainReaction: 'evil', hasSplitScreen: true, bgmMood: 'scheming' },
        { roomNumber: 24, title: 'Temple Wrecking Pendulums', scenery: 'ancient_temple', trapType: 'wrecking_balls', solutionHint: 'TIMED ARC JUMP!', heroExpression: 'happy', villainReaction: 'surprised', hasSplitScreen: false, bgmMood: 'intense' },
        { roomNumber: 36, title: 'Boiler Furnace Jets', scenery: 'furnace_boiler', trapType: 'fire_jets', solutionHint: 'HOP THE COOL VENTS!', heroExpression: 'surprised', villainReaction: 'angry', hasSplitScreen: true, bgmMood: 'intense' },
        { roomNumber: 48, title: 'Zero-G Gravity Flip', scenery: 'gravity_chamber', trapType: 'gravity_flip', solutionHint: 'WALK ON THE CEILING!', heroExpression: 'smug', villainReaction: 'panic', hasSplitScreen: false, bgmMood: 'intense' },
        { roomNumber: 60, title: 'Glacier Sawblade Track', scenery: 'antarctica_ice', trapType: 'moving_saws', solutionHint: 'DOUBLE-JUMP THE SAW!', heroExpression: 'happy', villainReaction: 'angry', hasSplitScreen: true, bgmMood: 'intense' },
        { roomNumber: 72, title: 'Cyber Motion Radar', scenery: 'neon_cyber_city', trapType: 'motion_sensor', solutionHint: 'CRATE STEALTH SNEAK!', heroExpression: 'smug', villainReaction: 'panic', hasSplitScreen: false, bgmMood: 'scheming' },
        { roomNumber: 84, title: 'Volcano Rolling Boulder', scenery: 'volcano_lava', trapType: 'giant_boulder', solutionHint: 'FULL TURBO DASH!', heroExpression: 'panic', villainReaction: 'evil', hasSplitScreen: true, bgmMood: 'intense' },
        { roomNumber: 92, title: 'Desert Prism Lasers', scenery: 'desert_pyramids', trapType: 'lasers', solutionHint: 'DUCK & LEAP!', heroExpression: 'happy', villainReaction: 'panic', hasSplitScreen: false, bgmMood: 'intense' },
        { roomNumber: 96, title: 'Orbital Glass Saws', scenery: 'deep_space_glass', trapType: 'moving_saws', solutionHint: 'STAR-SPIN DODGE!', heroExpression: 'smug', villainReaction: 'panic', hasSplitScreen: true, bgmMood: 'intense' },
        { roomNumber: 99, title: 'Harbor Gravity Docks', scenery: 'ocean_harbor', trapType: 'gravity_flip', solutionHint: 'FLIP OVER SPIKES!', heroExpression: 'happy', villainReaction: 'angry', hasSplitScreen: false, bgmMood: 'intense' },
        { roomNumber: 100, title: 'Door 100 Titanium Vault', scenery: 'concrete_vault', trapType: 'vault_lock', solutionHint: 'BRIK + PIP CODE CRACK!', heroExpression: 'happy', villainReaction: 'panic', hasSplitScreen: true, bgmMood: 'intense' },
      ],
    },
  };

  const t8: EpisodeConfig = {
    schemaVersion: '1.0',
    id: 'preset_t8_evolution_tournament',
    title: '16-Ball Battle Royale Tournament — Only 1 Champion Survives!',
    slug: 'preset_t8_evolution_tournament',
    templateId: 'T8_LongEvolutionTournament',
    format: '16:9',
    fps: 30,
    durationSec: 180,
    seed: 808,
    hookText: '16 BALLS ENTER — ONLY 1 WINS THE TROPHY!',
    ctaText: 'WHO DID YOU CHEER FOR? COMMENT!',
    partBadge: null,
    characters: cast(),
    audio: {
      masterVolume: 0.92,
      noteVolume: 0.82,
      sfxVolume: 0.9,
      bgmVolume: 0.45,
      scale: 'pentatonic_major',
      instrument: 'marimba',
      bgmEnabled: true,
      bgmMood: 'playful',
    },
    thumbnail: {
      layout: 'world_action',
      headline: '16 BALL ROYALE!',
      heroExpression: 'happy',
      villainExpression: 'angry',
      accentProp: 'star_donut',
    },
    params: {
      tournamentTitle: 'BALLVERSE GRAND BATTLE ROYALE',
      contestantCount: 16,
      winnerId: 'pip_hero',
      trophyCaption: 'PIP WINS THE GOLDEN TROPHY!',
      rounds: [
        { roundNumber: 1, title: 'Neon Shrinking Ring', arenaMode: 'shrinking_ring', scenery: 'neon_cyber_city', eliminationsCount: 3, durationSec: 26, bgmMood: 'playful' },
        { roundNumber: 2, title: 'Harbor Glass Bridge', arenaMode: 'glass_bridge', scenery: 'ocean_harbor', eliminationsCount: 3, durationSec: 26, bgmMood: 'scheming' },
        { roundNumber: 3, title: 'Desert Meteor Rain', arenaMode: 'meteor_rain', scenery: 'desert_pyramids', eliminationsCount: 3, durationSec: 26, bgmMood: 'intense' },
        { roundNumber: 4, title: 'Floor Is Molten Lava', arenaMode: 'floor_is_lava', scenery: 'volcano_lava', eliminationsCount: 3, durationSec: 26, bgmMood: 'intense' },
        { roundNumber: 5, title: 'Laser Lab Sweep', arenaMode: 'laser_sweep', scenery: 'laser_lab', eliminationsCount: 2, durationSec: 26, bgmMood: 'intense' },
        { roundNumber: 6, title: 'Cosmic Final Duel', arenaMode: 'final_duel', scenery: 'deep_space_glass', eliminationsCount: 1, durationSec: 26, bgmMood: 'intense' },
      ],
    },
  };

  const t9: EpisodeConfig = {
    schemaVersion: '1.0',
    id: 'preset_t9_story_adventure_movie',
    title: 'Pip Around The World — The Great Star-Donut Adventure Movie!',
    slug: 'preset_t9_story_adventure_movie',
    templateId: 'T9_LongStoryAdventureMovie',
    format: '16:9',
    fps: 30,
    durationSec: 240,
    seed: 909,
    hookText: 'THE GREAT STAR-DONUT WORLD MOVIE!',
    ctaText: 'COMMENT YOUR STORY IDEA FOR PART 2!',
    partBadge: null,
    characters: cast(),
    audio: {
      masterVolume: 0.92,
      noteVolume: 0.78,
      sfxVolume: 0.88,
      bgmVolume: 0.48,
      scale: 'major',
      instrument: 'kalimba',
      bgmEnabled: true,
      bgmMood: 'playful',
    },
    thumbnail: {
      layout: 'world_action',
      headline: 'WORLD MOVIE!',
      heroExpression: 'happy',
      villainExpression: 'evil',
      accentProp: 'earth_globe',
    },
    params: {
      movieTitle: 'PIP & THE LOST STAR-DONUT',
      logline: 'Pip and Brik cross 8 dazzling worlds to rescue the Golden Star-Donut from Vex!',
      showCinematicBars: true,
      endingCardText: 'TO BE CONTINUED — SUBSCRIBE FOR EPISODE 2!',
      acts: [
        {
          actNumber: 1,
          title: 'Sunrise Theft In The Village',
          locationLabel: 'SUNNY VILLAGE',
          scenery: 'sunny_village',
          weather: 'clear',
          transitionIn: 'iris_wipe',
          durationSec: 28,
          bgmMood: 'playful',
          narrationSubtitle: 'Pip wakes up to bake a Golden Star-Donut, but Vex swoops in to steal it!',
          beats: [
            { offsetRatio: 0.0, caption: 'Pip happily prepares the legendary Star-Donut!', action: 'travel', heroPos: { x: 0.28, y: 0.72 }, villainPos: { x: 0.8, y: 0.72 }, heroExpression: 'happy', villainExpression: 'evil', heroEmote: 'star_donut', villainEmote: 'idea', prop: 'star_donut', sfx: 'pop' },
            { offsetRatio: 0.5, caption: 'Vex grabs the donut and blasts off toward the coast!', action: 'chase', heroPos: { x: 0.42, y: 0.72 }, villainPos: { x: 0.84, y: 0.72 }, heroExpression: 'surprised', villainExpression: 'smug', heroEmote: 'exclamation', villainEmote: 'money', prop: 'star_donut', sfx: 'whoosh', voice: 'panic_gasp' },
          ],
        },
        {
          actNumber: 2,
          title: 'Rainy Harbor Crate Disguise',
          locationLabel: 'OCEAN HARBOR',
          scenery: 'ocean_harbor',
          weather: 'rain',
          transitionIn: 'slide_pan',
          durationSec: 28,
          bgmMood: 'scheming',
          narrationSubtitle: 'In the stormy harbor, Pip hides inside a wooden shipping crate to sneak aboard!',
          beats: [
            { offsetRatio: 0.0, caption: 'Pip disguises inside a cargo crate as Vex patrols!', action: 'disguise', heroPos: { x: 0.34, y: 0.72 }, villainPos: { x: 0.68, y: 0.72 }, heroExpression: 'smug', villainExpression: 'surprised', heroEmote: 'sweat', villainEmote: 'question', prop: 'wooden_crate', sfx: 'pop' },
            { offsetRatio: 0.55, caption: 'Vex argues with a seagull while Pip slips onto the boat!', action: 'sneak', heroPos: { x: 0.52, y: 0.72 }, villainPos: { x: 0.76, y: 0.72 }, heroExpression: 'happy', villainExpression: 'angry', heroEmote: 'idea', villainEmote: 'anger', prop: 'security_camera', sfx: 'whoosh' },
          ],
        },
        {
          actNumber: 3,
          title: 'Desert Pyramid Trap Race',
          locationLabel: 'DESERT PYRAMIDS',
          scenery: 'desert_pyramids',
          weather: 'clear',
          transitionIn: 'flash_cut',
          durationSec: 28,
          bgmMood: 'intense',
          narrationSubtitle: 'Across sunset pyramids, Pip leaps over ancient spike traps with acrobatic flips!',
          beats: [
            { offsetRatio: 0.0, caption: 'Vex springs hidden desert traps to slow Pip down!', action: 'trap_dodge', heroPos: { x: 0.36, y: 0.72 }, villainPos: { x: 0.76, y: 0.72 }, heroExpression: 'surprised', villainExpression: 'evil', heroEmote: 'exclamation', villainEmote: 'anger', prop: 'trap', sfx: 'boing' },
            { offsetRatio: 0.55, caption: 'Brik arrives with a parachute drop to help Pip!', action: 'teamwork', heroPos: { x: 0.44, y: 0.72 }, villainPos: { x: 0.82, y: 0.72 }, memePos: { x: 0.24, y: 0.72 }, heroExpression: 'happy', villainExpression: 'panic', heroEmote: 'heart', villainEmote: 'sweat', prop: 'parachute', sfx: 'pop' },
          ],
        },
        {
          actNumber: 4,
          title: 'Ancient Temple Riddle',
          locationLabel: 'ANCIENT TEMPLE',
          scenery: 'ancient_temple',
          weather: 'clear',
          transitionIn: 'curtain_drop',
          durationSec: 28,
          bgmMood: 'scheming',
          narrationSubtitle: 'Inside the stone temple, Pip and Vex have a hilarious standoff over the golden vault lock!',
          beats: [
            { offsetRatio: 0.0, caption: 'Pip and Vex argue loudly in front of the temple padlock!', action: 'argument', heroPos: { x: 0.38, y: 0.72 }, villainPos: { x: 0.62, y: 0.72 }, heroExpression: 'angry', villainExpression: 'angry', heroEmote: 'anger', villainEmote: 'anger', prop: 'padlock', sfx: 'metal_clang' },
            { offsetRatio: 0.55, caption: 'Brik smashes the padlock open in one bonk!', action: 'teamwork', heroPos: { x: 0.48, y: 0.72 }, villainPos: { x: 0.8, y: 0.72 }, memePos: { x: 0.3, y: 0.72 }, heroExpression: 'smug', villainExpression: 'surprised', heroEmote: 'idea', villainEmote: 'exclamation', prop: 'hammer', sfx: 'explosion', screenShake: 0.35 },
          ],
        },
        {
          actNumber: 5,
          title: 'Antarctica Snowstorm Sprint',
          locationLabel: 'ANTARCTICA ICE',
          scenery: 'antarctica_ice',
          weather: 'snow',
          transitionIn: 'iris_wipe',
          durationSec: 28,
          bgmMood: 'intense',
          narrationSubtitle: 'Sliding across frozen glaciers in a blizzard, Pip closes the gap on Vex!',
          beats: [
            { offsetRatio: 0.0, caption: 'High-speed glacier chase through swirling snow!', action: 'chase', heroPos: { x: 0.38, y: 0.72 }, villainPos: { x: 0.72, y: 0.72 }, heroExpression: 'happy', villainExpression: 'panic', heroEmote: 'music', villainEmote: 'sweat', prop: 'bomb', sfx: 'whoosh' },
            { offsetRatio: 0.55, caption: 'Pip vaults cleanly over Vex’s snowball avalanche!', action: 'trap_dodge', heroPos: { x: 0.46, y: 0.72 }, villainPos: { x: 0.8, y: 0.72 }, heroExpression: 'smug', villainExpression: 'angry', heroEmote: 'exclamation', villainEmote: 'anger', prop: 'missile', sfx: 'boing' },
          ],
        },
        {
          actNumber: 6,
          title: 'Volcano Summit Lava Duel',
          locationLabel: 'VOLCANO LAVA',
          scenery: 'volcano_lava',
          weather: 'storm',
          transitionIn: 'flash_cut',
          durationSec: 28,
          bgmMood: 'intense',
          narrationSubtitle: 'At the erupting volcano, Vex unleashes his final gadget as lightning cracks the sky!',
          beats: [
            { offsetRatio: 0.0, caption: 'Pip dodges fiery lava traps at the crater rim!', action: 'trap_dodge', heroPos: { x: 0.32, y: 0.72 }, villainPos: { x: 0.72, y: 0.72 }, heroExpression: 'surprised', villainExpression: 'evil', heroEmote: 'sweat', villainEmote: 'anger', prop: 'laser_beam', sfx: 'laser_zap' },
            { offsetRatio: 0.5, caption: 'Nova joins Pip as the volcano shakes!', action: 'teamwork', heroPos: { x: 0.4, y: 0.72 }, villainPos: { x: 0.74, y: 0.72 }, memePos: { x: 0.24, y: 0.72 }, heroExpression: 'angry', villainExpression: 'panic', heroEmote: 'exclamation', villainEmote: 'sweat', prop: 'mini_sun', sfx: 'explosion', cameraZoom: 1.1, screenShake: 0.4 },
          ],
        },
        {
          actNumber: 7,
          title: 'Neon Cyber Rooftop Climax',
          locationLabel: 'NEON CYBER CITY',
          scenery: 'neon_cyber_city',
          weather: 'night_stars',
          transitionIn: 'slide_pan',
          durationSec: 28,
          bgmMood: 'intense',
          narrationSubtitle: 'Under neon skyscrapers, Pip and Vex lock into an epic full-power beam showdown!',
          beats: [
            { offsetRatio: 0.0, caption: 'FINAL SHOWDOWN FOR THE GOLDEN STAR-DONUT!', action: 'climax_clash', heroPos: { x: 0.34, y: 0.72 }, villainPos: { x: 0.66, y: 0.72 }, heroExpression: 'angry', villainExpression: 'panic', heroEmote: 'exclamation', villainEmote: 'sweat', prop: 'star_donut', sfx: 'explosion', cameraZoom: 1.15, screenShake: 0.55 },
          ],
        },
        {
          actNumber: 8,
          title: 'Starlight Cosmic Party',
          locationLabel: 'DEEP SPACE GLASS',
          scenery: 'deep_space_glass',
          weather: 'confetti',
          transitionIn: 'curtain_drop',
          durationSec: 28,
          bgmMood: 'karma',
          narrationSubtitle: 'Victory! Pip shares the Star-Donut with Brik, Nova, and even a tearful Vex!',
          beats: [
            { offsetRatio: 0.0, caption: 'Everyone celebrates together among the stars!', action: 'celebrate', heroPos: { x: 0.42, y: 0.72 }, villainPos: { x: 0.74, y: 0.72 }, memePos: { x: 0.24, y: 0.72 }, heroExpression: 'happy', villainExpression: 'crying', heroEmote: 'heart', villainEmote: 'broken_heart', prop: 'birthday_cake', sfx: 'victory_jingle', voice: 'happy_chirp' },
          ],
        },
      ],
    },
  };

  const t10: EpisodeConfig = {
    schemaVersion: '1.0',
    id: 'preset_t10_boss_rush',
    title: 'Pip vs 6 Giant Bosses — Level Up From LVL 1 To MAX!',
    slug: 'preset_t10_boss_rush',
    templateId: 'T10_LongVsBossRush',
    format: '16:9',
    fps: 30,
    durationSec: 180,
    seed: 1010,
    hookText: 'LVL 1 PIP VS 6 GIANT BOSSES!',
    ctaText: 'WHICH BOSS WAS THE STRONGEST? COMMENT!',
    partBadge: null,
    characters: cast(),
    audio: {
      masterVolume: 0.92,
      noteVolume: 0.82,
      sfxVolume: 0.92,
      bgmVolume: 0.46,
      scale: 'pentatonic_minor',
      instrument: 'soft_synth',
      bgmEnabled: true,
      bgmMood: 'intense',
    },
    thumbnail: {
      layout: 'split_panic',
      headline: '6 GIANT BOSSES!',
      heroExpression: 'angry',
      villainExpression: 'evil',
      accentProp: 'mini_sun',
    },
    params: {
      campaignTitle: '6 GIANT BOSS RUSH CHALLENGE',
      startingHeroPower: 120,
      showUpgradeShop: true,
      victoryBannerText: 'PIP CONQUERED EVERY GIANT BOSS!',
      bosses: [
        { bossNumber: 1, name: 'Cyber Crusher', title: 'NEON GATEKEEPER', scenery: 'neon_cyber_city', maxHp: 1200, attackPattern: 'radial_orbs', bodyInner: '#38BDF8', bodyMid: '#1D4ED8', bodyOuter: '#0F172A', glowColor: '#00E5FF', accessory: 'antenna', rewardUpgradeName: 'TURBO HAMMER', rewardUpgradeIcon: 'hammer', durationSec: 26, bgmMood: 'intense' },
        { bossNumber: 2, name: 'Laser Warden', title: 'PRISM SENTINEL', scenery: 'laser_lab', maxHp: 2400, attackPattern: 'sweeping_laser', bodyInner: '#FF8FA3', bodyMid: '#E11D48', bodyOuter: '#4C0519', glowColor: '#FF004C', accessory: 'mini_horns', rewardUpgradeName: 'PLASMA LASER', rewardUpgradeIcon: 'laser_beam', durationSec: 26, bgmMood: 'intense' },
        { bossNumber: 3, name: 'Magma Titan', title: 'VOLCANO COLOSSUS', scenery: 'volcano_lava', maxHp: 4200, attackPattern: 'meteor_slam', bodyInner: '#FDE047', bodyMid: '#EA580C', bodyOuter: '#431407', glowColor: '#FF7B00', accessory: 'mini_horns', rewardUpgradeName: 'MEGA BOMB', rewardUpgradeIcon: 'bomb', durationSec: 26, bgmMood: 'intense' },
        { bossNumber: 4, name: 'Frost Hive', title: 'GLACIER OVERLORD', scenery: 'antarctica_ice', maxHp: 6500, attackPattern: 'minion_swarm', bodyInner: '#E0F2FE', bodyMid: '#0284C7', bodyOuter: '#082F49', glowColor: '#38BDF8', accessory: 'crown', rewardUpgradeName: 'HOMING MISSILE', rewardUpgradeIcon: 'missile', durationSec: 26, bgmMood: 'intense' },
        { bossNumber: 5, name: 'Pharaoh Prism', title: 'ANCIENT EMPEROR', scenery: 'desert_pyramids', maxHp: 9000, attackPattern: 'dual_beams', bodyInner: '#FEF08A', bodyMid: '#CA8A04', bodyOuter: '#422006', glowColor: '#FFD166', accessory: 'crown', rewardUpgradeName: 'SOLAR CORE', rewardUpgradeIcon: 'mini_sun', durationSec: 26, bgmMood: 'intense' },
        { bossNumber: 6, name: 'Omega Vex', title: 'COSMIC FINAL BOSS', scenery: 'deep_space_glass', maxHp: 15000, attackPattern: 'nova_storm', bodyInner: '#C084FC', bodyMid: '#581C87', bodyOuter: '#0D041A', glowColor: '#FF006E', accessory: 'crown', rewardUpgradeName: 'ULTIMATE STAR-DONUT', rewardUpgradeIcon: 'star_donut', durationSec: 28, bgmMood: 'intense' },
      ],
    },
  };

  return [
    { id: t1.id, name: 'T1: Shorts Physics Note (+11.5% Grow)', templateId: t1.templateId, format: t1.format, source: 'builtin', config: t1 },
    { id: t2.id, name: 'T2: Shorts Multiplier (Every Hit x2)', templateId: t2.templateId, format: t2.format, source: 'builtin', config: t2 },
    { id: t3.id, name: 'T3: Shorts Drama 3-Part (Part 1)', templateId: t3.templateId, format: t3.format, source: 'builtin', config: t3 },
    { id: t4.id, name: 'T4: Long 10-Lives Gauntlet', templateId: t4.templateId, format: t4.format, source: 'builtin', config: t4 },
    { id: t5.id, name: 'T5: Long 12-Stages Vault Heist', templateId: t5.templateId, format: t5.format, source: 'builtin', config: t5 },
    { id: t6.id, name: 'T6: Long Size Comparison (To Infinity)', templateId: t6.templateId, format: t6.format, source: 'builtin', config: t6 },
    { id: t7.id, name: 'T7: Long 100 Doors Escape Tower (3 min)', templateId: t7.templateId, format: t7.format, source: 'builtin', config: t7 },
    { id: t8.id, name: 'T8: Long 16-Ball Battle Royale (3 min)', templateId: t8.templateId, format: t8.format, source: 'builtin', config: t8 },
    { id: t9.id, name: 'T9: Long Story Adventure Movie (4 min)', templateId: t9.templateId, format: t9.format, source: 'builtin', config: t9 },
    { id: t10.id, name: 'T10: Long Giant Boss Rush & Shop (3 min)', templateId: t10.templateId, format: t10.format, source: 'builtin', config: t10 },
  ];
}
