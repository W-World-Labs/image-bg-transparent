import { describe, it, expect } from 'vitest'
import {
  clamp,
  rgbToHsl,
  hslToRgb,
  rgbToHex,
  colorDistance,
  lerp,
  lerpRgb,
} from '../colorUtils'

// 往返辅助：rgb -> hsl -> rgb，返回回到的 rgb 三元组
function roundTrip(r: number, g: number, b: number): [number, number, number] {
  const [h, s, l] = rgbToHsl(r, g, b)
  return hslToRgb(h, s, l)
}

// 断言两组 rgb 的每个通道偏差都在 ±tol 内（容忍 round 误差）
function expectClose(
  actual: [number, number, number],
  expected: [number, number, number],
  tol = 2,
): void {
  for (let i = 0; i < 3; i++) {
    expect(Math.abs(actual[i] - expected[i])).toBeLessThanOrEqual(tol)
  }
}

describe('clamp', () => {
  it('低于下界时夹到 min', () => {
    expect(clamp(-5, 0, 10)).toBe(0)
  })

  it('高于上界时夹到 max', () => {
    expect(clamp(99, 0, 10)).toBe(10)
  })

  it('区间内的值原样返回', () => {
    expect(clamp(5, 0, 10)).toBe(5)
  })

  it('恰好等于边界时返回边界值', () => {
    expect(clamp(0, 0, 10)).toBe(0)
    expect(clamp(10, 0, 10)).toBe(10)
  })
})

describe('rgbToHsl / hslToRgb 往返', () => {
  // 代表色集合：纯红、纯绿、纯蓝、中灰、白、黑
  const colors: Array<[number, number, number]> = [
    [255, 0, 0],
    [0, 255, 0],
    [0, 0, 255],
    [128, 128, 128],
    [255, 255, 255],
    [0, 0, 0],
  ]

  for (const [r, g, b] of colors) {
    it(`往返 (${r},${g},${b}) 偏差在 ±2 内`, () => {
      expectClose(roundTrip(r, g, b), [r, g, b])
    })
  }

  it('纯红映射到 hsl ≈ (0, 100, 50)', () => {
    const [h, s, l] = rgbToHsl(255, 0, 0)
    expect(h).toBeCloseTo(0)
    expect(s).toBeCloseTo(100)
    expect(l).toBeCloseTo(50)
  })

  it('纯绿映射到 hsl ≈ (120, 100, 50)', () => {
    const [h, s, l] = rgbToHsl(0, 255, 0)
    expect(h).toBeCloseTo(120)
    expect(s).toBeCloseTo(100)
    expect(l).toBeCloseTo(50)
  })

  it('纯蓝映射到 hsl ≈ (240, 100, 50)', () => {
    const [h, s, l] = rgbToHsl(0, 0, 255)
    expect(h).toBeCloseTo(240)
    expect(s).toBeCloseTo(100)
    expect(l).toBeCloseTo(50)
  })

  it('灰/白/黑的饱和度为 0', () => {
    expect(rgbToHsl(128, 128, 128)[1]).toBe(0)
    expect(rgbToHsl(255, 255, 255)[1]).toBe(0)
    expect(rgbToHsl(0, 0, 0)[1]).toBe(0)
  })

  it('s=0 时 hslToRgb 返回等值灰', () => {
    // 亮度 50.196% -> round(0.50196*255)=128
    expect(hslToRgb(0, 0, 50.19607843137255)).toEqual([128, 128, 128])
    expect(hslToRgb(123, 0, 100)).toEqual([255, 255, 255])
    expect(hslToRgb(200, 0, 0)).toEqual([0, 0, 0])
  })
})

describe('hslToRgb 色相归一', () => {
  it('负色相 -30 等价于 330', () => {
    expect(hslToRgb(-30, 100, 50)).toEqual(hslToRgb(330, 100, 50))
  })

  it('越界色相 390 等价于 30', () => {
    expect(hslToRgb(390, 100, 50)).toEqual(hslToRgb(30, 100, 50))
  })

  it('色相 360 等价于 0', () => {
    expect(hslToRgb(360, 100, 50)).toEqual(hslToRgb(0, 100, 50))
  })

  it('归一后仍是合法 rgb 通道（0..255）', () => {
    const rgb = hslToRgb(-30, 100, 50)
    for (const c of rgb) {
      expect(c).toBeGreaterThanOrEqual(0)
      expect(c).toBeLessThanOrEqual(255)
    }
  })
})

describe('rgbToHex', () => {
  it('输出小写 6 位带井号', () => {
    expect(rgbToHex(255, 0, 0)).toBe('#ff0000')
    expect(rgbToHex(0, 255, 0)).toBe('#00ff00')
    expect(rgbToHex(0, 0, 255)).toBe('#0000ff')
    expect(rgbToHex(255, 0, 128)).toBe('#ff0080')
  })

  it('对越界值先夹取再四舍五入', () => {
    expect(rgbToHex(300, -10, 127.6)).toBe('#ff0080')
  })
})

describe('colorDistance', () => {
  it('返回未开方的平方距离', () => {
    // (0,0,0) 到 (0,0,10)：差平方和为 100，而非 10
    expect(colorDistance(0, 0, 0, 0, 0, 10)).toBe(100)
  })

  it('相同颜色距离为 0', () => {
    expect(colorDistance(12, 34, 56, 12, 34, 56)).toBe(0)
  })

  it('对称：交换两色距离不变', () => {
    expect(colorDistance(10, 20, 30, 40, 60, 80)).toBe(
      colorDistance(40, 60, 80, 10, 20, 30),
    )
  })

  it('多通道平方和', () => {
    // dr=3, dg=4, db=12 -> 9+16+144=169
    expect(colorDistance(0, 0, 0, 3, 4, 12)).toBe(169)
  })
})

describe('lerp / lerpRgb', () => {
  it('lerp 在 t=0 取起点', () => {
    expect(lerp(0, 10, 0)).toBe(0)
  })

  it('lerp 在 t=1 取终点', () => {
    expect(lerp(0, 10, 1)).toBe(10)
  })

  it('lerp 在 t=0.5 取中点', () => {
    expect(lerp(0, 10, 0.5)).toBe(5)
    expect(lerp(10, 20, 0.5)).toBe(15)
  })

  it('lerpRgb 在 t=0 取起点', () => {
    expect(lerpRgb(0, 0, 0, 255, 255, 255, 0)).toEqual([0, 0, 0])
  })

  it('lerpRgb 在 t=1 取终点', () => {
    expect(lerpRgb(0, 0, 0, 255, 255, 255, 1)).toEqual([255, 255, 255])
  })

  it('lerpRgb 在 t=0.5 取中点并四舍五入', () => {
    // 每通道 127.5 -> Math.round 进位到 128
    expect(lerpRgb(0, 0, 0, 255, 255, 255, 0.5)).toEqual([128, 128, 128])
    expect(lerpRgb(10, 20, 30, 30, 40, 50, 0.5)).toEqual([20, 30, 40])
  })
})
