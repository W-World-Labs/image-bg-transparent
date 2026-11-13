export type BackgroundMode = 'black' | 'white' | 'both'

export interface RemoveBackgroundOptions {
  mode: BackgroundMode
  blackThreshold: number
  whiteThreshold: number
  // 羽化过渡带宽度，0=硬切
  feather: number
}

// smoothstep 平滑插值：把 x 夹到 [0,1] 后做 3t²-2t³ 缓动
const smoothstep = (x: number) => {
  const t = x < 0 ? 0 : x > 1 ? 1 : x
  return t * t * (3 - 2 * t)
}

// 计算某像素作为背景应得到的新 alpha（0..origA），越透明值越小
function backgroundAlpha(
  r: number,
  g: number,
  b: number,
  origA: number,
  options: RemoveBackgroundOptions,
): number {
  const { mode, blackThreshold, whiteThreshold, feather } = options

  // 黑路：以 max(r,g,b) 作为“黑度”度量，越小越接近纯黑
  const blackAlpha = (): number => {
    const metric = Math.max(r, g, b)
    if (feather <= 0) {
      // 硬切：落在阈值内即全透明，否则保留原 alpha
      return metric <= blackThreshold ? 0 : origA
    }
    if (metric <= blackThreshold) return 0
    if (metric <= blackThreshold + feather) {
      // 处于过渡带：按到阈值的距离做平滑过渡
      const x = (metric - blackThreshold) / feather
      return Math.round(origA * smoothstep(x))
    }
    return origA
  }

  // 白路：以 min(r,g,b) 作为“白度”度量，越大越接近纯白
  const whiteAlpha = (): number => {
    const whiteFloor = 255 - whiteThreshold
    const metric = Math.min(r, g, b)
    if (feather <= 0) {
      // 硬切：落在阈值内即全透明，否则保留原 alpha
      return metric >= whiteFloor ? 0 : origA
    }
    if (metric >= whiteFloor) return 0
    if (metric >= whiteFloor - feather) {
      // 处于过渡带：按到阈值的距离做平滑过渡
      const x = (whiteFloor - metric) / feather
      return Math.round(origA * smoothstep(x))
    }
    return origA
  }

  if (mode === 'black') return blackAlpha()
  if (mode === 'white') return whiteAlpha()
  // both：取更透明者（更小的 alpha）优先
  return Math.min(blackAlpha(), whiteAlpha())
}

export function removeBackgroundFromImageData(
  imageData: ImageData,
  options: RemoveBackgroundOptions,
): ImageData {
  const data = imageData.data
  const out = new ImageData(
    new Uint8ClampedArray(data),
    imageData.width,
    imageData.height,
  )

  for (let i = 0; i < data.length; i += 4) {
    const r = data[i]
    const g = data[i + 1]
    const b = data[i + 2]

    // origA 取输入原 alpha，保留原透明度
    out.data[i + 3] = backgroundAlpha(r, g, b, data[i + 3], options)
  }

  return out
}
