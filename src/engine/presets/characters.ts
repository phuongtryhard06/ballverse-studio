import type { CharacterConfig } from '../types';

export interface CharacterCast {
  readonly id: string;
  readonly label: string;
  readonly hero: CharacterConfig;
  readonly villain: CharacterConfig;
  readonly meme: CharacterConfig;
  readonly hybrid: CharacterConfig;
}

export const PIP_HERO: CharacterConfig = {
  id: 'pip_hero',
  name: 'Pip',
  role: 'hero',
  shape: 'circle',
  palette: {
    bodyInner: '#D8FFF8',
    bodyMid: '#4AE8C6',
    bodyOuter: '#169E8E',
    outlineColor: '#0B0C10',
    outlineWidthRatio: 0.075,
    innerRimColor: '#FFFFFF',
    innerRimWidthRatio: 0.045,
    glowBlurRatio: 0,
  },
  face: {
    eyeStyle: 'dot',
    eyeColor: '#11151C',
    scleraColor: '#FFFFFF',
    browColor: '#0B0C10',
    mouthColor: '#11151C',
    cheekBlushColor: '#FF8FA3',
  },
  accessory: {
    type: 'sprout',
    primaryColor: '#A3F73B',
    secondaryColor: '#52B788',
    scale: 1.0,
    springBounce: true,
  },
  voiceProfile: {
    basePitchHz: 780,
    timbre: 'triangle',
    vocalizationGain: 0.75,
  },
  favoriteProp: 'star_donut',
  trail: {
    enabled: true,
    color: '#4AE8C6',
    maxLength: 12,
    fadeAlpha: 0.45,
  },
};

export const VEX_VILLAIN: CharacterConfig = {
  id: 'vex_villain',
  name: 'Vex',
  role: 'villain',
  shape: 'circle',
  palette: {
    bodyInner: '#421D63',
    bodyMid: '#1E0B36',
    bodyOuter: '#0D041A',
    outlineColor: '#0B0C10',
    outlineWidthRatio: 0.06,
    glowColor: '#FF006E',
    glowBlurRatio: 0.38,
    glowRimStrokeColor: '#FF2A7A',
  },
  face: {
    eyeStyle: 'sclera_iris',
    eyeColor: '#FF2A7A',
    scleraColor: '#FFFFFF',
    browColor: '#0B0C10',
    mouthColor: '#FFFFFF',
  },
  accessory: {
    type: 'mini_horns',
    primaryColor: '#FF2A7A',
    secondaryColor: '#FF9E00',
    scale: 1.0,
    springBounce: true,
  },
  voiceProfile: {
    basePitchHz: 165,
    timbre: 'sawtooth',
    vocalizationGain: 0.8,
  },
  favoriteProp: 'vault_door',
  trail: {
    enabled: true,
    color: '#FF2A7A',
    maxLength: 14,
    fadeAlpha: 0.5,
  },
};

export const BRIK_MEME: CharacterConfig = {
  id: 'brik_meme',
  name: 'Brik',
  role: 'meme',
  shape: 'rounded_box',
  palette: {
    bodyInner: '#8D99AE',
    bodyMid: '#4A5568',
    bodyOuter: '#2B303A',
    outlineColor: '#0B0C10',
    outlineWidthRatio: 0.08,
    innerRimColor: '#EDF2F4',
    innerRimWidthRatio: 0.045,
    glowColor: '#00F5D4',
    glowBlurRatio: 0.14,
    glowRimStrokeColor: '#00F5D4',
  },
  face: {
    eyeStyle: 'pixel_lcd',
    eyeColor: '#00F5D4',
    scleraColor: '#0F172A',
    browColor: '#00F5D4',
    mouthColor: '#00F5D4',
  },
  accessory: {
    type: 'antenna',
    primaryColor: '#4A5568',
    secondaryColor: '#00F5D4',
    scale: 1.0,
    springBounce: true,
  },
  voiceProfile: {
    basePitchHz: 440,
    timbre: 'fm_bell',
    vocalizationGain: 0.8,
  },
  favoriteProp: 'padlock',
  trail: {
    enabled: false,
    color: '#00F5D4',
    maxLength: 8,
    fadeAlpha: 0.35,
  },
};

