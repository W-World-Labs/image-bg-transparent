import type { ExtractedPalette, PaletteRemapMode } from './extractPalette'
import { applyPaletteRemap } from './paletteRemap'
import { clamp, hslToRgb, lerp, lerpRgb, rgbToHsl } from './colorUtils'
import type { ColorPresetId } from './colorPresets'

export interface ColorAdjustOptions {
  brightness: number
  contrast: number
  saturation: number
  hue: number
  exposure: number
  temperature: number
  tint: number
  gamma: number
  vibrance: number
  shadows: number
  highlights: number
  sepia: number
  fade: number
  vignette: number
  sharpen: number
  grayscale: boolean
  invert: boolean
  presetId: ColorPresetId | 'none'
  paletteMode: PaletteRemapMode
  paletteStrength: number
}

export const DEFAULT_COLOR_ADJUST: ColorAdjustOptions = {
  brightness: 0,
  contrast: 0,
  saturation: 100,
  hue: 0,
  exposure: 0,
  temperature: 0,
  tint: 0,
  gamma: 100,
  vibrance: 0,
  shadows: 0,
  highlights: 0,
  sepia: 0,
  fade: 0,
  vignette: 0,
  sharpen: 0,
  grayscale: false,
  invert: false,
  presetId: 'none',
  paletteMode: 'off',
  paletteStrength: 0,
}

export function colorAdjustIsDefault(opts: ColorAdjustOptions): boolean {
  const d = DEFAULT_COLOR_ADJUST
  return (
    opts.brightness === d.brightness &&
    opts.contrast === d.contrast &&
    opts.saturation === d.saturation &&
    opts.hue === d.hue &&
    opts.exposure === d.exposure &&
    opts.temperature === d.temperature &&
    opts.tint === d.tint &&
    opts.gamma === d.gamma &&
    opts.vibrance === d.vibrance &&
    opts.shadows === d.shadows &&
    opts.highlights === d.highlights &&
    opts.sepia === d.sepia &&
    opts.fade === d.fade &&
    opts.vignette === d.vignette &&
    opts.sharpen === d.sharpen &&
    opts.grayscale === d.grayscale &&
    opts.invert === d.invert &&
    opts.presetId === d.presetId &&
    opts.paletteMode === d.paletteMode &&
    opts.paletteStrength === d.paletteStrength
  )
}

function applyTemperatureTint(
  r: number,
  g: number,
  b: number,
  temperature: number,
  tint: number,
): [number, number, number] {
  const warm = temperature / 100
  const green = tint / 100
  return [
    clamp(Math.round(r + warm * 28), 0, 255),
    clamp(Math.round(g + green * 22 - warm * 8), 0, 255),
    clamp(Math.round(b - warm * 28 - green * 10), 0, 255),
  ]
}

function applyExposureBrightnessContrast(
  r: number,
  g: number,
  b: number,
  exposure: number,
  brightness: number,
  contrast: number,
): [number, number, number] {
  const expMul = Math.pow(2, exposure / 50)
  const bOffset = (brightness / 100) * 255
  let nr = r * expMul + bOffset
  let ng = g * expMul + bOffset
  let nb = b * expMul + bOffset

  // 防御性限幅：contrast 趋近 259 时分母 259-contrast 为 0，先夹到 [-255, 254] 保证 259-c >= 5 非 0
  const c = clamp(contrast, -255, 254)
  const factor =
    (259 * (c + 255)) / (255 * (259 - c))

  nr = factor * (nr - 128) + 128
  ng = factor * (ng - 128) + 128
  nb = factor * (nb - 128) + 128

  return [
    clamp(Math.round(nr), 0, 255),
    clamp(Math.round(ng), 0, 255),
    clamp(Math.round(nb), 0, 255),
  ]
}

function applyGamma(r: number, g: number, b: number, gamma: number): [number, number, number] {
  const gamm = clamp(gamma, 50, 200) / 100
  const inv = 1 / gamm
  return [
    clamp(Math.round(Math.pow(r / 255, inv) * 255), 0, 255),
    clamp(Math.round(Math.pow(g / 255, inv) * 255), 0, 255),
    clamp(Math.round(Math.pow(b / 255, inv) * 255), 0, 255),
  ]
}

function applyVibrance(
  r: number,
  g: number,
  b: number,
  vibrance: number,
): [number, number, number] {
  if (vibrance === 0) return [r, g, b]
  const [h, s, l] = rgbToHsl(r, g, b)
  const boost = (1 - s / 100) * (vibrance / 100) * 80
  return hslToRgb(h, clamp(s + boost, 0, 100), l)
}

function applyShadowsHighlights(
  r: number,
  g: number,
  b: number,
  shadows: number,
  highlights: number,
): [number, number, number] {
  const lum = (0.299 * r + 0.587 * g + 0.114 * b) / 255
  let lift = 0
  let compress = 0
  if (lum < 0.45) lift = (shadows / 100) * (0.45 - lum) * 0.9
  if (lum > 0.55) compress = (highlights / 100) * (lum - 0.55) * 0.7
  const delta = (lift - compress) * 255
  return [
    clamp(Math.round(r + delta), 0, 255),
    clamp(Math.round(g + delta), 0, 255),
    clamp(Math.round(b + delta), 0, 255),
  ]
}

function applySepia(r: number, g: number, b: number, amount: number): [number, number, number] {
  if (amount <= 0) return [r, g, b]
  const t = amount / 100
  const sr = clamp(0.393 * r + 0.769 * g + 0.189 * b, 0, 255)
  const sg = clamp(0.349 * r + 0.686 * g + 0.168 * b, 0, 255)
  const sb = clamp(0.272 * r + 0.534 * g + 0.131 * b, 0, 255)
  return lerpRgb(r, g, b, sr, sg, sb, t)
}

