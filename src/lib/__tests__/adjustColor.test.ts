import { describe, it, expect } from 'vitest'
import {
  DEFAULT_COLOR_ADJUST,
  applyColorAdjustToImageData,
  colorAdjustIsDefault,
} from '../adjustColor'
import type { ColorAdjustOptions } from '../adjustColor'

// 用平铺的 RGBA 数组构造测试图（每像素 4 字节 RGBA）
function makeImage(pixels: number[], width: number, height: number): ImageData {
  return new ImageData(new Uint8ClampedArray(pixels), width, height)
}

describe('applyColorAdjustToImageData', () => {
  it('DEFAULT_COLOR_ADJUST 各参数中性，应对像素无任何改动（幂等）', () => {
    // 任意彩色不透明图（2x2），含不同色相/明度
    const src = [
      10, 20, 30, 255,
      200, 150, 100, 255,
      0, 128, 255, 255,
      255, 255, 0, 255,
    ]
    const img = makeImage(src, 2, 2)
    const out = applyColorAdjustToImageData(img, DEFAULT_COLOR_ADJUST)

    // 每个像素 RGB 与输入完全相等，alpha 也保持不变
    expect(Array.from(out.data)).toEqual(src)
    // 返回的是新 ImageData，不应是同一引用
    expect(out).not.toBe(img)
    expect(out.width).toBe(2)
    expect(out.height).toBe(2)
  })

  it('透明像素（alpha=0）在任意调色后 alpha 仍为 0 且被跳过', () => {
    const src = [
      120, 60, 200, 255,
      0, 0, 0, 0, // 第二个像素全透明
      30, 200, 90, 255,
      240, 10, 10, 255,
    ]
    const img = makeImage(src, 2, 2)
    // 故意叠加多种强力调色，验证透明像素不受影响
    const options: ColorAdjustOptions = {
      ...DEFAULT_COLOR_ADJUST,
      brightness: 50,
      contrast: 40,
      grayscale: true,
      invert: true,
      sharpen: 80,
      vignette: 60,
    }
    const out = applyColorAdjustToImageData(img, options)

    // 透明像素位于索引 1，字节偏移 4..7，alpha 在第 7 字节
    expect(out.data[7]).toBe(0)
    // 被跳过：该像素 RGBA 完全保持原值
    expect(out.data[4]).toBe(0)
    expect(out.data[5]).toBe(0)
    expect(out.data[6]).toBe(0)
    // 其它不透明像素 alpha 仍为 255
    expect(out.data[3]).toBe(255)
    expect(out.data[11]).toBe(255)
    expect(out.data[15]).toBe(255)
  })

  it('grayscale=true 时每个像素输出 r==g==b', () => {
    const src = [
      10, 20, 30, 255,
      200, 150, 100, 255,
      0, 128, 255, 255,
      255, 80, 40, 255,
    ]
    const img = makeImage(src, 2, 2)
    const out = applyColorAdjustToImageData(img, {
      ...DEFAULT_COLOR_ADJUST,
      grayscale: true,
    })

    for (let i = 0; i < out.data.length; i += 4) {
      expect(out.data[i]).toBe(out.data[i + 1])
      expect(out.data[i + 1]).toBe(out.data[i + 2])
      // alpha 不变
      expect(out.data[i + 3]).toBe(255)
    }
  })

  it('invert=true（其余 DEFAULT 中性）时输出 = 255 - 原值', () => {
    const src = [
      10, 20, 30, 255,
      200, 150, 100, 255,
      0, 128, 255, 255,
      255, 255, 0, 255,
    ]
    const img = makeImage(src, 2, 2)
    const out = applyColorAdjustToImageData(img, {
      ...DEFAULT_COLOR_ADJUST,
      invert: true,
    })

    for (let i = 0; i < src.length; i += 4) {
      expect(out.data[i]).toBe(255 - src[i])
      expect(out.data[i + 1]).toBe(255 - src[i + 1])
      expect(out.data[i + 2]).toBe(255 - src[i + 2])
      // alpha 不变
      expect(out.data[i + 3]).toBe(src[i + 3])
    }
  })

  it('sharpen 跳过透明邻居：中心像素不被透明邻居拉偏，权重守恒后稳定 ≈ 200', () => {
    // 3x3：中心不透明纯色，上下左右四个边邻居透明，四角不透明
    const C = [200, 200, 200, 255] // 不透明纯色
    const T = [0, 0, 0, 0] // 透明
    const src = [
      ...C, ...T, ...C, // (0,0) (1,0) (2,0)
      ...T, ...C, ...T, // (0,1) (1,1)=中心 (2,1)
      ...C, ...T, ...C, // (0,2) (1,2) (2,2)
    ]
    const img = makeImage(src, 3, 3)
    const options: ColorAdjustOptions = {
      ...DEFAULT_COLOR_ADJUST,
      sharpen: 100,
    }
    const out = applyColorAdjustToImageData(img, options)

    // 中心像素 = 像素索引 4，字节偏移 16
    const ci = 4 * 4
    // 卷积只计入不透明邻居（四角 kernel 权重为 0，不贡献），
    // 4 个透明边邻居（kernel=-1）被跳过并从中心权重扣除：5-4=1，
    // 故中心 = 200*1 = 200，lerp(200,200,1)=200，精确等于 200。
    expect(out.data[ci]).toBe(200)
    expect(out.data[ci + 1]).toBe(200)
    expect(out.data[ci + 2]).toBe(200)
    // 关键红测：不被透明邻居拉暗/拉亮，明显大于 100
    expect(out.data[ci]).toBeGreaterThan(100)
    // alpha 不变
    expect(out.data[ci + 3]).toBe(255)
  })
})

describe('colorAdjustIsDefault', () => {
  it('对 DEFAULT 返回 true', () => {
    expect(colorAdjustIsDefault(DEFAULT_COLOR_ADJUST)).toBe(true)
    expect(colorAdjustIsDefault({ ...DEFAULT_COLOR_ADJUST })).toBe(true)
  })

  it('对任意改动返回 false', () => {
    expect(
      colorAdjustIsDefault({ ...DEFAULT_COLOR_ADJUST, contrast: 10 }),
    ).toBe(false)
    expect(
      colorAdjustIsDefault({ ...DEFAULT_COLOR_ADJUST, grayscale: true }),
    ).toBe(false)
    expect(
      colorAdjustIsDefault({ ...DEFAULT_COLOR_ADJUST, presetId: 'vivid' }),
    ).toBe(false)
    expect(
      colorAdjustIsDefault({ ...DEFAULT_COLOR_ADJUST, paletteStrength: 50 }),
    ).toBe(false)
  })
})