export const NOVA_HYBRID: CharacterConfig = {
  id: 'nova_hybrid',
  name: 'Nova',
  role: 'hybrid',
  shape: 'circle',
  palette: {
    bodyInner: '#FFF176',
    bodyMid: '#FF2A7A',
    bodyOuter: '#3A0CA3',
    outlineColor: '#0B0C10',
    outlineWidthRatio: 0.07,
    innerRimColor: '#FFD166',
    innerRimWidthRatio: 0.045,
    glowColor: '#FF2A7A',
    glowBlurRatio: 0.45,
    glowRimStrokeColor: '#FFD166',
  },
  face: {
    eyeStyle: 'starry',
    eyeColor: '#FFE66D',
    scleraColor: '#FFFFFF',
    browColor: '#0B0C10',
    mouthColor: '#FFFFFF',
  },
  accessory: {
    type: 'crown',
    primaryColor: '#FFD166',
    secondaryColor: '#FF2A7A',
    scale: 1.05,
    springBounce: true,
  },
  voiceProfile: {
    basePitchHz: 520,
    timbre: 'fm_bell',
    vocalizationGain: 0.85,
  },
  favoriteProp: 'mini_sun',
  trail: {
    enabled: true,
    color: '#FFD166',
    maxLength: 18,
    fadeAlpha: 0.55,
  },
};

export const DEFAULT_CAST: CharacterCast = {
  id: 'pip_and_vex',
  label: 'Pip & Vex (Mint Aqua vs Obsidian Magenta)',
  hero: PIP_HERO,
  villain: VEX_VILLAIN,
  meme: BRIK_MEME,
  hybrid: NOVA_HYBRID,
};

const SUNNY_HERO: CharacterConfig = {
  id: 'sunny_hero',
  name: 'Sunny',
  role: 'hero',
  shape: 'circle',
  palette: {
    bodyInner: '#FFE5D0',
    bodyMid: '#FF9F68',
    bodyOuter: '#E06338',
    outlineColor: '#0B0C10',
    outlineWidthRatio: 0.075,
    innerRimColor: '#FFFFFF',
    innerRimWidthRatio: 0.045,
    glowBlurRatio: 0,
  },
  face: {
    eyeStyle: 'dot',
    eyeColor: '#11151C',
    scleraColor: '#FFFFFF',
    browColor: '#0B0C10',
    mouthColor: '#11151C',
    cheekBlushColor: '#FF6B6B',
  },
  accessory: {
    type: 'cap',
    primaryColor: '#2EC4B6',
    secondaryColor: '#CBF3F0',
    scale: 1.0,
    springBounce: true,
  },
  voiceProfile: {
    basePitchHz: 820,
    timbre: 'triangle',
    vocalizationGain: 0.75,
  },
  favoriteProp: 'star_donut',
  trail: {
    enabled: true,
    color: '#FF9F68',
    maxLength: 12,
    fadeAlpha: 0.45,
  },
};

const GRIM_VILLAIN: CharacterConfig = {
  id: 'grim_villain',
  name: 'Grim',
  role: 'villain',
  shape: 'circle',
  palette: {
    bodyInner: '#3D3535',
    bodyMid: '#1F1B1C',
    bodyOuter: '#0D0B0C',
    outlineColor: '#0B0C10',
    outlineWidthRatio: 0.06,
    glowColor: '#FF5500',
    glowBlurRatio: 0.38,
    glowRimStrokeColor: '#FF7A00',
  },
  face: {
    eyeStyle: 'sclera_iris',
    eyeColor: '#FF7A00',
    scleraColor: '#FFFFFF',
    browColor: '#0B0C10',
    mouthColor: '#FFFFFF',
  },
  accessory: {
    type: 'mini_horns',
    primaryColor: '#FF5500',
    secondaryColor: '#FFD166',
    scale: 1.0,
    springBounce: true,
  },
  voiceProfile: {
    basePitchHz: 150,
    timbre: 'sawtooth',
    vocalizationGain: 0.8,
  },
  favoriteProp: 'vault_door',
  trail: {
    enabled: true,
    color: '#FF7A00',
    maxLength: 14,
    fadeAlpha: 0.5,
  },
};

export const SUNNY_AND_GRIM: CharacterCast = {
  id: 'sunny_and_grim',
  label: 'Sunny & Grim (Apricot vs Amber)',
  hero: SUNNY_HERO,
  villain: GRIM_VILLAIN,
  meme: BRIK_MEME,
  hybrid: NOVA_HYBRID,
};

