import { clamp, colorDistance, hslToRgb, rgbToHsl } from './colorUtils'

export interface PaletteColor {
  r: number
  g: number
  b: number
  /** 0–1 占比 */
  weight: number
}

export interface ExtractedPalette {
  colors: PaletteColor[]
  dominantHue: number
  isWarm: boolean
  avgLightness: number
}

const K = 6
const MAX_SAMPLES = 4000

function samplePixels(data: Uint8ClampedArray): [number, number, number][] {
  const samples: [number, number, number][] = []
  const step = Math.max(4, Math.floor(data.length / 4 / MAX_SAMPLES))

  for (let i = 0; i < data.length; i += 4 * step) {
    if (data[i + 3] < 32) continue
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]
    const max = Math.max(r, g, b)
    const min = Math.min(r, g, b)
    if (max < 18 || min > 238) continue
    samples.push([r, g, b])
  }

  return samples
}

function kMeans(
  points: [number, number, number][],
  k: number,
): { centers: [number, number, number][]; counts: number[] } {
  if (points.length === 0) {
    return { centers: [], counts: [] }
  }

  // 确定性初始化（k-means++ 变体，不依赖伪随机数）：
  // 首质心取按亮度排序后的中位样本，后续每个质心取「到已选质心集合最小距离」最大的样本
  const centers: [number, number, number][] = []
  const used = new Set<number>()

  // 首质心：复制样本数组按亮度（0.299r+0.587g+0.114b）排序，取中位元素
  const lum = (p: [number, number, number]) => 0.299 * p[0] + 0.587 * p[1] + 0.114 * p[2]
  const sortedIdx = points.map((_, i) => i).sort((a, b) => lum(points[a]) - lum(points[b]))
  const firstIdx = sortedIdx[Math.floor(sortedIdx.length / 2)]
  used.add(firstIdx)
  centers.push([...points[firstIdx]])

  // 后续质心：确定性 farthest-point —— 选到已选质心集合最小距离最大的样本
  while (centers.length < k && centers.length < points.length) {
    let bestIdx = -1
    let bestMinD = -Infinity
    for (let i = 0; i < points.length; i++) {
      if (used.has(i)) continue
      const p = points[i]
      let minD = Infinity
      for (const ctr of centers) {
        const d = colorDistance(p[0], p[1], p[2], ctr[0], ctr[1], ctr[2])
        if (d < minD) minD = d
      }
      if (minD > bestMinD) {
        bestMinD = minD
        bestIdx = i
      }
    }
    if (bestIdx < 0) break
    used.add(bestIdx)
    centers.push([...points[bestIdx]])
  }

  const counts = new Array(centers.length).fill(0)

  for (let iter = 0; iter < 12; iter++) {
    const sums = centers.map(() => [0, 0, 0])
    counts.fill(0)

    for (const p of points) {
      let best = 0
      let bestD = Infinity
      for (let c = 0; c < centers.length; c++) {
        const d = colorDistance(p[0], p[1], p[2], centers[c][0], centers[c][1], centers[c][2])
        if (d < bestD) {
          bestD = d
          best = c
        }
      }
      counts[best]++
      sums[best][0] += p[0]
      sums[best][1] += p[1]
      sums[best][2] += p[2]
    }

    for (let c = 0; c < centers.length; c++) {
      if (counts[c] === 0) continue
      centers[c] = [
        Math.round(sums[c][0] / counts[c]),
        Math.round(sums[c][1] / counts[c]),
        Math.round(sums[c][2] / counts[c]),
      ]
    }
  }

  return { centers, counts }
}

export function extractPaletteFromImageData(
  imageData: ImageData,
): ExtractedPalette {
  const samples = samplePixels(imageData.data)
  const empty: ExtractedPalette = {
    colors: [],
    dominantHue: 0,
    isWarm: false,
    avgLightness: 50,
  }

  if (samples.length === 0) return empty

  const { centers, counts } = kMeans(samples, K)
  const total = counts.reduce((a, b) => a + b, 0) || 1

  const colors: PaletteColor[] = centers
    .map((c, i) => ({
      r: c[0],
      g: c[1],
      b: c[2],
      weight: counts[i] / total,
    }))
    .filter((c) => c.weight > 0.02)
    .sort((a, b) => b.weight - a.weight)
    .slice(0, K)

  // 色相用加权向量平均，避免跨 0°/360° 时算术平均得到相反色相
  let hueSinSum = 0
  let hueCosSum = 0
  let lightSum = 0
  let warmScore = 0

  for (const c of colors) {
    const [h, , l] = rgbToHsl(c.r, c.g, c.b)
    const rad = (h * Math.PI) / 180
    hueCosSum += Math.cos(rad) * c.weight
    hueSinSum += Math.sin(rad) * c.weight
    lightSum += l * c.weight
    const warm =
      (h >= 15 && h <= 75) || (h >= 330 || h <= 15) ? 1 : h >= 180 && h <= 280 ? -0.5 : 0
    warmScore += warm * c.weight
  }

  // 向量平均的角度即主色相，归一化到 [0, 360)
  let dominantHue = (Math.atan2(hueSinSum, hueCosSum) * 180) / Math.PI
  if (dominantHue < 0) dominantHue += 360

  return {
    colors,
    dominantHue,
    isWarm: warmScore > 0.15,
    avgLightness: lightSum,
  }
}

/** 根据模式从源配色生成目标配色 */
export function buildTargetPalette(
  source: PaletteColor[],
  mode: PaletteRemapMode,
): [number, number, number][] {
  return source.map((c) => {
    const [h, s, l] = rgbToHsl(c.r, c.g, c.b)

    switch (mode) {
      case 'complement':
        return hslToRgb(h + 180, clamp(s * 1.05, 0, 100), l)
      case 'warm':
        return hslToRgb(h + 18, clamp(s * 1.1, 0, 100), clamp(l + 4, 0, 100))
      case 'cool':
        return hslToRgb(h - 22, clamp(s * 1.05, 0, 100), clamp(l + 2, 0, 100))
      case 'mono': {
        const gray = clamp(l, 8, 92)
        return hslToRgb(h, 0, gray)
      }
      case 'morandi':
        return hslToRgb(h + 8, clamp(s * 0.45, 0, 55), clamp(l * 0.92 + 8, 15, 85))
      case 'neon':
        return hslToRgb(h + 6, clamp(s * 1.65 + 15, 40, 100), clamp(l * 0.85 + 12, 25, 88))
      case 'lift':
        return hslToRgb(h, clamp(s * 1.08, 0, 100), clamp(l + 18, 0, 95))
      case 'fade':
        return hslToRgb(h, clamp(s * 0.7, 0, 80), clamp(l + 12, 20, 95))
      case 'vivid':
        return hslToRgb(h, clamp(s * 1.35 + 8, 0, 100), clamp(l * 1.02, 5, 95))
      case 'pastel':
        return hslToRgb(h + 4, clamp(s * 0.55 + 12, 15, 70), clamp(l + 22, 35, 92))
      default:
        return [c.r, c.g, c.b]
    }
  })
}

export type PaletteRemapMode =
  | 'off'
  | 'complement'
  | 'warm'
  | 'cool'
  | 'mono'
  | 'morandi'
  | 'neon'
  | 'lift'
  | 'fade'
  | 'vivid'
  | 'pastel'