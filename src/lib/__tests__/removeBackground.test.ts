import { describe, it, expect } from 'vitest'
import { removeBackgroundFromImageData } from '../removeBackground'
import type { RemoveBackgroundOptions } from '../removeBackground'

// 本地 helper：把若干 RGBA 像素拼成 1 行的测试图
type Pixel = [number, number, number, number]

const makeImage = (pixels: Pixel[]): ImageData => {
  const flat = new Uint8ClampedArray(pixels.length * 4)
  pixels.forEach(([r, g, b, a], i) => {
    flat[i * 4] = r
    flat[i * 4 + 1] = g
    flat[i * 4 + 2] = b
    flat[i * 4 + 3] = a
  })
  return new ImageData(flat, pixels.length, 1)
}

// 读取第 i 个像素的 alpha 通道
const alphaAt = (img: ImageData, i: number): number => img.data[i * 4 + 3]

describe('removeBackgroundFromImageData', () => {
  it('黑模式硬切(feather=0)：max(r,g,b)<=blackThreshold 的像素透明，其余保持原值', () => {
    const img = makeImage([
      [0, 0, 0, 255], // 纯黑 metric=0
      [10, 10, 10, 255], // 近黑 metric=10
      [200, 50, 50, 255], // 彩色 metric=200
      [255, 255, 255, 255], // 纯白 metric=255
    ])
    const options: RemoveBackgroundOptions = {
      mode: 'black',
      blackThreshold: 15,
      whiteThreshold: 15,
      feather: 0,
    }
    const out = removeBackgroundFromImageData(img, options)

    expect(alphaAt(out, 0)).toBe(0) // 纯黑命中 → 透明
    expect(alphaAt(out, 1)).toBe(0) // 近黑命中 → 透明
    expect(alphaAt(out, 2)).toBe(255) // 彩色保留原 alpha
    expect(alphaAt(out, 3)).toBe(255) // 黑模式不动白，保留原 alpha
  })

  it('白模式硬切：min(r,g,b)>=255-whiteThreshold 的像素透明', () => {
    const img = makeImage([
      [255, 255, 255, 255], // 纯白 min=255 命中
      [250, 250, 250, 255], // 近白 min=250>=240 命中
      [200, 50, 50, 255], // 彩色 min=50 不命中
      [0, 0, 0, 255], // 纯黑 min=0 不命中(白模式不动黑)
    ])
    const options: RemoveBackgroundOptions = {
      mode: 'white',
      blackThreshold: 15,
      whiteThreshold: 15,
      feather: 0,
    }
    const out = removeBackgroundFromImageData(img, options)

    expect(alphaAt(out, 0)).toBe(0)
    expect(alphaAt(out, 1)).toBe(0)
    expect(alphaAt(out, 2)).toBe(255)
    expect(alphaAt(out, 3)).toBe(255)
  })

  it('both 模式：黑或白命中任一即透明', () => {
    const img = makeImage([
      [0, 0, 0, 255], // 黑命中
      [255, 255, 255, 255], // 白命中
      [200, 50, 50, 255], // 黑白都不命中 → 保留
    ])
    const options: RemoveBackgroundOptions = {
      mode: 'both',
      blackThreshold: 15,
      whiteThreshold: 15,
      feather: 0,
    }
    const out = removeBackgroundFromImageData(img, options)

    expect(alphaAt(out, 0)).toBe(0)
    expect(alphaAt(out, 1)).toBe(0)
    expect(alphaAt(out, 2)).toBe(255)
  })

  it('羽化过渡带(feather=20)：过渡带内像素部分透明并呈 smoothstep 渐变', () => {
    const img = makeImage([
      [15, 15, 15, 255], // metric=15 = 阈值边界 → 完全透明
      [20, 20, 20, 255], // metric=20 过渡带内
      [25, 25, 25, 255], // metric=25 过渡带中点(x=0.5)
      [30, 30, 30, 255], // metric=30 过渡带内
      [36, 36, 36, 255], // metric=36 > 15+20 → 完全不透明
      [200, 50, 50, 255], // metric=200 远超过渡带 → 完全不透明
    ])
    const options: RemoveBackgroundOptions = {
      mode: 'black',
      blackThreshold: 15,
      whiteThreshold: 15,
      feather: 20,
    }
    const out = removeBackgroundFromImageData(img, options)

    // metric=15 命中阈值边界 → alpha=0
    expect(alphaAt(out, 0)).toBe(0)

    const a20 = alphaAt(out, 1)
    const a25 = alphaAt(out, 2)
    const a30 = alphaAt(out, 3)

    // 过渡带中点严格部分透明
    expect(a25).toBeGreaterThan(0)
    expect(a25).toBeLessThan(255)
    // x=(25-15)/20=0.5，smoothstep(0.5)=0.5 → round(255*0.5)=128
    expect(a25).toBe(128)

    // smoothstep 渐变：alpha 随 metric 单调递增
    expect(a20).toBeGreaterThan(0)
    expect(a20).toBeLessThan(a25)
    expect(a25).toBeLessThan(a30)
    expect(a30).toBeLessThan(255)

    // metric>35 → 完全不透明(保留原 alpha 255)
    expect(alphaAt(out, 4)).toBe(255)
    expect(alphaAt(out, 5)).toBe(255)
  })

  it('保留原 alpha：不命中背景的像素输出 alpha 等于输入原值(128 而非 255)', () => {
    const img = makeImage([
      [200, 50, 50, 128], // 彩色，黑模式不命中，原 alpha=128
    ])
    const options: RemoveBackgroundOptions = {
      mode: 'black',
      blackThreshold: 15,
      whiteThreshold: 15,
      feather: 0,
    }
    const out = removeBackgroundFromImageData(img, options)

    expect(alphaAt(out, 0)).toBe(128)
  })

  it('保留原 alpha：过渡带内的透明度按原 alpha 缩放而非按 255', () => {
    const img = makeImage([
      [25, 25, 25, 128], // metric=25 过渡带中点，原 alpha=128
    ])
    const options: RemoveBackgroundOptions = {
      mode: 'black',
      blackThreshold: 15,
      whiteThreshold: 15,
      feather: 20,
    }
    const out = removeBackgroundFromImageData(img, options)

    // round(128 * smoothstep(0.5)) = round(128 * 0.5) = 64，严格在 (0,128)
    const a = alphaAt(out, 0)
    expect(a).toBeGreaterThan(0)
    expect(a).toBeLessThan(128)
    expect(a).toBe(64)
  })

  it('feather=0 与硬阈值等价：所有输出 alpha 仅为 0 或原 alpha，无中间值', () => {
    // 含若干「若开启羽化会落在过渡带」的 metric，验证 feather=0 下不产生中间值
    const pixels: Pixel[] = [
      [0, 0, 0, 255], // 黑命中 → 0
      [10, 10, 10, 255], // 近黑命中 → 0
      [25, 25, 25, 255], // 过渡带 metric，硬切下 → 原值
      [30, 30, 30, 200], // 过渡带 metric，硬切下 → 原值
      [200, 50, 50, 128], // 彩色不命中 → 原值
      [255, 255, 255, 255], // 白命中 → 0
      [245, 245, 245, 90], // 近白命中 → 0
    ]
    const img = makeImage(pixels)
    const options: RemoveBackgroundOptions = {
      mode: 'both',
      blackThreshold: 15,
      whiteThreshold: 15,
      feather: 0,
    }
    const out = removeBackgroundFromImageData(img, options)

    pixels.forEach((p, i) => {
      const origA = p[3]
      // 硬切下输出只可能是完全透明(0)或原 alpha，绝无中间值
      expect([0, origA]).toContain(alphaAt(out, i))
    })
  })
})
