import type { PaletteColor, PaletteRemapMode } from './extractPalette'
import { buildTargetPalette } from './extractPalette'
import { clamp, colorDistance, lerpRgb } from './colorUtils'

export function applyPaletteRemap(
  imageData: ImageData,
  sourcePalette: PaletteColor[],
  mode: PaletteRemapMode,
  strength: number,
): ImageData {
  if (mode === 'off' || sourcePalette.length === 0 || strength <= 0) {
    return new ImageData(
      new Uint8ClampedArray(imageData.data),
      imageData.width,
      imageData.height,
    )
  }

  const sources = sourcePalette.map((c) => [c.r, c.g, c.b] as [number, number, number])
  const targets = buildTargetPalette(sourcePalette, mode)
  const t = clamp(strength, 0, 100) / 100

  const out = new ImageData(
    new Uint8ClampedArray(imageData.data),
    imageData.width,
    imageData.height,
  )
  const data = out.data

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]

    // 与 extractPalette.samplePixels 保持一致的过滤口径：
    // 跳过近透明（alpha<32）、近黑（max(r,g,b)<18）、近白（min(r,g,b)>238）像素，保持原像素不变
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    if (data[i + 3] < 32 || max < 18 || min > 238) continue

    let best = 0
    let bestD = Infinity
    for (let c = 0; c < sources.length; c++) {
      const d = colorDistance(r, g, b, sources[c][0], sources[c][1], sources[c][2])
      if (d < bestD) {
        bestD = d
        best = c
      }
    }

    const [tr, tg, tb] = targets[best] ?? [r, g, b]
    const [nr, ng, nb] = lerpRgb(r, g, b, tr, tg, tb, t)

    data[i] = nr
    data[i + 1] = ng
    data[i + 2] = nb
  }

  return out
}