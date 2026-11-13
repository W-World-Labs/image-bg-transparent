import { describe, it, expect } from 'vitest'
import type { PaletteColor, PaletteRemapMode } from '../extractPalette'
import { applyPaletteRemap } from '../paletteRemap'
import { colorDistance } from '../colorUtils'

// 本地 helper：用 RGBA 像素元组数组构造一张 width×1 的测试图
function makeImage(pixels: [number, number, number, number][]): ImageData {
  const data = new Uint8ClampedArray(pixels.length * 4)
  pixels.forEach((p, i) => {
    data[i * 4] = p[0]
    data[i * 4 + 1] = p[1]
    data[i * 4 + 2] = p[2]
    data[i * 4 + 3] = p[3]
  })
  return new ImageData(data, pixels.length, 1)
}

// 读取第 n 个像素的 [r, g, b, a]
function pixel(img: ImageData, n: number): [number, number, number, number] {
  const i = n * 4
  return [img.data[i], img.data[i + 1], img.data[i + 2], img.data[i + 3]]
}

// 单一来源色板：覆盖中间色 (100,120,140) 附近，便于命中并产生确定的目标色
const sourcePalette: PaletteColor[] = [{ r: 100, g: 120, b: 140, weight: 1 }]

describe('applyPaletteRemap', () => {
  describe('短路：返回与输入相同的像素拷贝（不改色）', () => {
    // 构造一张含中间色的图（若被处理 RGB 会变化），用来验证短路确实不改色
    const base: [number, number, number, number][] = [
      [100, 120, 140, 255],
      [80, 90, 110, 255],
    ]

    it('mode 为 off 时原样拷贝', () => {
      const img = makeImage(base)
      const out = applyPaletteRemap(img, sourcePalette, 'off', 100)
      // 返回的是拷贝（不同引用），但逐字节相同
      expect(out.data).not.toBe(img.data)
      expect(Array.from(out.data)).toEqual(Array.from(img.data))
    })

    it('空色板时原样拷贝', () => {
      const img = makeImage(base)
      const out = applyPaletteRemap(img, [], 'complement', 100)
      expect(out.data).not.toBe(img.data)
      expect(Array.from(out.data)).toEqual(Array.from(img.data))
    })

    it('strength 为 0 时原样拷贝', () => {
      const img = makeImage(base)
      const out = applyPaletteRemap(img, sourcePalette, 'complement', 0)
      expect(Array.from(out.data)).toEqual(Array.from(img.data))
    })

    it('strength 为负数时原样拷贝', () => {
      const img = makeImage(base)
      const out = applyPaletteRemap(img, sourcePalette, 'complement', -5)
      expect(Array.from(out.data)).toEqual(Array.from(img.data))
    })
  })

  describe('跳过口径：与 extractPalette.samplePixels 一致', () => {
    // 四类像素：近黑 / 近白 / 近透明 / 中间色
    const nearBlack: [number, number, number, number] = [10, 10, 10, 255]
    const nearWhite: [number, number, number, number] = [245, 245, 245, 255]
    const nearTransparent: [number, number, number, number] = [100, 120, 140, 20]
    const middle: [number, number, number, number] = [100, 120, 140, 200]

    const img = makeImage([nearBlack, nearWhite, nearTransparent, middle])
    const out = applyPaletteRemap(img, sourcePalette, 'complement', 100)

    it('近黑像素 (max<18) 的 RGB 保持不变', () => {
      const [r, g, b] = pixel(out, 0)
      expect([r, g, b]).toEqual([10, 10, 10])
    })

    it('近白像素 (min>238) 的 RGB 保持不变', () => {
      const [r, g, b] = pixel(out, 1)
      expect([r, g, b]).toEqual([245, 245, 245])
    })

    it('近透明像素 (alpha<32) 的 RGB 保持不变', () => {
      const [r, g, b] = pixel(out, 2)
      expect([r, g, b]).toEqual([100, 120, 140])
    })

    it('中间色像素 RGB 被改变', () => {
      const [r, g, b] = pixel(out, 3)
      expect([r, g, b]).not.toEqual([100, 120, 140])
    })

    it('被跳过与被处理像素的 alpha 通道均保持不变', () => {
      expect(pixel(out, 0)[3]).toBe(255)
      expect(pixel(out, 1)[3]).toBe(255)
      expect(pixel(out, 2)[3]).toBe(20)
      expect(pixel(out, 3)[3]).toBe(200)
    })
  })

  describe('strength 插值', () => {
    const orig: [number, number, number, number] = [100, 120, 140, 255]
    const mode: PaletteRemapMode = 'complement'

    // 用 strength=100 的结果作为「目标色」基准（即完全映射后的颜色）
    const full = pixel(
      applyPaletteRemap(makeImage([orig]), sourcePalette, mode, 100),
      0,
    )
    // strength=50 的结果
    const half = pixel(
      applyPaletteRemap(makeImage([orig]), sourcePalette, mode, 50),
      0,
    )

    it('strength=100 确实产生了映射（结果不同于原色）', () => {
      expect([full[0], full[1], full[2]]).not.toEqual([100, 120, 140])
    })

    it('strength=50 的每个 RGB 通道介于原色与 strength=100 结果之间', () => {
      for (let c = 0; c < 3; c++) {
        const lo = Math.min(orig[c], full[c])
        const hi = Math.max(orig[c], full[c])
        expect(half[c]).toBeGreaterThanOrEqual(lo)
        expect(half[c]).toBeLessThanOrEqual(hi)
      }
    })

    it('strength=100 更接近目标色：50 既未到达目标也比原色更接近目标', () => {
      const dOrigFull = colorDistance(
        orig[0], orig[1], orig[2],
        full[0], full[1], full[2],
      )
      const dHalfFull = colorDistance(
        half[0], half[1], half[2],
        full[0], full[1], full[2],
      )
      // half 尚未到达目标
      expect(dHalfFull).toBeGreaterThan(0)
      // half 比原色更接近目标
      expect(dHalfFull).toBeLessThan(dOrigFull)
    })

    it('alpha 通道在插值时保持不变', () => {
      expect(full[3]).toBe(255)
      expect(half[3]).toBe(255)
    })
  })
})