function applySharpen(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  amount: number,
): void {
  if (amount <= 0) return
  const copy = new Uint8ClampedArray(data)
  const strength = amount / 100
  const kernel = [0, -1, 0, -1, 5, -1, 0, -1, 0]

  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      const i = (y * width + x) * 4
      if (copy[i + 3] === 0) continue

      let r = 0
      let g = 0
      let b = 0
      // 中心权重从核心值起算；透明邻居不参与，跳过的负权按绝对值从中心权重扣除以守恒总权重
      let centerWeight = kernel[4]
      let ki = 0
      for (let ky = -1; ky <= 1; ky++) {
        for (let kx = -1; kx <= 1; kx++) {
          const k = kernel[ki++]
          // 中心像素单独按守恒后的权重累加，循环内只处理邻居
          if (kx === 0 && ky === 0) continue
          const j = ((y + ky) * width + (x + kx)) * 4
          if (copy[j + 3] > 0) {
            // 仅累加不透明邻居，避免抠图透明边附近的暗边/光晕
            r += copy[j] * k
            g += copy[j + 1] * k
            b += copy[j + 2] * k
          } else if (k < 0) {
            // 被跳过的负权邻居：把其绝对值从中心权重里扣除（k<0，故直接相加），保持权重总和不变
            centerWeight += k
          }
        }
      }

      // 守恒后的中心权重作用于中心像素
      r += copy[i] * centerWeight
      g += copy[i + 1] * centerWeight
      b += copy[i + 2] * centerWeight

      data[i] = clamp(Math.round(lerp(copy[i], r, strength)), 0, 255)
      data[i + 1] = clamp(Math.round(lerp(copy[i + 1], g, strength)), 0, 255)
      data[i + 2] = clamp(Math.round(lerp(copy[i + 2], b, strength)), 0, 255)
    }
  }
}

function applyVignette(
  data: Uint8ClampedArray,
  width: number,
  height: number,
  amount: number,
): void {
  if (amount <= 0) return
  const cx = width / 2
  const cy = height / 2
  const maxR = Math.sqrt(cx * cx + cy * cy)
  const strength = amount / 100

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const i = (y * width + x) * 4
      if (data[i + 3] === 0) continue
      const dx = x - cx
      const dy = y - cy
      const dist = Math.sqrt(dx * dx + dy * dy) / maxR
      const dark = 1 - strength * dist * dist * 0.85
      data[i] = clamp(Math.round(data[i] * dark), 0, 255)
      data[i + 1] = clamp(Math.round(data[i + 1] * dark), 0, 255)
      data[i + 2] = clamp(Math.round(data[i + 2] * dark), 0, 255)
    }
  }
}

function applyFade(r: number, g: number, b: number, fade: number): [number, number, number] {
  if (fade <= 0) return [r, g, b]
  const t = fade / 100
  const lift = 40 + t * 30
  return lerpRgb(r, g, b, lift, lift, lift, t * 0.55)
}

export function applyColorAdjustToImageData(
  imageData: ImageData,
  options: ColorAdjustOptions,
  palette?: ExtractedPalette | null,
): ImageData {
  let working = new ImageData(
    new Uint8ClampedArray(imageData.data),
    imageData.width,
    imageData.height,
  )

  if (
    options.paletteMode !== 'off' &&
    options.paletteStrength > 0 &&
    palette &&
    palette.colors.length > 0
  ) {
    working = applyPaletteRemap(
      working,
      palette.colors,
      options.paletteMode,
      options.paletteStrength,
    )
  }

  const {
    brightness,
    contrast,
    saturation,
    hue,
    exposure,
    temperature,
    tint,
    gamma,
    vibrance,
    shadows,
    highlights,
    sepia,
    fade,
    vignette,
    sharpen,
    grayscale,
    invert,
  } = options

  const data = working.data
  const w = working.width
  const h = working.height

  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] === 0) continue

    let r = data[i]
    let g = data[i + 1]
    let b = data[i + 2]

    if (grayscale) {
      const gray = Math.round(0.299 * r + 0.587 * g + 0.114 * b)
      r = g = b = gray
    }

    if (hue !== 0 || saturation !== 100) {
      const [hh, s, l] = rgbToHsl(r, g, b)
      const ns = (s * saturation) / 100
      ;[r, g, b] = hslToRgb(hh + hue, ns, l)
    }

    ;[r, g, b] = applyVibrance(r, g, b, vibrance)
    ;[r, g, b] = applyTemperatureTint(r, g, b, temperature, tint)
    ;[r, g, b] = applyExposureBrightnessContrast(
      r,
      g,
      b,
      exposure,
      brightness,
      contrast,
    )
    ;[r, g, b] = applyShadowsHighlights(r, g, b, shadows, highlights)
    ;[r, g, b] = applyGamma(r, g, b, gamma)
    ;[r, g, b] = applySepia(r, g, b, sepia)
    ;[r, g, b] = applyFade(r, g, b, fade)

    if (invert) {
      r = 255 - r
      g = 255 - g
      b = 255 - b
    }

    data[i] = r
    data[i + 1] = g
    data[i + 2] = b
  }

  applySharpen(data, w, h, sharpen)
  applyVignette(data, w, h, vignette)

  return working
}

export function imageDataToPngBlob(imageData: ImageData): Promise<Blob> {
  const canvas = document.createElement('canvas')
  canvas.width = imageData.width
  canvas.height = imageData.height
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('Canvas 2D context unavailable')
  ctx.putImageData(imageData, 0, 0)

  return new Promise<Blob>((resolve, reject) => {
    canvas.toBlob(
      (b) => (b ? resolve(b) : reject(new Error('Failed to export PNG'))),
      'image/png',
    )
  })
}