const MOCHI_HERO: CharacterConfig = {
  id: 'mochi_hero',
  name: 'Mochi',
  role: 'hero',
  shape: 'circle',
  palette: {
    bodyInner: '#FFF0F6',
    bodyMid: '#FFB5D8',
    bodyOuter: '#E86BA7',
    outlineColor: '#0B0C10',
    outlineWidthRatio: 0.075,
    innerRimColor: '#FFFFFF',
    innerRimWidthRatio: 0.045,
    glowBlurRatio: 0,
  },
  face: {
    eyeStyle: 'dot',
    eyeColor: '#11151C',
    scleraColor: '#FFFFFF',
    browColor: '#0B0C10',
    mouthColor: '#11151C',
    cheekBlushColor: '#FF6B9D',
  },
  accessory: {
    type: 'bow',
    primaryColor: '#FFE066',
    secondaryColor: '#FF6B9D',
    scale: 1.0,
    springBounce: true,
  },
  voiceProfile: {
    basePitchHz: 860,
    timbre: 'sine',
    vocalizationGain: 0.75,
  },
  favoriteProp: 'birthday_cake',
  trail: {
    enabled: true,
    color: '#FFB5D8',
    maxLength: 12,
    fadeAlpha: 0.45,
  },
};

const BYTE_VILLAIN: CharacterConfig = {
  id: 'byte_villain',
  name: 'Byte',
  role: 'villain',
  shape: 'circle',
  palette: {
    bodyInner: '#1B2A4A',
    bodyMid: '#0D162B',
    bodyOuter: '#060A14',
    outlineColor: '#0B0C10',
    outlineWidthRatio: 0.06,
    glowColor: '#00E5FF',
    glowBlurRatio: 0.38,
    glowRimStrokeColor: '#48F0FF',
  },
  face: {
    eyeStyle: 'sclera_iris',
    eyeColor: '#00E5FF',
    scleraColor: '#FFFFFF',
    browColor: '#0B0C10',
    mouthColor: '#FFFFFF',
  },
  accessory: {
    type: 'antenna',
    primaryColor: '#00E5FF',
    secondaryColor: '#FFFFFF',
    scale: 1.0,
    springBounce: true,
  },
  voiceProfile: {
    basePitchHz: 185,
    timbre: 'sawtooth',
    vocalizationGain: 0.8,
  },
  favoriteProp: 'security_camera',
  trail: {
    enabled: true,
    color: '#00E5FF',
    maxLength: 14,
    fadeAlpha: 0.5,
  },
};

export const MOCHI_AND_BYTE: CharacterCast = {
  id: 'mochi_and_byte',
  label: 'Mochi & Byte (Sakura vs Neon Cyan)',
  hero: MOCHI_HERO,
  villain: BYTE_VILLAIN,
  meme: BRIK_MEME,
  hybrid: NOVA_HYBRID,
};

export const CHARACTER_PRESET_LIST: readonly CharacterCast[] = [
  DEFAULT_CAST,
  SUNNY_AND_GRIM,
  MOCHI_AND_BYTE,
] as const;

export const CHARACTER_PRESETS: Readonly<Record<string, CharacterCast>> = {
  [DEFAULT_CAST.id]: DEFAULT_CAST,
  [SUNNY_AND_GRIM.id]: SUNNY_AND_GRIM,
  [MOCHI_AND_BYTE.id]: MOCHI_AND_BYTE,
};

export function getCharacterPreset(id: string): CharacterCast | undefined {
  return CHARACTER_PRESETS[id];
}

export function cloneCharacterConfig(config: CharacterConfig): CharacterConfig {
  return {
    ...config,
    palette: { ...config.palette },
    face: { ...config.face },
    accessory: { ...config.accessory },
    voiceProfile: { ...config.voiceProfile },
    trail: { ...config.trail },
  };
}

export function cloneCast(cast: CharacterCast): {
  hero: CharacterConfig;
  villain: CharacterConfig;
  meme: CharacterConfig;
  hybrid: CharacterConfig;
} {
  return {
    hero: cloneCharacterConfig(cast.hero),
    villain: cloneCharacterConfig(cast.villain),
    meme: cloneCharacterConfig(cast.meme),
    hybrid: cloneCharacterConfig(cast.hybrid),
  };
}
