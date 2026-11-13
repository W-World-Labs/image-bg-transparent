import type { ColorAdjustOptions } from './adjustColor'

export type ColorPresetId =
  | 'none'
  | 'vivid'
  | 'soft'
  | 'film'
  | 'vintage'
  | 'cool'
  | 'warm'
  | 'bw'
  | 'faded'
  | 'neon'
  | 'japanese'
  | 'cyber'
  | 'cartoon'
  | 'morandi'
  | 'sunset'
  | 'forest'
  | 'noir'

export interface ColorPreset {
  id: ColorPresetId
  label: string
  emoji: string
  /** 关联的智能配色模式（可选） */
  paletteMode?: import('./extractPalette').PaletteRemapMode
  options: Partial<ColorAdjustOptions>
}

export const COLOR_PRESETS: ColorPreset[] = [
  {
    id: 'vivid',
    label: '鲜艳',
    emoji: '✨',
    paletteMode: 'vivid',
    options: {
      saturation: 135,
      vibrance: 35,
      contrast: 12,
      presetId: 'vivid',
    },
  },
  {
    id: 'soft',
    label: '柔和',
    emoji: '☁️',
    paletteMode: 'pastel',
    options: {
      contrast: -8,
      saturation: 88,
      brightness: 6,
      shadows: 12,
      presetId: 'soft',
    },
  },
  {
    id: 'film',
    label: '胶片',
    emoji: '🎞️',
    options: {
      contrast: 8,
      saturation: 92,
      temperature: 12,
      tint: -4,
      gamma: 108,
      sepia: 18,
      presetId: 'film',
    },
  },
  {
    id: 'vintage',
    label: '复古',
    emoji: '📻',
    options: {
      sepia: 42,
      contrast: 5,
      saturation: 78,
      gamma: 95,
      vignette: 35,
      presetId: 'vintage',
    },
  },
  {
    id: 'cool',
    label: '冷调',
    emoji: '❄️',
    paletteMode: 'cool',
    options: {
      temperature: -35,
      tint: 6,
      saturation: 105,
      presetId: 'cool',
    },
  },
  {
    id: 'warm',
    label: '暖调',
    emoji: '🔥',
    paletteMode: 'warm',
    options: {
      temperature: 38,
      tint: -8,
      saturation: 112,
      presetId: 'warm',
    },
  },
  {
    id: 'bw',
    label: '黑白',
    emoji: '◐',
    options: {
      grayscale: true,
      contrast: 18,
      presetId: 'bw',
    },
  },
  {
    id: 'faded',
    label: '褪色',
    emoji: '🌫️',
    paletteMode: 'fade',
    options: {
      saturation: 72,
      contrast: -15,
      brightness: 10,
      fade: 40,
      presetId: 'faded',
    },
  },
  {
    id: 'neon',
    label: '霓虹',
    emoji: '💜',
    paletteMode: 'neon',
    options: {
      saturation: 165,
      vibrance: 55,
      contrast: 22,
      hue: 8,
      presetId: 'neon',
    },
  },
  {
    id: 'japanese',
    label: '日系',
    emoji: '🌸',
    paletteMode: 'pastel',
    options: {
      brightness: 12,
      contrast: -12,
      saturation: 82,
      temperature: 8,
      shadows: 18,
      highlights: -8,
      presetId: 'japanese',
    },
  },
  {
    id: 'cyber',
    label: '赛博',
    emoji: '🤖',
    options: {
      hue: -25,
      saturation: 150,
      contrast: 28,
      temperature: -22,
      tint: 18,
      invert: false,
      presetId: 'cyber',
    },
  },
  {
    id: 'cartoon',
    label: '卡通',
    emoji: '🎨',
    options: {
      saturation: 145,
      contrast: 35,
      gamma: 112,
      sharpen: 25,
      presetId: 'cartoon',
    },
  },
  {
    id: 'morandi',
    label: '莫兰迪',
    emoji: '🏺',
    paletteMode: 'morandi',
    options: {
      saturation: 68,
      contrast: -5,
      brightness: 4,
      presetId: 'morandi',
    },
  },
  {
    id: 'sunset',
    label: '日落',
    emoji: '🌅',
    options: {
      temperature: 45,
      hue: 12,
      saturation: 118,
      contrast: 10,
      presetId: 'sunset',
    },
  },
  {
    id: 'forest',
    label: '森系',
    emoji: '🌲',
    options: {
      hue: -18,
      saturation: 95,
      temperature: -12,
      tint: -12,
      presetId: 'forest',
    },
  },
  {
    id: 'noir',
    label: '暗调',
    emoji: '🎬',
    options: {
      grayscale: true,
      contrast: 42,
      brightness: -8,
      vignette: 55,
      presetId: 'noir',
    },
  },
]

export const SMART_PALETTE_MODES: {
  mode: import('./extractPalette').PaletteRemapMode
  label: string
  desc: string
}[] = [
  { mode: 'complement', label: '互补映射', desc: '主色旋转 180° 换色' },
  { mode: 'warm', label: '暖化', desc: '整体偏向暖色调' },
  { mode: 'cool', label: '冷化', desc: '整体偏向冷色调' },
  { mode: 'mono', label: '单色统一', desc: '保留明暗的灰阶风格' },
  { mode: 'morandi', label: '莫兰迪化', desc: '低饱和柔和配色' },
  { mode: 'neon', label: '霓虹化', desc: '高饱和荧光感' },
  { mode: 'vivid', label: '鲜艳映射', desc: '提升配色饱和度' },
  { mode: 'pastel', label: '粉彩映射', desc: '明亮柔和的粉彩' },
  { mode: 'lift', label: '提亮映射', desc: '适合偏暗素材' },
  { mode: 'fade', label: '褪色映射', desc: '复古褪色感' },
]