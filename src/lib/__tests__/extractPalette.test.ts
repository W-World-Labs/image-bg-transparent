import { describe, it, expect } from 'vitest'
import { rgbToHsl } from '../colorUtils'
import {
  buildTargetPalette,
  extractPaletteFromImageData,
} from '../extractPalette'
import type { PaletteColor } from '../extractPalette'

// 本地 helper：按像素索引回调构造测试图（每像素 RGBA 4 字节）
function makeImage(
  width: number,
  height: number,
  colorAt: (i: number) => [number, number, number, number],
): ImageData {
  const count = width * height
  const data = new Uint8ClampedArray(count * 4)
  for (let i = 0; i < count; i++) {
    const [r, g, b, a] = colorAt(i)
    data[i * 4] = r
    data[i * 4 + 1] = g
    data[i * 4 + 2] = b
    data[i * 4 + 3] = a
  }
  return new ImageData(data, width, height)
}

describe('extractPaletteFromImageData', () => {
  it('dominantHue 用色相环向量平均：两种跨 0°/360° 的红应得到红而非青', () => {
    // 颜色 A 色相约 +10°，颜色 B 色相约 350°，两者都接近红色但跨越 0° 环绕
    const a: [number, number, number] = [255, 42, 0]
    const b: [number, number, number] = [255, 0, 42]
    const half = (100 * 100) / 2
    // 前一半像素为 A，后一半像素为 B，等量分布且不会被近黑/近白过滤
    const img = makeImage(100, 100, (i) =>
      i < half ? [...a, 255] : [...b, 255],
    )

    const { dominantHue } = extractPaletteFromImageData(img)

    // 向量平均应落在红色附近（接近 0°/360°）
    expect(dominantHue < 40 || dominantHue > 320).toBe(true)
    // 绝不能落在青色区间——旧算术平均 bug 会算出 ~180
    expect(dominantHue > 150 && dominantHue < 210).toBe(false)
  })

  it('k-means 确定性：同一张图连续两次返回完全相等的 colors', () => {
    // 6 种饱和度足够的颜色，按连续块分布，确保每块都能被采样到
    const palette: [number, number, number][] = [
      [220, 40, 40],
      [40, 220, 40],
      [40, 40, 220],
      [220, 220, 40],
      [220, 40, 220],
      [40, 220, 220],
    ]
    const total = 60 * 60
    const block = Math.floor(total / palette.length)
    const img = makeImage(60, 60, (i) => {
      const idx = Math.min(palette.length - 1, Math.floor(i / block))
      const c = palette[idx]
      return [c[0], c[1], c[2], 255]
    })

    const first = extractPaletteFromImageData(img)
    const second = extractPaletteFromImageData(img)

    // 结果应非空才有比较意义
    expect(first.colors.length).toBeGreaterThan(0)
    // 移除伪随机初始化后，两次调用应逐字段完全一致
    expect(second.colors).toEqual(first.colors)
    expect(second.dominantHue).toBe(first.dominantHue)
    expect(second.avgLightness).toBe(first.avgLightness)
  })

  it('全透明图返回 empty 结构', () => {
    // alpha=0 全部被采样过滤
    const img = makeImage(10, 10, () => [120, 120, 120, 0])
    const res = extractPaletteFromImageData(img)

    expect(res.colors).toEqual([])
    expect(res.dominantHue).toBe(0)
    expect(res.avgLightness).toBe(50)
    expect(res.isWarm).toBe(false)
  })

  it('全近黑图返回 empty 结构', () => {
    // max<18 被近黑过滤
    const img = makeImage(10, 10, () => [5, 5, 5, 255])
    const res = extractPaletteFromImageData(img)

    expect(res.colors).toEqual([])
    expect(res.dominantHue).toBe(0)
    expect(res.avgLightness).toBe(50)
  })

  it('全近白图返回 empty 结构', () => {
    // min>238 被近白过滤
    const img = makeImage(10, 10, () => [250, 250, 250, 255])
    const res = extractPaletteFromImageData(img)

    expect(res.colors).toEqual([])
    expect(res.dominantHue).toBe(0)
    expect(res.avgLightness).toBe(50)
  })
})

describe('buildTargetPalette', () => {
  // 已知源色：偏红，色相约 0°
  const source: PaletteColor[] = [{ r: 200, g: 30, b: 30, weight: 1 }]

  it("'complement' 模式色相大致 +180", () => {
    const [target] = buildTargetPalette(source, 'complement')
    const [hue] = rgbToHsl(target[0], target[1], target[2])

    // 源色相约 0°，补色应接近 180°
    expect(Math.abs(hue - 180)).toBeLessThanOrEqual(15)
  })

  it("'mono' 模式饱和度为 0：转回 RGB 后 r≈g≈b", () => {
    const [target] = buildTargetPalette(source, 'mono')

    // 饱和度 0 时 hslToRgb 返回三通道完全相等的灰
    expect(target[0]).toBe(target[1])
    expect(target[1]).toBe(target[2])
  })
})
